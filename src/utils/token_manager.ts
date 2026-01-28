import { log } from "../utils/logger.ts";
import { performLogin, performRegister } from "../middleware/apiauth.ts";

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}

/**
 * 获取用户token，如果token不存在则自动重新登录
 * @param userId 用户ID
 * @param username 用户名（可选，用于重新注册）
 * @returns token字符串
 */
export async function getTokenWithAutoRelogin(userId?: number, username?: string): Promise<string> {
  if (!redisInstance) {
    throw new Error("Redis instance not initialized");
  }

  // 确定token key
  const tokenKey = userId ? `user_token:${userId}` : "user_token:9123456789";
  
  // 尝试从Redis获取token
  let token = await redisInstance.get(tokenKey);
  
  if (!token) {
    log.debug(`Token not found for key: ${tokenKey}, attempting auto relogin...`);
    
    // 如果没有userId，无法进行重新登录
    if (!userId) {
      throw new Error(`Cannot perform auto relogin without userId for key: ${tokenKey}`);
    }
    
    try {
      // 尝试重新登录
      if (username) {
        // 如果有username，先尝试注册再登录
        log.debug(`Attempting register and login for user: ${userId}`);
        await performRegister(userId, username);
      }
      
      log.debug(`Attempting login for user: ${userId}`);
      const loginResult = await performLogin(userId);
      
      if (loginResult && loginResult.token) {
        token = loginResult.token;
        log.debug(`Auto relogin successful for user: ${userId}`);
      } else {
        throw new Error("Login failed: no token received");
      }
    } catch (error) {
      log.error(`Auto relogin failed for user ${userId}:`, error);
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`Auto relogin failed: ${errorMessage}`);
    }
  }
  
  return token;
}

/**
 * 检查token是否即将过期（剩余时间少于指定秒数）
 * @param userId 用户ID
 * @param thresholdSeconds 阈值秒数，默认300秒（5分钟）
 * @returns 如果即将过期返回true，否则返回false
 */
export async function isTokenExpiringSoon(userId?: number, thresholdSeconds: number = 300): Promise<boolean> {
  if (!redisInstance) {
    return false;
  }

  const tokenKey = userId ? `user_token:${userId}` : "user_token:9123456789";
  const ttl = await redisInstance.ttl(tokenKey);
  
  // ttl返回-1表示永不过期，-2表示key不存在
  if (ttl === -1 || ttl === -2) {
    return false;
  }
  
  return ttl < thresholdSeconds;
}

/**
 * 主动刷新token（如果即将过期）
 * @param userId 用户ID
 * @param username 用户名（可选）
 * @returns 是否成功刷新
 */
export async function refreshTokenIfNeeded(userId?: number, username?: string): Promise<boolean> {
  if (!userId) {
    return false;
  }

  try {
    if (await isTokenExpiringSoon(userId)) {
      log.debug(`Token for user ${userId} is expiring soon, refreshing...`);
      
      if (username) {
        await performRegister(userId, username);
      }
      
      await performLogin(userId);
      log.debug(`Token refreshed successfully for user: ${userId}`);
      return true;
    }
    return false;
  } catch (error) {
    log.error(`Failed to refresh token for user ${userId}:`, error);
    return false;
  }
}

/**
 * 获取token并确保其有效性
 * @param userId 用户ID
 * @param username 用户名（可选）
 * @returns token字符串
 */
export async function getValidToken(userId?: number, username?: string): Promise<string> {
  // 先尝试刷新token（如果需要）
  if (userId) {
    await refreshTokenIfNeeded(userId, username);
  }
  
  // 获取token（如果不存在会自动重新登录）
  return await getTokenWithAutoRelogin(userId, username);
}

/**
 * 智能token管理 - 根据会话状态决定是否刷新
 * @param userId 用户ID
 * @param username 用户名（可选）
 * @param forceRefresh 是否强制刷新
 * @returns token字符串
 */
export async function getSmartToken(userId?: number, username?: string, forceRefresh: boolean = false): Promise<string> {
  if (!userId) {
    throw new Error("User ID is required for smart token management");
  }

  try {
    // 检查token是否存在
    const tokenKey = `user_token:${userId}`;
    const token = await redisInstance.get(tokenKey);
    
    if (!token || forceRefresh) {
      // Token不存在或强制刷新
      log.debug(`Smart token refresh for user: ${userId}`);
      if (username) {
        await performRegister(userId, username);
      }
      const loginResult = await performLogin(userId);
      return loginResult.token;
    }

    // 检查token是否即将过期
    const ttl = await redisInstance.ttl(tokenKey);
    if (ttl < 600) { // 10分钟内过期
      log.debug(`Token expiring soon for user: ${userId}, refreshing...`);
      if (username) {
        await performRegister(userId, username);
      }
      const loginResult = await performLogin(userId);
      return loginResult.token;
    }

    return token;
  } catch (error) {
    log.error(`Smart token management failed for user ${userId}:`, error);
    throw error;
  }
}

/**
 * 验证token有效性
 * @param userId 用户ID
 * @returns 是否有效
 */
export async function validateToken(userId: number): Promise<boolean> {
  if (!redisInstance) {
    return false;
  }

  try {
    const tokenKey = `user_token:${userId}`;
    const token = await redisInstance.get(tokenKey);
    const ttl = await redisInstance.ttl(tokenKey);
    
    return token && ttl > 0;
  } catch (error) {
    log.error(`Token validation failed for user ${userId}:`, error);
    return false;
  }
}

/**
 * 清除用户token
 * @param userId 用户ID
 */
export async function clearUserToken(userId: number): Promise<void> {
  if (!redisInstance) {
    return;
  }

  try {
    const tokenKey = `user_token:${userId}`;
    await redisInstance.del(tokenKey);
    log.debug(`Token cleared for user: ${userId}`);
  } catch (error) {
    log.error(`Failed to clear token for user ${userId}:`, error);
  }
}

/**
 * 获取token剩余时间
 * @param userId 用户ID
 * @returns 剩余秒数，-1表示永不过期，-2表示不存在
 */
export async function getTokenTTL(userId: number): Promise<number> {
  if (!redisInstance) {
    return -2;
  }

  try {
    const tokenKey = `user_token:${userId}`;
    return await redisInstance.ttl(tokenKey);
  } catch (error) {
    log.error(`Failed to get token TTL for user ${userId}:`, error);
    return -2;
  }
} 