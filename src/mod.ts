import { log } from "./utils/logger.ts";
import { Bot, session } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { RedisAdapter } from "https://deno.land/x/grammy_storages/redis/src/mod.ts";
import { connect } from "https://deno.land/x/redis@v0.29.2/mod.ts";
import { loadEnv, getEnv, getRequiredEnv } from "./utils/env_loader.ts";
import { getCurrentEnvironment, getEnvironmentConfig, getEnvironmentDisplayName } from "./utils/environment_config.ts";
import { messageRouter, startCommand } from "./routes/start.ts";

import { registerShopRoutes, setRedis as setShopRedis } from "./routes/shop/router.ts";
import { registerSupportCommands } from "./routes/support/register_support_commands.ts";
import { setRedis as setBTCRedis } from "./routes/shop/utils/payment/handleBTC.ts";
import { setRedis as setTokenManagerRedis } from "./utils/token_manager.ts";
import { setRedis as setSessionManagerRedis } from "./utils/session_manager.ts";

//  if you haven't enabled auth middleware, you can comment it out first
// import { authMiddleware } from "./middleware/auth.ts";

// Redis inject two modules
//import { cartCommands, setRedis as setCartRedis } from "./routes/cart.ts";
import { cartCommands} from "./routes/cart.ts";
import { setRedis as setCartRedis } from "./routes/cart.ts";
//import { productsCommands, setRedis as setProductRedis } from "./routes/products.ts";

import { registerSupportRoutes, setRedis as setSupportRedis } from "./routes/support/register_support_routes.ts";

import { setupSupportCommands } from "./routes/support/setup_support_commands.ts";
import { setupStartCommand } from "./routes/support/set_user_commands.ts";



// 获取当前环境配置
const environment = getCurrentEnvironment();
const envConfig = getEnvironmentConfig();
const envDisplayName = getEnvironmentDisplayName(environment);

// Set log level based on environment config
const logLevelMap = {
  'debug': 4,   // LogLevel.TRACE = 4 (最详细)
  'info': 2,    // LogLevel.INFO = 2
  'warn': 1,    // LogLevel.WARN = 1
  'error': 0    // LogLevel.ERROR = 0
};
log.setLevel(logLevelMap[envConfig.logLevel]);

log.info(`🌍 Current environment: ${environment} (${envDisplayName})`);
log.info(`🔧 Debug mode: ${envConfig.debugMode ? 'Enabled' : 'Disabled'}`);
log.info(`📝 Log level: ${envConfig.logLevel}`);
// 加载环境变量
await loadEnv({ environment, verbose: true });

// 获取必需的环境变量
const botToken = getRequiredEnv("BOT_TOKEN");
const bot = new Bot(botToken);

// 获取其他环境变量
const supportGroupId = getEnv("SUPPORT_GROUP_ID");
const redisHost = getEnv("REDIS_HOST", "localhost");
const redisPort = getEnv("REDIS_PORT", "6379");

log.debug("SUPPORT_GROUP_ID : ", supportGroupId);
log.debug("REDIS_HOST : ", redisHost);
log.debug("REDIS_PORT : ", redisPort);

//waiting some time after set the env
await new Promise(resolve => setTimeout(resolve, 5000));
// Redis connection

// Redis连接配置增强
const redis = await connect({
  hostname: redisHost,
  port: Number(redisPort),
  maxRetryCount: 10,
  retryInterval: 1000,
});

// 添加Redis连接监控
let isRedisHealthy = true;
setInterval(async () => {
  try {
    await redis.ping();
    if (!isRedisHealthy) {
      log.info("✅ Redis connection recovered");
      isRedisHealthy = true;
    }
  } catch (error) {
    if (isRedisHealthy) {
      log.error("❌ Redis connection lost:", error);
      isRedisHealthy = false;
    }
  }
}, 30000); // 每30秒检查Redis连接


// Use old version RedisAdapter (must use instance field)
// 更新会话超时时间为7天（活跃用户）
const redisSession = new RedisAdapter({
  instance: redis,
  ttl: 7 * 24 * 3600, // 7天
  autoParseDates: false,
});

