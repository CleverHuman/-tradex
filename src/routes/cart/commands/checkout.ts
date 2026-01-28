import { log } from "../../../utils/logger.ts";
import { Composer } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getCachedProductData } from "../utils/get_cache.ts";
import { normalizeRedisArrayToHash } from "../utils/normalize.ts";

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
}

export const checkoutCommand = new Composer();

checkoutCommand.command("checkout", async (ctx) => {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await ctx.reply("⚠️ User ID not found.");
    }

    const cartKey = `cart:${userId}`;
    const raw = await redisInstance.hgetall(cartKey);
    const cart = normalizeRedisArrayToHash(raw);

    if (!cart || Object.keys(cart).length === 0) {
      return await ctx.reply("🛒 Your cart is empty.");
    }

    const data = await getCachedProductData(true, userId);
    log.debug("Received data:", JSON.stringify(data, null, 2));

    // Check if data has the expected structure
    if (!data || !Array.isArray(data)) {
      throw new Error("Invalid data structure received from API");
    }

    // Get all products from all categories
    const allProducts = data.flatMap(category => category.products);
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

    let message = "🛒 *Checkout Summary:*\n\n";
    let total = 0;
    let currency = "USD"; // default currency

    for (const [sku, qtyStr] of Object.entries(cart)) {
      const info = skuMap[sku.trim().toUpperCase()];
      if (!info) continue;

      const qty = parseInt(qtyStr);
      const itemTotal = info.price * qty;
      total += itemTotal;
      currency = info.currency;

      message += `• ${info.name} (${info.model})\n`;
      message += `  Quantity: ${qty}\n`;
      message += `  Price: ${info.currency} ${(info.price / 100).toFixed(2)}\n`;
      message += `  Subtotal: ${info.currency} ${(itemTotal / 100).toFixed(2)}\n\n`;
    }

    message += `\n💰 *Total: ${currency} ${(total / 100).toFixed(2)}*`;

    await ctx.reply(message, { parse_mode: "Markdown" });
  } catch (err) {
    log.error("Error in /checkout:", err);
    await ctx.reply("⚠️ Failed to process checkout.");
  }
});
