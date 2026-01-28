// routes/support/register_support_routes.ts

/*
import { Bot } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { setRedis as setSupportRedis } from "./context/redis_context.ts";
import { handleClientMessage } from "./client_message.ts";
import { handleGroupMessage } from "./group_message.ts";
import { userTopicMap } from "./client_message.ts";

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
  setSupportRedis(redis);
}

export function registerSupportRoutes(bot: Bot) {
  bot.on("message:text", async (ctx) => {
    if (ctx.chat?.type === "private") {
      await handleClientMessage(ctx);
    } else {
      await handleGroupMessage(ctx);
    }
  });

  // 快捷回复按钮点击
  bot.callbackQuery(/^quick_reply_.+$/, async (ctx) => {
    const encoded = ctx.callbackQuery.data?.replace("quick_reply_", "") ?? "";
    const text = atob(encoded);
    if (!text) return;

    const topicId = ctx.callbackQuery.message?.message_thread_id;
    const userId = [...userTopicMap.entries()].find(([, tid]) => tid === topicId)?.[0];
    if (!userId) return;

    await ctx.api.sendMessage(userId, `💬 Support Reply:\n${text}`);
    await ctx.answerCallbackQuery({ text: "Sent to customer ✅" });
  });

  // 完成对话按钮点击
  bot.callbackQuery("complete_conversation", async (ctx) => {
    const SUPPORT_GROUP_ID = Number(Deno.env.get("SUPPORT_GROUP_ID"));
    const topicId = ctx.callbackQuery.message?.message_thread_id;
    const userId = [...userTopicMap.entries()].find(([, tid]) => tid === topicId)?.[0];
    if (!userId) return;

    await ctx.api.sendMessage(userId, "✅ Your support session is now closed. Thank you!");
    await ctx.api.closeForumTopic(SUPPORT_GROUP_ID, topicId);
    userTopicMap.delete(userId);

    await ctx.answerCallbackQuery({ text: "Conversation closed ✅" });
  });
}

*/

import { Bot } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { setRedis as setSupportRedis } from "./context/redis_context.ts";
import { handleClientMessage } from "./client_message.ts";
import { handleGroupMessage } from "./group_message.ts";
import { setRedis as setHandleQuickReplyRedis } from "./context/redis_context.ts";

import { handleGreetMarket } from "./commands/callback/greeting_callbacks.ts";
import { handleGreetGeneral } from "./commands/callback/greeting_callbacks.ts";
import { handleAddPointsCallback } from "./commands/callback/add_points_callback.ts";
import { handleCallbackQuery } from "./commands/quick_reply.ts";
import { handleCommandCallback, handleCommandEdit, handleCommandRemove, handleCommandConfirmRemove } from "./commands/command_management.ts";
import { handlePaymentSelection, handlePaymentChange, handleOrderInput } from "./commands/payment.ts";

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
  setSupportRedis(redis);
  setHandleQuickReplyRedis(redis);
}

export function registerSupportRoutes(bot: Bot) {
  //registerGreetingCallbacks(bot);
  bot.callbackQuery(/^greet_general_\d+$/, handleGreetGeneral);
  bot.callbackQuery(/^greet_market_\d+$/, handleGreetMarket);
  bot.callbackQuery(/^addpoints_.+$/, handleAddPointsCallback);
  bot.callbackQuery(/^quick_reply_.+$/, handleCallbackQuery);

  // Command management callbacks
  bot.callbackQuery(/^cmd_.+$/, handleCommandCallback);
  bot.callbackQuery(/^edit_.+$/, handleCommandEdit);
  bot.callbackQuery(/^remove_.+$/, handleCommandRemove);
  bot.callbackQuery(/^confirm_remove_.+$/, handleCommandConfirmRemove);

  // Payment callbacks
  bot.callbackQuery(/^payment_(btc|usdt|xmr)$/, handlePaymentSelection);
  bot.callbackQuery("payment_change", handlePaymentChange);

  /*
  // Order input handler
  bot.on("message:text", async (ctx) => {
    if (ctx.chat?.type === "private") {
      await handleClientMessage(ctx);
    } else {
      await handleGroupMessage(ctx);
      // Check if this is an order input
      await handleOrderInput(ctx);
    }
  });
  */

}

/*
  bot.on("message:text", async (ctx) => {
    if (ctx.chat?.type === "private") {
      await handleClientMessage(ctx);
    } else {
      await handleGroupMessage(ctx);
    }
  });
  
  //register greeting callbacks
  bot.callbackQuery(/^greet_market_\d+$/, handleGreetMarket);

  bot.callbackQuery(/^quick_reply_.+$/, async (ctx) => {
    const redis = getRedis();
    const encoded = ctx.callbackQuery.data?.replace("quick_reply_", "") ?? "";
    const text = atob(encoded);
    if (!text) return;

    const topicId = ctx.callbackQuery.message?.message_thread_id;
    const allKeys = await redis.keys("support:topic:*");
    let userId: number | undefined = undefined;

    for (const key of allKeys) {
      const tid = await redis.get(key);
      if (Number(tid) === topicId) {
        userId = Number(key.split(":")[2]);
        break;
      }
    }

    if (!userId) return;

    await ctx.api.sendMessage(userId, `💬 Support Reply:\n${text}`);
    await ctx.answerCallbackQuery({ text: "Sent to customer ✅" });
  });

  bot.callbackQuery("complete_conversation", async (ctx) => {
    const redis = getRedis();
    const SUPPORT_GROUP_ID = Number(Deno.env.get("SUPPORT_GROUP_ID"));

    const topicId = ctx.callbackQuery.message?.message_thread_id;
    const allKeys = await redis.keys("support:topic:*");
    let userId: number | undefined = undefined;

    for (const key of allKeys) {
      const tid = await redis.get(key);
      if (Number(tid) === topicId) {
        userId = Number(key.split(":")[2]);
        break;
      }
    }

    if (!userId) return;

    await ctx.api.sendMessage(userId, "✅ Your support session is now closed. Thank you!");
    await ctx.api.closeForumTopic(SUPPORT_GROUP_ID, topicId);
    await redis.del(`support:topic:${userId}`);

    await ctx.answerCallbackQuery({ text: "Conversation closed ✅" });
  });
}
*/