// Session 中间件（结合 Redis 存储）
bot.use(session({ initial: () => ({}), storage: redisSession }));

// 注入 Redis 给所有模块

setCartRedis(redis);
setBTCRedis(redis);  // 添加 BTC 支付模块的 Redis 初始化
setTokenManagerRedis(redis);  // 添加 Token 管理器的 Redis 初始化
setSessionManagerRedis(redis);  // 添加 Session 管理器的 Redis 初始化
setShopRedis(redis);  // 添加 Shop 路由模块的 Redis 初始化（包含 apiauth）
//setProductRedis(redis);

// register middleware and command modules
// bot.use(authMiddleware); // 如不启用可以注释掉


registerShopRoutes(bot);

setupStartCommand(bot);

// register support module

await setupSupportCommands(bot);
setSupportRedis(redis); // inject Redis instance
registerSupportRoutes(bot); // register support module

registerSupportCommands(bot);// register support commands

bot.use(cartCommands);
//bot.use(productsCommands);
bot.use(startCommand);


// use messageRouter to handle message
bot.use(messageRouter);

/*
bot.command("start", async (ctx) => {
  await ctx.reply("🍓 Welcome to the Fruit Shop Bot! Use /products to browse.");
});*/

// Bot状态监控
let isBotRunning = false;
let lastBotActivity = Date.now();
let lastHeartbeat = Date.now(); // 最后心跳时间
let botRestartAttempts = 0;
const MAX_RESTART_ATTEMPTS = 3;
const HEARTBEAT_INTERVAL = 30000; // 30秒心跳间隔
const CONNECTION_TIMEOUT = 90000; // 90秒无心跳视为断线
const ACTIVITY_TIMEOUT = 1800000; // 30分钟无任何活动检测长轮询状态（适合低流量环境）

// 强制重启Bot - 完全重新初始化
async function forceRestartBot() {
  log.warn("🔄 Force restarting bot - complete reinitialization");
  
  try {
    // 1. 彻底停止当前Bot
    if (isBotRunning) {
      log.debug("🛑 Stopping current bot instance...");
      try {
        await bot.stop();
      } catch (stopError) {
        log.debug("Bot stop error (expected):", stopError);
      }
      isBotRunning = false;
    }
    
    // 2. 等待一段时间确保资源释放
    log.debug("⏳ Waiting for resource cleanup...");
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    // 3. 重新启动Bot
    log.debug("🚀 Starting new bot instance...");
    
    // 不使用 await，让 bot.start() 异步运行
    bot.start().then(() => {
      log.info("✅ Bot long polling restarted gracefully");
    }).catch((error) => {
      log.error("❌ Bot restart long polling error:", error);
      isBotRunning = false;
    });
    
    // 给重启一点时间，然后设置为运行状态
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // 4. 更新状态
    isBotRunning = true;
    lastBotActivity = Date.now();
    lastHeartbeat = Date.now(); // 重置心跳时间
    botRestartAttempts = 0;
    consecutiveNetworkErrors = 0;
    
    log.info("✅ Bot force restart completed and set as running");
    return true;
    
  } catch (error) {
    log.error("❌ Bot force restart failed:", error);
    isBotRunning = false;
    botRestartAttempts++;
    return false;
  }
}

// 心跳检测函数 - 发送轻量级API请求测试连接
async function sendHeartbeat(): Promise<boolean> {
  try {
    const startTime = Date.now();
    await bot.api.getMe();
    const responseTime = Date.now() - startTime;
    
    lastHeartbeat = Date.now();
    log.debug(`💓 Heartbeat successful (${responseTime}ms)`);
    
    if (responseTime > 5000) {
      log.warn(`⚠️ Slow heartbeat response: ${responseTime}ms`);
    }
    
    return true;
  } catch (error) {
    log.error("💔 Heartbeat failed:", error);
    return false;
  }
}

