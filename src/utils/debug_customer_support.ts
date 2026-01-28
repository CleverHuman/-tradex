import { log } from "./logger.ts";

/**
 * Customer Support 诊断工具
 * 用于调试 Customer Support 功能中的错误
 */

export class CustomerSupportDebugger {
  static async diagnoseContext(ctx: any): Promise<void> {
    const diagnosis = {
      timestamp: new Date().toISOString(),
      context: {
        hasContext: !!ctx,
        hasChat: !!ctx?.chat,
        hasFrom: !!ctx?.from,
        hasMessage: !!ctx?.message,
        hasUpdate: !!ctx?.update
      },
      chat: {
        id: ctx?.chat?.id,
        type: ctx?.chat?.type,
        title: ctx?.chat?.title
      },
      from: {
        id: ctx?.from?.id,
        username: ctx?.from?.username,
        firstName: ctx?.from?.first_name,
        isBot: ctx?.from?.is_bot
      },
      message: {
        id: ctx?.message?.message_id,
        text: ctx?.message?.text?.substring(0, 100),
        isTopicMessage: ctx?.message?.is_topic_message,
        messageThreadId: ctx?.message?.message_thread_id,
        date: ctx?.message?.date
      },
      update: ctx?.update ? {
        updateId: ctx.update.update_id,
        keys: Object.keys(ctx.update)
      } : null,
      environment: {
        supportGroupId: Deno.env.get("SUPPORT_GROUP_ID"),
        nodeEnv: Deno.env.get("NODE_ENV"),
        logLevel: Deno.env.get("LOG_LEVEL")
      }
    };

    log.info("🔍 Customer Support Context Diagnosis:", diagnosis);
  }

  static async checkRedisConnection(): Promise<boolean> {
    try {
      // 动态导入 Redis 上下文
      const { getRedis } = await import("../routes/support/context/redis_context.ts");
      const redis = getRedis();
      
      // 尝试执行一个简单的 Redis 操作
      await redis.ping();
      log.info("✅ Redis connection is working");
      return true;
    } catch (error) {
      log.error("❌ Redis connection failed:", error);
      return false;
    }
  }

  static async checkProductCache(): Promise<boolean> {
    try {
      const { getRedis } = await import("../routes/support/context/redis_context.ts");
      const redis = getRedis();
      
      const productData = await redis.get("product_cache");
      if (productData) {
        const data = JSON.parse(productData);
        const productCount = data?.categories?.reduce((total: number, cat: any) => 
          total + (cat?.products?.length || 0), 0) || 0;
        
        log.info("✅ Product cache is available:", {
          cacheSize: productData.length,
          categoriesCount: data?.categories?.length || 0,
          productsCount: productCount
        });
        return true;
      } else {
        log.warn("⚠️ Product cache is empty");
        return false;
      }
    } catch (error) {
      log.error("❌ Product cache check failed:", error);
      return false;
    }
  }

  static async diagnoseOrderState(userId: number): Promise<void> {
    try {
      const { getOrderState } = await import("../routes/support/context/order_context.ts");
      const orderState = await getOrderState(userId);
      
      log.info("📋 Order State Diagnosis:", {
        userId,
        hasOrderState: !!orderState,
        orderState
      });
    } catch (error) {
      log.error("❌ Order state diagnosis failed:", error);
    }
  }

  static async fullDiagnosis(ctx: any): Promise<void> {
    log.info("🏥 Starting Customer Support Full Diagnosis...");
    
    await this.diagnoseContext(ctx);
    await this.checkRedisConnection();
    await this.checkProductCache();
    
    if (ctx?.from?.id) {
      await this.diagnoseOrderState(ctx.from.id);
    }
    
    log.info("🏥 Customer Support Full Diagnosis Complete");
  }
}
