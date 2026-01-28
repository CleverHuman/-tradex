import { log } from "../utils/logger.ts";
import { MiddlewareFn } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { smartSessionRefresh, checkSensitiveOperation, preserveCartState } from "../utils/session_manager.ts";

/**
 * 智能认证中间件
 * 根据会话状态和操作类型进行智能认证
 */
export const smartAuthMiddleware: MiddlewareFn = async (ctx, next) => {
  const userId = ctx.from?.id;
  const text = ctx.message?.text || "";
  
  // 如果是start命令，直接通过
  if (text === "/start") {
    return await next();
  }

  // 如果没有用户ID，提示登录
  if (!userId) {
    await ctx.reply("🔐 Please use /start to login first.");
    return;
  }

  // 检查是否是敏感操作
  const operation = getOperationType(text);
  const sensitiveCheck = await checkSensitiveOperation(userId, operation);
  
  if (!sensitiveCheck.allowed) {
    await ctx.reply(sensitiveCheck.message);
    return;
  }

  // 智能会话刷新
  const sessionResult = await smartSessionRefresh(userId, ctx.from?.username);
  
  if (!sessionResult.success) {
    await ctx.reply(sessionResult.message);
    return;
  }

  // 保持购物车状态
  const cartPreserved = await preserveCartState(userId);
  if (cartPreserved && operation === 'cart_view') {
    // 如果用户查看购物车且有保存的数据，可以显示提示
    log.debug(`Cart state preserved for user: ${userId}`);
  }

  // 如果会话即将过期，显示提示（但不阻止操作）
  if (sessionResult.message.includes("refreshed")) {
    log.debug(`Session refreshed for user: ${userId}`);
  }

  await next();
};

/**
 * 根据消息内容判断操作类型
 */
function getOperationType(text: string): string {
  const lowerText = text.toLowerCase();
  
  if (lowerText.includes("payment") || lowerText.includes("pay") || lowerText.includes("btc")) {
    return "payment";
  }
  
  if (lowerText.includes("address") || lowerText.includes("shipping")) {
    return "address_change";
  }
  
  if (lowerText.includes("profile") || lowerText.includes("account")) {
    return "profile_update";
  }
  
  if (lowerText.includes("cancel") || lowerText.includes("refund")) {
    return "order_cancel";
  }
  
  if (lowerText.includes("cart") || lowerText.includes("checkout")) {
    return "cart_view";
  }
  
  if (lowerText.includes("order") || lowerText.includes("history")) {
    return "order_view";
  }
  
  return "general";
}

/**
 * 宽松认证中间件（用于浏览操作）
 * 允许过期会话进行浏览操作
 */
export const lenientAuthMiddleware: MiddlewareFn = async (ctx, next) => {
  const userId = ctx.from?.id;
  const text = ctx.message?.text || "";
  
  // 如果是start命令，直接通过
  if (text === "/start") {
    return await next();
  }

  // 如果没有用户ID，提示登录
  if (!userId) {
    await ctx.reply("🔐 Please use /start to login first.");
    return;
  }

  // 对于浏览操作，允许过期会话
  const operation = getOperationType(text);
  if (operation === "general" || operation === "order_view") {
    // 只进行基本的会话检查，不强制刷新
    try {
      const { smartSessionRefresh } = await import("../utils/session_manager.ts");
      await smartSessionRefresh(userId, ctx.from?.username);
    } catch (error) {
      log.debug(`Lenient auth failed for user ${userId}, but allowing operation:`, error);
    }
  } else {
    // 对于其他操作，使用严格认证
    const { smartSessionRefresh, checkSensitiveOperation } = await import("../utils/session_manager.ts");
    
    const sensitiveCheck = await checkSensitiveOperation(userId, operation);
    if (!sensitiveCheck.allowed) {
      await ctx.reply(sensitiveCheck.message);
      return;
    }
    
    const sessionResult = await smartSessionRefresh(userId, ctx.from?.username);
    if (!sessionResult.success) {
      await ctx.reply(sessionResult.message);
      return;
    }
  }

  await next();
};

/**
 * 严格认证中间件（用于敏感操作）
 * 要求有效会话进行敏感操作
 */
export const strictAuthMiddleware: MiddlewareFn = async (ctx, next) => {
  const userId = ctx.from?.id;
  const text = ctx.message?.text || "";
  
  // 如果是start命令，直接通过
  if (text === "/start") {
    return await next();
  }

  // 如果没有用户ID，提示登录
  if (!userId) {
    await ctx.reply("🔐 Please use /start to login first.");
    return;
  }

  // 严格检查敏感操作
  const operation = getOperationType(text);
  const sensitiveCheck = await checkSensitiveOperation(userId, operation);
  
  if (!sensitiveCheck.allowed) {
    await ctx.reply(sensitiveCheck.message);
    return;
  }

  // 强制会话刷新
  const sessionResult = await smartSessionRefresh(userId, ctx.from?.username);
  
  if (!sessionResult.success) {
    await ctx.reply(sessionResult.message);
    return;
  }

  // 确保token有效
  const { validateToken } = await import("../utils/token_manager.ts");
  const tokenValid = await validateToken(userId);
  
  if (!tokenValid) {
    await ctx.reply("🔐 Token validation failed. Please use /start to login again.");
    return;
  }

  await next();
}; 