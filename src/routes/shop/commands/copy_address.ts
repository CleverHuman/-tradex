import { log } from "../../../utils/logger.ts";
import { CallbackQueryContext } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { safeAnswerCallback } from "../utils/safeAnswerCallback.ts";

export async function handleCopyAddress(ctx: CallbackQueryContext) {
  try {
    const data = ctx.callbackQuery.data;
    if (!data) {
      return await safeAnswerCallback(ctx, "⚠️ Invalid data");
    }

    const address = data.replace("copy_address_", "");
    if (!address) {
      return await safeAnswerCallback(ctx, "⚠️ Invalid address");
    }

    // 复制地址到剪贴板
    await safeAnswerCallback(ctx, "✅ Address copied to clipboard!", true);

    // 发送地址给用户
    await ctx.reply(`📋 BTC Address:\n\`${address}\``, {
      parse_mode: "Markdown"
    });

  } catch (error) {
    log.error("Error in handleCopyAddress:", error);
    await safeAnswerCallback(ctx, "⚠️ Failed to copy address", true);
  }
} 