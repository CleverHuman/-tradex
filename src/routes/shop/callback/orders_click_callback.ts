import { log } from "../../../utils/logger.ts";
// routes/shop/callbacks/orders_click_callback.ts
//import { getRedis } from "../../cart/context/redis_context.ts";

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}

import { generateOrdersMessageWithPagination } from "../utils/generate_orders_message.ts";
import { safeAnswerCallback } from "../utils/safeAnswerCallback.ts";
import { handleStart } from "../commands/handle_start.ts";

export async function registerOrdersClick(bot: any) {
  // Handle initial orders view
  bot.callbackQuery("view_orders", async (ctx) => {
    try {
      const userId = ctx.from?.id;
      if (!userId) return await ctx.reply("⚠️ User ID not found.");

      const { message, keyboard } = await generateOrdersMessageWithPagination(userId, 1);
      
      await ctx.reply(message, { 
        parse_mode: 'HTML',
        reply_markup: keyboard
      });

      await safeAnswerCallback(ctx);
    } catch (err) {
      log.error("Error in view_orders:", err);
      await ctx.reply("⚠️ Failed to load your orders.");
    }
  });

  // Handle pagination
  bot.callbackQuery(/^orders_page_(\d+)$/, async (ctx) => {
    try {
      const userId = ctx.from?.id;
      if (!userId) return await ctx.reply("⚠️ User ID not found.");

      const page = parseInt(ctx.match[1]);
      if (page < 1) {
        await ctx.answerCbQuery("⚠️ Invalid page number.");
        return;
      }

      const { message, keyboard } = await generateOrdersMessageWithPagination(userId, page);
      
      // Edit the existing message instead of sending a new one
      try {
        await ctx.editMessageText(message, { 
          parse_mode: 'HTML',
          reply_markup: keyboard
        });
      } catch (editError) {
        // If edit fails due to same content, just answer the callback
        if (editError.description && editError.description.includes("message is not modified")) {
          await ctx.answerCbQuery("Already on this page");
        } else {
          throw editError;
        }
      }

      await safeAnswerCallback(ctx);
    } catch (err) {
      log.error("Error in orders pagination:", err);
      await ctx.answerCbQuery("⚠️ Failed to load orders page.");
    }
  });

  // Handle boundary cases
  bot.callbackQuery("orders_page_start", async (ctx) => {
    await safeAnswerCallback(ctx, "Already on first page");
  });

  bot.callbackQuery("orders_page_end", async (ctx) => {
    await safeAnswerCallback(ctx, "Already on last page");
  });

  // Handle back to menu
  bot.callbackQuery("back_to_menu", async (ctx) => {
    try {
      // First answer the callback to prevent timeout
      await safeAnswerCallback(ctx, "🏠 Returning to main menu...");
      
      // Try to delete the current message to clean up the interface
      try {
        await ctx.deleteMessage();
      } catch (deleteError) {
        // Ignore delete errors - message might be too old or already deleted
        log.debug("Could not delete message:", deleteError);
      }
      
      // Show main menu
      await handleStart(ctx);
    } catch (err) {
      log.error("Error in back_to_menu:", err);
      try {
        await ctx.reply("⚠️ Error returning to menu. Please try /start");
      } catch (replyError) {
        log.error("Failed to send error message:", replyError);
      }
    }
  });
}