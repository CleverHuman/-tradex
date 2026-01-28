import { log } from "../../../../utils/logger.ts";
import { Context, InputFile, CallbackQueryContext } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { createQRCode } from "../../../../routes/utils/qrcode.ts";
import { config } from "../../../../middleware/apiauth.ts";
import { getShippingFeeByCode } from "../shipping_api.ts";
import { normalizeRedisArrayToHash } from "../../../cart/utils/normalize.ts";
import { getCachedProductData } from "../../../cart/utils/get_cache.ts";
import { fetchWithTorProxy } from "../../../cart/utils/get_cache.ts";
import { sendOrderToBackend } from "../../../../utils/order.ts";
import { getValidToken } from "../../../../utils/token_manager.ts";
import { cleanChunkedResponse, parseJsonResponse } from "../../../../utils/response_helper.ts";

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
}
interface BTCInvoiceRequest {
  orderId: string;
  amount: number;
  currency: string;
  userId: number;
  username: string;
}

interface BTCInvoiceResponse {
  id: string;
  paymentMethod: string;
  rate: number;
  due: string;
  destination: string;
  amount: string;
  status: string;
}

interface PaymentResponse {
  data: {
    id: string;
  };
}

export async function createBTCInvoice(params: BTCInvoiceRequest): Promise<BTCInvoiceResponse | null> {
  try {
    // 打印请求参数
    log.debug('Creating BTC Invoice with params:', JSON.stringify(params, null, 2));
    
    // Get user token with auto relogin if needed
    const token = await getValidToken(params.userId);
    if (!token) {
      log.error('Failed to get valid token for user:', params.userId);
      return null;
    }

    // 1. 首先调用后端API创建BTC支付订单
    const requestBody = {
      orderId: params.orderId,
      amount: params.amount,
      currency: params.currency,
      userId: params.userId,
      username: params.username,
    };
    
    // 打印请求体
    log.debug('Request body:', JSON.stringify(requestBody, null, 2));
    log.debug('Request URL:', `${config.baseUrl}/payments/btc/create-invoice`);

    const response = await fetchWithTorProxy(`${config.baseUrl}/payments/btc/create-invoice`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Access-Key': config.accessKey,
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(requestBody),
    });

    const data = await response.json();
    // 打印响应数据
    log.debug('Response data:', JSON.stringify(data, null, 2));

    if (!data || data.code !== 200) {
      throw new Error(`Failed to create BTC invoice: ${data?.msg || 'Unknown error'}`);
    }

    return data.data;
  } catch (error) {
    log.error('Error creating BTC invoice:', error);
    return null;
  }
}


/**
 * Check if all items in cart are digital products
 */
async function isCartAllDigital(userId: number): Promise<boolean> {
  try {
    // Get cart data
    const cartKey = `cart:${userId}`;
    const raw = await redisInstance.hgetall(cartKey);
    const cart = normalizeRedisArrayToHash(raw);

    if (!cart || Object.keys(cart).length === 0) {
      return false;
    }

    // Get product data
    const data = await getCachedProductData(true, userId);
    if (!data || !Array.isArray(data)) {
      return false;
    }

    // Build SKU to category map
    const skuCategoryMap: Record<string, string> = {};
    for (const category of data) {
      for (const product of category.products) {
        const productCategory = category.name || product.category || '';
        for (const variant of product.variants) {
          skuCategoryMap[variant.sku.trim().toUpperCase()] = productCategory;
        }
      }
    }

    // Check if all cart items are digital products
    log.debug(`🔍 [isCartAllDigital] Checking ${Object.keys(cart).length} items in cart`);
    
    for (const sku of Object.keys(cart)) {
      const normalizedSku = sku.trim().toUpperCase();
      const category = skuCategoryMap[normalizedSku];
      
      if (!category || category !== 'Digital Product') {
        log.info(`❌ [isCartAllDigital] Found non-digital product: SKU=${sku}, Category="${category}"`);
        return false;
      }
    }

    log.info(`✅ [isCartAllDigital] All cart items are digital products for user ${userId}`);
    return true;
  } catch (err) {
    log.error("Error checking cart digital status:", err);
    return false;
  }
}

