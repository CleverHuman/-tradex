import { log } from "../../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

export async function handleItIssue(ctx: Context) {
  await ctx.reply("🖥️ For technical issues, please describe the problem you are facing.");
  log.support(`[SupportLog] IT issue intake started for ${ctx.from?.username}`);
}
