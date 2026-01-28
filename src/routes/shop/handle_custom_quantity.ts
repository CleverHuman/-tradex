import { log } from "../../utils/logger.ts";
// handle_custom_quantity.ts
import { CallbackQueryContext, Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getCachedProductData } from "../cart/utils/get_cache.ts";
import { setAwaitingCustomQty, getAwaitingSku, clearAwaitingCustomQty } from "./state/custom_quantity_state.ts";
import { setRedis as setCustomQuantityStateRedis } from "./state/custom_quantity_state.ts";
import { handleCartClick } from "./cart_click_ui.ts";
import { safeAnswerCallback } from "./utils/safeAnswerCallback.ts";

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
  setCustomQuantityStateRedis(redis);
}


export async function handleCustomQuantityRequest(ctx: CallbackQueryContext) {
  const sku = ctx.callbackQuery.data?.replace("custom_", "")?.trim().toUpperCase();
  const userId = ctx.from?.id;
  if (!sku || !userId) return;

  const data = await getCachedProductData(true, userId);
  log.debug("Received data:", JSON.stringify(data, null, 2));

  // Check if data has the expected structure
  if (!data || !Array.isArray(data)) {
    throw new Error("Invalid data structure received from API");
  }

  // Get all products from all categories
  const allProducts = data.flatMap(category => category.products);
  let foundStock: number | null = null;

  // Search for the SKU in all products
  for (const product of allProducts) {
    const variant = product.variants.find(v => v.sku.trim().toUpperCase() === sku);
    if (variant) {
      foundStock = variant.inventory ?? variant.stock ?? -1;
      break;
    }
  }

  if (foundStock === null || foundStock <= 0) {
    return await ctx.reply("❌ Failed to find inventory info for this product.");
  }

  await setAwaitingCustomQty(userId, sku, foundStock);

  await safeAnswerCallback(ctx);
  await ctx.reply(`✏️ Please enter quantity (1 ~ 999):`);
}


export async function handleCustomQuantityInput(ctx: Context) {
  const userId = ctx.from?.id;
  if (!userId) return;

  const state = await getAwaitingSku(userId);
  if (!state) return;

  const { sku, stock } = state;
  const qtyStr = ctx.message?.text?.trim();
  const quantity = parseInt(qtyStr ?? "");

  if (!qtyStr || isNaN(quantity) || quantity <= 0 || quantity > 999) {
    return await ctx.reply(`❌ Please enter a valid number (1 ~ 999).`);
  }

  const cartKey = `cart:${userId}`;
  await redisInstance.hincrby(cartKey, sku, quantity);

  await clearAwaitingCustomQty(userId);
  //await ctx.reply(`✅ Added ${quantity} x ${sku} to your cart!`);
  await handleCartClick(ctx);  
}