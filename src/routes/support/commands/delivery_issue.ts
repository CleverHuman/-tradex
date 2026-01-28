import { log } from "../../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

export async function handleDeliveryIssue(ctx: Context) {
  await ctx.reply("📦 Delivery issue noted. Please provide tracking number and issue details.");
  log.support(`[SupportLog] Delivery issue reported by ${ctx.from?.username}`);
}
