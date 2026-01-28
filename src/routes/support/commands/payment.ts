import { log } from "../../../utils/logger.ts";
import { Context, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { setOrderState, getOrderState, clearOrderState, validateOrderDetails, calculateOrderTotal, generateOrderId } from "../context/order_context.ts";
import { getRedis } from "../context/redis_context.ts";
import { getShippingFeeByCode } from "../../shop/utils/shipping_api.ts";

export async function handlePayment(ctx: Context) {
  const topicId = ctx.message?.message_thread_id;
  if (!topicId) {
    await ctx.reply("⚠️ This command can only be used in a topic.");
    return;
  }

  const keyboard = new InlineKeyboard()
    .text("BTC", "payment_btc").row()
    .text("USDT", "payment_usdt").row()
    .text("XMR", "payment_xmr");

  await ctx.reply("Please select payment method:", {
    reply_markup: keyboard,
    message_thread_id: topicId
  });
  log.support(`[SupportLog] Payment method selection initiated by ${ctx.from?.username}`);
}

export async function handlePaymentSelection(ctx: Context) {
  const data = ctx.callbackQuery?.data;
  if (!data) return;

  const topicId = ctx.callbackQuery.message?.message_thread_id;
  if (!topicId) {
    await ctx.answerCallbackQuery({ text: "⚠️ This action can only be used in a topic." });
    return;
  }

  const paymentMethod = data.replace("payment_", "").toUpperCase();
  
  // Delete the previous message with payment options
  if (ctx.callbackQuery?.message) {
    await ctx.api.deleteMessage(
      ctx.callbackQuery.message.chat.id,
      ctx.callbackQuery.message.message_id
    );
  }

  const keyboard = new InlineKeyboard()
    .text("Change Coin Type", "payment_change");

  await ctx.reply(
    `${paymentMethod} is chosen as the payment method.\nPlease enter order details in following orders. SKU, Amt, Qty, Shipping Code, Address. All divided with comma.\n\ne.g. BN, 50, 1, EBT, Mike Thomas, 19 Mulgrave Road, Perth, WA, 6000`,
    {
      reply_markup: keyboard,
      message_thread_id: topicId
    }
  );

  // Set order state
  if (ctx.from?.id) {
    setOrderState(ctx.from.id, {
      userId: ctx.from.id,
      topicId,
      paymentMethod,
      timestamp: Date.now()
    });
  }

  await ctx.answerCallbackQuery();
}

export async function handlePaymentChange(ctx: Context) {
  const topicId = ctx.callbackQuery.message?.message_thread_id;
  if (!topicId) {
    await ctx.answerCallbackQuery({ text: "⚠️ This action can only be used in a topic." });
    return;
  }

  const keyboard = new InlineKeyboard()
    .text("BTC", "payment_btc").row()
    .text("USDT", "payment_usdt").row()
    .text("XMR", "payment_xmr");

  // Delete the previous message
  if (ctx.callbackQuery?.message) {
    await ctx.api.deleteMessage(
      ctx.callbackQuery.message.chat.id,
      ctx.callbackQuery.message.message_id
    );
  }

  await ctx.reply("Please select payment method:", {
    reply_markup: keyboard,
    message_thread_id: topicId
  });

  await ctx.answerCallbackQuery();
}

export async function handleOrderInput(ctx: Context) {
  const userId = ctx.from?.id;
  const topicId = ctx.message?.message_thread_id;
  const text = ctx.message?.text;

  log.debug("🛒 HandleOrderInput Debug Info:", {
    userId,
    topicId,
    hasText: !!text,
    textLength: text?.length,
    textPreview: text?.substring(0, 50),
    chatType: ctx.chat?.type,
    chatId: ctx.chat?.id,
    hasFrom: !!ctx.from,
    hasMessage: !!ctx.message
  });

  if (!userId) {
    log.warn("❌ HandleOrderInput: No userId found");
    return;
  }

  let orderState;
  try {
    orderState = await getOrderState(userId);
    log.debug("📋 Order state for user:", { userId, orderState });
  } catch (error) {
    log.error("❌ Failed to get order state:", { userId, error });
    return;
  }

  if (!orderState) {
    log.debug("ℹ️ No order state found - skipping order input handling:", { userId });
    return;
  }

  if (!topicId) {
    log.warn("❌ HandleOrderInput: No topicId found, but user has order state");
    return;
  }

  if (!text) {
    log.debug("ℹ️ HandleOrderInput: No text message, skipping");
    return;
  }

  log.debug("✅ HandleOrderInput: Processing order input:", { userId, topicId });

  // Check for cancel commands first
  if (text.toLowerCase() === "/cancel_order" || text.toLowerCase() === "/cancel" || text.toLowerCase() === "cancel") {
    log.debug("🚫 HandleOrderInput: Cancel command detected");
    await clearOrderState(userId);
    await ctx.reply("✅ Order input cancelled. You can now continue with normal conversation.", {
      message_thread_id: topicId,
      reply_to_message_id: ctx.message?.message_id
    });
    return;
  }

  // Parse order details
  const parts = text.split(",").map(part => part.trim());
  if (parts.length < 5) {
    await ctx.reply("⚠️ Invalid format. Please provide all required information.\n\n" +
      "📝 Expected format: SKU, Amount, Quantity, Shipping Code, Address\n" +
      "🔹 Example: GAM, 10, 2, EP, Mike Thomas, 19 Mulgrave Road, Perth, WA, 6000\n\n" +
      "💡 To cancel order input, type: /cancel_order", {
      message_thread_id: topicId,
      reply_to_message_id: ctx.message?.message_id
    });
    return;
  }

  const [sku, amount, quantity, shippingCode, ...addressParts] = parts;
  const quantityNum = parseInt(quantity);
  const amountNum = parseFloat(amount);

  // Validate order details
  const validation = await validateOrderDetails(sku, amountNum, quantityNum, shippingCode, addressParts);
  if (!validation.valid) {
    await ctx.reply(`⚠️ ${validation.message}\n\n` +
      "📝 Expected format: SKU, Amount, Quantity, Shipping Code, Address\n" +
      "🔹 Example: GAM, 10, 2, EP, Mike Thomas, 19 Mulgrave Road, Perth, WA, 6000\n\n" +
      "💡 To cancel order input, type: /cancel_order", {
      message_thread_id: topicId,
      reply_to_message_id: ctx.message?.message_id
    });
    return;
  }

  try {
    // Calculate total with discounts
    const { total, currency } = await calculateOrderTotal(sku, quantityNum, shippingCode, userId);
    
    // Generate order ID
    const orderId = await generateOrderId();
    
    // 🆕 构建真实订单数据 (参考 handleBTCPayment)
    let actualSku = sku.trim().toUpperCase(); // 默认使用输入的SKU
    const orderItems = [{
      sku: actualSku, // 这里会被下面的逻辑更新为实际SKU
      quantity: quantityNum,
      price: 0, // Will be filled from product cache
      currency: currency
    }];

    // 从产品缓存获取产品价格，同时获取实际的SKU
    const redis = getRedis();
    const productData = await redis.get("product_cache");
    if (productData) {
      const data = JSON.parse(productData);
      const categories = Array.isArray(data) ? data : (data.categories || []);
      
      let found = false;
      for (const category of categories) {
        for (const product of category.products) {
          for (const variant of product.variants) {
            // Try exact match first
            if (variant.sku.trim().toUpperCase() === sku.trim().toUpperCase()) {
              orderItems[0].sku = variant.sku; // 使用实际SKU
              orderItems[0].price = variant.price;
              actualSku = variant.sku;
              found = true;
              log.debug("🎯 Using exact SKU for backend:", variant.sku);
              break;
            }
            // Try constructed SKU
            const constructedSku = `SKU-${sku.trim().toUpperCase()}-${amountNum}`;
            if (variant.sku.trim().toUpperCase() === constructedSku) {
              orderItems[0].sku = variant.sku; // 使用实际SKU
              orderItems[0].price = variant.price;
              actualSku = variant.sku;
              found = true;
              log.debug("🎯 Using constructed SKU for backend:", variant.sku);
              break;
            }
          }
          if (found) break;
        }
        if (found) break;
      }
      
      if (!found) {
        log.error("❌ SKU not found in product cache for backend order:", sku);
        await ctx.reply("⚠️ Product not found. Please check the SKU and try again.", {
          message_thread_id: topicId,
          reply_to_message_id: ctx.message?.message_id
        });
        return;
      }
    }

    // 解析地址信息
    const shippingAddress = {
      name: addressParts[0] || "",
      address1: addressParts.slice(1, -3).join(", ") || "", 
      address2: "",
      city: addressParts[addressParts.length - 3] || "",
      state: addressParts[addressParts.length - 2] || "",
      postalCode: addressParts[addressParts.length - 1] || "",
      country: "Australia"
    };

    // 构建完整订单数据
    const orderData = {
      orderId: orderId,
      userId: userId.toString(),
      items: orderItems,
      total: total / 100, // Convert cents to dollars
      currency: currency,
      shippingAddress: shippingAddress,
      status: "0",
      createdAt: new Date().toISOString(),
      shippingMethod: shippingCode,
      couponId: null,
      payType: orderState.paymentMethod,
      sourceType: "2" // 2 = Customer Support
    };

    log.debug("🏪 Creating real order via backend API:", orderData);

    // 🆕 调用后台API创建真实订单
    const { sendOrderToBackend } = await import("../../../utils/order.ts");
    const { getValidToken } = await import("../../../utils/token_manager.ts");
    
    const token = await getValidToken(userId);
    if (!token) {
      await ctx.reply("⚠️ Failed to get valid token. Please try again.", {
        message_thread_id: topicId,
        reply_to_message_id: ctx.message?.message_id
      });
      return;
    }

    const result = await sendOrderToBackend(orderData, token);
    if (!result.success) {
      log.error("❌ Failed to create real order:", result.error);
      await ctx.reply(`⚠️ Failed to create order: ${result.error}\n\n💡 To cancel order input, type: /cancel_order`, {
        message_thread_id: topicId,
        reply_to_message_id: ctx.message?.message_id
      });
      return;
    }

    log.debug("✅ Real order created successfully:", result.data);

    // Extract real order data from backend response
    const { orderId: realOrderId, rate, amount, paymentInfo } = result.data.data;
    
    log.debug("📦 [handleOrderInput] Payment data extracted:", {
      realOrderId,
      rate,
      amount,
      paymentInfo
    });
    
    // 🆕 构建与TG Bot一致的详细消息格式（不显示QR码图片）
    
    // 1. 构建支付信息消息（原QR码信息改为文本显示）
    log.debug("🔨 [handleOrderInput] Starting payment message construction...");
    
    const payTypeName = orderState.paymentMethod === "BTC" ? "BTC" : 
                       orderState.paymentMethod === "USDT" ? "USDT (TRON)" : 
                       orderState.paymentMethod === "XMR" ? "XMR" : orderState.paymentMethod;
    
    log.debug("🔨 [handleOrderInput] Payment type determined:", payTypeName);
    
    // 🆕 提取和清理支付信息
    let cleanPaymentInfo = paymentInfo || 'Processing...';
    let cleanAmount = amount || 'Processing...';
    
    log.debug("🔨 [handleOrderInput] Raw payment info:", {
      paymentInfoLength: paymentInfo?.length,
      paymentInfoType: typeof paymentInfo,
      paymentInfoPreview: paymentInfo?.substring(0, 100),
      amount,
      amountType: typeof amount
    });
    
    // 如果paymentInfo包含完整信息，尝试提取BTC地址
    if (paymentInfo && paymentInfo.includes('address')) {
      try {
        const addressMatch = paymentInfo.match(/address[：:]\s*([a-zA-Z0-9]+)/);
        const amountMatch = paymentInfo.match(/amount[：:]\s*([0-9.]+)\s*BTC/);
        
        if (addressMatch && addressMatch[1]) {
          cleanPaymentInfo = addressMatch[1];
          log.debug("✅ [handleOrderInput] Extracted BTC address:", cleanPaymentInfo);
        }
        
        if (amountMatch && amountMatch[1]) {
          cleanAmount = `${amountMatch[1]} BTC`;
          log.debug("✅ [handleOrderInput] Extracted BTC amount:", cleanAmount);
        }
      } catch (extractError) {
        log.debug("⚠️ [handleOrderInput] Could not extract payment details:", extractError);
      }
    }
    
    const paymentInfoMessage = `💳 **Payment Information**\n\n` +
      `Payment Method: ${payTypeName}\n` +
      `Address: \`${cleanPaymentInfo}\`\n` +
      `Amount: ${cleanAmount}\n\n` +
      `⏰ **Expires in 15 minutes**`;
    
    log.debug("🔨 [handleOrderInput] Payment message constructed:", {
      messageLength: paymentInfoMessage.length,
      messagePreview: paymentInfoMessage.substring(0, 200) + "...",
      hasBackticks: paymentInfoMessage.includes('`'),
      hasMarkdown: paymentInfoMessage.includes('**')
    });

    try {
      log.debug("📤 [handleOrderInput] Sending payment info message...");
      await ctx.reply(paymentInfoMessage, {
        parse_mode: "Markdown",
        message_thread_id: topicId
      });
      log.debug("✅ [handleOrderInput] Payment info message sent successfully");
    } catch (paymentMessageError) {
      log.error("❌ [handleOrderInput] Failed to send payment info message:", {
        error: paymentMessageError,
        errorMessage: paymentMessageError?.message,
        errorStack: paymentMessageError?.stack,
        messageLength: paymentInfoMessage.length,
        topicId,
        userId
      });
      throw paymentMessageError;
    }

    // 2. 发送详细订单信息（与TG Bot一致的格式）
    log.debug("🔨 [handleOrderInput] Starting order details message construction...");
    
    let orderDetailsMessage = `📋 **Order Details**\n\n`;
    orderDetailsMessage += `🆔 **Order Number:** ${realOrderId || orderId}\n\n`;
    
    log.debug("🔨 [handleOrderInput] Order header added, addressing info:", {
      hasAddressParts: !!addressParts,
      addressPartsLength: addressParts?.length,
      addressPartsContent: addressParts,
      shippingCode
    });
    
    // 构建地址显示
    try {
      const fullAddress = `${addressParts[0] || ""}, ${addressParts.slice(1, -3).join(", ") || ""}, ${addressParts[addressParts.length - 3] || ""}, ${addressParts[addressParts.length - 2] || ""} ${addressParts[addressParts.length - 1] || ""}`;
      const cleanAddress = fullAddress.replace(/,\s*,/g, ',').replace(/^\s*,\s*|\s*,\s*$/g, '');
      
      log.debug("🔨 [handleOrderInput] Address constructed:", {
        fullAddress,
        cleanAddress,
        shippingCode
      });
      
      orderDetailsMessage += `🚚 **Shipping Information:** ${shippingCode} - ${cleanAddress}\n\n`;
    } catch (addressError) {
      log.error("❌ [handleOrderInput] Address construction failed:", {
        error: addressError,
        addressParts,
        shippingCode
      });
      orderDetailsMessage += `🚚 **Shipping Information:** ${shippingCode} - Address processing error\n\n`;
    }
    
    orderDetailsMessage += `🛒 **Product Details:**\n`;
    
    // 获取产品信息来显示产品名称
    log.debug("🔨 [handleOrderInput] Processing product information:", {
      actualSku,
      hasProductData: !!productData,
      productDataLength: productData?.length,
      quantityNum,
      amountNum,
      hasOrderItems: !!orderItems,
      orderItemsLength: orderItems?.length
    });
    
    let productName = `Product SKU: ${actualSku}`;
    
    try {
      if (productData) {
        const data = JSON.parse(productData);
        const categories = Array.isArray(data) ? data : (data.categories || []);
        
        log.debug("🔨 [handleOrderInput] Product data parsed:", {
          categoriesCount: categories.length,
          dataStructure: typeof data
        });
        
        let productFound = false;
        for (const category of categories) {
          for (const product of category.products) {
            for (const variant of product.variants) {
              if (variant.sku.trim().toUpperCase() === actualSku.trim().toUpperCase()) {
                productName = product.name;
                const modelDisplay = variant.formattedModel || variant.model || amountNum.toString();
                orderDetailsMessage += `• ${productName} (${modelDisplay})\n`;
                orderDetailsMessage += `  Quantity: ${quantityNum} × ${orderItems[0].price.toFixed(2)} ${currency} = ${(orderItems[0].price * quantityNum).toFixed(2)} ${currency}\n\n`;
                productFound = true;
                log.debug("✅ [handleOrderInput] Product details added successfully");
                break;
              }
            }
            if (productFound) break;
          }
          if (productFound) break;
        }
        
        if (!productFound) {
          log.debug("⚠️ [handleOrderInput] Product not found in cache, using fallback");
          orderDetailsMessage += `• ${productName} (${amountNum})\n`;
          orderDetailsMessage += `  Quantity: ${quantityNum} × ${orderItems[0].price.toFixed(2)} ${currency} = ${(orderItems[0].price * quantityNum).toFixed(2)} ${currency}\n\n`;
        }
      } else {
        log.debug("⚠️ [handleOrderInput] No product data available, using fallback");
        orderDetailsMessage += `• ${productName} (${amountNum})\n`;
        orderDetailsMessage += `  Quantity: ${quantityNum} × ${orderItems[0].price.toFixed(2)} ${currency} = ${(orderItems[0].price * quantityNum).toFixed(2)} ${currency}\n\n`;
      }
    } catch (productError) {
      log.error("❌ [handleOrderInput] Product processing failed:", {
        error: productError,
        actualSku,
        productDataPreview: productData?.substring(0, 200)
      });
      orderDetailsMessage += `• ${productName} (Processing Error)\n`;
      orderDetailsMessage += `  Quantity: ${quantityNum}\n\n`;
    }
    
    orderDetailsMessage += `💰 **Order Summary:**\n`;
    
    // 显示原始产品价格（不打折）
    const originalSubtotal = orderItems[0].price * quantityNum;
    
    // 获取真实配送费用从API
    const shippingFeeInCents = await getShippingFeeByCode(shippingCode.toUpperCase());
    const actualShippingFee = shippingFeeInCents / 100;
    
    orderDetailsMessage += `Product ${currency}: ${originalSubtotal.toFixed(2)} ${currency}\n`;
    orderDetailsMessage += `Shipping ${currency}: ${actualShippingFee.toFixed(2)} ${currency}\n`;
    
    const finalTotal = originalSubtotal + actualShippingFee;
    orderDetailsMessage += `\n💳 **Total ${currency}: ${finalTotal.toFixed(2)} ${currency}**\n\n`;
    
    orderDetailsMessage += `\n${paymentInfo || 'Payment information processing...'}\n\n`;

    log.debug("🔨 [handleOrderInput] Final order details message constructed:", {
      messageLength: orderDetailsMessage.length,
      messageLines: orderDetailsMessage.split('\n').length,
      hasMarkdown: orderDetailsMessage.includes('**'),
      hasBackticks: orderDetailsMessage.includes('`'),
      messagePreview: orderDetailsMessage.substring(0, 300) + "..."
    });

    // 发送给客服的消息（包含完整订单详情）
    try {
      log.debug("📤 [handleOrderInput] Sending final order details message...");
      await ctx.reply(orderDetailsMessage, {
        parse_mode: "Markdown",
        message_thread_id: topicId,
        reply_markup: {
          inline_keyboard: [
            [{ text: "✅ Payment Done", callback_data: `cs_payment_done_${realOrderId || orderId}` }]
          ]
        }
      });
      log.debug("✅ [handleOrderInput] Order details message sent successfully");
    } catch (orderMessageError) {
      log.error("❌ [handleOrderInput] Failed to send order details message:", {
        error: orderMessageError,
        errorMessage: orderMessageError?.message,
        errorStack: orderMessageError?.stack,
        messageLength: orderDetailsMessage.length,
        topicId,
        userId,
        orderId: realOrderId || orderId
      });
      throw orderMessageError;
    }

    // Send order information to customer (简化版本)
    const customerMessage = `🎉 Your order has been created!\n\n` +
      `Order ID: ${realOrderId || orderId}\n` +
      `Total: ${finalTotal.toFixed(2)} ${currency}\n` +
      `Payment Method: ${payTypeName}\n\n` +
      `Please scan the QR code below to complete payment:`;

    // Get customer ID from topic mapping
    const allKeys = await redis.keys("support:topic:*");
    let customerId: number | undefined = undefined;

    for (const key of allKeys) {
      const tid = await redis.get(key);
      if (Number(tid) === topicId) {
        customerId = Number(key.split(":")[2]);
        break;
      }
    }

    if (customerId) {
      await ctx.api.sendMessage(customerId, customerMessage);
      
      // 🆕 发送支付信息给客户（文本形式，不发送QR码图片）
      const customerPaymentInfo = `💳 **Payment Information**\n\n` +
        `Order ID: ${realOrderId || orderId}\n` +
        `Amount: ${finalTotal.toFixed(2)} ${currency}\n` +
        `Payment Method: ${payTypeName}\n\n` +
        `Address: \`${cleanPaymentInfo}\`\n` +
        `Amount: ${cleanAmount}\n\n` +
        `⏰ **Expires in 15 minutes**`;
      
      await ctx.api.sendMessage(customerId, customerPaymentInfo, {
        parse_mode: "Markdown"
      });
      
      // 发送详细订单信息给客户
      await ctx.api.sendMessage(customerId, orderDetailsMessage, {
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [{ text: "✅ Payment Done", callback_data: `payment_done_${realOrderId || orderId}` }]
          ]
        }
      });
    }

    // Clear order state
    await clearOrderState(userId);

  } catch (error) {
    log.error("❌ [handleOrderInput] Error processing order:", {
      error,
      errorMessage: error?.message,
      errorStack: error?.stack,
      errorName: error?.name,
      errorToString: error?.toString(),
      userId,
      topicId,
      orderState: orderState ? { 
        paymentMethod: orderState.paymentMethod,
        hasOrderItems: !!orderState.orderItems,
        stage: orderState.stage
      } : 'null'
    });
    
    try {
      await ctx.reply("⚠️ An error occurred while processing your order. Please try again.\n\n" +
        "💡 To cancel order input, type: /cancel_order", {
        message_thread_id: topicId,
        reply_to_message_id: ctx.message?.message_id
      });
    } catch (replyError) {
      log.error("❌ [handleOrderInput] Failed to send error message:", replyError);
    }
  }
}
