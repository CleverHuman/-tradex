import { log } from "../utils/logger.ts";
/**
 * 迁移脚本：将现有项目迁移到新的环境变量加载模块
 */

import { loadEnv, getEnv, getRequiredEnv } from "./env_loader.ts";

/**
 * 迁移现有项目到新的环境变量加载模块
 */
export async function migrateToEnvLoader() {
  log.info("🔄 开始迁移到新的环境变量加载模块...\n");

  try {
    // 步骤 1: 加载环境变量
    log.debug("📋 步骤 1: 加载环境变量");
    const envVars = await loadEnv({ 
      environment: 'dev', 
      verbose: true 
    });
    log.info("✅ 环境变量加载完成\n");

    // 步骤 2: 验证关键环境变量
    log.debug("📋 步骤 2: 验证关键环境变量");
    const requiredVars = ['BOT_TOKEN', 'REDIS_HOST', 'REDIS_PORT'];
    
    for (const varName of requiredVars) {
      const value = getEnv(varName);
      if (value) {
        log.info(`✅ ${varName}: 已设置`);
      } else {
        log.debug(`⚠️  ${varName}: 未设置`);
      }
    }
    log.debug();

    // 步骤 3: 展示如何使用新的 API
    log.debug("📋 步骤 3: 展示新的 API 使用方式");
    
    // 获取必需的环境变量
    try {
      const botToken = getRequiredEnv('BOT_TOKEN');
      log.info("✅ 获取必需的环境变量成功");
    } catch (error) {
      log.debug("❌ 获取必需的环境变量失败:", error.message);
    }

    // 获取带默认值的环境变量
    const redisHost = getEnv('REDIS_HOST', 'localhost');
    const redisPort = getEnv('REDIS_PORT', '6379');
    log.debug(`Redis 配置: ${redisHost}:${redisPort}`);

    // 检查环境变量是否存在
    const hasBotToken = envVars.hasOwnProperty('BOT_TOKEN');
    log.debug(`BOT_TOKEN 存在: ${hasBotToken}`);
    log.debug();

    // 步骤 4: 展示如何在 mod.ts 中使用
    log.debug("📋 步骤 4: 在 mod.ts 中的使用方式");
    log.debug(`
// 原来的代码：
import { load } from "https://deno.land/std@0.223.0/dotenv/mod.ts";
const env = await load();
const bot = new Bot(env["BOT_TOKEN"]);
Deno.env.set("API_BASE_URL", env["API_BASE_URL"]);

// 迁移后的代码：
import { loadEnv } from "./utils/env_loader.ts";
await loadEnv({ environment: 'dev' });
const bot = new Bot(Deno.env.get("BOT_TOKEN")!);
// 环境变量已经自动设置到 Deno.env，无需手动设置
    `);

    log.debug("🎉 迁移完成！");
    log.debug("\n📝 下一步：");
    log.debug("1. 更新 mod.ts 文件使用新的环境变量加载模块");
    log.debug("2. 创建对应环境的 .env 文件");
    log.debug("3. 测试所有功能正常工作");

  } catch (error) {
    log.error("❌ 迁移过程中出现错误:", error);
  }
}

/**
 * 展示如何在不同环境中使用
 */
export async function showMultiEnvironmentUsage() {
  log.debug("🌍 多环境使用示例\n");

  const environments = ['dev', 'test', 'staging', 'prod'] as const;

  for (const env of environments) {
    try {
      log.debug(`📋 加载 ${env} 环境:`);
      await loadEnv({ 
        environment: env, 
        force: true, 
        verbose: false 
      });
      
      const botToken = getEnv('BOT_TOKEN');
      const redisHost = getEnv('REDIS_HOST', 'localhost');
      
      log.debug(`  - BOT_TOKEN: ${botToken ? '已设置' : '未设置'}`);
      log.debug(`  - REDIS_HOST: ${redisHost}`);
      log.debug();
    } catch (error) {
      log.debug(`  - ❌ 加载失败: ${error.message}`);
      log.debug();
    }
  }
}

// 如果直接运行此文件
if (import.meta.main) {
  await migrateToEnvLoader();
  log.debug("\n" + "=".repeat(50) + "\n");
  await showMultiEnvironmentUsage();
} 