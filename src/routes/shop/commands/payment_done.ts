import { log } from "../../../utils/logger.ts";
import { CallbackQueryContext } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

import { generateOrdersMessageWithPagination } from "../utils/generate_orders_message.ts";
import { safeAnswerCallback } from "../utils/safeAnswerCallback.ts";

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
}

export async function handlePaymentDone(ctx: CallbackQueryContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await safeAnswerCallback(ctx, "⚠️ don't have user id.");
    }

    // First answer the callback to prevent timeout
    await safeAnswerCallback(ctx, "✅ Payment confirmed! Loading your order history...");

    // Show full Order History page with pagination and Back to Menu
    const { message, keyboard } = await generateOrdersMessageWithPagination(userId, 1);
    
    await ctx.reply(message, { 
      parse_mode: "HTML",
      reply_markup: keyboard
    });

  } catch (err) {
    log.error("Error in handlePaymentDone:", err);
    await ctx.reply("⚠️ error in handle payment done.");
  }
}
