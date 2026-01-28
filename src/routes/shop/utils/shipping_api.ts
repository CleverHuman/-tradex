import { log } from "../../../utils/logger.ts";
import { fetchWithTorProxy } from "../../../utils/tor_fetch_wrapper.ts";
import { config } from "../../../middleware/apiauth.ts";

// Shipping Method Interface
export interface ShippingMethod {
  id: string;
  code: string;
  name: string;
  fee: number;  // ✅ 修正：API返回的是fee字段，不是price
  status: number;
  createTime?: Date;
  updateTime?: Date;
  remark?: string;
}

// API Response Interface
interface ApiResponse {
  code: number;
  msg: string;
  data: ShippingMethod[];
}

/**
 * Fetch active shipping methods from backend API
 */
export async function getActiveShippingMethods(): Promise<ShippingMethod[]> {
  try {
    const url = config.shippingOptionsUrl;
    log.debug(`Fetching shipping methods from: ${url}`);

    const response = await fetchWithTorProxy(url, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      log.error(`Failed to fetch shipping methods: ${response.status} ${response.statusText}`);
      return getFallbackShippingMethods();
    }

    const result: ApiResponse = await response.json();
    
    // ✅ 调试日志：打印API返回的原始数据
    log.debug("API response:", JSON.stringify(result, null, 2));
    
    if (result.code === 200 && result.data && Array.isArray(result.data)) {
      log.info(`Successfully fetched ${result.data.length} shipping methods from API`);
      const activeMethods = result.data.filter(method => method.status === 1);
      log.debug("Active methods:", JSON.stringify(activeMethods, null, 2));
      return activeMethods;
    } else {
      log.warn(`Invalid API response, using fallback shipping methods. Response:`, result);
      return getFallbackShippingMethods();
    }
  } catch (error) {
    log.error("Error fetching shipping methods from API:", error);
    return getFallbackShippingMethods();
  }
}

/**
 * Get shipping method by code
 */
export async function getShippingMethodByCode(code: string): Promise<ShippingMethod | null> {
  try {
    const url = config.shippingOptionsByCodeUrl.replace('{code}', code);
    log.debug(`Fetching shipping method by code: ${code} from: ${url}`);

    const response = await fetchWithTorProxy(url, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      log.error(`Failed to fetch shipping method by code: ${response.status} ${response.statusText}`);
      return null;
    }

    const result: ApiResponse = await response.json();
    
    if (result.code === 200 && result.data) {
      // @ts-ignore - data can be a single object or array
      return Array.isArray(result.data) ? result.data[0] : result.data;
    } else {
      log.warn(`Shipping method not found for code: ${code}`);
      return null;
    }
  } catch (error) {
    log.error(`Error fetching shipping method by code ${code}:`, error);
    return null;
  }
}

/**
 * Fallback shipping methods (used when API is unavailable)
 * Note: This should be avoided in production - API should always be available
 */
function getFallbackShippingMethods(): ShippingMethod[] {
  log.error("API unavailable - using minimal fallback shipping methods. This should not happen in production!");
  return [
    { id: "1", code: "RB", name: "Regular Post", fee: 10.00, status: 1 },
    { id: "2", code: "EB", name: "Express Post", fee: 17.00, status: 1 },
  ];
}

/**
 * Format shipping options for display
 */
export function formatShippingOptions(methods: ShippingMethod[]): string {
  if (!methods || methods.length === 0) {
    return "No shipping options available.";
  }

  let message = "📦 Shipping Options:\n\n";
  
  methods.forEach((method) => {
    message += `${method.name}\n`;
    message += `Price: $${method.fee.toFixed(2)}\n\n`;  // ✅ 修正：使用fee字段
  });

  return message;
}

/**
 * Convert shipping method code to name (for backwards compatibility)
 */
export async function getShippingNameByCode(code: string): Promise<string> {
  const method = await getShippingMethodByCode(code);
  return method ? method.name : code;
}

/**
 * Get shipping fee by code (in cents for consistency with existing code)
 * Returns fee in cents (e.g., 1000 = $10.00)
 */
export async function getShippingFeeByCode(code: string): Promise<number> {
  try {
    const method = await getShippingMethodByCode(code);
    if (method && method.fee) {
      // Convert dollars to cents
      return Math.round(method.fee * 100);
    }
    
    log.warn(`Shipping method not found for code: ${code}, returning 0 fee`);
    return 0;
  } catch (error) {
    log.error(`Error getting shipping fee for code ${code}:`, error);
    return 0;
  }
}

/**
 * Get all valid shipping codes from API
 */
export async function getValidShippingCodes(): Promise<string[]> {
  try {
    const methods = await getActiveShippingMethods();
    return methods.map(method => method.code);
  } catch (error) {
    log.error("Error getting valid shipping codes:", error);
    // Return minimal fallback codes
    return ["RB", "EB"];
  }
}

