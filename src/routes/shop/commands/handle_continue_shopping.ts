import { CallbackQueryContext } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { handleEnterShop } from "../enter_shop.ts"; // 直接复用商店入口
import { safeAnswerCallback } from "../utils/safeAnswerCallback.ts";
import { deleteCallbackMessage } from "../../../utils/message_cleaner.ts";

export async function handleContinueShopping(ctx: CallbackQueryContext) {
  // 删除购物车消息（按钮所在的消息）
  await deleteCallbackMessage(ctx);
  await safeAnswerCallback(ctx); // ✅ 先应答点击，避免 Telegram 报超时
  await handleEnterShop(ctx);       // ✅ 直接跳转回商品浏览
}