// 检查长轮询连接状态
async function checkPollingConnection(): Promise<boolean> {
  const now = Date.now();
  const timeSinceHeartbeat = now - lastHeartbeat;
  const timeSinceActivity = now - lastBotActivity;
  
  log.debug(`🔍 Connection check: heartbeat=${timeSinceHeartbeat}ms ago, activity=${timeSinceActivity}ms ago`);
  
  // 1. 检查心跳超时
  if (timeSinceHeartbeat > CONNECTION_TIMEOUT) {
    log.warn(`💔 Heartbeat timeout: ${timeSinceHeartbeat}ms > ${CONNECTION_TIMEOUT}ms`);
    return false;
  }
  
  // 2. 检查长期无活动（可能表示长轮询断开）
  if (timeSinceActivity > ACTIVITY_TIMEOUT) {
    log.warn(`😴 Long inactivity detected: ${timeSinceActivity}ms > ${ACTIVITY_TIMEOUT}ms`);
    
    // 尝试发送心跳验证连接
    const heartbeatSuccess = await sendHeartbeat();
    if (!heartbeatSuccess) {
      log.error("💔 Heartbeat verification failed during inactivity check");
      return false;
    }
    
    // 心跳成功，说明连接正常，只是暂时没有用户活动
    log.info("💓 Connection OK - low activity period (this is normal for low traffic)");
    return true;
  }
  
  return true;
}

// 启动Bot并监控状态
async function startBotWithMonitoring() {
  try {
    log.info("🚀 Starting Telegram Bot...");
    
    // 不使用 await，让 bot.start() 异步运行
    bot.start().then(() => {
      log.info("✅ Bot long polling ended gracefully");
    }).catch((error) => {
      log.error("❌ Bot long polling error:", error);
      isBotRunning = false;
    });
    
    // 给 bot.start() 一点时间初始化，然后设置为运行状态
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // 设置Bot为运行状态
    isBotRunning = true;
    botRestartAttempts = 0;
    lastBotActivity = Date.now();
    lastHeartbeat = Date.now();
    log.info("✅ Telegram Bot startup completed and set as running");
    
  } catch (error) {
    log.error("❌ Failed to start Telegram Bot:", error);
    isBotRunning = false;
    throw error;
  }
}

// 定期心跳检测
setInterval(async () => {
  if (!isBotRunning) {
    log.debug("Bot not running, skipping heartbeat");
    return;
  }
  
  const heartbeatSuccess = await sendHeartbeat();
  if (!heartbeatSuccess) {
    log.warn("💔 Heartbeat failed, connection may be lost");
  }
}, HEARTBEAT_INTERVAL);

// 连接状态监控和故障恢复
setInterval(async () => {
  if (!isBotRunning) {
    log.debug("Bot not running, skipping connection check");
    return;
  }
  
  const connectionOK = await checkPollingConnection();
  
  if (!connectionOK) {
    log.error("🚨 Bot connection/polling issue detected");
    
    if (botRestartAttempts < MAX_RESTART_ATTEMPTS) {
      botRestartAttempts++;
      log.warn(`🔄 Attempting to force restart bot (attempt ${botRestartAttempts}/${MAX_RESTART_ATTEMPTS})`);
      
      const restartSuccess = await forceRestartBot();
      if (!restartSuccess) {
        log.error("❌ Force restart failed");
      }
    } else {
      log.error("🚨 Bot restart attempts exhausted, manual intervention required");
      log.error("🚨 Consider restarting the entire process");
    }
  } else {
    // 连接正常，重置重启计数
    if (botRestartAttempts > 0) {
      log.info(`🔄 Resetting restart attempts: ${botRestartAttempts} -> 0`);
      botRestartAttempts = 0;
    }
  }
}, 180000); // 每3分钟检查一次连接状态（适合低流量环境）

// 拦截所有消息以更新活动时间和心跳时间
bot.use(async (ctx, next) => {
  lastBotActivity = Date.now();
  lastHeartbeat = Date.now(); // 收到消息也更新心跳时间
  
  // 当收到第一条消息时，确保Bot状态为运行状态
  if (!isBotRunning) {
    log.info("✅ Bot is now actively processing messages, setting isBotRunning = true");
    isBotRunning = true;
    botRestartAttempts = 0; // 重置重启尝试计数
  }
  
  await next();
});

