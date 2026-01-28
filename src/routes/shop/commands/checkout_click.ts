import { log } from "../../../utils/logger.ts";
import { CallbackQueryContext, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { handleManualAddressRequest } from "./handleManualAddress.ts";
import { safeAnswerCallback } from "../utils/safeAnswerCallback.ts";
import { getCachedProductData } from "../../cart/utils/get_cache.ts";
import { normalizeRedisArrayToHash } from "../../cart/utils/normalize.ts";

interface Address {
  name: string;
  address1: string;
  address2?: string;
  city: string;
  state: string;
  postcode: string;
}

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}

/**
 * Check if all items in cart are digital products
 */
async function isCartAllDigital(userId: number): Promise<boolean> {
  try {
    // Get cart data
    const cartKey = `cart:${userId}`;
    const raw = await redisInstance.hgetall(cartKey);
    const cart = normalizeRedisArrayToHash(raw);

    if (!cart || Object.keys(cart).length === 0) {
      return false;
    }

    // Get product data
    const data = await getCachedProductData(true, userId);
    if (!data || !Array.isArray(data)) {
      return false;
    }

    // Build SKU to category map
    const skuCategoryMap: Record<string, string> = {};
    for (const category of data) {
      for (const product of category.products) {
        const productCategory = category.name || product.category || '';
        for (const variant of product.variants) {
          skuCategoryMap[variant.sku.trim().toUpperCase()] = productCategory;
        }
      }
    }

    // Check if all cart items are digital products
    for (const sku of Object.keys(cart)) {
      const normalizedSku = sku.trim().toUpperCase();
      const category = skuCategoryMap[normalizedSku];
      
      if (!category || category !== 'Digital Product') {
        return false;
      }
    }

    return true;
  } catch (err) {
    log.error("Error checking cart digital status:", err);
    return false;
  }
}

export async function handleCheckoutClick(ctx: CallbackQueryContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await safeAnswerCallback(ctx, "⚠️ failed to identify user info");
    }

    // ✅ Check if all items are digital products
    const allDigital = await isCartAllDigital(userId);
    
    if (allDigital) {
      log.info(`📦 [handleCheckoutClick] User ${userId} cart contains only digital products, skipping address input`);
      
      // Set a default "Digital Delivery" shipping method
      const shippingKey = `shipping:${userId}`;
      const defaultShipping = {
        name: "Digital Delivery",
        code: "DIGITAL"
      };
      await redisInstance.set(shippingKey, JSON.stringify(defaultShipping), { ex: 3600 });
      
      await safeAnswerCallback(ctx);
      await ctx.reply("💻 Digital products detected! No shipping required.\n\nProceeding to order confirmation...");
      
      // Continue to order confirmation directly
      const { handleConfirmOrder } = await import("./handleConfirmOrder.ts");
      await handleConfirmOrder(ctx as any);
      
      return;
    }
/*
    const baseUrl = Deno.env.get("API_BASE_URL");
    if (!baseUrl) {
      return await ctx.reply("⚠️ configuration error, missing API_BASE_URL.");
    }

    const addressRes = await fetch(`${baseUrl}/address/${userId}`);
    if (!addressRes.ok) {
      return await ctx.reply("⚠️ failed to get address info, please try again later.");
    }
    const addressJson = await addressRes.json();
    const address = addressJson.data;
    */
/*
    let address = null;
    const raw = await redisInstance.get(`address:user:${userId}`);
    if (raw) {
      // 使用 raw 地址字符串（已验证格式）
      address = raw;
    }

    log.debug("address", address);
    //if no address is found, show the address input page
    if (!address) {
      return await ctx.reply("⚠️ no address found, please input your address first.");
    }
*/

    //Don't get address from API, use the address from the state
    handleManualAddressRequest(ctx);

  } catch (err) {
    log.error("Error in handleCheckoutClick:", err);
    await ctx.reply("⚠️ failed to handle checkout, please try again later.");
  }

    
}


export async function handleInputConfirmAddress(ctx: CallbackQueryContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await safeAnswerCallback(ctx, "⚠️ failed to identify user info");
    }

    let address: Address | null = null;
    const raw = await redisInstance.get(`user:${userId}:address`);
    if (raw) {
      // use raw address string (already validated format)
      address = JSON.parse(raw);
    }

    if (!address) {
      return await ctx.reply("⚠️ No address found. Please add your address first.");
    }

    let addressText = `🏠 current shipping address:\n\n`;
    addressText += `${address.name}\n`;
    addressText += `${address.address1}\n`;
    if (address.address2) {
      addressText += `${address.address2}\n`;
    }
    if (address.address3) {
      addressText += `${address.address3}\n`;
    }
    addressText += `${address.city}, ${address.state}, ${address.postcode}\n`;

    const keyboard = new InlineKeyboard()
      .text("📝 change address", "change_address")
      .text("✅ confirm address", "confirm_address");

    await ctx.reply(addressText, {
      reply_markup: keyboard,
    });
  } catch (err) {
    log.error("Error in handleInputConfirmAddress:", err);
    await ctx.reply("⚠️ failed to handle checkout, please try again later.");
  }

}