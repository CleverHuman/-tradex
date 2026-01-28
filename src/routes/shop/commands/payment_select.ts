import { log } from "../../../utils/logger.ts";
import { CallbackQueryContext, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { handleBTCPayment } from "../utils/payment/handleBTC.ts";
import { safeAnswerCallback } from "../utils/safeAnswerCallback.ts";

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
}

// payment QR code example (can be replaced with the actual payment QR code link)
const paymentQRCodes: Record<string, string> = {
  btc: "https://i.imgur.com/0dLxZgS.png",
  usdt: "https://i.imgur.com/AfFp7pu.png",
  xmr: "https://i.imgur.com/CbJCXWN.png",
};


export async function handlePaymentSelect(ctx: CallbackQueryContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await safeAnswerCallback(ctx, "⚠️ unrecognized user information");
    }

    const selection = ctx.callbackQuery.data?.replace("pay_", "");
    if (!selection) {
      return await safeAnswerCallback(ctx, "⚠️ invalid payment option.");
    }




    // 根据不同的支付方式处理
    switch (selection) {
      case "btc":
        await handleBTCPayment(ctx, "0");
        break;
      case "usdt":
        // TODO: 实现USDT支付
        await handleBTCPayment(ctx, "1");
        
        break;
      case "xmr":
        // TODO:  implement XMR payment
        await handleBTCPayment(ctx, "2");
        break;
      default:
        await ctx.reply("⚠️ unsupported payment method.");
    }

    await safeAnswerCallback(ctx);
  } catch (err) {
    log.error("Error in handlePaymentSelect:", err);
    await ctx.reply("⚠️ error in handle payment select.");
  }
}