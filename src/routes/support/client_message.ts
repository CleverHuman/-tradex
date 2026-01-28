import { log } from "../../utils/logger.ts";
// routes/support/client_message.ts
/*
import { getRedis } from "./context/redis_context.ts";
//import { BotContext } from "../../types/context.ts"; // 假设你有自定义Context，否则直接用默认ctx
import { BotContext } from "https://deno.land/x/grammy@v1.18.1/mod.ts";


const userTopicMap = new Map<number, number>();

export async function handleClientMessage(ctx: BotContext) {
  const redis = getRedis();
  const SUPPORT_GROUP_ID = Number(Deno.env.get("SUPPORT_GROUP_ID"));
  log.debug("SUPPORT_GROUP_ID : ", SUPPORT_GROUP_ID);

  if (!ctx.chat?.type.startsWith("private")) return;

  const userId = ctx.from?.id;
  if (!userId) return;

  let topicId = userTopicMap.get(userId);

  if (!topicId) {
    const topic = await ctx.api.createForumTopic(SUPPORT_GROUP_ID, {
      name: `🧑‍💻 Support - ${ctx.from?.first_name ?? "Customer"}`,
    });
    topicId = topic.message_thread_id;
    userTopicMap.set(userId, topicId);
  }

  await ctx.api.sendMessage(SUPPORT_GROUP_ID, `🆕 Customer ${ctx.from?.first_name} (${userId}):\n${ctx.message.text}`, {
    message_thread_id: topicId,
  });
}
*/

import { getRedis } from "./context/redis_context.ts";

export async function handleClientMessage(ctx: any) {
  const redis = getRedis();

  if (!ctx.chat?.type.startsWith("private")) return;

  const SUPPORT_GROUP_ID = Number(Deno.env.get("SUPPORT_GROUP_ID"));

  const userId = ctx.from?.id;
  if (!userId) return;
  // routes/support/client_message.ts 里的 handleClientMessage 里面

  if (ctx.message?.text?.startsWith("/")) {
    // system command, not forward to support, ignore
    return;
  } 


  let topicId = await redis.get(`support:topic:${userId}`);

  if (!topicId) {
    const topic = await ctx.api.createForumTopic(SUPPORT_GROUP_ID, {
      name: `🧑‍💻 Support - ${ctx.from?.first_name ?? "Customer"}`,
    });
    topicId = topic.message_thread_id.toString();
    await redis.set(`support:topic:${userId}`, topicId);
  }

  await ctx.api.sendMessage(SUPPORT_GROUP_ID, `🆕 Customer ${ctx.from?.first_name}:\n${ctx.message.text}`, {
    message_thread_id: Number(topicId),
  });
}
