import { log } from "../../../utils/logger.ts";
// routes/support/commands/greeting_command.ts
import { InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getRedis } from "../../support/context/redis_context.ts";

export async function handleGreetingCommand(ctx: any, userId: number) {
  const redis = getRedis();
  const SUPPORT_GROUP_ID = Number(Deno.env.get("SUPPORT_GROUP_ID"));

  log.info("handleGreetingCommand");
  log.debug("userId", userId);
  log.debug("ctx_message.message_id", ctx.message.message_id);

  //await ctx.api.sendMessage(userId, "👋 Hello! Welcome to our support service. We are happy to assist you!");
  
  //sometime we need to UI interface with bot
  
  const keyboard = new InlineKeyboard()
    .text("👋 General Greeting", `greet_general_${userId}`).row()
    .text("🛍 From Market", `greet_market_${userId}`);

  await ctx.reply("🔽 Please choose how to greet the customer:", {
    reply_markup: keyboard,
    reply_to_message_id: ctx.message.message_id,
  });
  
}
