import { log } from "../../../utils/logger.ts";
import { CommandContext } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { normalizeRedisArrayToHash } from "../../cart/utils/normalize.ts";
import { getCachedProductData } from "../../cart/utils/get_cache.ts";

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
}

export async function handleConfirmOrder(ctx: CommandContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await ctx.reply("⚠️ don't have user id.");
    }

    // 获取购物车数据
    const cartKey = `cart:${userId}`;
    const raw = await redisInstance.hgetall(cartKey);
    const cart = normalizeRedisArrayToHash(raw);
    if (!cart || Object.keys(cart).length === 0) {
      return await ctx.reply("🛒 your cart is empty, can't place order.");
    }

    // 获取物流方式
    const shippingKey = `shipping:${userId}`;
    const shipping = await redisInstance.get(shippingKey);
    if (!shipping) {
      return await ctx.reply("🚚 please select shipping option first.");
    }

    // 获取产品缓存，构建订单详情
    const cached = await getCachedProductData(true, userId);
    const skuMap: Record<string, { name: string; model: string; price: number; currency: string }> = {};
    for (const category of cached.categories) {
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

    let message = "🧾 your order:\n\n";
    const orderItems: Record<string, number> = {};

    // Sort cart items by model value (numeric sorting) - supports decimal values
    const sortedCartEntries = Object.entries(cart).sort(([skuA], [skuB]) => {
      const infoA = skuMap[skuA.trim().toUpperCase()];
      const infoB = skuMap[skuB.trim().toUpperCase()];
      
      if (!infoA || !infoB) return 0;
      
      // Extract numeric value from model, supporting decimals (e.g., "0.25g" -> 0.25, "100g" -> 100)
      const aValue = parseFloat(String(infoA.model).replace(/[^\d.]/g, '')) || 0;
      const bValue = parseFloat(String(infoB.model).replace(/[^\d.]/g, '')) || 0;
      
      return aValue - bValue;
    });

    for (const [sku, qtyStr] of sortedCartEntries) {
      const info = skuMap[sku.trim().toUpperCase()];
      const qty = parseInt(qtyStr);
      if (!info) continue;

      const total = (info.price * qty).toFixed(2);
      message += `🔹 ${info.name} (${info.model}) - ${info.currency} ${info.price.toFixed(2)} × ${qty} = ${info.currency} ${total}\n`;
      orderItems[sku] = qty;
    }

    message += `\n🚚 shipping option: ${shipping}`;

    // 生成订单对象，保存
    const orderData = {
      id: `order_${Date.now()}`,
      timestamp: Date.now(),
      items: orderItems,
      shipping,
    };
    

    const userOrderKey = `orders:${userId}`;
    await redisInstance.lpush(userOrderKey, JSON.stringify(orderData));

    // 下单后清除购物车和物流选择
    await redisInstance.del(cartKey);
    await redisInstance.del(shippingKey);

    await ctx.reply(message + "\n\n✅ order has been generated!");
  } catch (err) {
    log.error("Error in handleConfirmOrder:", err);
    await ctx.reply("⚠️ error in handle confirm order.");
  }
}