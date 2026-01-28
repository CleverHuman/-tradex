import { log } from "../../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getRedis } from "../context/redis_context.ts";

export async function handleOrderIssue(ctx: Context) {
  const redis = getRedis();
  const userId = ctx.from?.id;
  if (!userId) return;

  await redis.set(`support:awaiting_order_description:${userId}`, "1", { ex: 600 }); // 保存状态，10分钟过期
  await ctx.reply("🛒 Please describe your order issue. (Session expires in 10 minutes)");
  log.support(`[SupportLog] Order issue intake started for ${ctx.from?.username}`);
}
