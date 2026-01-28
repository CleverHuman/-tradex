import { log } from "../../../utils/logger.ts";
import { CallbackQueryContext, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { generateRecentOneOrdersDetail } from  "../utils/generate_order_details.ts";
import { handleConfirmOrder } from "./handleConfirmOrder.ts";
import { safeAnswerCallback } from "../utils/safeAnswerCallback.ts";

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
}

import { getShippingMethodByCode } from "../utils/shipping_api.ts";

export async function handleShippingSelect(ctx: CallbackQueryContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await safeAnswerCallback(ctx, "⚠️ Unable to identify user information");
    }

    const selected = ctx.callbackQuery.data?.replace("select_shipping_", "");
    if (!selected) {
      return await safeAnswerCallback(ctx, "⚠️ Invalid shipping option.");
    }

    // ✅ Fetch shipping method from API
    log.info(`Fetching shipping method for code: ${selected}`);
    const shippingMethod = await getShippingMethodByCode(selected);
    
    if (!shippingMethod) {
      log.warn(`Shipping method not found for code: ${selected}`);
      return await safeAnswerCallback(ctx, "⚠️ Invalid shipping option.");
    }

    const shippingName = shippingMethod.name;
    const shippingCode = shippingMethod.code;

    // save the user's selected shipping option to Redis (store both name and code)
    const shippingKey = `shipping:${userId}`;
    const shippingData = {
      name: shippingName,
      code: shippingCode
    };
    await redisInstance.set(shippingKey, JSON.stringify(shippingData), { ex: 3600 });

    //const message = await generateRecentOrdersDetail(userId);
    //await ctx.reply(message, { parse_mode: "HTML" });

    await safeAnswerCallback(ctx);

    await handleConfirmOrder(ctx);
    /*
    const keyboard = new InlineKeyboard()
      .text("✅ Confirm Order", "confirm_order_now");

    await ctx.reply(`✅ Selected Shipping Method: ${shippingName}\n\nClick the button below to complete the order:`, {
      reply_markup: keyboard,
    });

*/

  

  } catch (err) {
    log.error("Error in handleShippingSelect:", err);
    await ctx.reply("⚠️ Error in handleShippingSelect.");
  }
}
