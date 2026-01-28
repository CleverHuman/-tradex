import { log } from "../../../utils/logger.ts";
/*
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

export async function handleAddPoints(ctx: Context) {
  await ctx.reply("🎯 Loyalty points have been added to your account.");
  log.support(`[SupportLog] Points added action triggered by ${ctx.from?.username}`);
}
*/

import { InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getRedis } from "../../support/context/redis_context.ts";

export async function handleAddPointsCommand(ctx: any, userId: number) {
  const redis = getRedis();
  const SUPPORT_GROUP_ID = Number(Deno.env.get("SUPPORT_GROUP_ID"));
  log.info("enter into handleAddPointsCommand");
  
  const keyboard = new InlineKeyboard()
    .text("Referral to Web", `addpoints_web_${userId}`).row()
    .text("Referral to Telegram Shop", `addpoints_tgshop_${userId}`).row()
    .text("Referral to Channel", `addpoints_channel_${userId}`).row()
    .text("Advertising Fruit Market", `addpoints_ads_${userId}`);

  await ctx.reply("🔽 Please choose the referral source to award points to the customer:", {
    reply_markup: keyboard,
    reply_to_message_id: ctx.message.message_id,
  });
}