// 启动Bot
await startBotWithMonitoring();

// 网络错误计数器
let consecutiveNetworkErrors = 0;
const MAX_CONSECUTIVE_ERRORS = 5;

// 判断是否为网络相关错误
function isNetworkError(error: any): boolean {
  const errorMessage = error?.message?.toLowerCase() || '';
  return errorMessage.includes('network') || 
         errorMessage.includes('connection') || 
         errorMessage.includes('timeout') || 
         errorMessage.includes('econnreset') ||
         errorMessage.includes('enotfound') ||
         error?.code === 'NETWORK_ERROR';
}

bot.catch(async (err) => {
  log.error("🤖 Bot caught an error:", err);
  
  // 检查是否为网络错误
  if (isNetworkError(err)) {
    consecutiveNetworkErrors++;
    log.warn(`🌐 Network error detected (${consecutiveNetworkErrors}/${MAX_CONSECUTIVE_ERRORS})`);
    
    // 立即触发Bot连接检查
    lastBotActivity = 0; // 强制触发下次检查
    
    if (consecutiveNetworkErrors >= MAX_CONSECUTIVE_ERRORS) {
      log.error("🚨 Too many consecutive network errors, attempting bot restart...");
      
      if (botRestartAttempts < MAX_RESTART_ATTEMPTS) {
        botRestartAttempts++;
        log.warn(`🔄 Immediate bot restart due to network errors (attempt ${botRestartAttempts}/${MAX_RESTART_ATTEMPTS})`);
        
        try {
          await bot.stop();
          isBotRunning = false;
          await new Promise(resolve => setTimeout(resolve, 3000)); // 等待3秒
          await startBotWithMonitoring();
          consecutiveNetworkErrors = 0; // 重启成功后重置错误计数
          lastHeartbeat = Date.now(); // 重置心跳时间
        } catch (restartError) {
          log.error("❌ Emergency bot restart failed:", restartError);
        }
      } else {
        log.error("🚨 All restart attempts exhausted due to network errors");
      }
    }
  } else {
    // 重置网络错误计数器（非网络错误）
    consecutiveNetworkErrors = 0;
  }
});

// 定期重置错误计数器
setInterval(() => {
  if (consecutiveNetworkErrors > 0) {
    log.debug(`🔄 Resetting network error count: ${consecutiveNetworkErrors} -> 0`);
    consecutiveNetworkErrors = 0;
  }
}, 300000); // 5分钟重置一次

// 主动健康检查 - 定期测试Bot的Telegram API连接
setInterval(async () => {
  if (!isBotRunning) {
    log.debug("Bot not running, skipping health check");
    return;
  }

  try {
    // 测试基本的API调用
    const startTime = Date.now();
    await bot.api.getMe();
    const responseTime = Date.now() - startTime;
    
    log.debug(`✅ Bot health check passed (${responseTime}ms)`);
    
    // 如果响应时间过长，可能表示连接有问题
    if (responseTime > 10000) { // 10秒
      log.warn(`⚠️ Slow API response detected: ${responseTime}ms`);
    }
    
    // 重置重启尝试计数器（健康检查成功）
    if (botRestartAttempts > 0) {
      log.info(`🔄 Resetting restart attempts: ${botRestartAttempts} -> 0`);
      botRestartAttempts = 0;
    }
    
  } catch (error) {
    log.error("❌ Bot health check failed:", error);
    
    // 健康检查失败，标记Bot为非活动状态以触发重启检查
    lastBotActivity = 0;
    
    // 如果是网络错误，增加网络错误计数
    if (isNetworkError(error)) {
      consecutiveNetworkErrors++;
      log.warn(`🌐 Health check network error (${consecutiveNetworkErrors}/${MAX_CONSECUTIVE_ERRORS})`);
    }
  }
}, 120000); // 每2分钟进行一次主动健康检查

log.info("🎯 Bot monitoring system initialized");
log.info("📊 Monitoring intervals:");
log.info("   - Bot activity check: 1 minute");
log.info("   - Health check: 2 minutes");
log.info("   - Error counter reset: 5 minutes");
