import { log } from "../../../utils/logger.ts";
// utils/safeAnswerCallback.ts
export async function safeAnswerCallback(ctx: any, text = "", showAlert = false) {
    try {
      await ctx.answerCallbackQuery({
        text,
        show_alert: showAlert,
      });
    } catch (err) {
      log.warn("⚠️ safeAnswerCallback: callback query expired or invalid.");
      // 不抛出，让主流程继续运行
    }
  }
  