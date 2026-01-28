import { log } from "../../utils/logger.ts";
import { CallbackQueryContext, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { handleCartClick } from "./cart_click_ui.ts";
import { getCachedProductData } from "../cart/utils/get_cache.ts";
import { normalizeRedisArrayToHash } from "../cart/utils/normalize.ts";
import { safeAnswerCallback } from "./utils/safeAnswerCallback.ts";
import { replaceLastMessage } from "../../utils/message_cleaner.ts";

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}

export async function handleRemoveProduct(ctx: CallbackQueryContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      await safeAnswerCallback(ctx);
      return await ctx.reply("❌ User ID not found.");
    }

    const cartKey = `cart:${userId}`;
    const raw = await redisInstance.hgetall(cartKey);
    const cart = normalizeRedisArrayToHash(raw);

    log.cart("Cart data:", cart); // Debug log

    if (!cart || Object.keys(cart).length === 0) {
      await safeAnswerCallback(ctx);
      return await ctx.reply("🛒 Your cart is already empty.");
    }

    // Get the SKU from the callback data
    const sku = ctx.callbackQuery.data?.split(":")[1];
    if (!sku) {
      await safeAnswerCallback(ctx);
      return await ctx.reply("❌ Invalid product selection.");
    }

    log.debug("Removing SKU:", sku); // Debug log

    // Get product info for the message
    const cached = await getCachedProductData(true, userId);
    let productName = "Unknown Product";
    
    // Check if data has the expected structure
    if (cached && Array.isArray(cached)) {
      // Get all products from all categories
      const allProducts = cached.flatMap(category => category.products);
      
      for (const product of allProducts) {
        for (const variant of product.variants) {
          if (variant.sku.trim().toUpperCase() === sku.trim().toUpperCase()) {
            productName = product.name;
            break;
          }
        }
        if (productName !== "Unknown Product") break;
      }
    }

    // Remove the product from cart
    const removedCount = await redisInstance.hdel(cartKey, sku);
    log.debug("Removed count:", removedCount); // Debug log

    if (removedCount === 0) {
      log.debug("Product not found in cart, SKU:", sku); // Debug log
    }

    await safeAnswerCallback(ctx);
    
    // Check if cart is empty after removal
    const remainingCart = await redisInstance.hgetall(cartKey);
    const remainingCartData = normalizeRedisArrayToHash(remainingCart);
    
    if (!remainingCartData || Object.keys(remainingCartData).length === 0) {
      // 购物车为空时，提供返回主菜单的按钮
      const emptyCartKeyboard = new InlineKeyboard()
        .text("🛍️ Continue Shopping", "continue_shopping")
        .text("🏠 Back to Main Menu", "back_to_menu");
      
      const sentMessage = await ctx.reply("✅ Product removed. Your cart is now empty.", {
        reply_markup: emptyCartKeyboard
      });
      
      // 保存消息ID
      if (sentMessage && sentMessage.message_id) {
        await replaceLastMessage(ctx, userId, sentMessage.message_id);
      }
    } else {
      await handleCartClick(ctx);
    }
  } catch (err) {
    log.error("Error removing product:", err);
    log.error("Error details:", JSON.stringify(err, null, 2)); // More detailed error logging
    await ctx.reply("⚠️ Failed to remove product from cart.");
  }
} 