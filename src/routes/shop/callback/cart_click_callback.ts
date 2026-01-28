import { log } from "../../../utils/logger.ts";
// routes/shop/callbacks/cart_click_callback.ts
import { InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getCachedProductData } from "../../cart/utils/get_cache.ts";
import { normalizeRedisArrayToHash } from "../../cart/utils/normalize.ts";
import { safeAnswerCallback } from "../utils/safeAnswerCallback.ts";
//import { getRedis } from "../../cart/context/redis_context.ts";


let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}

export async function registerCartClick(bot: any) {
  bot.callbackQuery("view_cart", async (ctx) => {
    try {
      const redis = redisInstance;
      const userId = ctx.from?.id;
      const cartKey = `cart:${userId}`;
      const raw = await redis.hgetall(cartKey);
      const cart = normalizeRedisArrayToHash(raw);

      if (!cart || Object.keys(cart).length === 0) {
        return await ctx.reply("🛒 Your cart is currently empty.");
      }

      const cached = await getCachedProductData(true, userId);
      const skuMap = {};
      for (const category of cached.categories) {
        for (const product of category.products) {
          for (const variant of product.variants) {
            skuMap[variant.sku.trim().toUpperCase()] = {
              name: product.name,
              model: variant.formattedModel || variant.model, // Use formattedModel if available
              price: variant.price,
              currency: variant.currency,
            };
          }
        }
      }

      let message = "🛒 *Your Cart:*\n\n";
      
      // Sort cart items by model value (numeric sorting) - supports decimal values
      const sortedCartEntries = Object.entries(cart).sort(([skuA], [skuB]) => {
        const infoA = skuMap[skuA.trim().toUpperCase()];
        const infoB = skuMap[skuB.trim().toUpperCase()];
        
        if (!infoA || !infoB) return 0;
        
        // Extract numeric value from model, supporting decimals (e.g., "0.25g" -> 0.25, "100g" -> 100)
        const aValue = parseFloat(String(infoA.model).replace(/[^\d.]/g, '')) || 0;
        const bValue = parseFloat(String(infoB.model).replace(/[^\d.]/g, '')) || 0;

        return aValue - bValue;
      });
      
      for (const [sku, qtyStr] of sortedCartEntries) {
        const info = skuMap[sku.trim().toUpperCase()];
        const qty = parseInt(qtyStr);
        if (!info) {
          message += `🔹 ❓ Unknown Product\n  Quantity: ${qty}\n`;
        } else {
          const total = (info.price * qty).toFixed(2);
          message += `🔹 ${info.name} (${info.model}) - ${info.currency} ${info.price.toFixed(2)}\n  Quantity: ${qty} = ${info.currency} ${total}\n\n`;
        }
      }

      await ctx.reply(message, {
        parse_mode: "Markdown",
      });

      await safeAnswerCallback(ctx);
    } catch (err) {
      log.error("Error showing cart:", err);
      await ctx.reply("⚠️ Failed to load cart.");
    }
  });
}
