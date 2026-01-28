import { log } from "../utils/logger.ts";
import { getValidToken, refreshTokenIfNeeded } from "./token_manager.ts";

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}

// 会话超时时间配置（根据用户活跃度分层）
export const SESSION_TIMEOUTS = {
  ACTIVE_USER: 7 * 24 * 3600,    // 活跃用户：7天
  NORMAL_USER: 3 * 24 * 3600,    // 普通用户：3天
  INACTIVE_USER: 24 * 3600,      // 不活跃用户：1天
  GUEST_USER: 3600               // 访客用户：1小时
};

// Token过期时间
export const TOKEN_EXPIRE_TIME = 1800;  // 30分钟

// 会话状态枚举
export enum SessionStatus {
  ACTIVE = 'active',
  EXPIRING_SOON = 'expiring_soon',
  EXPIRED_SHORT = 'expired_short',
  EXPIRED_LONG = 'expired_long',
  SUSPICIOUS = 'suspicious'
}

// 会话信息接口
export interface SessionInfo {
  status: SessionStatus;
  lastActivity: number;
  sessionAge: number;
  userType: 'active' | 'normal' | 'inactive' | 'guest';
  canAutoRefresh: boolean;
  requiresReauth: boolean;
}

/**
 * 获取用户会话状态
 */
export async function getSessionStatus(userId: number): Promise<SessionInfo> {
  if (!redisInstance) {
    throw new Error("Redis instance not initialized");
  }

  const lastActivity = await redisInstance.get(`last_activity:${userId}`);
  const currentTime = Date.now();
  const sessionAge = lastActivity ? (currentTime - parseInt(lastActivity)) / 1000 : Infinity;

  // 确定用户类型
  const activityCount = await redisInstance.get(`activity_count:${userId}`) || 0;
  let userType: 'active' | 'normal' | 'inactive' | 'guest' = 'guest';
  
  if (activityCount > 50) userType = 'active';
  else if (activityCount > 10) userType = 'normal';
  else if (activityCount > 0) userType = 'inactive';

  // 获取对应的超时时间
  const timeout = SESSION_TIMEOUTS[userType.toUpperCase() as keyof typeof SESSION_TIMEOUTS];

  // 判断会话状态
  let status: SessionStatus;
  let canAutoRefresh = false;
  let requiresReauth = false;

  if (sessionAge < timeout * 0.8) {
    status = SessionStatus.ACTIVE;
    canAutoRefresh = true;
  } else if (sessionAge < timeout) {
    status = SessionStatus.EXPIRING_SOON;
    canAutoRefresh = true;
  } else if (sessionAge < 24 * 3600) {
    status = SessionStatus.EXPIRED_SHORT;
    canAutoRefresh = true;
  } else {
    status = SessionStatus.EXPIRED_LONG;
    requiresReauth = true;
  }

  // 检查可疑活动
  const lastLogin = await redisInstance.get(`last_login:${userId}`);
  if (lastLogin) {
    const loginInfo = JSON.parse(lastLogin);
    const timeDiff = currentTime - loginInfo.timestamp;
    if (timeDiff < 300 && loginInfo.location !== 'unknown') { // 5分钟内多次登录
      status = SessionStatus.SUSPICIOUS;
      requiresReauth = true;
    }
  }

  return {
    status,
    lastActivity: parseInt(lastActivity) || 0,
    sessionAge,
    userType,
    canAutoRefresh,
    requiresReauth
  };
}

/**
 * 更新用户活动时间
 */
export async function updateUserActivity(userId: number, location: string = 'unknown'): Promise<void> {
  if (!redisInstance) return;

  const currentTime = Date.now();
  
  // 更新最后活动时间
  await redisInstance.set(`last_activity:${userId}`, currentTime.toString(), { ex: 30 * 24 * 3600 });
  
  // 增加活动计数
  await redisInstance.incr(`activity_count:${userId}`);
  await redisInstance.expire(`activity_count:${userId}`, 30 * 24 * 3600);

  // 记录登录信息（用于检测可疑活动）
  const loginInfo = {
    timestamp: currentTime,
    location,
    userAgent: 'telegram_bot'
  };
  await redisInstance.set(`last_login:${userId}`, JSON.stringify(loginInfo), { ex: 3600 });
}

