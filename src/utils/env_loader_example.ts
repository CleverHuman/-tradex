import { log } from "../utils/logger.ts";
/**
 * 环境变量加载模块使用示例
 */

import { loadEnv, getEnv, getRequiredEnv, getCurrentEnvironment } from "./env_loader.ts";

// 示例 1: 基本使用 - 加载开发环境
async function example1() {
  log.debug("=== 示例 1: 基本使用 ===");
  
  // 加载开发环境变量
  const envVars = await loadEnv({ environment: 'dev' });
  log.debug("加载的环境变量:", envVars);
  log.debug("当前环境:", getCurrentEnvironment());
}

// 示例 2: 加载不同环境
async function example2() {
  log.debug("\n=== 示例 2: 加载不同环境 ===");
  
  // 加载测试环境
  await loadEnv({ environment: 'test', verbose: true });
  log.debug("测试环境变量 BOT_TOKEN:", getEnv('BOT_TOKEN'));
  
  // 强制重新加载生产环境
  await loadEnv({ environment: 'prod', force: true, verbose: true });
  log.debug("生产环境变量 BOT_TOKEN:", getEnv('BOT_TOKEN'));
}

// 示例 3: 获取必需的环境变量
async function example3() {
  log.debug("\n=== 示例 3: 获取必需的环境变量 ===");
  
  try {
    const botToken = getRequiredEnv('BOT_TOKEN');
    log.debug("BOT_TOKEN:", botToken);
  } catch (error) {
    log.error("缺少必需的环境变量:", error.message);
  }
}

// 示例 4: 自定义 .env 文件路径
async function example4() {
  log.debug("\n=== 示例 4: 自定义 .env 文件路径 ===");
  
  // 使用自定义的 .env 文件
  await loadEnv({ 
    envFilePath: 'envfile0714', 
    verbose: true 
  });
  
  log.debug("自定义文件中的 BOT_TOKEN:", getEnv('BOT_TOKEN'));
}

// 示例 5: 不导出到 Deno.env
async function example5() {
  log.debug("\n=== 示例 5: 不导出到 Deno.env ===");
  
  // 只加载环境变量但不设置到 Deno.env
  const envVars = await loadEnv({ 
    environment: 'dev', 
    exportToEnv: false,
    verbose: true 
  });
  
  log.debug("加载的环境变量对象:", envVars);
  log.debug("BOT_TOKEN in object:", envVars.BOT_TOKEN);
  log.debug("BOT_TOKEN in Deno.env:", Deno.env.get('BOT_TOKEN'));
}

// 主函数
async function main() {
  try {
    await example1();
    await example2();
    await example3();
    await example4();
    await example5();
  } catch (error) {
    log.error("示例执行出错:", error);
  }
}

// 如果直接运行此文件
if (import.meta.main) {
  await main();
}

export { main as runExamples }; 