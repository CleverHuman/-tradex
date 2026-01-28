import { log } from "../../utils/logger.ts";
import { CallbackQueryContext } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getCachedProductData } from "../cart/utils/get_cache.ts";
import { handleCartClick } from "./cart_click_ui.ts";
import { safeAnswerCallback } from "./utils/safeAnswerCallback.ts";
import { deleteCallbackMessage } from "../../utils/message_cleaner.ts";

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}

export async function handleQuantitySelect(ctx: CallbackQueryContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await ctx.reply("⚠️ Failed to identify user");
    }
    
    const data = ctx.callbackQuery.data?.replace("quantity_", "");
    const [skuRaw, qtyStr] = data?.split("_") ?? [];

    const sku = skuRaw?.trim().toUpperCase();
    const quantity = parseInt(qtyStr);

    if (!sku || !quantity || isNaN(quantity) || quantity <= 0) {
      await safeAnswerCallback(ctx);
      return await ctx.reply("❌ invalid quantity or model, please try again.");
    }

    const cached = await getCachedProductData(true, userId);
    log.debug("Received data:", JSON.stringify(cached, null, 2));

    // Check if data has the expected structure
    if (!cached || !Array.isArray(cached)) {
      throw new Error("Invalid data structure received from API");
    }

    // Get all products from all categories
    const allProducts = cached.flatMap(category => category.products);
    let found = false;

    // Search for the SKU in all products
    for (const product of allProducts) {
      for (const variant of product.variants) {
        if (variant.sku.trim().toUpperCase() === sku) {
          found = true;
          break;
        }
      }
      if (found) break;
    }

    if (!found) {
      await safeAnswerCallback(ctx);
      return await ctx.reply("❌ failed to find the SKU, please try again.");
    }

    const cartKey = `cart:${ctx.from?.id}`;
    await redisInstance.hincrby(cartKey, sku, quantity);

    // 删除数量选择页面消息
    await deleteCallbackMessage(ctx);
    await safeAnswerCallback(ctx);  // quick feedback after clicking the button ✅
    await handleCartClick(ctx);        // 👈 then directly pop up the cart interface!

  } catch (err) {
    log.error("Error in handleQuantitySelect:", {
      error: err,
      errorMessage: err?.message,
      errorStack: err?.stack,
      sku: sku,
      quantity: quantity,
      userId: ctx.from?.id,
      errorType: typeof err
    });
    await ctx.reply("⚠️ failed to add to cart, please try again later.");
  }
}