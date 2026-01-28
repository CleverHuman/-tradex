import { log } from "../../../utils/logger.ts";
let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}


export async function generateRecentOrdersDetail2(userId: number) {
    const redis = redisInstance;
    const orderKey = `orders:${userId}`;
    const orders = await redis.lrange(orderKey, 0, 4);
  
    if (!orders.length) {
      return "📭 No recent orders found.";
    }
  
    const cached = await redis.get("product_cache");
    if (!cached) {
      throw new Error("Product cache not available");
    }
    const productData = JSON.parse(cached);

    // Check if data has the expected structure
    if (!productData || !Array.isArray(productData)) {
      throw new Error("Invalid data structure received from API");
    }

    // Get all products from all categories
    const allProducts = productData.flatMap(category => category.products);
  
    // 建立 SKU -> {name, model, price, currency} 的索引
    const skuMap: Record<string, { name: string; model: string; price: number; currency: string }> = {};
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
  
    let result = "<b>📦 Your Recent Orders:                                                  </b>\n\n";

    for (const raw of orders.reverse()) {
      const order = JSON.parse(raw);
  
      result += `<b>🧾 Order ID: ${order.id}</b>\n`;
      result += `📅 ${new Date(order.timestamp).toLocaleString()}\n`;
      result += `🚚 Shipping: ${order.shipping || "N/A"}\n\n`;
  
      let total = 0;
      
      // 对订单商品按型号排序
      const sortedOrderItems = Object.entries(order.items).sort(([skuA], [skuB]) => {
        const productA = skuMap[skuA.trim().toUpperCase()];
        const productB = skuMap[skuB.trim().toUpperCase()];
        
        if (!productA || !productB) return 0; // Keep original order if product not found
        
        // 首先按产品名称排序
        const productNameCompare = productA.name.localeCompare(productB.name);
        if (productNameCompare !== 0) {
          return productNameCompare;
        }
        
        // 相同产品按规格数值排序
        const aModel = productA.model || '';
        const bModel = productB.model || '';
        
        // 提取数值部分进行比较 (e.g., "100g" -> 100, "50g" -> 50)
        const aValue = parseFloat(aModel.replace(/[^\d.]/g, '')) || 0;
        const bValue = parseFloat(bModel.replace(/[^\d.]/g, '')) || 0;
        
        return aValue - bValue;
      });
  
      for (const [sku, quantityStr] of sortedOrderItems) {
        const quantity = parseInt(quantityStr as string);
        const product = skuMap[sku.trim().toUpperCase()];
  
        if (!product) {
          result += `🔹 Unknown Product (SKU: ${sku})\n\n`;
          continue;
        }
  
        const unitPrice = product.price;
        const discountRate = (order.discount ?? 100) / 100; // 100代表不打折
        const subtotal = unitPrice * quantity;
        const discountedSubtotal = subtotal * discountRate;
  
        result += `🔹 ${product.name} - ${product.model}\n`;
        result += `Quantity: ${quantity}\n`;
        result += `Unit Price: ${product.currency} ${unitPrice.toFixed(2)}\n`;
        result += `Discount: ${order.discount ?? 100}%\n`;
        result += `Shipping: ${order.shipping || "N/A"}\n`;
        result += `Subtotal: ${product.currency} ${discountedSubtotal.toFixed(2)}\n\n`;
  
        total += discountedSubtotal;
      }
  
      result += `<b>💰 TOTAL: ${Object.values(skuMap)[0]?.currency || "USD"} ${total.toFixed(2)}</b>\n\n`;
      result += "-------------------------------\n\n";
    }
  
    return result;
  }
  

export async function generateRecentOneOrdersDetail(userId: number): Promise<string> {
  const redis = redisInstance;
  try {
    const userOrderKey = `orders:${userId}`;
    const orderData = await redis.lindex(userOrderKey, 0);
    if (!orderData) {
      return "No orders found.";
    }

    const order = JSON.parse(orderData);
    log.debug("Parsed order data:", order);

    const orderId = order.orderId || "N/A";
    const orderDate = order.createdAt ? new Date(order.createdAt).toLocaleString('en-AU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }) : "N/A";
    const shippingMethod = order.shippingMethod || "N/A";
    const total = order.total || 0;
    const currency = order.currency || "AUD";

    let message = `🧾 *Order *\n`;
    message += `📅 *Date:* ${orderDate}\n`;
    message += `🚚 *Shipping:* ${shippingMethod}\n\n`;

    if (order.items && Array.isArray(order.items)) {
      // 对订单商品按SKU排序 (相同产品的不同规格按数值大小排序)
      const sortedItems = order.items.sort((a: any, b: any) => {
        const aSku = (a.sku || '').toString();
        const bSku = (b.sku || '').toString();
        
        // 提取数值部分进行比较，支持小数 (e.g., "0.25g" -> 0.25, "100g" -> 100)
        const aValue = parseFloat(String(aSku).replace(/[^\d.]/g, '')) || 0;
        const bValue = parseFloat(String(bSku).replace(/[^\d.]/g, '')) || 0;
        
        return aValue - bValue;
      });
      
      for (const item of sortedItems) {
        const sku = item.sku || "Unknown";
        const quantity = item.quantity || 0;
        const price = item.price || 0;
        const itemCurrency = item.currency || currency;
        const itemTotal = price * quantity;

        message += `🔹 *${sku}*\n`;
        message += `   Quantity: ${quantity}\n`;
        message += `   Price: ${itemCurrency} ${price.toFixed(2)}\n`;
        message += `   Subtotal: ${itemCurrency} ${itemTotal.toFixed(2)}\n\n`;
      }
    }

    message += `💰 *TOTAL:* ${currency} ${total.toFixed(2)}`;

    return message;
  } catch (error) {
    log.error("Error generating order details:", error);
    return "Error generating order details.";
  }
}


  