import { log } from "../../../utils/logger.ts";
import { getRedis } from "./redis_context.ts";
import { getCachedProductData } from "../../cart/utils/get_cache.ts";
import { normalizeRedisArrayToHash } from "../../cart/utils/normalize.ts";
import { getShippingFeeByCode, getValidShippingCodes } from "../../shop/utils/shipping_api.ts";

interface OrderState {
  userId: number;
  topicId: number;
  paymentMethod: string;
  timestamp: number;
}

export function setOrderState(userId: number, state: OrderState) {
  const redis = getRedis();
  return redis.set(`support:order_state:${userId}`, JSON.stringify(state));
}

export function getOrderState(userId: number): Promise<OrderState | null> {
  const redis = getRedis();
  return redis.get(`support:order_state:${userId}`).then(data => data ? JSON.parse(data) : null);
}

export function clearOrderState(userId: number) {
  const redis = getRedis();
  return redis.del(`support:order_state:${userId}`);
}

export async function validateOrderDetails(
  sku: string,
  amount: number,
  quantity: number,
  shippingCode: string,
  address: string[]
): Promise<{ valid: boolean; message?: string }> {
  const redis = getRedis();
  
  // Check SKU and quantity
  const productData = await redis.get("product_cache");
  if (!productData) {
    return { valid: false, message: "Product data not available" };
  }

  const data = JSON.parse(productData);
    
    // Handle both data formats: array of categories or {categories: [...]}
    const categories = Array.isArray(data) ? data : (data.categories || []);
    
    if (!Array.isArray(categories)) {
      log.error("❌ Invalid product cache format:", typeof data);
      return { valid: false, message: "Invalid product data format" };
    }

    log.debug("🔍 SKU Search Debug:", {
      inputSku: sku.trim().toUpperCase(),
      inputAmount: amount,
      categoriesCount: categories.length
    });

    let productFound = false;
  let availableStock = 0;
  let productPrice = 0;

  // Try exact match first
  for (const category of categories) {
    for (const product of category.products) {
      for (const variant of product.variants) {
        if (variant.sku.trim().toUpperCase() === sku.trim().toUpperCase()) {
          productFound = true;
          availableStock = variant.inventory || 0;
          productPrice = variant.price;
          log.debug("✅ Exact SKU match found:", { inputSku: sku, matchedSku: variant.sku });
          break;
        }
      }
      if (productFound) break;
    }
    if (productFound) break;
  }

  // If not found by exact match, try SKU construction: "SKU-" + PRODUCT_ID + "-" + Amount
  if (!productFound) {
    const constructedSku = `SKU-${sku.trim().toUpperCase()}-${amount}`;
    log.debug("🔨 Trying constructed SKU:", constructedSku);
    
    for (const category of categories) {
      for (const product of category.products) {
        for (const variant of product.variants) {
          if (variant.sku.trim().toUpperCase() === constructedSku) {
            productFound = true;
            availableStock = variant.inventory || 0;
            productPrice = variant.price;
            log.debug("✅ Constructed SKU match found:", { 
              inputSku: sku, 
              inputAmount: amount,
              constructedSku: constructedSku,
              matchedSku: variant.sku
            });
            break;
          }
        }
        if (productFound) break;
      }
      if (productFound) break;
    }
  }

  if (!productFound) {
    return { valid: false, message: "Invalid SKU" };
  }

  if (quantity > availableStock) {
    return { valid: false, message: `Quantity exceeds available stock (${availableStock})` };
  }
/*
  // Validate amount
  const expectedAmount = productPrice * quantity;
  if (amount !== expectedAmount) {
    return { valid: false, message: `Invalid amount. Expected: ${(expectedAmount / 100).toFixed(2)}, Got: ${(amount / 100).toFixed(2)}` };
  }
    */

  // Validate shipping code using API
  const validShippingCodes = await getValidShippingCodes();
  if (!validShippingCodes.includes(shippingCode.toUpperCase())) {
    return { valid: false, message: "Invalid shipping code" };
  }

  // Validate address format
  if (address.length !== 5 && address.length !== 6) {
    return { valid: false, message: "Invalid address format" };
  }

  return { valid: true };
}

