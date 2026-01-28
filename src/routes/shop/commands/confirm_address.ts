import { log } from "../../../utils/logger.ts";
import { CallbackQueryContext, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { safeAnswerCallback } from "../utils/safeAnswerCallback.ts";
import { getActiveShippingMethods, formatShippingOptions } from "../utils/shipping_api.ts";
import { getCachedProductData } from "../../cart/utils/get_cache.ts";
import { normalizeRedisArrayToHash } from "../../cart/utils/normalize.ts";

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
    log.debug(`🔍 [isCartAllDigital] Checking ${Object.keys(cart).length} items in cart`);
    log.debug(`🔍 [isCartAllDigital] SKU Category Map:`, JSON.stringify(skuCategoryMap, null, 2));
    
    for (const sku of Object.keys(cart)) {
      const normalizedSku = sku.trim().toUpperCase();
      const category = skuCategoryMap[normalizedSku];
      
      log.debug(`🔍 [isCartAllDigital] SKU: ${sku} -> Normalized: ${normalizedSku} -> Category: ${category}`);
      
      if (!category) {
        log.warn(`⚠️ [isCartAllDigital] SKU ${sku} has no category mapping!`);
        return false;
      }
      
      if (category !== 'Digital Product') {
        log.info(`❌ [isCartAllDigital] Found non-digital product: SKU=${sku}, Category="${category}"`);
        return false; // Found a non-digital product
      }
    }

    log.info(`✅ [isCartAllDigital] All cart items are digital products for user ${userId}`);
    return true;
  } catch (err) {
    log.error("Error checking cart digital status:", err);
    return false;
  }
}

export async function handleConfirmAddress(ctx: CallbackQueryContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await safeAnswerCallback(ctx, "⚠️ failed to identify user info");
    }

    // Note: Digital product check has been moved to handleCheckoutClick
    // This function is now only called for physical products
    
    // ✅ Fetch shipping options from API
    log.info("Fetching shipping options from API...");
    const shippingMethods = await getActiveShippingMethods();
    
    if (shippingMethods.length === 0) {
      log.warn("No active shipping methods available");
      return await ctx.reply("⚠️ No shipping options available at the moment. Please try again later.");
    }

    log.info(`Fetched ${shippingMethods.length} shipping methods`);

    // Sort shipping methods by fee (low to high)
    const sortedShippingMethods = shippingMethods.sort((a, b) => a.fee - b.fee);
    log.debug("Sorted shipping methods by fee:", sortedShippingMethods.map(m => `${m.name}: $${m.fee}`));

    // Build inline keyboard dynamically from API data
    const keyboard = new InlineKeyboard();

    // Create a function to format button text with smart truncation
    const formatButtonText = (name: string, fee: number): string => {
      // If name is short enough, use it as is
      if (name.length <= 20) {
        return `${name} - $${fee.toFixed(2)}`;
      }
      
      // For longer names, try to keep the most important parts
      const words = name.split(' ');
      if (words.length >= 2) {
        // Keep first word and last word if they're important
        const firstWord = words[0];
        const lastWord = words[words.length - 1];
        
        // If last word is "Post", combine with first word
        if (lastWord === "Post" && firstWord.length <= 15) {
          return `${firstWord} Post - $${fee.toFixed(2)}`;
        }
        
        // If it's "Stealth Post", use "Stealth"
        if (name.includes("Stealth Post")) {
          return `Stealth Post - $${fee.toFixed(2)}`;
        }
        
        // If it's "Express Post", use "Express"
        if (name.includes("Express Post")) {
          return `Express Post - $${fee.toFixed(2)}`;
        }
        
        // If it's "Regular Post", use "Regular"
        if (name.includes("Regular Post")) {
          return `Regular Post - $${fee.toFixed(2)}`;
        }
      }
      
      // Fallback: truncate to 20 characters
      return `${name.substring(0, 17)}... - $${fee.toFixed(2)}`;
    };

    // Create one button per row for better readability
    sortedShippingMethods.forEach((method) => {
      const buttonText = formatButtonText(method.name, method.fee);
      keyboard.text(buttonText, `select_shipping_${method.code}`).row();
    });

    // Format shipping options message
    const message = formatShippingOptions(sortedShippingMethods);

    await ctx.reply(message, {
      reply_markup: keyboard,
    });

    await safeAnswerCallback(ctx);
  } catch (err) {
    log.error("Error in handleConfirmAddress:", err);
    log.error("Error details:", {
      message: err?.message,
      stack: err?.stack,
      name: err?.name,
      cause: err?.cause
    });
    await ctx.reply("⚠️ failed to handle confirm address, please try again later.");
  }
}
