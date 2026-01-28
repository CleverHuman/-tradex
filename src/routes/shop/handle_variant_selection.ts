import { log } from "../../utils/logger.ts";
import { CallbackQueryContext, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { safeAnswerCallback } from "./utils/safeAnswerCallback.ts";
import { deleteCallbackMessage, replaceLastMessage } from "../../utils/message_cleaner.ts";

export async function handleVariantSelection(ctx: CallbackQueryContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      await safeAnswerCallback(ctx);
      return await ctx.reply("⚠️ Failed to identify user");
    }
    
    // 删除产品详情消息（包含型号按钮的消息）
    await deleteCallbackMessage(ctx);
    await safeAnswerCallback(ctx);
    
    const sku = ctx.callbackQuery.data?.replace("variant_", "");

    if (!sku) {
      return await ctx.reply("⚠️ failed to identify the model, please try again.");
    }

    const keyboard = new InlineKeyboard();
    for (let i = 1; i <= 9; i++) {
      keyboard.text(i.toString(), `quantity_${sku}_${i}`);
      if (i % 3 === 0) keyboard.row();
    }
    keyboard.text("📝 Custom", `custom_${sku}`).row();

    const sentMessage = await ctx.reply(`Quantity

Please select the quantity using the buttons below.`, {
      reply_markup: keyboard,
    });
    
    // 保存数量选择页面消息ID供下次导航时删除
    if (sentMessage && sentMessage.message_id) {
      await replaceLastMessage(ctx, userId, sentMessage.message_id);
    }
  } catch (err) {
    log.error("Error in handleVariantSelection:", err);
    await ctx.reply("⚠️ failed to load quantity options, please try again later.");
  }
}