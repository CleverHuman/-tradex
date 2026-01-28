import { log } from "../utils/logger.ts";
import { Composer } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { setRedis as setCheckoutRedis } from "./cart/commands/checkout.ts";
import { setRedis as setGetProductCache } from "./cart/utils/get_cache.ts";
import { config } from "../middleware/apiauth.ts";

import {checkoutCommand} from "./cart/commands/checkout.ts";
import { confirmOrderCommand, setRedis as setConfirmRedis } from "./cart/commands/confirm_order.ts";

import { setRedis as setSupportRedis } from "./support/context/redis_context.ts";
import { getCachedProductData, fetchWithTorProxy } from "./cart/utils/get_cache.ts";
import { parseJsonResponse } from "../utils/response_helper.ts";

import { ordersCommand, setRedis as setOrdersRedis } from "./cart/commands/orders.ts";
//import {cartClickCommand} from "./shop/cart_click_ui.ts";

import {setRedis as setRouterRedis} from "./shop/router.ts";
import { normalizeRedisArrayToHash } from "./cart/utils/normalize.ts";

export const cartCommands = new Composer();

const PRODUCT_CACHE_KEY = "product_cache";

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
  setCheckoutRedis(redis);
  setGetProductCache(redis);
  setConfirmRedis(redis); // 注入 Redis 实例
  setOrdersRedis(redis);

  //for GUI interface 
  setRouterRedis(redis);
  setSupportRedis(redis);

}

cartCommands.use(checkoutCommand);
cartCommands.use(confirmOrderCommand); // 注册命令
cartCommands.use(ordersCommand);

//for GUI interface 
//cartCommands.use(cartClickCommand);

function normalizeRedisArrayToHash(arr: any): Record<string, string> {
  if (Array.isArray(arr)) {
    const obj: Record<string, string> = {};
    for (let i = 0; i < arr.length; i += 2) {
      obj[arr[i]] = arr[i + 1];
    }
    return obj;
  }
  return arr;
}

export async function getCachedProductData() {
  let cached = await redisInstance.get("product_cache");

  if (!cached) {
    const useFallback = Deno.env.get("USE_AUTO_CACHE_FETCH") === "true";
    if (!useFallback) {
      throw new Error("Product cache not found and fallback disabled.");
    }

    const baseUrl = Deno.env.get("API_BASE_URL");
    if (!baseUrl) {
      throw new Error("Missing API_BASE_URL in .env");
    }

    const response = await fetchWithTorProxy(`${baseUrl}/products`);
    if (!response.ok) {
      throw new Error("Failed to auto-fetch product cache.");
    }

    // 使用统一的JSON解析方法
    const json = await parseJsonResponse(response, "ProductCache");
    await redisInstance.set("product_cache", JSON.stringify(json), { ex: 1200 });
    cached = JSON.stringify(json);
  }

  return JSON.parse(cached);
}

cartCommands.command("add_to_cart", async (ctx) => {
  try {
    const args = ctx.message?.text?.split(" ") ?? [];
    if (args.length < 3) {
      return await ctx.reply("❗ Usage: /add_to_cart <SKU> <quantity>");
    }

    const first = args[1];
    const second = args[2];

    const isSku = (str: string) => /^[A-Z0-9-]+$/i.test(str);
    const isQty = (str: string) => /^\d+$/.test(str);

    let sku = "";
    let quantity = 0;

    if (isSku(first) && isQty(second)) {
      sku = first;
      quantity = parseInt(second);
    } else {
      return await ctx.reply("❌ Invalid input. Usage: /add_to_cart <SKU> <quantity>");
    }

    const data = await getCachedProductData();
    let found = false;

    for (const category of data.categories) {
      for (const product of category.products) {
        for (const variant of product.variants) {
          if (variant.sku.trim().toLowerCase() === sku.trim().toLowerCase()) {
            found = true;
            break;
          }
        }
      }
    }

    if (!found) {
      return await ctx.reply("❌ Invalid SKU. Please check the product code.");
    }

    const cartKey = `cart:${ctx.from?.id}`;
    await redisInstance.hincrby(cartKey, sku, quantity);

    log.cart(`✅ Successfully added ${quantity} x ${sku} to cart of user ${ctx.from?.id}`);
    await ctx.reply(`✅ Added ${quantity} x ${sku} to your cart.`);
  } catch (err) {
    log.error("Error in /add_to_cart:", err);
    await ctx.reply("⚠️ Failed to add to cart. Please try again later.");
  }
});

