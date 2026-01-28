import { log } from "../../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getRedis } from "../context/redis_context.ts";
import { clearProductCache, getCacheStatus } from "../../cart/utils/get_cache.ts";

export async function handleDebugCache(ctx: Context) {
  const topicId = ctx.message?.message_thread_id;
  if (!topicId) {
    await ctx.reply("⚠️ This command can only be used in a topic.");
    return;
  }

  const redis = getRedis();
  const text = ctx.message?.text || "";
  const parts = text.split(" ");
  const subCommand = parts[1]?.toLowerCase();

  try {
    switch (subCommand) {
      case "product":
        const productData = await redis.get("product_cache");
        if (!productData) {
          await ctx.reply("❌ No product cache found", { message_thread_id: topicId });
          return;
        }
        const products = JSON.parse(productData);
        
        // Debug: Log the structure of the first variant to see available fields
        if (products.categories?.[0]?.products?.[0]?.variants?.[0]) {
          log.debug("Variant structure:", JSON.stringify(products.categories[0].products[0].variants[0], null, 2));
        }

        let message = "📦 Product Cache:\n\n";
        for (const category of products.categories) {
          message += `Category: ${category.name}\n`;
          for (const product of category.products) {
            message += `  - ${product.name}\n`;
            for (const variant of product.variants) {
              // Try different possible stock field names
              const stock = variant.stock || variant.quantity || variant.inventory || variant.available || 0;
              message += `    * ${variant.sku}: $${(variant.price / 100).toFixed(2)} (Stock: ${stock})\n`;
            }
          }
          message += "\n";
        }
        await ctx.reply(message, { message_thread_id: topicId });
        break;

      case "user":
        const userId = parts[2];
        if (!userId) {
          await ctx.reply("⚠️ Please provide a user ID", { message_thread_id: topicId });
          return;
        }
        const userData = await redis.get(`user:${userId}:level`);
        const userMessage = `👤 User ${userId} Data:\nLevel: ${userData || "regular"}`;
        await ctx.reply(userMessage, { message_thread_id: topicId });
        break;

      case "order":
        const orderId = parts[2];
        if (!orderId) {
          await ctx.reply("⚠️ Please provide an order ID", { message_thread_id: topicId });
          return;
        }
        const orderData = await redis.get(`order:${orderId}`);
        const orderMessage = orderData 
          ? `📝 Order ${orderId}:\n${orderData}`
          : `❌ Order ${orderId} not found`;
        await ctx.reply(orderMessage, { message_thread_id: topicId });
        break;

      case "list":
        const keys = await redis.keys("*");
        const listMessage = "🔑 Available Cache Keys:\n\n" + keys.join("\n");
        await ctx.reply(listMessage, { message_thread_id: topicId });
        break;

      case "clear":
        await clearProductCache();
        await ctx.reply("✅ Product cache cleared successfully", { message_thread_id: topicId });
        break;

      case "status":
        const status = await getCacheStatus();
        if (status.available) {
          const statusMessage = `📊 Cache Status:
          
Product Cache: ${status.productCache}
Product Details Cache: ${status.productDetailsCache}
Product Cache Size: ${status.productCacheSize} bytes
Product Details Cache Size: ${status.productDetailsCacheSize} bytes`;
          await ctx.reply(statusMessage, { message_thread_id: topicId });
        } else {
          await ctx.reply(`❌ Cache Status Error: ${status.message}`, { message_thread_id: topicId });
        }
        break;

      default:
        const helpMessage = `🔍 Debug Cache Commands:
        
/debug_cache product - Show product cache
/debug_cache user <userId> - Show user data
/debug_cache order <orderId> - Show order data
/debug_cache list - List all cache keys
/debug_cache clear - Clear product cache
/debug_cache status - Show cache status

Examples:
/debug_cache product
/debug_cache user 123456
/debug_cache order ORD123456
/debug_cache list
/debug_cache clear
/debug_cache status`;

        await ctx.reply(helpMessage, { message_thread_id: topicId });
    }
  } catch (error) {
    log.error("Debug cache error:", error);
    await ctx.reply("❌ Error accessing cache data", { message_thread_id: topicId });
  }
} 