export async function calculateOrderTotal(
  sku: string,
  quantity: number,
  shippingCode: string,
  userId: number
): Promise<{ total: number; currency: string }> {
  const redis = getRedis();
  const productData = await redis.get("product_cache");
  if (!productData) {
    throw new Error("Product data not available");
  }

  const data = JSON.parse(productData);
  let productPrice = 0;
  let currency = "AUD";

  // Handle both data formats for calculateOrderTotal
  const categories2 = Array.isArray(data) ? data : (data.categories || []);
  
  // Find product price - try exact match first
  let skuFound = false;
  for (const category of categories2) {
    for (const product of category.products) {
      for (const variant of product.variants) {
        if (variant.sku.trim().toUpperCase() === sku.trim().toUpperCase()) {
          productPrice = variant.price;
          currency = variant.currency;
          skuFound = true;
          break;
        }
      }
      if (skuFound) break;
    }
    if (skuFound) break;
  }

  // If not found, try SKU construction (we need amount for this)
  // Note: calculateOrderTotal doesn't have amount parameter, so we'll extract it from sku
  if (!skuFound && sku.includes('-')) {
    const parts = sku.split('-');
    if (parts.length >= 3) {
      const productId = parts[1];
      const amount = parts[2];
      const constructedSku = `SKU-${productId}-${amount}`;
      
      for (const category of categories2) {
        for (const product of category.products) {
          for (const variant of product.variants) {
            if (variant.sku.trim().toUpperCase() === constructedSku.toUpperCase()) {
              productPrice = variant.price;
              currency = variant.currency;
              skuFound = true;
              break;
            }
          }
          if (skuFound) break;
        }
        if (skuFound) break;
      }
    }
  }

  // Get shipping cost from API
  const shippingCostInCents = await getShippingFeeByCode(shippingCode.toUpperCase());
  const shippingCost = shippingCostInCents;

  // Get user level and calculate discount
  const userLevel = await redis.get(`user:${userId}:level`) || "regular";
  const discountRates: Record<string, number> = {
    "regular": 1.0,
    "silver": 0.95,
    "gold": 0.9,
    "platinum": 0.85
  };

  const discountRate = discountRates[userLevel] || 1.0;
  
  // 计算产品小计（应用会员折扣）
  const productSubtotal = (productPrice * quantity) * discountRate;
  
  // 配送费不应用折扣，单独计算
  const finalTotal = productSubtotal + shippingCost;

  return {
    total: Math.round(finalTotal),
    currency
  };
}

export async function generateOrderId(): Promise<string> {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1000);
  return `ORD${timestamp}${random}`;
}

export async function createPaymentLink(
  orderId: string,
  total: number,
  currency: string,
  paymentMethod: string
): Promise<string> {
  // Return a virtual QR code image URL based on payment method
  const qrCodes: Record<string, string> = {
    "BTC": "https://i.imgur.com/0dLxZgS.png",  // Bitcoin QR code
    "USDT": "https://i.imgur.com/AfFp7pu.png",  // USDT QR code
    "XMR": "https://i.imgur.com/CbJCXWN.png"    // Monero QR code
  };

  // Store order details in Redis for future reference
  const redis = getRedis();
  const orderDetails = {
    orderId,
    total,
    currency,
    paymentMethod,
    timestamp: Date.now(),
    status: "pending"
  };
  await redis.set(`order:${orderId}`, JSON.stringify(orderDetails));

  return qrCodes[paymentMethod] || qrCodes["BTC"]; // Default to BTC if payment method not found
}

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
}

export async function getOrderContext(userId: number) {
  try {
    const cartKey = `cart:${userId}`;
    const raw = await redisInstance.hgetall(cartKey);
    const cart = normalizeRedisArrayToHash(raw);

    if (!cart || Object.keys(cart).length === 0) {
      return "No active cart found.";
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

    let message = "🛒 *Current Cart:*\n\n";
    let total = 0;
    let currency = "AUD"; // default currency

    for (const [sku, qtyStr] of Object.entries(cart)) {
      const info = skuMap[sku.trim().toUpperCase()];
      if (!info) continue;

      const qty = parseInt(qtyStr);
      const itemTotal = info.price * qty;
      total += itemTotal;
      currency = info.currency;

      message += `• ${info.name} (${info.model})\n`;
      message += `  Quantity: ${qty}\n`;
      message += `  Price: ${info.currency} ${(info.price / 100).toFixed(2)}\n`;
      message += `  Subtotal: ${info.currency} ${(itemTotal / 100).toFixed(2)}\n\n`;
    }

    message += `\n💰 *Total: ${currency} ${(total / 100).toFixed(2)}*`;

    return message;
  } catch (err) {
    log.error("Error getting order context:", err);
    return "Failed to retrieve order context.";
  }
}

export async function getRecentOrders(userId: number) {
  try {
    const ordersKey = `orders:${userId}`;
    const orders = await redisInstance.lrange(ordersKey, 0, -1);

    if (!orders || orders.length === 0) {
      return "No recent orders found.";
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

    let message = "📦 *Recent Orders:*\n\n";

    for (const orderStr of orders) {
      const order = JSON.parse(orderStr);
      message += `Order ID: ${order.id}\n`;
      message += `Date: ${new Date(order.timestamp).toLocaleString()}\n\n`;

      let orderTotal = 0;
      let currency = "AUD";

      for (const [sku, qtyStr] of Object.entries(order.items)) {
        const info = skuMap[sku.trim().toUpperCase()];
        if (!info) continue;

        const qty = parseInt(qtyStr);
        const itemTotal = info.price * qty;
        orderTotal += itemTotal;
        currency = info.currency;

        message += `• ${info.name} (${info.model})\n`;
        message += `  Quantity: ${qty}\n`;
        message += `  Price: ${info.currency} ${(info.price / 100).toFixed(2)}\n`;
        message += `  Subtotal: ${info.currency} ${(itemTotal / 100).toFixed(2)}\n\n`;
      }

      message += `Total: ${currency} ${(orderTotal / 100).toFixed(2)}\n\n`;
      message += "---\n\n";
    }

    return message;
  } catch (err) {
    log.error("Error getting recent orders:", err);
    return "Failed to retrieve recent orders.";
  }
} 