/**
 * 智能会话刷新
 */
export async function smartSessionRefresh(userId: number, username?: string): Promise<{
  success: boolean;
  message: string;
  requiresReauth: boolean;
}> {
  try {
    const sessionInfo = await getSessionStatus(userId);
    
    // 更新活动时间
    await updateUserActivity(userId);

    if (sessionInfo.requiresReauth) {
      return {
        success: false,
        message: "🔐 Session expired. Please use /start to login again.",
        requiresReauth: true
      };
    }

    if (sessionInfo.canAutoRefresh) {
      // 尝试刷新token
      const refreshSuccess = await refreshTokenIfNeeded(userId, username);
      if (refreshSuccess) {
        return {
          success: true,
          message: sessionInfo.status === SessionStatus.EXPIRING_SOON 
            ? "🔄 Session refreshed! Welcome back!" 
            : "✅ Session active",
          requiresReauth: false
        };
      }
    }

    return {
      success: true,
      message: "✅ Session active",
      requiresReauth: false
    };

  } catch (error) {
    log.error(`Smart session refresh failed for user ${userId}:`, error);
    return {
      success: false,
      message: "⚠️ Session error. Please use /start to login again.",
      requiresReauth: true
    };
  }
}

/**
 * 获取会话状态消息
 */
export function getSessionMessage(sessionInfo: SessionInfo): string {
  switch (sessionInfo.status) {
    case SessionStatus.ACTIVE:
      return "✅ Session active";
    case SessionStatus.EXPIRING_SOON:
      return "⏰ Session expiring soon. Refreshing...";
    case SessionStatus.EXPIRED_SHORT:
      return "🔄 Session was inactive. Refreshing...";
    case SessionStatus.EXPIRED_LONG:
      return "🔐 Session expired. Please use /start to login again.";
    case SessionStatus.SUSPICIOUS:
      return "⚠️ Suspicious activity detected. Please verify your identity.";
    default:
      return "❓ Unknown session status";
  }
}

/**
 * 检查敏感操作权限
 */
export async function checkSensitiveOperation(userId: number, operation: string): Promise<{
  allowed: boolean;
  message: string;
}> {
  const sessionInfo = await getSessionStatus(userId);
  
  // 敏感操作需要更严格的验证
  const sensitiveOperations = ['payment', 'address_change', 'profile_update', 'order_cancel'];
  
  if (sensitiveOperations.includes(operation)) {
    if (sessionInfo.sessionAge > 3600) { // 1小时
      return {
        allowed: false,
        message: `🔐 For security, please use /start to verify your identity before ${operation}.`
      };
    }
  }

  if (sessionInfo.requiresReauth) {
    return {
      allowed: false,
      message: "🔐 Session expired. Please use /start to login again."
    };
  }

  return {
    allowed: true,
    message: "✅ Operation allowed"
  };
}

/**
 * 保持购物车状态
 */
export async function preserveCartState(userId: number): Promise<boolean> {
  if (!redisInstance) return false;

  const cartData = await redisInstance.get(`cart:${userId}`);
  if (cartData) {
    // 延长购物车数据的过期时间
    await redisInstance.expire(`cart:${userId}`, 7 * 24 * 3600); // 7天
    return true;
  }
  return false;
}

/**
 * 清理过期会话数据
 */
export async function cleanupExpiredSessions(): Promise<void> {
  if (!redisInstance) return;

  // 这里可以实现定期清理过期会话数据的逻辑
  // 由于Redis会自动过期，这里主要是清理一些额外的数据
  log.debug("🧹 Cleaning up expired sessions...");
} 