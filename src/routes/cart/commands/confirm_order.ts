import { log } from "../../../utils/logger.ts";
import { Composer } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getCachedProductData } from "../utils/get_cache.ts";
import { normalizeRedisArrayToHash } from "../utils/normalize.ts";

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
}

export const confirmOrderCommand = new Composer();

confirmOrderCommand.command("confirm_order_cmd", async (ctx) => {
  try {
    if (!redisInstance) throw new Error("Redis not set in /confirm_order_cmd");

    const userId = ctx.from?.id;
    if (!userId) {
      return await ctx.reply("⚠️ User ID not found.");
    }

    // Get user's shipping address
    const addressKey = `user:${userId}:address`;
    const addressData = await redisInstance.get(addressKey);
    if (!addressData) {
      return await ctx.reply("⚠️ Please set your shipping address first using /set_address command.");
    }

    const address = JSON.parse(addressData);
    if (!address.name || !address.address1 || !address.city || !address.state || !address.postalCode || !address.country) {
      return await ctx.reply("⚠️ Your shipping address is incomplete. Please update it using /set_address command.");
    }

    const cartKey = `cart:${userId}`;
    const raw = await redisInstance.hgetall(cartKey);
    log.cart("Raw cart data:", raw);
    
    const cart = normalizeRedisArrayToHash(raw);
    log.cart("Normalized cart data:", cart);

    if (!cart || Object.keys(cart).length === 0) {
      return await ctx.reply("🛒 Your cart is empty.");
    }

    const data = await getCachedProductData(true, userId);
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

    log.order("SKU Map:", skuMap);

    const orderId = `order_${Date.now()}`;
    const orderDate = new Date().toLocaleString('en-AU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });

    let message = `🧾 Order ID: ${orderId}\n`;
    message += `📅 ${orderDate}\n`;
    message += `🚚 Shipping: Express Post\n\n`;

    let total = 0;
    let currency = "AUD"; // default currency
    const orderItems: Array<{
      sku: string;
      quantity: number;
      price: number;
      currency: string;
    }> = [];

    // Convert cart object to array of entries
    const cartEntries = Object.entries(cart);
    log.cart("Cart entries:", cartEntries);

    for (const [sku, qtyStr] of cartEntries) {
      log.debug(`Processing SKU: ${sku}, Quantity: ${qtyStr}`);
      const info = skuMap[sku.trim().toUpperCase()];
      if (!info) {
        log.debug(`No product info found for SKU: ${sku}`);
        message += `🔹 Unknown Product (SKU: ${sku})\n`;
        continue;
      }

      const qty = parseInt(qtyStr);
      const itemTotal = info.price * qty;
      total += itemTotal;
      currency = info.currency;

      message += `🔹 ${info.name} (${info.model})\n`;
      message += `   Quantity: ${qty}\n`;
      //update the price to the original price
      message += `   Price: ${info.currency} ${(info.price).toFixed(2)}\n`;
      message += `   Subtotal: ${info.currency} ${(itemTotal).toFixed(2)}\n\n`;

      orderItems.push({
        sku: sku.trim().toUpperCase(),
        quantity: qty,
        price: info.price,
        currency: info.currency
      });
    }

    message += `\n💰 TOTAL: ${currency} ${(total).toFixed(2)}\n\n`;
    message += "📦 *Shipping Address:*\n";
    message += `Name: ${address.name}\n`;
    message += `Address Line 1: ${address.address1}\n`;
    if (address.address2) {
      message += `Address Line 2: ${address.address2}\n`;
    }
    message += `City: ${address.city}\n`;
    message += `State: ${address.state}\n`;
    message += `Postal Code: ${address.postalCode}\n`;
    message += `Country: ${address.country}\n\n`;
    message += "Your order has been confirmed. Thank you for your purchase!";

    // Prepare order data for API submission
    const orderData = {
      orderId: orderId,
      userId: userId.toString(),
      items: orderItems,
      total: total,
      currency: currency,
      shippingAddress: {
        name: address.name,
        address1: address.address1,
        address2: address.address2 || "",
        city: address.city,
        state: address.state,
        postalCode: address.postalCode,
        country: address.country
      },
      status: "confirmed",
      createdAt: new Date().toISOString(),
      shippingMethod: "Express Post"
    };

    log.order("Final order data:", orderData);

    // Store order data in Redis
    const orderKey = `order:${userId}:${orderId}`;
    await redisInstance.set(orderKey, JSON.stringify(orderData));

    // Clear the cart after successful order
    await redisInstance.del(cartKey);

    await ctx.reply(message, { parse_mode: "Markdown" });
  } catch (err) {
    log.error("Error in /confirm_order:", err);
    await ctx.reply("⚠️ Failed to confirm order.");
  }
});