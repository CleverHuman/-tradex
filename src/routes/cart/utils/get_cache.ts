import { log } from "../../../utils/logger.ts";
import { getEnv } from "../../../utils/env_loader.ts";
import { ProductDetails, ProductDetailsMap } from "../../shop/types/product_details.ts";
import { getValidToken } from "../../../utils/token_manager.ts";
import { parseJsonResponse } from "../../../utils/response_helper.ts";

// 导入新的简化Tor代理实现（使用Deno.createHttpClient）
import { fetchWithTorProxy as newFetchWithTorProxy } from "../../../utils/tor_fetch_wrapper.ts";

// 为向后兼容性重新导出
export const fetchWithTorProxy = newFetchWithTorProxy;

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}

// 清理产品缓存
export async function clearProductCache() {
  if (!redisInstance) {
    log.warn("Redis instance not available for cache clearing");
    return;
  }
  
  try {
    await redisInstance.del("product_cache");
    await redisInstance.del("product_details_cache");
    log.info("✅ Product cache cleared successfully");
  } catch (error) {
    log.error("❌ Failed to clear product cache:", error);
  }
}

// 获取缓存状态信息
export async function getCacheStatus() {
  if (!redisInstance) {
    return { available: false, message: "Redis instance not available" };
  }
  
  try {
    const productCache = await redisInstance.get("product_cache");
    const productDetailsCache = await redisInstance.get("product_details_cache");
    
    return {
      available: true,
      productCache: productCache ? "Available" : "Not available",
      productDetailsCache: productDetailsCache ? "Available" : "Not available",
      productCacheSize: productCache ? JSON.stringify(JSON.parse(productCache)).length : 0,
      productDetailsCacheSize: productDetailsCache ? JSON.stringify(JSON.parse(productDetailsCache)).length : 0
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return { available: false, message: `Error getting cache status: ${errorMessage}` };
  }
}

// 检测产品状态变化并自动清理缓存
async function detectProductStatusChange(newData: any) {
  if (!redisInstance) return;
  
  try {
    const cachedData = await redisInstance.get("product_cache");
    if (!cachedData) return; // 没有缓存数据，不需要比较
    
    const oldData = JSON.parse(cachedData);
    
    // 比较产品状态
    let statusChanged = false;
    
    if (oldData && newData && Array.isArray(oldData) && Array.isArray(newData)) {
      for (let i = 0; i < Math.min(oldData.length, newData.length); i++) {
        const oldCategory = oldData[i];
        const newCategory = newData[i];
        
        if (oldCategory && newCategory && oldCategory.products && newCategory.products) {
          for (let j = 0; j < Math.min(oldCategory.products.length, newCategory.products.length); j++) {
            const oldProduct = oldCategory.products[j];
            const newProduct = newCategory.products[j];
            
            if (oldProduct && newProduct) {
              // 检查产品激活状态变化
              if (oldProduct.active !== newProduct.active) {
                log.debug(`🔄 Product status changed: ${oldProduct.name} (${oldProduct.active} -> ${newProduct.active})`);
                statusChanged = true;
                break;
              }
              
              // 检查变体状态变化
              if (oldProduct.variants && newProduct.variants) {
                for (let k = 0; k < Math.min(oldProduct.variants.length, newProduct.variants.length); k++) {
                  const oldVariant = oldProduct.variants[k];
                  const newVariant = newProduct.variants[k];
                  
                  if (oldVariant && newVariant) {
                    if (oldVariant.active !== newVariant.active || 
                        oldVariant.inventory !== newVariant.inventory ||
                        oldVariant.price !== newVariant.price) {
                      log.debug(`🔄 Variant status changed: ${oldVariant.sku} (active: ${oldVariant.active} -> ${newVariant.active}, inventory: ${oldVariant.inventory} -> ${newVariant.inventory})`);
                      statusChanged = true;
                      break;
                    }
                  }
                }
              }
            }
            if (statusChanged) break;
          }
        }
        if (statusChanged) break;
      }
    }
    
    if (statusChanged) {
      log.info("🔄 Product status changes detected, clearing cache...");
      await clearProductCache();
    }
  } catch (error) {
    log.error("❌ Error detecting product status change:", error);
  }
}

export async function getCachedProductData(forceRefresh = true, userId?: number) {
    const useFallback = getEnv("USE_AUTO_CACHE_FETCH") === "true";
    const baseUrl = getEnv("API_REAL_BASE_URL");

    log.api("API_REAL_BASE_URL", baseUrl);
  
    if (!baseUrl) {
      throw new Error("Missing API_REAL_BASE_URL in environment.");
    }
  
    if (!forceRefresh) {
      const cached = await redisInstance.get("product_cache");
      if (cached) {
        log.info("📦 Using cached product data");
        return JSON.parse(cached);
      }
    }
  
    if (!useFallback && !forceRefresh) {
      throw new Error("Product cache not found and fallback disabled.");
    }
  
    log.debug("🔄 Fetching fresh product data from API");
    log.api("baseUrl", baseUrl);
    
    // 检查是否为临时用户，临时用户使用匿名API调用
    const { isTempUser } = await import("../../../middleware/apiauth.ts");
    const isTemp = userId ? await isTempUser(userId) : false;
    
    let headers: Record<string, string> = { "Content-Type": "application/json" };
    
    if (!isTemp) {
      // 正常用户：使用token认证
      const token = await getValidToken(userId);
      log.api("API token", token);
      headers["Authorization"] = `Bearer ${token}`;
    } else {
      log.debug("🎭 Temporary user: using anonymous API call");
    }
    
    const response = await fetchWithTorProxy(`${baseUrl}/mall/product2/all`, {
      method: "GET",
      headers,
    });
    /*
    const response = await fetch(`${baseUrl}/products`, {
      method: 'POST',
      body: JSON.stringify({
        action: 'get_products'
      })
    });
    */

    if (!response.ok) {
      throw new Error("Failed to auto-fetch product cache.");
    }

    // 使用统一的JSON解析方法
    const json = await parseJsonResponse(response, "ProductData");
     
    const jsonString = JSON.stringify(json);

    if (json.code !== 200) throw new Error(`API Error: ${json.message}`);

    const data = json.data;

    // 检测产品状态变化
    await detectProductStatusChange(data);

    //log.info("💾 Caching fresh product data");
    await redisInstance.set("product_cache", JSON.stringify(data), { ex: 1200 });
  
    return data;
  }

export async function getCachedProductDetails(forceRefresh = true, userId?: number) {
    const baseUrl = getEnv("API_REAL_BASE_URL");

    if (!baseUrl) {
      throw new Error("Missing API_REAL_BASE_URL in environment.");
    }
  
    if (!forceRefresh) {
      const cached = await redisInstance.get("product_details_cache");
      if (cached) {
        log.info("📦 Using cached product details");
        return JSON.parse(cached);
      }
    }
  
    log.info("🔄 Fetching fresh product details from API");
    
    // 检查是否为临时用户，临时用户使用匿名API调用
    const { isTempUser } = await import("../../../middleware/apiauth.ts");
    const isTemp = userId ? await isTempUser(userId) : false;
    
    let headers: Record<string, string> = { 
      "Content-Type": "application/json", 
      "Access-Key": getEnv("ACCESS_KEY") || ""
    };
    
    if (!isTemp) {
      // 正常用户：使用token认证
      const token = await getValidToken(userId);
      headers["Authorization"] = `Bearer ${token}`;
    } else {
      log.debug("🎭 Temporary user: using anonymous API call for product details");
    }
    
    const response = await fetchWithTorProxy(`${baseUrl}/mall/product/telegram/list`, {
      method: "GET",
      headers,
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch product details: ${response.status} ${response.statusText}`);
    }

    // 使用统一的JSON解析方法
    const json = await parseJsonResponse(response, "ProductDetails");
    
    if (json.code !== 200) {
      throw new Error(`API Error: ${json.msg || json.message}`);
    }

    log.debug("🔄 Product details after telegram/list", json);

    const data = json.rows || [];
    
          // Create a map for easy lookup by productId
      const productDetailsMap: ProductDetailsMap = {};
    
    for (const product of data) {
      productDetailsMap[product.productId] = {
        id: product.id,
        productId: product.productId,
        name: product.name,
        description: product.description,
        imageUrl: product.imageUrl,
        category: product.category,
        status: product.status
      };
    }
    
    log.info("💾 Caching fresh product details");
    // Cache the product details map
    await redisInstance.set("product_details_cache", JSON.stringify(productDetailsMap), { ex: 1200 });
  
    return productDetailsMap;
  }
