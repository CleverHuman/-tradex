import { log } from "../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { Composer, InlineKeyboard} from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { CustomerSupportDebugger } from "../utils/debug_customer_support.ts";

import { handleStart } from "./shop/commands/handle_start.ts";

export const startCommand = new Composer();


import { handlePrivateMessage } from "./shop/handle_private_message.ts";
//import { handleGroupMessage } from "./support/handle_group_message.ts";
import { handleGroupMessage } from "./support/group_message.ts";
import { handleOrderInput } from "./support/commands/payment.ts";
//import { handleGroupMessage } from "./support/handle_group_message.ts";

export async function messageRouter(ctx: Context) {
  let chatType: string | undefined;
  let userId: number | undefined;
  let chatId: number | undefined;
  let messageText: string | undefined;

  try { 
    chatType = ctx.chat?.type;
    userId = ctx.from?.id;
    chatId = ctx.chat?.id;
    messageText = ctx.message?.text;

    log.debug("🔍 MessageRouter Debug Info:", {
      chatType,
      userId,
      chatId,
      messageText: messageText?.substring(0, 100), // 只显示前100个字符
      hasChat: !!ctx.chat,
      hasFrom: !!ctx.from,
      hasMessage: !!ctx.message,
      messageType: ctx.message?.text ? "text" : (ctx.message?.photo ? "photo" : "other")
    });

    if (chatType === "private") {
      log.debug("📱 Handling private message from user:", userId);
      await handlePrivateMessage(ctx);
    } else if (chatType === "group" || chatType === "supergroup") {
      log.debug("👥 Handling group message in chat:", chatId);
      
      // Handle group message first
      await handleGroupMessage(ctx);
      
      // Then check if this is an order input
      log.debug("🛒 Checking for order input from user:", userId);
      await handleOrderInput(ctx);
    } else {
      log.warn("❓ Unknown chat type:", {
        chatType,
        userId,
        chatId,
        contextInfo: {
          hasChat: !!ctx.chat,
          hasFrom: !!ctx.from,
          hasMessage: !!ctx.message
        }
      });
    }
  } catch (error) {
    // 执行完整诊断
    await CustomerSupportDebugger.fullDiagnosis(ctx);
    
    log.error("❌ Error in messageRouter:", {
      error: error instanceof Error ? {
        name: error.name,
        message: error.message,
        stack: error.stack
      } : error,
      contextInfo: {
        chatType,
        userId,
        chatId,
        messageText: messageText?.substring(0, 50),
        hasChat: !!ctx.chat,
        hasFrom: !!ctx.from,
        hasMessage: !!ctx.message,
        updateType: ctx.update ? Object.keys(ctx.update)[0] : "unknown"
      }
    });
    
    // 尝试发送错误反馈给用户（如果可能）
    try {
      if (ctx.chat && (chatType === "group" || chatType === "supergroup")) {
        const topicId = ctx.message?.message_thread_id;
        await ctx.reply("⚠️ An internal error occurred. Please try again later.", {
          message_thread_id: topicId,
          reply_to_message_id: ctx.message?.message_id
        });
      } else if (chatType === "private") {
        await ctx.reply("⚠️ An internal error occurred. Please try again later.");
      }
    } catch (replyError) {
      log.error("❌ Failed to send error message to user:", replyError);
    }
  }
}


//startCommand.command("start", handleStart);