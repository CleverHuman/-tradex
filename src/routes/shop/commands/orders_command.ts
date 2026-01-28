import { log } from "../../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { generateOrdersMessageWithPagination, setRedis as setGenerateOrdersMessageRedis } from "../utils/generate_orders_message.ts";
import { getRedis } from "../../support/context/redis_context.ts";

export async function handleOrdersCommand(ctx: Context) {
  const userId = ctx.from?.id;
  
  if (!userId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  log.debug("📦 [handleOrdersCommand] Processing orders request:", {
    userId,
    chatType: ctx.chat?.type
  });

  try {
    // Ensure Redis is set for generateRecentOrdersMessage
    const redis = getRedis();
    if (redis) {
      setGenerateOrdersMessageRedis(redis);
      log.debug("📦 [handleOrdersCommand] Redis instance set for orders message generation");
    } else {
      log.warn("📦 [handleOrdersCommand] Redis instance not available");
    }
    // Show loading message
    const loadingMessage = await ctx.reply("📦 Loading your order history...");
    
    // Parse page parameter if provided (e.g., "/orders 2")
    const commandText = ctx.message?.text || "";
    const parts = commandText.split(" ");
    const page = parts.length > 1 ? parseInt(parts[1]) : 1;
    
    log.debug("📦 [handleOrdersCommand] Fetching orders for page:", page);
    
    // Generate order history message with pagination
    log.debug("📦 [handleOrdersCommand] Calling generateOrdersMessageWithPagination with:", { userId, page });
    const { message: ordersMessage, keyboard } = await generateOrdersMessageWithPagination(userId, page);
    log.debug("📦 [handleOrdersCommand] Generated orders message:", {
      messageLength: ordersMessage.length,
      messagePreview: ordersMessage.substring(0, 200),
      hasKeyboard: !!keyboard
    });
    
    // Delete loading message and send orders
    await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
    
    await ctx.reply(ordersMessage, {
      parse_mode: "HTML",
      reply_markup: keyboard
    });
    
    log.debug("✅ [handleOrdersCommand] Orders message sent successfully");
    
  } catch (error) {
    log.error("❌ [handleOrdersCommand] Error fetching orders:", {
      error,
      errorMessage: (error as any)?.message,
      userId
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
}

// Alternative function for pagination support
export async function handleOrdersWithPagination(ctx: Context, page: number = 1) {
  const userId = ctx.from?.id;
  
  if (!userId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  log.debug("📦 [handleOrdersWithPagination] Processing orders request:", {
    userId,
    page,
    chatType: ctx.chat?.type
  });

  try {
    const ordersMessage = await generateRecentOrdersMessage(userId, page);
    
    await ctx.reply(ordersMessage, {
      parse_mode: "HTML"
    });
    
    log.debug("✅ [handleOrdersWithPagination] Orders message sent successfully");
    
  } catch (error) {
    log.error("❌ [handleOrdersWithPagination] Error fetching orders:", {
      error,
      errorMessage: (error as any)?.message,
      userId,
      page
    });
    
    await ctx.reply(
      "❌ Unable to fetch your order history. Please try again later or contact support.",
      {
        parse_mode: "Markdown"
      }
    );
  }
}
