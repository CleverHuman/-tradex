import { log } from "../../../utils/logger.ts";
import { Composer } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { generateRecentOrdersMessage, setRedis as setGenerateOrdersMessageRedis } from "../../shop/utils/generate_orders_message.ts";

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
  // Also set Redis for the order message generator
  setGenerateOrdersMessageRedis(redis);
}

export const ordersCommand = new Composer();

ordersCommand.command("orders", async (ctx) => {
  try {
    if (!redisInstance) throw new Error("Redis not set in /orders");

    const userId = ctx.from?.id;
    if (!userId) return await ctx.reply("⚠️ User ID not found.");

    // Show loading message
    const loadingMessage = await ctx.reply("📦 Loading your order history...");
    
    // Parse page parameter if provided (e.g., "/orders 2")
    const commandText = ctx.message?.text || "";
    const parts = commandText.split(" ");
    const page = parts.length > 1 ? parseInt(parts[1]) : 1;
    
    log.debug("📦 [ordersCommand] Fetching orders for page:", page);
    
    // Use the new API-based order history function instead of Redis cache
    const ordersMessage = await generateRecentOrdersMessage(userId, page);
    
    // Delete loading message and send orders
    await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
    
    await ctx.reply(ordersMessage, {
      parse_mode: "HTML"
    });
    
    log.debug("✅ [ordersCommand] Orders message sent successfully");

  } catch (err) {
    log.error("❌ [ordersCommand] Error fetching orders:", {
      error: err,
      errorMessage: (err as any)?.message,
      userId: ctx.from?.id
    });
    
    await ctx.reply(
      "❌ **Unable to fetch your order history**\n\n" +
      "**Possible reasons:**\n" +
      "• Network connectivity issues\n" +
      "• Temporary service unavailability\n" +
      "• Authentication problems\n\n" +
      "Please try again in a few moments. If the problem persists, contact support.",
      {
        parse_mode: "Markdown"
      }
    );
  }
});