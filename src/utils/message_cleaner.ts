import { log } from "./logger.ts";

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
  log.debug("✅ Redis initialized in message_cleaner");
}

export function getRedis() {
  if (!redisInstance) {
    throw new Error("Redis not initialized in message_cleaner");
  }
  return redisInstance;
}

/**
 * 删除用户的上一条消息并可选地保存新消息ID
 * @param ctx Telegram context
 * @param userId 用户ID
 * @param newMessageId 新消息ID（可选，如果提供则保存）
 */
export async function replaceLastMessage(
  ctx: any,
  userId: number,
  newMessageId?: number
): Promise<void> {
  try {
    const redis = getRedis();
    const lastMessageKey = `last_msg:${userId}`;
    
    // 获取并删除上一条消息
    const lastMessageData = await redis.get(lastMessageKey);
    if (lastMessageData) {
      const [chatId, messageId] = lastMessageData.split(':');
      try {
        await ctx.api.deleteMessage(parseInt(chatId), parseInt(messageId));
        log.debug(`🗑️ Deleted previous message ${messageId} for user ${userId}`);
      } catch (error: any) {
        // 忽略"消息未找到"错误（消息可能已被用户删除）
        if (!error.description?.includes("message to delete not found") && 
            !error.description?.includes("message can't be deleted")) {
          log.debug(`⚠️ Could not delete message ${messageId}:`, error.description);
        }
      }
    }
    
    // 保存新消息ID（如果提供）
    if (newMessageId && ctx.chat?.id) {
      await redis.set(lastMessageKey, `${ctx.chat.id}:${newMessageId}`);
      log.debug(`📌 Saved new message ${newMessageId} for user ${userId}`);
    }
  } catch (error) {
    log.error("❌ Error in replaceLastMessage:", error);
  }
}

/**
 * 删除callback触发的消息（按钮所在的消息）
 * @param ctx Callback query context
 * @returns 是否成功删除
 */
export async function deleteCallbackMessage(ctx: any): Promise<boolean> {
  try {
    if (ctx.callbackQuery?.message) {
      await ctx.api.deleteMessage(
        ctx.callbackQuery.message.chat.id,
        ctx.callbackQuery.message.message_id
      );
      log.debug(`🗑️ Deleted callback message ${ctx.callbackQuery.message.message_id}`);
      return true;
    }
    return false;
  } catch (error: any) {
    // 忽略"消息未找到"错误
    if (!error.description?.includes("message to delete not found") && 
        !error.description?.includes("message can't be deleted")) {
      log.debug(`⚠️ Could not delete callback message:`, error.description);
    }
    return false;
  }
}

/**
 * 清除用户的消息追踪记录
 * @param userId 用户ID
 */
export async function clearMessageTracking(userId: number): Promise<void> {
  try {
    const redis = getRedis();
    await redis.del(`last_msg:${userId}`);
    log.debug(`🧹 Cleared message tracking for user ${userId}`);
  } catch (error) {
    log.error("❌ Error clearing message tracking:", error);
  }
}


