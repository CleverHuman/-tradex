import { log } from "../../../utils/logger.ts";
// routes/shop/utils/generate_orders_message.ts

import { api } from "../../../lib/api.ts";
import { config } from "../../../middleware/apiauth.ts";
import { fetchWithTorProxy } from "../../cart/utils/get_cache.ts";
import { getRedis } from "../../support/context/redis_context.ts";
import { parseJsonResponse } from "../../../utils/response_helper.ts";

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}

export async function generateRecentOrdersMessage(userId: number, page: number = 1) {
  // 添加状态映射函数
  function getOrderStatusText(status: number): string {
    const statusMap: { [key: number]: string } = {
      0: "Pending",
      1: "Paid", 
      2: "Fulfilled",
      3: "Shipped",
      4: "Cancelled"
    };
    return statusMap[status] || "Unknown";
  }

  function getPaymentStatusText(status: number): string {
    const statusMap: { [key: number]: string } = {
      0: "Pending",
      1: "Paid",
      2: "Cancelled"
    };
    return statusMap[status] || "Unknown";
  }

  function getStatusEmoji(status: number, type: 'order' | 'payment'): string {
    if (type === 'order') {
      const emojiMap: { [key: number]: string } = {
        0: "⏳", // Pending
        1: "✅", // Paid
        2: "📦", // Fulfilled
        3: "🚚", // Shipped
        4: "❌"  // Cancelled
      };
      return emojiMap[status] || "❓";
    } else {
      const emojiMap: { [key: number]: string } = {
        0: "⏳", // Pending
        1: "✅", // Paid
        2: "❌"  // Cancelled
      };
      return emojiMap[status] || "❓";
    }
  }

  // 检查是否应该显示tracking number
  async function shouldShowTracking(
    orderStatus: number,
    trackingNo: string | null,
    shippingTime: string | null,
    memberLevel: number | null,
    hasPcsp: boolean
  ): Promise<{ show: boolean; message: string }> {
    // 如果订单未shipped或没有tracking number，不显示
    if (orderStatus !== 3 || !trackingNo || trackingNo.trim() === '') {
      return { show: false, message: '-' };
    }

    // PCSP用户：立即显示
    if (hasPcsp) {
      return { show: true, message: trackingNo };
    }

    // Platinum (4) 或 Diamond (5)：立即显示
    if (memberLevel !== null && memberLevel >= 4) {
      return { show: true, message: trackingNo };
    }

    // Bronze (1), Silver (2), Gold (3) 或 Guest (null)：3天后显示
    if (shippingTime) {
      try {
        const shippedDate = new Date(shippingTime);
        const availableDate = new Date(shippedDate);
        availableDate.setDate(availableDate.getDate() + 3);
        const today = new Date();

        if (today >= availableDate) {
          return { show: true, message: trackingNo };
        } else {
          const dateStr = availableDate.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
          }).replace(/\//g, '-');
          return { show: false, message: `Available after ${dateStr}` };
        }
      } catch (e) {
        log.error("Error parsing shipping time:", e);
        return { show: false, message: 'Tracking available soon' };
      }
    }

    // 如果没有 shipping_time，默认不显示
    return { show: false, message: 'Tracking available soon' };
  }

  // 检查是否为临时用户
  const { isTempUser, getTempUserInfo } = await import("../../../middleware/apiauth.ts");
  const isTemp = await isTempUser(userId);

  let result;
  
  if (isTemp) {
    // 临时用户：使用订单列表API，基于临时memberId查询（支持分页）
    const tempUserInfo = await getTempUserInfo(userId);
    if (!tempUserInfo) {
      return "⚠️ Guest user session not found. Please try /start to initialize your session.";
    }
    
    const tempMemberId = tempUserInfo.tempMemberId;
    const targetUrl = `${config.baseUrl}/mall/order/list/${tempMemberId}?page=${page}`;
    log.debug("📦 [generateRecentOrdersMessage] Temp user fetching orders from:", targetUrl);
    
    try {
      const response = await fetchWithTorProxy(targetUrl, {
        headers: {
          'Content-Type': 'application/json'
          // 不需要Authorization header，因为订单列表API支持匿名访问
        }
      });
      
      result = await parseJsonResponse(response, "TempUserOrderList");
      
      log.debug("📦 [generateRecentOrdersMessage] Raw backend response:", JSON.stringify(result, null, 2));
      
      // 后端现在返回OrderHistoryVO格式，已经包含完整信息
      if (result?.data && Array.isArray(result.data)) {
        log.debug("📦 [generateRecentOrdersMessage] Converting orders data, first order:", JSON.stringify(result.data[0], null, 2));
        
        const convertedOrders = result.data.map((order: any) => ({
          orderId: order.orderId,
          orderDate: order.orderDate,
          orderStatus: order.orderStatus,
          paymentStatus: order.paymentStatus || 0,
          productName: order.productName,
          amount: order.amount,
          trackingNo: order.trackingNo,
          shippingTime: order.shippingTime,
          items: order.items || []
        }));
        
        log.debug("📦 [generateRecentOrdersMessage] Converted orders, first order:", JSON.stringify(convertedOrders[0], null, 2));
        result = { data: convertedOrders };
      }
    } catch (err) {
      log.error("❌ [generateRecentOrdersMessage] Error fetching temp user orders:", err);
      return "⚠️ Failed to fetch order history.";
    }
  } else {
    // 正常用户：使用原有的会员订单历史API
    const redis = redisInstance;
    const tokenKey = `user_token:${userId}`;
    const token = await redis.get(tokenKey);
    if (!token) {
      return "⚠️ Your session has expired. Please login again.";
    }

    const targetUrl = `${config.getMemberOrderHistoryUrl}?page=${page}`;
    log.debug("📦 [generateRecentOrdersMessage] Normal user fetching orders from:", targetUrl);
    
    try {
      const response = await fetchWithTorProxy(targetUrl, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });
      
      result = await parseJsonResponse(response, "OrderHistory");
    } catch (err) {
      log.error("❌ [generateRecentOrdersMessage] Error fetching normal user orders:", err);
      return "⚠️ Failed to fetch order history.";
    }
  }

  const orders = result?.data || [];
  if (!orders.length) {
    return "📭 No orders found.";
  }

  // 获取会员信息和PCSP状态
  let memberLevel: number | null = null;
  let hasPcsp = false;

  if (!isTemp) {
    // 正常用户：通过会员API查询
    try {
      const redis = redisInstance;
      const tokenKey = `user_token:${userId}`;
      const token = await redis.get(tokenKey);
      
      if (token) {
        // 获取会员信息
        const memberInfoUrl = `${config.baseUrl}/mall/getMemberInfo`;
        log.debug(`📊 [generateRecentOrdersMessage] Fetching member info from: ${memberInfoUrl}`);
        
        const memberResponse = await fetchWithTorProxy(memberInfoUrl, {
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          }
        });
        
        const memberResult = await parseJsonResponse(memberResponse, "MemberInfo");
        log.debug(`📊 [generateRecentOrdersMessage] Member info result:`, JSON.stringify(memberResult, null, 2));
        
        if (memberResult?.data) {
          memberLevel = memberResult.data.currentLevel || null;
          
          // 检查PCSP状态
          if (memberResult.data.pcspStatus === 1) {
            hasPcsp = true;
          }
          
          log.debug(`📊 [generateRecentOrdersMessage] Member Level: ${memberLevel}, PCSP Status: ${memberResult.data.pcspStatus}, hasPcsp: ${hasPcsp}`);
        }
      } else {
        log.warn(`⚠️ [generateRecentOrdersMessage] No token found for user ${userId}`);
      }
    } catch (err) {
      log.error("❌ [generateRecentOrdersMessage] Error fetching member info:", err);
      // 继续执行，使用默认值
    }
  } else {
    // Guest/临时用户：直接查询PCSP状态
    log.debug(`📊 [generateRecentOrdersMessage] User ${userId} is a temp user, checking PCSP status`);
    
    try {
      const tempUserInfo = await getTempUserInfo(userId);
      if (tempUserInfo) {
        const tempMemberId = tempUserInfo.tempMemberId;
        // 查询Guest用户的PCSP状态（通过memberId直接查询）
        const pcspUrl = `${config.baseUrl}/mall/member/pcsp/check/${tempMemberId}`;
        log.debug(`📊 [generateRecentOrdersMessage] Checking PCSP for guest user ${tempMemberId}: ${pcspUrl}`);
        
        const pcspResponse = await fetchWithTorProxy(pcspUrl, {
          headers: { 'Content-Type': 'application/json' }
        });
        
        const pcspResult = await parseJsonResponse(pcspResponse, "GuestPcspStatus");
        log.debug(`📊 [generateRecentOrdersMessage] Guest PCSP result:`, JSON.stringify(pcspResult, null, 2));
        
        if (pcspResult?.data && pcspResult.data.hasPcsp === true) {
          hasPcsp = true;
          log.info(`✅ [generateRecentOrdersMessage] Guest user ${tempMemberId} has active PCSP`);
        } else {
          log.debug(`📊 [generateRecentOrdersMessage] Guest user ${tempMemberId} has no PCSP`);
        }
      }
    } catch (err) {
      log.error("❌ [generateRecentOrdersMessage] Error checking guest PCSP status:", err);
      // 继续执行，默认无PCSP
    }
  }

  let message = `<b>Order History - Page ${page}</b>\n\n`;
  for (const order of orders) {
    message += `Order #: <b>${order.orderId}</b>\n`;
    message += `Date: ${order.orderDate}\n`;
    
    // 添加状态信息显示
    if (order.orderStatus !== undefined) {
      const orderStatusText = getOrderStatusText(order.orderStatus);
      const orderEmoji = getStatusEmoji(order.orderStatus, 'order');
      message += `${orderEmoji} Order Status: ${orderStatusText}\n`;
    }

    if (order.paymentStatus !== undefined) {
      const paymentStatusText = getPaymentStatusText(order.paymentStatus);
      const paymentEmoji = getStatusEmoji(order.paymentStatus, 'payment');
      message += `${paymentEmoji} Payment Status: ${paymentStatusText}\n`;
    }

    // 检查是否有多个商品
    if (order.items && order.items.length > 0) {
      // 对商品按型号排序 (同产品的不同规格按数值大小排序)
      const sortedItems = order.items.sort((a: any, b: any) => {
        // 首先按产品名称排序
        const productNameCompare = a.productName.localeCompare(b.productName);
        if (productNameCompare !== 0) {
          return productNameCompare;
        }
        
        // 相同产品按规格数值排序
        const aSpec = a.productSpec || '';
        const bSpec = b.productSpec || '';
        
        // 提取数值部分进行比较，支持小数 (e.g., "0.25g" -> 0.25, "100g" -> 100)
        const aValue = parseFloat(String(aSpec).replace(/[^\d.]/g, '')) || 0;
        const bValue = parseFloat(String(bSpec).replace(/[^\d.]/g, '')) || 0;
        
        return aValue - bValue;
      });
      
      // 显示所有商品
      message += `Products:\n`;
      for (const item of sortedItems) {
        message += `  • ${item.productName} - ${item.productSpec} × ${item.quantity} @ $${item.price}\n`;
      }
      // 计算总金额
      const totalAmount = order.items.reduce((sum: number, item: any) => {
        return sum + (parseFloat(item.totalPrice) || 0);
      }, 0);
      message += `Total Amount: $${totalAmount.toFixed(2)}\n`;
    } else {
      // 向后兼容：显示单个商品信息
      message += `Product: ${order.productName}\n`;
      message += `Amount: ${order.amount}\n`;
    }
    
    // 应用tracking显示逻辑
    log.debug(`📦 [Tracking] Order ${order.orderId} - Status: ${order.orderStatus}, TrackingNo: ${order.trackingNo}, ShippingTime: ${order.shippingTime}, MemberLevel: ${memberLevel}, PCSP: ${hasPcsp}`);
    
    const trackingResult = await shouldShowTracking(
      order.orderStatus,
      order.trackingNo,
      order.shippingTime || null,
      memberLevel,
      hasPcsp
    );
    
    log.debug(`📦 [Tracking] Order ${order.orderId} - Result: show=${trackingResult.show}, message=${trackingResult.message}`);
    
    if (trackingResult.show) {
      message += `📦 Tracking: <code>${trackingResult.message}</code>\n\n`;
    } else {
      message += `📦 Tracking: ${trackingResult.message}\n\n`;
    }
  }
  
  // 根据用户等级和PCSP状态显示不同的提示信息
  if (hasPcsp) {
    message += "✨ <b>PCSP Active:</b> You have access to tracking numbers immediately!\n\n";
  } else if (!isTemp && memberLevel !== null && memberLevel >= 4) {
    message += "👑 <b>Premium Member:</b> You have access to tracking numbers immediately!\n\n";
  } else {
    // 适用于 Guest 用户和 Bronze/Silver/Gold 用户
    message += "ℹ️ Tracking numbers are available 3 days after shipping.\n";
    if (!isTemp) {
      message += "💎 Upgrade to Platinum/Diamond or get PCSP for instant access!\n\n";
    } else {
      message += "💎 Get PCSP for instant access to tracking numbers!\n\n";
    }
  }
  
  // Add pagination info
  message += " Navigation:\n\n";
  
  // Add tracking number security notice
  message += "🔒 <b>Tracking Number Security Notice</b>\n\n";
  message += "For security reasons, your tracking number will have extra random numbers added to the front and end.\n\n";
  message += "To find your real tracking number, look for the long number in the middle. It's the only part that is all numbers and longer than the others.\n\n";
  message += "<b>Example:</b>\n\n";
  message += "Full code:\n";
  message += "e019931265099999891<b>0208067321268006060999</b>8008240427111026\n\n";
  message += "Real tracking number:\n";
  message += "➡️ <b>0208067321268006060999</b>\n";
  
  return message;
}

