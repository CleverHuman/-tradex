import { log } from "../../../utils/logger.ts";
import { CommandContext, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { normalizeRedisArrayToHash } from "../../cart/utils/normalize.ts";
import { getCachedProductData } from "../../cart/utils/get_cache.ts";
import { generateRecentOneOrdersDetail } from "../utils/generate_order_details.ts";
import { config } from "../../../middleware/apiauth.ts";
import { getShippingFeeByCode } from "../utils/shipping_api.ts";
import { sendOrderToBackend } from "../../../utils/order.ts";
import { getValidToken } from "../../../utils/token_manager.ts";
import { fetchWithTorProxy } from "../../cart/utils/get_cache.ts";
import { handleSuspensionError } from "../../../utils/suspension_handler.ts";
import { parseJsonResponse } from "../../../utils/response_helper.ts";

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
}

export async function handleConfirmOrder(ctx: CommandContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await ctx.reply("⚠️ don't have user id.");
    }

    // get order id - will be generated later
    
    // get shipping option first to determine if it's a digital product order
    const shippingKey = `shipping:${userId}`;
    const shippingDataStr = await redisInstance.get(shippingKey);
    if (!shippingDataStr) {
      return await ctx.reply("🚚 please select shipping option first.");
    }

    // Parse shipping data (new format with both name and code)
    let shipping, shippingMethod;
    try {
      const shippingData = JSON.parse(shippingDataStr);
      shipping = shippingData.name;
      shippingMethod = shippingData.code;
    } catch (error) {
      // Fallback for old format (just name string)
      shipping = shippingDataStr;
      shippingMethod = shipping.split(' ').map(word => word[0]).join('').toUpperCase();
    }
    
    // Check if this is a digital product order
    const isDigitalOrder = shippingMethod === 'DIGITAL';
    
    // Get user's shipping address (skip validation for digital products)
    let address;
    if (isDigitalOrder) {
      // For digital products, use a default virtual address
      log.info(`📦 [handleConfirmOrder] Digital product order for user ${userId}, using virtual address`);
      address = {
        name: "Digital Delivery",
        address1: "No Physical Address Required",
        address2: "",
        address3: "",
        city: "Digital",
        state: "N/A",
        postcode: "00000",
        country: "Digital"
      };
    } else {
      // For physical products, require a real address
      const addressKey = `user:${userId}:address`;
      const addressData = await redisInstance.get(addressKey);
      if (!addressData) {
        return await ctx.reply("⚠️ Please set your shipping address first using /set_address command.");
      }

      address = JSON.parse(addressData);
      log.debug("Address:", address);
      if (!address.name || !address.address1 || !address.city || !address.state || !address.postcode) {
        return await ctx.reply("⚠️ Your shipping address is incomplete. Please update it using /set_address command.");
      }
    }

    // get cart data
    const cartKey = `cart:${userId}`;
    const raw = await redisInstance.hgetall(cartKey);
    log.cart("Raw cart data:", raw);
    
    const cart = normalizeRedisArrayToHash(raw);
    log.cart("Normalized cart data:", cart);

    if (!cart || Object.keys(cart).length === 0) {
      return await ctx.reply("🛒 your cart is empty, can't place order.");
    }
    
    log.debug("🚚 [Confirm Order - Shipping Debug] Original shipping name:", shipping);
    log.debug("🚚 [Confirm Order - Shipping Debug] Shipping method code:", shippingMethod);

    // Get coupon if exists
    const couponKey = `coupon:${userId}`;
    //const couponId = await redisInstance.get(couponKey);
    const couponId = "1";
    log.debug("Coupon ID:", couponId);

    // get product cache
    let cached;
    try {
      cached = await getCachedProductData(true, userId);
    } catch (error) {
      log.error("Error fetching product data:", error);
      
      // 检查是否是因为账户暂停导致的错误
      if (await handleSuspensionError(ctx, error)) {
        return;
      }
      
      throw error; // 重新抛出其他错误
    }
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

    

    let total = 0;
    let currency = "AUD"; // default currency
    const orderItems: Array<{
      sku: string;
      quantity: number;
      price: number;
      currency: string;
    }> = [];

    // Convert cart object to array of entries and sort by product name alphabetically
    const cartEntries = Object.entries(cart).sort(([skuA], [skuB]) => {
      const infoA = skuMap[skuA.trim().toUpperCase()];
      const infoB = skuMap[skuB.trim().toUpperCase()];
      
      if (!infoA || !infoB) return 0; // Keep original order if info not found
      
      // First sort by product name alphabetically
      const productNameCompare = infoA.name.localeCompare(infoB.name);
      if (productNameCompare !== 0) {
        return productNameCompare;
      }
      
      // If same product, sort by model size (numeric value)
      const aValue = parseFloat(infoA.model.replace(/[^\d.]/g, '')) || 0;
      const bValue = parseFloat(infoB.model.replace(/[^\d.]/g, '')) || 0;
      
      return aValue - bValue;
    });
    //log.cart("Cart entries:", cartEntries);

    // Sort cart items by model value (numeric sorting) - supports decimal values
    const sortedCartEntries = cartEntries.sort(([skuA], [skuB]) => {
      const infoA = skuMap[skuA.trim().toUpperCase()];
      const infoB = skuMap[skuB.trim().toUpperCase()];
      
      if (!infoA || !infoB) return 0;
      
      // Extract numeric value from model, supporting decimals (e.g., "0.25g" -> 0.25, "100g" -> 100)
      const aValue = parseFloat(String(infoA.model).replace(/[^\d.]/g, '')) || 0;
      const bValue = parseFloat(String(infoB.model).replace(/[^\d.]/g, '')) || 0;
      
      return aValue - bValue;
    });

    for (const [sku, qtyStr] of sortedCartEntries) {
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

    // Generate order ID
    const orderId = `ORD${Date.now()}`;
    
    // save order
    const orderData = {
      orderId: orderId,
      userId: userId.toString(),
      items: orderItems,
      total: total,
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
      couponId: couponId || null
      
    };

    //log.order("Final order data:", orderData);

    // Get user token from Redis
    const tokenKey = `user_token:${userId}`;
    const token = await redisInstance.get(tokenKey);
    if (!token) {
      await ctx.reply("⚠️ Your session has expired. Please login again.");
      return;
    }

    // Calculate order details
    const subtotal = total;
    
    // Get shipping fee based on shipping method from API
    const shippingFeeInCents = await getShippingFeeByCode(shippingMethod);
    const shippingFee = shippingFeeInCents / 100;
    log.debug("🚚 [Confirm Order - Shipping Debug] Shipping costs lookup for '" + shippingMethod + "':", shippingFeeInCents);
    log.debug("🚚 [Confirm Order - Shipping Debug] Calculated shipping fee (AUD):", shippingFee);
    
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
        // 使用统一的JSON解析方法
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
      
      // 检查是否是因为账户暂停导致的错误
      if (await handleSuspensionError(ctx, error)) {
        return;
      }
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
        // Fix: couponDataToStore is nested inside the stored object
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
    
    // Calculate discounts
    const memberDiscountAmount = (memberDiscount);
    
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

    log.debug("Debug - memberLevel:", memberLevel);
    log.debug("Debug - memberDiscount:", memberDiscount);
    log.debug("Debug - memberDiscountAmount:", memberDiscountAmount);
    log.debug("Debug - couponDiscount:", couponDiscount);
    log.debug("Debug - couponDiscountAmount:", couponDiscountAmount);
    log.debug("Debug - totalDiscount:", totalDiscount);
    
    // Calculate final total
    let finalTotal = subtotal + shippingFee - totalDiscount;
    log.debug("💰 [Confirm Order - Final Debug] Before free shipping check - Final total:", finalTotal);
    log.debug("💰 [Confirm Order - Final Debug] Calculation: subtotal(" + subtotal + ") + shippingFee(" + shippingFee + ") - totalDiscount(" + totalDiscount + ") = " + finalTotal);
    
    // If member has free shipping benefit, subtract shipping fee
    if (memberFreeShipping) {
      finalTotal = finalTotal - shippingFee;
      log.debug("💰 [Confirm Order - Final Debug] After free shipping deduction - Final total:", finalTotal);
    } else {
      log.debug("💰 [Confirm Order - Final Debug] No free shipping benefit applied");
    }
    
    log.debug("💰 [Confirm Order - Final Debug] FINAL TOTAL FOR ORDER:", finalTotal);

    // 保证两位小数显示
    const subtotalStr = subtotal.toFixed(2);
    const finalTotalStr = finalTotal.toFixed(2);

    
    
    // Generate order confirmation message
    let message = "";
    
    
    message += `🚚 <b>Shipping Method:</b> ${shipping}\n\n`;
    
    message += `🛒 <b>Order Items:</b>\n`;
    for (const [sku, qtyStr] of sortedCartEntries) {
      const info = skuMap[sku.trim().toUpperCase()];
      if (!info) continue;
      
      const qty = parseInt(qtyStr);
      const itemTotal = info.price * qty;
      message += `• ${info.name} (${info.model})\n`;
      message += `  Quantity: ${qty} × ${info.price} ${info.currency} = ${itemTotal} ${info.currency}\n\n`;
    }
    
    message += `💰 <b>Order Summary:</b>\n`;
    message += `Subtotal: ${subtotalStr} ${currency}\n`;
    message += `Shipping Fee: ${shippingFee} ${currency}\n`;
    
    if (memberDiscount > 0) {
      message += `👑 Member Discount (${memberLevel}): -${memberDiscountAmount.toFixed(2)} ${currency}\n`;
    }
    
    // Show member free shipping benefit if applicable
    if (memberFreeShipping) {
      message += `🚚 Member Free Shipping (${memberLevel}): -${shippingFee.toFixed(2)} ${currency}\n`;
    }
    
                if (couponDiscountAmount > 0) {
              if (couponType === 2) {
                message += `🎟️ Coupon Discount (${couponCode}): -${couponDiscountAmount.toFixed(2)} ${currency} (${(couponDiscountPercent * 100).toFixed(0)}% off)\n`;
              } else if (couponType === 3) {
                message += `🚚 Free Shipping (${couponCode}): -${couponDiscountAmount.toFixed(2)} ${currency}\n`;
              } else {
                message += `🎟️ Coupon Discount (${couponCode}): -${couponDiscountAmount.toFixed(2)} ${currency}\n`;
              }
            } else if (couponType === 3 && couponCode) {
              // For Free Shipping coupons, show shipping fee amount
              message += `🚚 Free Shipping (${couponCode}): -${shippingFee.toFixed(2)} ${currency}\n`;
            }
    
    message += `\n💳 <b>Total Amount: ${finalTotalStr} ${currency}</b>\n\n`;
    
    
    
    message += `✅ Please select your payment method below:`;
    


    await ctx.reply(message, { parse_mode: "HTML" });

   

    // ✅ directly pop up payment options
    const paymentKeyboard = new InlineKeyboard()
      .text("💰 BTC", "pay_btc").row()
      .text("💵 USDT (TRON)", "pay_usdt").row()
      .text("🛡 XMR", "pay_xmr");

    await ctx.reply("💳 *Choose your Payment Option:*", {
      parse_mode: "Markdown",
      reply_markup: paymentKeyboard,
    });

  } catch (err) {
    log.error("Error in handleConfirmOrder:", err);
    await ctx.reply("⚠️ error in handle confirm order.");
  }
}
