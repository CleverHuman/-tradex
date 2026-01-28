import { log } from "./logger.ts";
import { getEnv } from "./env_loader.ts";

/**
 * 新的fetchWithTorProxy实现
 * 使用Deno.createHttpClient方法，极简且安全
 */

// 创建全局SOCKS5代理HTTP客户端
let torHttpClient: any = null;
let clientCreateTime = 0;
const CLIENT_LIFETIME = 5 * 60 * 1000; // 5分钟后重建客户端

function isClientHealthy(): boolean {
  if (!torHttpClient) return false;
  
  // 检查客户端是否太旧
  const now = Date.now();
  if (now - clientCreateTime > CLIENT_LIFETIME) {
    log.debug("🔄 HTTP client is old, will recreate");
    return false;
  }
  
  return true;
}

function getTorHttpClient(): any {
  if (!torHttpClient || !isClientHealthy()) {
    // 关闭旧客户端
    if (torHttpClient) {
      try {
        torHttpClient.close();
      } catch (error) {
        log.debug("Error closing old client:", error);
      }
    }
    
    try {
      // 从环境变量读取代理配置
      const torSocksHost = (globalThis as any).Deno.env.get("TOR_SOCKS_HOST") || "127.0.0.1";
      const torSocksPort = (globalThis as any).Deno.env.get("TOR_SOCKS_PORT") || "9050";
      const proxyUrl = `socks5://${torSocksHost}:${torSocksPort}`;
      
      // 使用Deno.createHttpClient创建支持SOCKS5代理的客户端
      torHttpClient = (globalThis as any).Deno.createHttpClient({
        proxy: {
          url: proxyUrl,
        },
      });
      
      clientCreateTime = Date.now();
      log.debug("✅ New HTTP client created");

    } catch (error) {
      log.error("❌ Failed to create Tor HTTP client:", error);
      throw error;
    }
  }
  return torHttpClient;
}

export async function fetchWithTorProxy(url: string, options: RequestInit = {}): Promise<Response> {
  const useTorProxyEnv = getEnv("USE_TOR_PROXY");
  const isTorProxyEnabled = useTorProxyEnv
    ? useTorProxyEnv.toLowerCase() !== "false"
    : false;
  const shouldUseTor = isTorProxyEnabled && url.includes(".onion");

  const maxRetries = 3;
  const baseDelay = 1000; // 1秒基础延迟
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      // 创建AbortController用于超时控制
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000); // 30秒超时
      
      let response: Response;
      
      // 检查是否需要通过Tor代理
      if (shouldUseTor) {
        // 添加Tor HTTP客户端到请求选项
        const proxyOptions = {
          ...options,
          client: getTorHttpClient(),
          signal: controller.signal,
        };
        
        // 使用Deno的原生fetch，自动通过SOCKS5代理路由
        response = await fetch(url, proxyOptions);
      } else {
        // 对于非onion地址，使用普通fetch
        response = await fetch(url, {
          ...options,
          signal: controller.signal,
        });
      }
      
      clearTimeout(timeoutId);
      
      // 如果响应成功，直接返回
      if (response.ok || attempt === maxRetries) {
        return response;
      }
      
      // 对于5xx错误，进行重试
      if (response.status >= 500) {
        throw new Error(`Server error: ${response.status}`);
      }
      
      return response;
      
    } catch (error) {
      log.debug(`Fetch attempt ${attempt}/${maxRetries} failed:`, error);
      
      // 如果是最后一次尝试，抛出错误
      if (attempt === maxRetries) {
        log.error(`❌ All ${maxRetries} fetch attempts failed for ${url}`);
        throw error;
      }
      
      // 网络错误时重建HTTP客户端
      if (error.name === 'AbortError' || error.message.includes('network') || error.message.includes('connection')) {
        log.debug("🔄 Network error detected, will recreate HTTP client on next attempt");
        if (torHttpClient) {
          try {
            torHttpClient.close();
            torHttpClient = null;
          } catch (closeError) {
            log.debug("Error closing client after network error:", closeError);
          }
        }
      }
      
      // 指数退避延迟
      const delay = baseDelay * Math.pow(2, attempt - 1);
      log.debug(`⏳ Waiting ${delay}ms before retry...`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  throw new Error("This should never be reached");
}

// 连接统计 - 简化版本（保持向后兼容性）
export function getTorConnectionStats() {
  return {
    totalConnections: 0,
    totalPools: 0,
    message: "Simplified client using Deno.createHttpClient"
  };
}

// 关闭连接 - 简化版本（保持向后兼容性）
export async function closeTorConnections() {
  if (torHttpClient) {
    try {
      torHttpClient.close();
      torHttpClient = null;
      log.debug("🔒 Tor HTTP client closed");
    } catch (error) {
      log.debug("Tor HTTP client close error (expected):", error);
    }
  }
} 