export async function generateOrdersMessageWithPagination(userId: number, page: number = 1) {
  const message = await generateRecentOrdersMessage(userId, page);
  
  // Check if we have orders for the next page to determine if Next button should be enabled
  let hasNextPage = false;
  try {
    const { isTempUser, getTempUserInfo } = await import("../../../middleware/apiauth.ts");
    const isTemp = await isTempUser(userId);
    
    if (isTemp) {
      // Guest 用户：检查下一页
      const tempUserInfo = await getTempUserInfo(userId);
      if (tempUserInfo) {
        const tempMemberId = tempUserInfo.tempMemberId;
        const nextPageUrl = `${config.baseUrl}/mall/order/list/${tempMemberId}?page=${page + 1}`;
        const response = await fetchWithTorProxy(nextPageUrl, {
          headers: {
            'Content-Type': 'application/json'
          }
        });
        
        const result = await parseJsonResponse(response, "GuestNextPageCheck");
        hasNextPage = result?.data && result.data.length > 0;
      }
    } else {
      // 正常用户：检查下一页
      const redis = redisInstance;
      const tokenKey = `user_token:${userId}`;
      const token = await redis.get(tokenKey);
      if (token) {
        const nextPageUrl = `${config.getMemberOrderHistoryUrl}?page=${page + 1}`;
        const response = await fetchWithTorProxy(nextPageUrl, {
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          }
        });
        
        // 使用统一的JSON解析方法
        const result = await parseJsonResponse(response, "NextPageCheck");
        hasNextPage = result?.data && result.data.length > 0;
      }
    }
  } catch (err) {
    log.debug("Error checking next page:", err);
  }
  
  // Create inline keyboard for pagination
  const keyboard = {
    inline_keyboard: [
      [
        { text: "⬅️ Previous", callback_data: `orders_page_${Math.max(1, page - 1)}` },
        { text: "➡️ Next", callback_data: `orders_page_${page + 1}` }
      ],
      [
        { text: "🔙 Back to Menu", callback_data: "back_to_menu" }
      ]
    ]
  };
  
  // Disable Next button if no next page
  if (!hasNextPage) {
    keyboard.inline_keyboard[0][1].text = "➡️ Next (End)";
    keyboard.inline_keyboard[0][1].callback_data = "orders_page_end";
  }
  
  // Disable Previous button if on first page
  if (page <= 1) {
    keyboard.inline_keyboard[0][0].text = "⬅️ Previous (Start)";
    keyboard.inline_keyboard[0][0].callback_data = "orders_page_start";
  }
  
  return { message, keyboard };
}

