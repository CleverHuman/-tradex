import { log } from "../../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

export async function handleMembershipLevel(ctx: Context) {
  await ctx.reply("🎖 We are checking your membership level. Please wait...");
  log.support(`[SupportLog] Membership level inquiry by ${ctx.from?.username}`);
}
