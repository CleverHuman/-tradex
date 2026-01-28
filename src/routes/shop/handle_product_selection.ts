import { log } from "../../utils/logger.ts";
import { CallbackQueryContext, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getCachedProductData, getCachedProductDetails } from "../cart/utils/get_cache.ts";
import { safeAnswerCallback } from "./utils/safeAnswerCallback.ts";
import { ProductDetails } from "./types/product_details.ts";
import { sendImageWithFallback } from "./utils/image_handler.ts";
import { formatModelForDisplay } from "../../utils/format_helper.ts";
import { deleteCallbackMessage, replaceLastMessage } from "../../utils/message_cleaner.ts";



export async function handleProductSelection(ctx: CallbackQueryContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await ctx.reply("⚠️ Failed to identify user");
    }
    
    // 删除产品列表消息（按钮所在的消息）
    await deleteCallbackMessage(ctx);
    await safeAnswerCallback(ctx);
    
    const productId = ctx.callbackQuery.data?.replace("product_", "");
    if (!productId) {
      log.warn("⚠️ No productId in callback data.");
      return await ctx.reply("⚠️ Invalid product selection, please try again.");
    }

    const data = await getCachedProductData(true, userId);

    // Check if data has the expected structure
    if (!data || !Array.isArray(data)) {
      throw new Error("Invalid data structure received from API");
    }

    // Get all products from all categories
    const allProducts = data.flatMap(category => category.products);
    const targetProduct = allProducts.find(p => p.id === productId);
    if (!targetProduct) {
      log.warn(`⚠️ Product not found: ${productId}`);
      await safeAnswerCallback(ctx);
      return await ctx.reply("⚠️ Good not found, please try again.");
    }

    // Get product details (description and image) from the new API
    let productDetails: ProductDetails | null = null;
    try {
      const productDetailsMap = await getCachedProductDetails(true, userId);
      // Use targetProduct.id instead of targetProduct.productId since the structure uses 'id'
      productDetails = productDetailsMap[targetProduct.id] || null;
    } catch (error) {
      log.warn("Failed to fetch product details:", error);
      // Continue without product details if API fails
    }

    const keyboard = new InlineKeyboard();
    const variants = targetProduct.variants || [];

    if (variants.length === 0) {
      log.warn(`⚠️ No variants for product: ${productId}`);
      await safeAnswerCallback(ctx);
      return await ctx.reply("⚠️ No models available for this product.");
    }

    // Sort variants by model value (numeric sorting) - supports decimal values
    const sortedVariants = variants.sort((a: any, b: any) => {
      const aModel = a.formattedModel || a.model;
      const bModel = b.formattedModel || b.model;
      
      // Extract numeric value from model, supporting decimals (e.g., "0.25g" -> 0.25, "100g" -> 100)
      const aValue = parseFloat(String(aModel).replace(/[^\d.]/g, '')) || 0;
      const bValue = parseFloat(String(bModel).replace(/[^\d.]/g, '')) || 0;
      
      return aValue - bValue;
    });

    for (let i = 0; i < sortedVariants.length; i += 2) {
      const row = sortedVariants.slice(i, i + 2);
      row.forEach((variant: any) => {
        // Apply smart formatting to button labels
        const modelDisplay = formatModelForDisplay(variant.formattedModel || variant.model);
        keyboard.text(modelDisplay, `variant_${variant.sku}`);
      });
      keyboard.row();
    }

    // Prepare the message content
    let messageText = `📦 *${targetProduct.name}*\n\n`;
    
    if (productDetails && productDetails.description) {
      messageText += productDetails.description;
    } else {
      messageText += "Lorem Ipsum is simply dummy text of the printing and typesetting industry. Lorem Ipsum has been the industry's standard dummy text ever since the 1500s, when an unknown printer took a galley of type and scrambled it to make a type specimen book. It has survived not only five centuries, but also the leap into electronic typesetting, remaining essentially unchanged. It was popularised in the 1960s with the release of Letraset sheets containing.";
    }

    // 添加价格列表
    if (sortedVariants.length > 0) {
      messageText += `\n\n💰 *Price List:*\n`;
      
      // 收集所有变体的价格信息
      const priceList: Array<{ model: string; price: number; currency: string; inventory: number | null }> = [];
      
      for (const variant of sortedVariants) {
        const modelDisplay = formatModelForDisplay(variant.formattedModel || variant.model);
        const price = variant.price || 0;
        const currency = variant.currency || "AUD";
        const inventory = variant.inventory !== undefined ? variant.inventory : null;
        
        priceList.push({
          model: modelDisplay,
          price: price,
          currency: currency,
          inventory: inventory
        });
      }
      
      // 按价格从低到高排序显示
      priceList.sort((a, b) => a.price - b.price);
      
      // 显示价格列表
      for (const item of priceList) {
        const stockStatus = item.inventory !== null && item.inventory <= 0 ? " ❌" : " ✅";
        messageText += `${item.model}: ${item.currency} ${item.price.toFixed(2)}${stockStatus}\n`;
      }
    }

    // If we have an image URL, try to send the image with caption
    let sentMessage: any = null;
    if (productDetails && productDetails.imageUrl) {
      log.debug("📸 Processing product image:", productDetails.imageUrl);
      
      // 使用新的图片处理工具
      const imageSent = await sendImageWithFallback(ctx, productDetails.imageUrl, messageText, {
        reply_markup: keyboard,
      }, userId);
      
      // 如果图片发送失败，使用文本消息
      if (!imageSent) {
        log.warn("📝 All image sending attempts failed, using text message");
        sentMessage = await ctx.reply(messageText, {
          parse_mode: "Markdown",
          reply_markup: keyboard,
        });
      }
    } else {
      // Send text message without image
      log.debug("📝 No image URL, sending text-only message");
      sentMessage = await ctx.reply(messageText, {
        parse_mode: "Markdown",
        reply_markup: keyboard,
      });
    }
    
    // 保存产品详情消息ID供下次导航时删除
    if (sentMessage && sentMessage.message_id) {
      await replaceLastMessage(ctx, userId, sentMessage.message_id);
    }
  } catch (err) {
    log.error("❌ Error in handleProductSelection:", {
      error: err,
      errorMessage: err?.message,
      errorStack: err?.stack,
      productId: productId,
      userId: userId,
      errorType: typeof err
    });
    try {
      await safeAnswerCallback(ctx);
      await ctx.reply("⚠️ Model load failed, please try again later.");
    } catch (innerErr) {
      log.error("❌ Error sending fallback error message:", innerErr);
    }
  }
}