cartCommands.command("cart", async (ctx) => {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await ctx.reply("⚠️ User ID not found.");
    }

    const cartKey = `cart:${userId}`;
    const raw = await redisInstance.hgetall(cartKey);
    const cart = normalizeRedisArrayToHash(raw);

    if (!cart || Object.keys(cart).length === 0) {
      return await ctx.reply("🛒 Your cart is empty.");
    }

    const data = await getCachedProductData();
    log.debug("Received data:", JSON.stringify(data, null, 2));

    // Check if data has the expected structure
    if (!data || !Array.isArray(data)) {
      throw new Error("Invalid data structure received from API");
    }

    // Get all products from all categories
    const allProducts = data.flatMap(category => category.products);
    const skuMap: Record<string, { name: string; model: string; price: number; currency: string }> = {};

    // Build SKU map from all products
    for (const product of allProducts) {
      for (const variant of product.variants) {
        skuMap[variant.sku.trim().toUpperCase()] = {
          name: product.name,
          model: variant.formattedModel || variant.model, // Use formattedModel if available
          price: variant.price,
          currency: variant.currency,
        };
      }
    }

    let message = "🛒 *Your Cart:*\n\n";
    let total = 0;
    let currency = "USD"; // default currency

    // Sort cart items by product name alphabetically (A-Z)
    const sortedCartEntries = Object.entries(cart).sort(([skuA], [skuB]) => {
      const infoA = skuMap[skuA.trim().toUpperCase()];
      const infoB = skuMap[skuB.trim().toUpperCase()];
      
      if (!infoA || !infoB) return 0; // Keep original order if info not found
      
      // First sort by product name alphabetically
      const productNameCompare = infoA.name.localeCompare(infoB.name);
      if (productNameCompare !== 0) {
        return productNameCompare;
      }
      
      // If same product, sort by model size (numeric value) - supports decimals
      const aValue = parseFloat(String(infoA.model).replace(/[^\d.]/g, '')) || 0;
      const bValue = parseFloat(String(infoB.model).replace(/[^\d.]/g, '')) || 0;
      
      return aValue - bValue;
    });

    for (const [sku, qtyStr] of sortedCartEntries) {
      const info = skuMap[sku.trim().toUpperCase()];
      if (!info) continue;

      const qty = parseInt(qtyStr);
      const itemTotal = info.price * qty;
      total += itemTotal;
      currency = info.currency;

      message += `• ${info.name} (${info.model})\n`;
      message += `  Quantity: ${qty}\n`;
      message += `  Price: ${info.currency} ${info.price.toFixed(2)}\n`;
      message += `  Subtotal: ${info.currency} ${itemTotal.toFixed(2)}\n\n`;
    }

    // Get coupon discount information
    let couponDiscount = 0;
    let couponCode = "";
    try {
      const couponData = await redisInstance.get(`coupon:${userId}`);
      if (couponData) {
        const coupon = JSON.parse(couponData);
        if (coupon.couponDataToStore) {
          couponCode = coupon.couponDataToStore.code || "";
          couponDiscount = coupon.couponDataToStore.amount || 0;
        }
      }
    } catch (error) {
      log.warn("Failed to get coupon data:", error);
    }

    // Get member discount information
    let memberDiscount = 0;
    let memberLevel = "Bronze";
    try {
      const token = await redisInstance.get(`user_token:${userId}`);
      if (token) {
        const response = await fetchWithTorProxy(config.getMemberInfoUrl, {
          method: "GET",
          headers: { 
            "Content-Type": "application/json", 
            "Authorization": `Bearer ${token}` 
          },
        });
        
        if (response.ok) {
          const json = await parseJsonResponse(response, "MemberInfo");
          if (json.code === 200 && json.data) {
            const profile = json.data;
            memberLevel = profile.levelName || "Bronze";
            
            // Calculate member discount based on level and subtotal
            if (profile.fixDiscount && profile.fixDiscount > 0) {
              // Fixed discount (for Silver, Gold)
              memberDiscount = profile.fixDiscount;
            } else if (profile.percentDiscount && profile.percentDiscount > 0) {
              // Percentage discount (for Platinum, Diamond)
              memberDiscount = total * profile.percentDiscount;
            }
          }
        }
      }
    } catch (error) {
      log.warn("Failed to get member info:", error);
    }

    // Add summary section
    message += `\n💰 *Cart Summary:*\n`;
    message += `Subtotal: ${currency} ${total.toFixed(2)}\n`;
    
    if (memberDiscount > 0) {
      message += `👑 Member Discount (${memberLevel}): ${currency} -${memberDiscount.toFixed(2)}\n`;
    }
    
    if (couponDiscount > 0) {
      message += `🎟️ Coupon Discount (${couponCode}): ${currency} -${(couponDiscount / 100).toFixed(2)}\n`;
    }
    
    const finalTotal = Math.max(0, total - memberDiscount - (couponDiscount / 100));
    message += `\n💳 *Total: ${currency} ${finalTotal.toFixed(2)}*`;

    await ctx.reply(message, { parse_mode: "Markdown" });
  } catch (err) {
    log.error("Error in /cart:", err);
    await ctx.reply("⚠️ Failed to retrieve cart.");
  }
});

cartCommands.command("checkout", async (ctx) => {
  try {
    const cartKey = `cart:${ctx.from?.id}`;
    const cart = await redisInstance.hgetall(cartKey);
    if (!cart || Object.keys(cart).length === 0) {
      return await ctx.reply("🛒 Your cart is empty.");
    }

    await redisInstance.del(cartKey);
    await ctx.reply("✅ Your order has been placed! Thank you for shopping with us.");
  } catch (err) {
    log.error("Error in /checkout:", err);
    await ctx.reply("⚠️ Checkout failed. Please try again.");
  }
});

