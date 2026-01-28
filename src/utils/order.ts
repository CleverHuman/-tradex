import { log } from "../utils/logger.ts";
import { config } from '../middleware/apiauth.ts';
import { fetchWithTorProxy } from "../routes/cart/utils/get_cache.ts";
import { parseJsonResponse } from "./response_helper.ts";

interface OrderData {
  // Add your order data interface here
  [key: string]: any;
}

interface OrderResponse {
  success: boolean;
  data?: any;
  error?: string;
}

/**
 * Send order data to backend API
 * @param orderData - The order data to send
 * @param token - User authentication token
 * @returns Promise with order response
 */
export async function sendOrderToBackend(orderData: OrderData, token: string): Promise<OrderResponse> {
  try {
    const response = await fetchWithTorProxy(config.addOrderUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Access-Key": config.accessKey,
        "Authorization": `Bearer ${token}`,
      },
      body: JSON.stringify(orderData),
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    // 使用统一的JSON解析方法
    const data = await parseJsonResponse(response, "CreateOrder");
    return {
      success: true,
      data
    };
  } catch (error) {
    log.error('Error sending order to backend:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    };
  }
} 