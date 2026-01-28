import { log } from "../utils/logger.ts";
/**
 * 环境变量加载模块测试
 */

import { loadEnv, getEnv, getRequiredEnv, getCurrentEnvironment, hasEnv } from "./env_loader.ts";

// 测试函数
async function testEnvLoader() {
  log.debug("🧪 开始测试环境变量加载模块...\n");

  try {
    // 测试 1: 基本加载功能
    log.debug("📋 测试 1: 基本加载功能");
    const envVars = await loadEnv({ environment: 'dev', verbose: true });
    log.info("✅ 环境变量加载成功，变量数量:", Object.keys(envVars).length);
    log.debug("当前环境:", getCurrentEnvironment());
    log.debug();

    // 测试 2: 获取环境变量
    log.debug("📋 测试 2: 获取环境变量");
    const botToken = getEnv('BOT_TOKEN');
    const redisHost = getEnv('REDIS_HOST', 'localhost');
    log.debug("BOT_TOKEN:", botToken ? "已设置" : "未设置");
    log.debug("REDIS_HOST:", redisHost);
    log.debug();

    // 测试 3: 检查环境变量是否存在
    log.debug("📋 测试 3: 检查环境变量是否存在");
    log.debug("BOT_TOKEN 存在:", hasEnv('BOT_TOKEN'));
    log.debug("NON_EXISTENT_VAR 存在:", hasEnv('NON_EXISTENT_VAR'));
    log.debug();

    // 测试 4: 获取必需的环境变量
    log.debug("📋 测试 4: 获取必需的环境变量");
    try {
      const requiredToken = getRequiredEnv('BOT_TOKEN');
      log.info("✅ 必需的环境变量获取成功");
    } catch (error) {
      log.debug("❌ 必需的环境变量获取失败:", error.message);
    }
    log.debug();

    // 测试 5: 强制重新加载
    log.debug("📋 测试 5: 强制重新加载");
    await loadEnv({ environment: 'dev', force: true, verbose: true });
    log.info("✅ 强制重新加载成功");
    log.debug();

    // 测试 6: 自定义文件路径
    log.debug("📋 测试 6: 自定义文件路径");
    try {
      await loadEnv({ envFilePath: 'envfile0714', verbose: true });
      log.info("✅ 自定义文件路径加载成功");
    } catch (error) {
      log.debug("❌ 自定义文件路径加载失败:", error.message);
    }
    log.debug();

    log.debug("🎉 所有测试完成！");

  } catch (error) {
    log.error("❌ 测试过程中出现错误:", error);
  }
}

// 如果直接运行此文件
if (import.meta.main) {
  await testEnvLoader();
}

export { testEnvLoader }; 