import { log } from "../../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getRedis } from "../context/redis_context.ts";

export async function handleCompleteConversation(ctx: Context) {
  const redis = getRedis();
  const userId = ctx.from?.id;
  if (!userId) return;

  await ctx.reply("✅ Conversation closed. Thank you for contacting support!");
  await redis.del(`support:awaiting_order_description:${userId}`);
  log.support(`[SupportLog] Conversation completed for ${ctx.from?.username}`);
}
