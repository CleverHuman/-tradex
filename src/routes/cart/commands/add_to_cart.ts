import { log } from "../../../utils/logger.ts";
import { getCachedProductData } from "../utils/get_cache.ts";
import { Composer } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}

export const addToCartCommand = new Composer();

addToCartCommand.command("add", async (ctx) => {
  try {
    const args = ctx.message?.text?.split(" ").slice(1);
    if (!args || args.length !== 2) {
      return await ctx.reply("⚠️ Please use format: /add <SKU> <quantity>");
    }

    const [sku, qtyStr] = args;
    const quantity = parseInt(qtyStr);

    if (isNaN(quantity) || quantity <= 0) {
      return await ctx.reply("⚠️ Please enter a valid quantity.");
    }

    const userId = ctx.from?.id;
    if (!userId) {
      return await ctx.reply("⚠️ User ID not found.");
    }
    
    const data = await getCachedProductData(true, userId);
    log.debug("Received data:", JSON.stringify(data, null, 2));

    // Check if data has the expected structure
    if (!data || !Array.isArray(data)) {
      throw new Error("Invalid data structure received from API");
    }

    // Get all products from all categories
    const allProducts = data.flatMap(category => category.products);
    let found = false;
    let stock = 0;

    // Search for the SKU in all products
    for (const product of allProducts) {
      const variant = product.variants.find(v => v.sku.trim().toUpperCase() === sku.trim().toUpperCase());
      if (variant) {
        found = true;
        stock = variant.inventory ?? variant.stock ?? 0;
        break;
      }
    }

    if (!found) {
      return await ctx.reply("❌ Product not found.");
    }

    if (quantity > stock) {
      return await ctx.reply(`⚠️ Only ${stock} items available in stock.`);
    }

    const cartKey = `cart:${userId}`;
    await redisInstance.hincrby(cartKey, sku, quantity);

    await ctx.reply(`✅ Added ${quantity} x ${sku} to your cart!`);
  } catch (err) {
    log.error("Error in /add:", err);
    await ctx.reply("⚠️ Failed to add item to cart.");
  }
});