import { log } from "../../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { normalizeRedisArrayToHash } from "../../../utils/redis.ts";

interface Product {
  name: string;
  price: number;
}

export async function handleCartClick(ctx: Context) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await ctx.reply("⚠️ Failed to identify user");
    }

    // 获取购物车数据
    const cartData = await redisInstance.get(`cart:user:${userId}`);
    if (!cartData) {
      return await ctx.reply("Your cart is empty. Start shopping!", {
        reply_markup: new InlineKeyboard().text("🛍️ Start Shopping", "shop"),
      });
    }

    // 获取产品数据
    const productsData = await redisInstance.get("products");
    if (!productsData) {
      return await ctx.reply("⚠️ Product data not available");
    }

    const cart = normalizeRedisArrayToHash(cartData);
    const products = JSON.parse(productsData) as Record<string, Product>;

    // 计算总价
    let total = 0;
    let message = "🛒 <b>Your Cart</b>";

    // 创建内联键盘
    const keyboard = new InlineKeyboard();
    let currentRow = keyboard.row();

    // 添加每个产品的信息
    for (const [sku, quantity] of Object.entries(cart)) {
      const product = products[sku];
      if (!product) continue;

      // 计算产品总价
      const productTotal = product.price * Number(quantity);
      total += productTotal;

      // 添加产品信息
      message += `\n\n${product.name}\n`;
      message += `Quantity: ${quantity}\n`;
      message += `Price: $${product.price.toFixed(2)}\n`;
      message += `Subtotal: $${productTotal.toFixed(2)}`;

      // 为每个产品添加删除按钮，每行两个
      if (currentRow.length >= 2) {
        currentRow = keyboard.row();
      }
      currentRow.text(`🗑️ ${product.name}`, `remove_product:${sku}`);
    }

    // 添加总价信息
    message += `\n\n<b>Total: $${total.toFixed(2)}</b>`;

    // 添加操作按钮，每行两个
    keyboard.row().text("🛍️ Continue Shopping", "shop").text("💳 Add Discount Code", "add_discount");
    keyboard.row().text("🛒 Checkout", "checkout");

    // 发送消息
    await ctx.reply(message, {
      reply_markup: keyboard,
      parse_mode: "HTML",
    });
  } catch (err) {
    log.error("Error in handleCartClick:", err);
    await ctx.reply("⚠️ An error occurred while loading your cart");
  }
}

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
} 