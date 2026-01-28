import { log } from "../../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

export async function handleTracking(ctx: Context) {
  await ctx.reply("🚚 Please provide your order number, we will help track it for you!");
  log.support(`[SupportLog] Tracking request initiated by ${ctx.from?.username}`);
}