export async function handleBTCPayment(ctx: CallbackQueryContext<any>, payType: string)  {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await ctx.reply("⚠️ don't have user id.");
    }

    // Convert payType number to user-friendly name
    const getPayTypeName = (payType: string): string => {
      switch (payType) {
        case "0":
          return "BTC";
        case "1":
          return "USDT (TRON)";
        case "2":
          return "XMR";
        default:
          return payType.toUpperCase();
      }
    };

    const payTypeName = getPayTypeName(payType);

    // Define Redis keys at the top for later cleanup
    const cartKey = `cart:${userId}`;
    const shippingKey = `shipping:${userId}`;
    const couponKey = `coupon:${userId}`;
    const addressKey = `user:${userId}:address`;

    // get cart data first to check if all digital
    const raw = await redisInstance.hgetall(cartKey);
    log.cart("Raw cart data:", raw);
    
    const cart = normalizeRedisArrayToHash(raw);
    log.cart("Normalized cart data:", cart);

    if (!cart || Object.keys(cart).length === 0) {
      return await ctx.reply("🛒 your cart is empty, can't place order.");
    }

    // Check if cart is all digital products
    const allDigital = await isCartAllDigital(userId);
    log.info(`📦 [handleBTCPayment] Cart all digital: ${allDigital}`);

    let address, shipping, shippingMethod;

    if (allDigital) {
      // For digital products, use virtual address and DIGITAL shipping
      log.info("📦 [handleBTCPayment] Digital products detected, using virtual address");
      address = {
        name: "Digital Product",
        address1: "Virtual",
        city: "Digital",
        state: "DG",
        postcode: "00000",
        country: "Digital"
      };
      shipping = "DIGITAL";
      shippingMethod = "DIGITAL";
    } else {
      // For physical products, require shipping address
      const addressData = await redisInstance.get(addressKey);
      if (!addressData) {
        return await ctx.reply("⚠️ Please set your shipping address again.");
      }

      address = JSON.parse(addressData);
      log.debug("Address:", address);
      if (!address.name || !address.address1 || !address.city || !address.state || !address.postcode) {
        return await ctx.reply("⚠️ Your shipping address is incomplete. Please update it again.");
      }

      // get shipping option
      const shippingDataStr = await redisInstance.get(shippingKey);
      if (!shippingDataStr) {
        return await ctx.reply("🚚 please select shipping option first.");
      }

      // Parse shipping data (new format with both name and code)
      try {
        const shippingData = JSON.parse(shippingDataStr);
        shipping = shippingData.name;
        shippingMethod = shippingData.code;
      } catch (error) {
        // Fallback for old format (just name string)
        shipping = shippingDataStr;
        shippingMethod = shipping.split(' ').map((word: string) => word[0]).join('').toUpperCase();
      }
      
      log.debug("🚚 [Shipping Debug] Original shipping name:", shipping);
      log.debug("🚚 [Shipping Debug] Shipping method code:", shippingMethod);
    }

    let couponId = "0"; // default coupon id is 0
    // Get coupon if exists
    try {
      const couponData = await redisInstance.get(couponKey);
      log.debug("Coupon data when get coupon:", couponData);
      if (couponData) {
        const coupon = JSON.parse(couponData);
        // Fix: couponDataToStore is nested inside the stored object
        if (coupon.couponDataToStore && coupon.couponDataToStore.couponId) {
          couponId = coupon.couponDataToStore.couponId.toString(); // Convert number to string
          log.debug("Get Coupon ID on handleBTCPayment:", couponId);
        }
      }
    } catch (error) {
      log.error("Failed to get coupon data:", error);
    }

    //const couponId = await redisInstance.get(couponKey);
    //couponId = "1";
    log.debug("Coupon ID:", couponId);

    // get product cache
    const cached = await getCachedProductData(true, userId);
    //log.debug("Received data:", JSON.stringify(cached, null, 2));

    // Check if data has the expected structure
    if (!cached || !Array.isArray(cached)) {
      throw new Error("Invalid data structure received from API");
    }

    // Get all products from all categories
    const allProducts = cached.flatMap(category => category.products);
    const skuMap: Record<string, { name: string; model: string; price: number; currency: string }> = {};

    // Build SKU map from all products
    for (const product of allProducts) {
      for (const variant of product.variants) {
        skuMap[variant.sku.trim().toUpperCase()] = {
          name: product.name,
          model: variant.formattedModel || variant.model, // Use formattedModel if available
          price: variant.price,
          currency: variant.currency,
        };
      }
    }

    //log.order("SKU Map:", skuMap);

    const orderIdtmp = `ODR${Date.now()}`;
    const orderDate = new Date().toLocaleString('en-AU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });

    let total = 0;
    let currency = "AUD"; // default currency
    const orderItems: Array<{
      sku: string;
      quantity: number;
      price: number;
      currency: string;
    }> = [];

    // Convert cart object to array of entries
    const cartEntries = Object.entries(cart);
    //log.cart("Cart entries:", cartEntries);

    for (const [sku, qtyStr] of cartEntries) {
      //log.debug(`Processing SKU: ${sku}, Quantity: ${qtyStr}`);
      const info = skuMap[sku.trim().toUpperCase()];
      if (!info) {
        log.debug(`No product info found for SKU: ${sku}`);
        continue;
      }

      const qty = parseInt(qtyStr);
      const itemTotal = info.price * qty;
      total += itemTotal;
      currency = info.currency;

      orderItems.push({
        sku: sku.trim().toUpperCase(),
        quantity: qty,
        price: info.price,
        currency: info.currency
      });
    }

    // Calculate shipping fee based on shipping method from API
    const shippingFeeInCents = await getShippingFeeByCode(shippingMethod);
    const shippingFee = shippingFeeInCents / 100;
    log.debug("🚚 [Shipping Debug] Shipping costs lookup for '" + shippingMethod + "':", shippingFeeInCents);
    log.debug("🚚 [Shipping Debug] Calculated shipping fee (AUD):", shippingFee);
    
    // Calculate subtotal first
    const subtotal = total;
    log.debug("💰 [Price Debug] Product subtotal:", subtotal);
    
    // Get member level and discount
    let memberDiscount = 0;
    let memberLevel = "Bronze";
    let memberFreeShipping = false;
    try {
      const token = await getValidToken(userId);
      const response = await fetchWithTorProxy(config.getMemberInfoUrl, {
        method: "GET",
        headers: { 
          "Content-Type": "application/json", 
          "Authorization": `Bearer ${token}` 
        },
      });
      
              if (response.ok) {
        const json = await parseJsonResponse(response, "MemberInfo");
        if (json.code === 200 && json.data) {
          const profile = json.data;
          memberLevel = profile.levelName || "Bronze";
          
          // Check if member level includes free shipping
          if (memberLevel === "Platinum" || memberLevel === "Diamond") {
            memberFreeShipping = true;
          }
          
          // Calculate member discount based on level and subtotal
          if (profile.fixDiscount && profile.fixDiscount > 0) {
            // Fixed discount (for Silver, Gold)
            memberDiscount = profile.fixDiscount;
          } else if (profile.percentDiscount && profile.percentDiscount > 0) {
            // Percentage discount (for Platinum, Diamond)
            memberDiscount = subtotal * profile.percentDiscount;
          }
        }
      }
    } catch (error) {
      log.error("Failed to get member info:", error);
    }
    
    // Get coupon discount
    let couponDiscount = 0;
    let couponCode = "";
    let couponType = 1; // Default to fixed amount type
    let couponDiscountPercent = 0;
    try {
      const couponData = await redisInstance.get(`coupon:${userId}`);
      if (couponData) {
        const coupon = JSON.parse(couponData);
        if (coupon.couponDataToStore) {
          couponCode = coupon.couponDataToStore.code || "";
          couponType = coupon.couponDataToStore.type || 1;
          couponDiscount = coupon.couponDataToStore.amount || 0;
          couponDiscountPercent = coupon.couponDataToStore.discount || 0;
        }
      }
    } catch (error) {
      log.error("Failed to get coupon data:", error);
    }
    
    // Calculate discounts and final total
    const memberDiscountAmount = memberDiscount;
    
    // Calculate coupon discount based on type
    let couponDiscountAmount = 0;
    if (couponType === 2 && couponDiscountPercent > 0) {
      // Percentage discount (type 2)
      couponDiscountAmount = subtotal * couponDiscountPercent;
    } else if (couponType === 1 && couponDiscount > 0) {
      // Fixed amount discount (type 1)
      couponDiscountAmount = couponDiscount / 100; // Convert from cents to dollars
    } else if (couponType === 3) {
      // Free shipping discount (type 3) - should equal shipping fee
      couponDiscountAmount = shippingFee; // Free shipping should equal the shipping fee
    }
    
    const totalDiscount = memberDiscountAmount + couponDiscountAmount;
    log.debug("💰 [Discount Debug] Member level:", memberLevel);
    log.debug("💰 [Discount Debug] Member discount amount:", memberDiscountAmount);
    log.debug("💰 [Discount Debug] Member free shipping:", memberFreeShipping);
    log.debug("💰 [Discount Debug] Coupon type:", couponType);
    log.debug("💰 [Discount Debug] Coupon discount amount:", couponDiscountAmount);
    log.debug("💰 [Discount Debug] Total discount:", totalDiscount);
    
    let finalTotal = subtotal + shippingFee - totalDiscount;
    log.debug("💰 [Final Debug] Before free shipping check - Final total:", finalTotal);
    log.debug("💰 [Final Debug] Calculation: subtotal(" + subtotal + ") + shippingFee(" + shippingFee + ") - totalDiscount(" + totalDiscount + ") = " + finalTotal);
    
    // If member has free shipping benefit, subtract shipping fee
    if (memberFreeShipping) {
      finalTotal = finalTotal - shippingFee;
      log.debug("💰 [Final Debug] After free shipping deduction - Final total:", finalTotal);
    } else {
      log.debug("💰 [Final Debug] No free shipping benefit applied");
    }
    
    log.debug("💰 [Final Debug] FINAL TOTAL TO PAY:", finalTotal);
    
    // Format amounts for display
    const subtotalStr = subtotal.toFixed(2);
    const shippingFeeStr = shippingFee.toFixed(2);
    const finalTotalStr = finalTotal.toFixed(2);

    //total = total + shippingFee - (couponData.amount || 0)-memberDiscountAmount;
    // save order
    let orderData = {
      orderId: orderIdtmp,
      userId: userId.toString(),
      items: orderItems,
      total: finalTotal, // Use final total including shipping and discounts
      currency: currency,
      shippingAddress: {
        name: address.name,
        address1: address.address1,
        address2: address.address2 || "",
        address3: address.address3 || "",
        city: address.city,
        state: address.state,
        postalCode: address.postcode,
        country: "Australia"
      },
      status: "0",
      createdAt: new Date().toISOString(),
      shippingMethod: shippingMethod,
      couponId: couponId || null,
      payType: payType,
      sourceType: "1"
    };

    //log.order("Final order data:", orderData);

    // Get user token with auto relogin if needed
    const token = await getValidToken(userId);
    if (!token) {
      await ctx.reply("⚠️ Failed to get valid token. Please try again.");
      return;
    }

   log.debug("Order data to send to backend:", orderData);

    // Send order data to backend API
    const result = await sendOrderToBackend(orderData, token);
    if (!result.success) {
      await ctx.reply(`⚠️ Failed to create order: ${result.error}`);
      return;
    }

    // Debug: Log the complete response structure
    log.debug("🔍 Complete backend response:", JSON.stringify(result, null, 2));
    log.debug("🔍 result.data:", JSON.stringify(result.data, null, 2));

    // Check if result.data exists
    if (!result.data) {
      log.error("❌ result.data is undefined, full response:", result);
      await ctx.reply("⚠️ Error: Invalid response from server - missing payment data");
      return;
    }

    // Check if backend returned an error (like 401)
    if (result.data.code && result.data.code !== 200) {
      log.error("❌ Backend API error:", result.data);
      if (result.data.code === 401) {
        await ctx.reply("⚠️ Authentication error. Please contact support if this persists.");
      } else {
        await ctx.reply(`⚠️ Server error: ${result.data.msg || 'Unknown error'}`);
      }
      return;
    }

    // Check if Payment data exists in result.data.data
    if (!result.data.data) {
      log.error("❌ Payment data missing from response:", result.data);
      await ctx.reply("⚠️ Error: Invalid payment data from server");
      return;
    }

    // Extract data from the Payment object
    const payment = result.data.data;
    const { orderId, rate, amount, paymentInfo } = payment;
    
    // Validate required data
    if (!orderId || !rate || !amount || !paymentInfo) {
      log.error("Missing required payment data:", payment);
      await ctx.reply("⚠️ Error: Missing payment information from server");
      return;
    }

    log.debug("Order ID:", orderId);
    log.debug("Rate:", rate);
    log.debug("Amount:", amount);
    log.debug("Payment info:", paymentInfo);
  
    log.debug("Order successfully sent to backend:", JSON.stringify(result.data, null, 2));

    orderData.orderId = orderId;
    // Generate QR code using the BTC address from paymentInfo
    const btcAddress = paymentInfo.match(/address：([^\n]+)/)?.[1];
    if (!btcAddress) {
      log.error("Could not extract BTC address from payment info");
      await ctx.reply("⚠️ Error: Invalid payment information");
      return;
    }

    // Extract BTC amount from paymentInfo
    const btcAmount = paymentInfo.match(/amount：([^\s]+)/)?.[1];
    if (!btcAmount) {
      log.error("Could not extract Crypto amount from payment info");
      await ctx.reply("⚠️ Error: Invalid payment information");
      return;
    }

            const qrCodeText = `${btcAddress}`;
    
    
          // 生成二维码URL - 使用查询参数格式
      
      const qrCodeUrl = `${config.baseUrl}/qr?content=${qrCodeText}`;
      
    log.debug("Trying QR code URLs:");
  
    log.debug("URL:", qrCodeUrl);
   
    
    try {
      // 尝试不同的URL格式来调用后端API
      let qrCodeResponse: Response | null = null;
      let usedUrl = "";
      
      // 获取用户token用于认证（带自动重新登录）
      const token = await getValidToken(userId);
      if (!token) {
        log.error("Failed to get valid token for QR code API authentication");
        throw new Error("Authentication token not found");
      }
      
      log.debug("Using token for QR code API authentication");
      
      // 如果URL 1失败，尝试URL 2 (带认证)
      if (!usedUrl) {
        try {
          log.debug("Trying URL:", qrCodeUrl);
          qrCodeResponse = await fetchWithTorProxy(qrCodeUrl, {
            headers: {
              'Authorization': `Bearer ${token}`,
              'X-Access-Key': config.accessKey
            }
          });
          if (qrCodeResponse.ok && qrCodeResponse.headers.get('content-type')?.includes('image/')) {
            usedUrl = qrCodeUrl;
            log.debug("URL worked!");
          }
        } catch (e) {
          log.debug("URL  failed:", e instanceof Error ? e.message : String(e));
        }
      }
     

      // 如果所有URL都失败，抛出错误
      if (!usedUrl || !qrCodeResponse) {
        throw new Error("All QR code API URLs failed");
      }
      
      log.debug("Using successful URL:", usedUrl);
      
              if (!qrCodeResponse || !qrCodeResponse.ok) {
          log.error("Failed to generate QR code:: qrCodeResponse?.status", qrCodeResponse?.statusText);
          throw new Error("Failed to generate QR code");
        }
        
        //  check response header
        const contentType = qrCodeResponse.headers.get('content-type');
        
        //  if return json, means API has problem, use fallback
        if (contentType && contentType.includes('application/json')) {
          log.debug("Backend returned JSON instead of image, using fallback");
          //  read json response content for debug
          const jsonResponse = await qrCodeResponse.text();
          log.debug("Backend JSON response:", jsonResponse);
          throw new Error("Backend returned JSON instead of image");
        }
      
      //  get qr code image data - rely on fixed Tor proxy client
      const qrCodeBuffer = await qrCodeResponse.arrayBuffer();
      let qrCodeUint8Array = new Uint8Array(qrCodeBuffer);
      
      //  verify image data
      if (qrCodeUint8Array.length === 0) {
        throw new Error("QR code image is empty");
      }
      
      //  check PNG file header
      const pngHeader = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
      const isPng = pngHeader.every((byte, index) => qrCodeUint8Array[index] === byte);
      
      if (!isPng) {
        // Try to detect and fix common chunked encoding issues
        const dataAsText = new TextDecoder().decode(qrCodeUint8Array);
        if (dataAsText.match(/^[0-9a-fA-F]+\r?\n/)) {
          const cleaned = cleanChunkedResponse(dataAsText);
          qrCodeUint8Array = new TextEncoder().encode(cleaned) as Uint8Array;
          
          // Re-check PNG header after cleaning
          const isCleanedPng = pngHeader.every((byte, index) => qrCodeUint8Array[index] === byte);
          
          if (!isCleanedPng) {
            throw new Error("QR code is not in PNG format even after chunked encoding cleanup");
          }
        } else {
          throw new Error("QR code is not in PNG format");
        }
      }
      
      //  create temp file
      const tempFile = await Deno.makeTempFile({ suffix: ".png" });
      await Deno.writeFile(tempFile, qrCodeUint8Array);
      
      log.debug("Temporary file created:", tempFile);
      
      //  send qr code image
      await ctx.replyWithPhoto(new InputFile(tempFile), {
        caption: `Scan this QR code to pay with ${payTypeName}\n\nAddress: \`${btcAddress}\`\n\nAmount: ${btcAmount}\n\n⏰ **Expires in 15 minutes**`,
        parse_mode: "Markdown"
      });
      
      log.debug("QR code photo sent successfully");
      
      //  clean temp file
      await Deno.remove(tempFile);
      
      // Generate and send order details
      let orderDetailsMessage = `📋 **Order Details**\n\n`;
      orderDetailsMessage += `🆔 **Order Number:** ${orderId}\n\n`;
      
      orderDetailsMessage += `🚚 **Shipping Information:** ${shipping}\n\n`;
      
      orderDetailsMessage += `🛒 **Product Details:**\n`;
      for (const [sku, qtyStr] of cartEntries) {
        const info = skuMap[sku.trim().toUpperCase()];
        if (!info) continue;
        
        const qty = parseInt(qtyStr);
        const itemTotal = info.price * qty;
        orderDetailsMessage += `• ${info.name} (${info.model})\n`;
        orderDetailsMessage += `  Quantity: ${qty} × ${info.price} ${info.currency} = ${itemTotal} ${info.currency}\n\n`;
      }
      
      orderDetailsMessage += `💰 **Order Summary:**\n`;
      orderDetailsMessage += `Product AUD: ${subtotalStr} ${currency}\n`;
      orderDetailsMessage += `Shipping AUD: ${shippingFeeStr} ${currency}\n`;
      
      if (memberDiscount > 0) {
        orderDetailsMessage += `👑 Member Discount (${memberLevel}): -${memberDiscountAmount.toFixed(2)} ${currency}\n`;
      }
      
      // Show member free shipping benefit if applicable
      if (memberFreeShipping) {
        orderDetailsMessage += `🚚 Member Free Shipping (${memberLevel}): -${shippingFee.toFixed(2)} ${currency}\n`;
      }
      
      if (couponDiscountAmount > 0) {
        if (couponType === 2) {
          orderDetailsMessage += `🎟️ Coupon Discount (${couponCode}): -${couponDiscountAmount.toFixed(2)} ${currency} (${(couponDiscountPercent * 100).toFixed(0)}% off)\n`;
        } else if (couponType === 3) {
          orderDetailsMessage += `🚚 Free Shipping (${couponCode}): -${couponDiscountAmount.toFixed(2)} ${currency}\n`;
        } else {
          orderDetailsMessage += `🎟️ Coupon Discount (${couponCode}): -${couponDiscountAmount.toFixed(2)} ${currency}\n`;
        }
      } else if (couponType === 3 && couponCode) {
        // For Free Shipping coupons, show shipping fee amount
        orderDetailsMessage += `🚚 Free Shipping (${couponCode}): -${shippingFee.toFixed(2)} ${currency}\n`;
      }
      
      orderDetailsMessage += `\n💳 **Total AUD: ${finalTotalStr} ${currency}**\n\n`;
      
      orderDetailsMessage += `\n${paymentInfo}\n\n`;
      
      //await ctx.reply(orderDetailsMessage, { parse_mode: "Markdown" });
      
      //  send payment info
      await ctx.reply(orderDetailsMessage, {
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [{ text: "✅ Payment Done", callback_data: `payment_done_${orderId}` }]
          ]
        }
      });

    } catch (error) {
      log.error("Error generating or sending QR code:", error);
      log.error("Error stack:", error.stack);
      
      // 尝试使用本地二维码生成作为备用方案
      try {
        log.debug("Trying fallback QR code generation...");
        log.debug("QR text for fallback:", qrCodeText);
        
        // 直接使用qrcode库，不使用createQRCode函数
        const { qrcode } = await import("https://deno.land/x/qrcode@v2.0.0/mod.ts");
        
        const pngBuffer = await qrcode(qrCodeText, {
          scale: 10,
          type: "png",
        });
        
        const qrCodeBuffer = new Uint8Array(pngBuffer);
        log.debug("Fallback QR buffer type:", typeof qrCodeBuffer);
        log.debug("Fallback QR buffer length:", qrCodeBuffer?.length);
        if (!qrCodeBuffer || qrCodeBuffer.length === 0) {
          throw new Error("Generated QR Code buffer is invalid or empty");
        }
        
        const tempFile = await (globalThis as any).Deno.makeTempFile({ suffix: ".png" });
        await (globalThis as any).Deno.writeFile(tempFile, qrCodeBuffer);
        
        await ctx.replyWithPhoto(new InputFile(tempFile), {
          caption: `Scan this QR code to pay with ${payTypeName}\n\nAddress: \`${btcAddress}\`\n\nAmount: ${btcAmount}\n\n⏰ **Expires in 15 minutes**`,
          parse_mode: "Markdown"
        });
        
        await (globalThis as any).Deno.remove(tempFile);
        
        // Generate and send order details for fallback
        let orderDetailsMessage = `📋 **Order Details**\n\n`;
        orderDetailsMessage += `🆔 **Order Number:** ${orderId}\n\n`;
        
        orderDetailsMessage += `🚚 **Shipping Information:** ${shipping}\n\n`;
        
        orderDetailsMessage += `🛒 **Product Details:**\n`;
        for (const [sku, qtyStr] of cartEntries) {
          const info = skuMap[sku.trim().toUpperCase()];
          if (!info) continue;
          
          const qty = parseInt(qtyStr);
          const itemTotal = info.price * qty;
          orderDetailsMessage += `• ${info.name} (${info.model})\n`;
          orderDetailsMessage += `  Quantity: ${qty} × ${info.price} ${info.currency} = ${itemTotal} ${info.currency}\n\n`;
        }
        
        orderDetailsMessage += `💰 **Order Summary:**\n`;
        orderDetailsMessage += `Product AUD: ${subtotalStr} ${currency}\n`;
        orderDetailsMessage += `Shipping AUD: ${shippingFeeStr} ${currency}\n`;
        
        if (memberDiscount > 0) {
          orderDetailsMessage += `Member Discount (${memberLevel}): -${memberDiscountAmount} ${currency}\n`;
        }
        
        if (couponDiscountAmount > 0) {
          if (couponType === 2) {
            orderDetailsMessage += `🎟️ Coupon Discount (${couponCode}): -${couponDiscountAmount.toFixed(2)} ${currency} (${(couponDiscountPercent * 100).toFixed(0)}% off)\n`;
          } else if (couponType === 3) {
            orderDetailsMessage += `🚚 Free Shipping (${couponCode}): -${couponDiscountAmount.toFixed(2)} ${currency}\n`;
          } else {
            orderDetailsMessage += `🎟️ Coupon Discount (${couponCode}): -${couponDiscountAmount.toFixed(2)} ${currency}\n`;
          }
        }
        
        orderDetailsMessage += `\n💳 **Total AUD: ${finalTotalStr} ${currency}**\n\n`;
        
        orderDetailsMessage += `\n${paymentInfo}\n\n`;
        
        await ctx.reply(orderDetailsMessage, { parse_mode: "Markdown" });
        
      } catch (fallbackError) {
        log.error("Fallback QR code generation also failed:", fallbackError);
        log.error("Fallback error details:", fallbackError.message);
        
        // 如果备用方案也失败，至少发送支付信息
        await ctx.reply(`⚠️ QR code generation failed, but here's your payment info:\n\n` +
          `📍 **Address:** \`${btcAddress}\`\n` +
          `💰 **Amount:** ${btcAmount}\n\n` +
          `⏰ **Expires in 15 minutes**\n\n` +
          `Please copy the address manually to your wallet.`, {
          parse_mode: "Markdown"
        });
        
        // Generate and send order details for final fallback
        let orderDetailsMessage = `📋 **Order Details**\n\n`;
        orderDetailsMessage += `🆔 **Order Number:** ${orderId}\n\n`;
        
        orderDetailsMessage += `🚚 **Shipping Information:** ${shipping}\n\n`;
        
        orderDetailsMessage += `🛒 **Product Details:**\n`;
        for (const [sku, qtyStr] of cartEntries) {
          const info = skuMap[sku.trim().toUpperCase()];
          if (!info) continue;
          
          const qty = parseInt(qtyStr);
          const itemTotal = info.price * qty;
          orderDetailsMessage += `• ${info.name} (${info.model})\n`;
          orderDetailsMessage += `  Quantity: ${qty} × ${info.price} ${info.currency} = ${itemTotal} ${info.currency}\n\n`;
        }
        
        orderDetailsMessage += `💰 **Order Summary:**\n`;
        orderDetailsMessage += `Product AUD: ${subtotalStr} ${currency}\n`;
        orderDetailsMessage += `Shipping AUD: ${shippingFeeStr} ${currency}\n`;
        
        if (memberDiscount > 0) {
          orderDetailsMessage += `Member Discount (${memberLevel}): -${memberDiscountAmount} ${currency}\n`;
        }
        
        if (couponDiscount > 0) {
          orderDetailsMessage += `Coupon Discount (${couponCode}): -${couponDiscount} ${currency}\n`;
        }
        
        orderDetailsMessage += `\n💳 **Total AUD: ${finalTotalStr} ${currency}**\n\n`;
        
        orderDetailsMessage += `\n${paymentInfo}\n\n`;
        
        await ctx.reply(orderDetailsMessage, { parse_mode: "Markdown" });
      }
    }

    log.debug("Order data***********************:");

    const userOrderKey = `orders:${userId}`;
    log.debug("put User order key:", orderData);
    await redisInstance.lpush(userOrderKey, JSON.stringify(orderData));

    
    
    
    // clear cart and shipping
    await redisInstance.del(cartKey);
    await redisInstance.del(shippingKey);
    // clear coupon
    await redisInstance.del(couponKey);



  } catch (err) {
    log.error("Error in handleBTCPayment:", err);
    log.error("Error type:", typeof err);
    log.error("Error message:", err instanceof Error ? err.message : String(err));
    log.error("Error stack:", err instanceof Error ? err.stack : 'No stack trace');
    await ctx.reply("⚠️ Error in handleBTCPayment.");
  }
}



export async function checkPaymentStatus(orderId: string): Promise<boolean> {
  try {
    const response = await fetchWithTorProxy(`${config.baseUrl}/payments/btc/status/${orderId}`, {
      method: 'GET',
      headers: {
        'X-Access-Key': config.accessKey,
      },
    });

    const data = await response.json();
    if (!data || data.code !== 200) {
      return false;
    }

    return data.data.status === 'paid';
  } catch (error) {
    log.error('Error checking payment status:', error);
    return false;
  }
}