cartCommands.command("reset_cart", async (ctx) => {
  try {
    const cartKey = `cart:${ctx.from?.id}`;
    await redisInstance.del(cartKey);
    await ctx.reply("🧹 Your cart has been reset.");
  } catch (err) {
    log.error("Error in /reset_cart:", err);
    await ctx.reply("⚠️ Failed to reset cart.");
  }
});

cartCommands.command("debug_cart_raw", async (ctx) => {
  try {
    const cartKey = `cart:${ctx.from?.id}`;
    const cartRaw = await redisInstance.hgetall(cartKey);
    const cart = Array.isArray(cartRaw) ? normalizeRedisArrayToHash(cartRaw) : cartRaw;

    const preview = JSON.stringify(cart, null, 2);

    log.debug("Cart Raw Type:", typeof cart);
    log.debug("Cart Raw Value:", cart);

    await ctx.reply("📦 Raw cart data (from Redis):\n\n" + preview);
  } catch (err) {
    log.error("Error in /debug_cart_raw:", err);
    await ctx.reply("⚠️ Failed to retrieve raw cart data.");
  }
});

cartCommands.command("debug_cart_type", async (ctx) => {
  try {
    const cartKey = `cart:${ctx.from?.id}`;
    const type = await redisInstance.type(cartKey);
    await ctx.reply(`🔍 Redis key type for your cart: *${type}*`, {
      parse_mode: "Markdown",
    });
    if (type !== "hash") {
      await ctx.reply("⚠️ Warning: Your cart is not a hash structure. Please run /reset_cart to clear corrupted data.");
    }
  } catch (err) {
    log.error("Error in /debug_cart_type:", err);
    await ctx.reply("⚠️ Failed to determine cart structure.");
  }
});

const appliedCoupons: Record<number, string> = {};

cartCommands.command("apply_coupon", async (ctx) => {
  try {
    const args = ctx.message?.text?.split(" ") ?? [];
    if (args.length < 2) {
      return await ctx.reply("❗ Usage: /apply_coupon <COUPON_CODE>");
    }

    const code = args[1].trim().toUpperCase();
    const userId = ctx.from?.id;
    if (!userId) return await ctx.reply("⚠️ User ID not found.");

    const validCoupons: Record<string, number> = {
      "FRUIT10": 0.9,
      "FREESHIP": 1.0,
      "VIP20": 0.8
    };

    if (!validCoupons[code]) {
      return await ctx.reply("❌ Invalid coupon code.");
    }

    appliedCoupons[userId] = code;
    await ctx.reply(`✅ Coupon '${code}' applied. It will be used on your next /total or /checkout.`);
  } catch (err) {
    log.error("Error in /apply_coupon:", err);
    await ctx.reply("⚠️ Failed to apply coupon.");
  }
});

cartCommands.command("total", async (ctx) => {
  try {
    const cartKey = `cart:${ctx.from?.id}`;
    const raw = await redisInstance.hgetall(cartKey);
    const cart = normalizeRedisArrayToHash(raw);
    if (!cart || Object.keys(cart).length === 0) {
      return await ctx.reply("🛒 Your cart is empty.");
    }
    const cached = await redisInstance.get("product_cache");
    if (!cached) return await ctx.reply("⚠️ Product cache missing.");
    const data = JSON.parse(cached);

    const skuMap: Record<string, { name: string; model: string; price: number; currency: string }> = {};
    for (const category of data.categories) {
      for (const product of category.products) {
        for (const variant of product.variants) {
          skuMap[variant.sku.trim().toUpperCase()] = {
            name: product.name,
            model: variant.formattedModel || variant.model, // Use formattedModel if available
            price: variant.price,
            currency: variant.currency,
          };
        }
      }
    }

    const totals: Record<string, number> = {};

    for (const [sku, qtyStr] of Object.entries(cart)) {
      const info = skuMap[sku.trim().toUpperCase()];
      if (!info) continue;
      const quantity = parseInt(qtyStr);
      if (!totals[info.currency]) totals[info.currency] = 0;
      totals[info.currency] += info.price * quantity;
    }

    const userId = ctx.from?.id;
    const coupon = userId ? appliedCoupons[userId] : null;
    const discountRate = coupon ? {
      "FRUIT10": 0.9,
      "VIP20": 0.8,
      "FREESHIP": 1.0
    }[coupon] ?? 1.0 : 1.0;

    let message = "💰 *Cart Total Summary:*\n\n";
    for (const [currency, total] of Object.entries(totals)) {
      const discounted = total * discountRate;
      message += `• ${currency}: ${(discounted / 100).toFixed(2)}${discountRate < 1 ? ` (after ${coupon})` : ""}\n`;
    }

    await ctx.reply(message, { parse_mode: "Markdown" });
  } catch (err) {
    log.error("Error in /total:", err);
    await ctx.reply("⚠️ Failed to calculate total.");
  }
});

