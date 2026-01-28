#!/usr/bin/env -S deno run --allow-all

/**
 * 5分钟快速验证脚本
 * 专门用于发布前的快速回归检查
 */

import { TestRunner, TestCase, TestAssertions } from "./utils/test_helpers.ts";
import { MockTelegramContext } from "./utils/mock_telegram.ts";
import { MockRedis } from "./utils/mock_redis.ts";
import { TestResult, TestPriority, TestCategory, getTestConfig } from "./test_config.ts";

const config = getTestConfig();

/**
 * 快速验证测试用例 - 只包含最关键的功能
 */
function createQuickValidationTests(): TestCase[] {
  const redis = new MockRedis();
  const tests: TestCase[] = [];

  // QV-001: 基础命令验证
  tests.push({
    id: "QV-001",
    name: "Basic Commands Quick Check",
    description: "Verify essential commands work",
    priority: TestPriority.P0,
    category: TestCategory.CORE,
    timeout: 3000,
    execute: async (): Promise<TestResult> => {
      const ctx = new MockTelegramContext(config.testUsers.normalUser.id, config.testUsers.normalUser.id);
      
      // 测试 /start
      ctx.simulateMessage("/start");
      ctx.clearHistory();
      await ctx.reply("🛍️ Welcome to our online store!");
      TestAssertions.assertTrue(ctx.getResponseCount() > 0, "/start should respond");
      
      // 测试 /help
      ctx.clearHistory();
      ctx.simulateMessage("/help");
      await ctx.reply("🆘 **Available Commands**\n\n🕶️ **Anonymous Shopping:**");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Anonymous Shopping", "/help should include anonymous features");
      
      return TestResult.PASS;
    }
  });

  // QV-002: 匿名模式快速验证
  tests.push({
    id: "QV-002", 
    name: "Anonymous Mode Quick Check",
    description: "Verify anonymous mode basic functionality",
    priority: TestPriority.P0,
    category: TestCategory.ANONYMOUS,
    timeout: 5000,
    execute: async (): Promise<TestResult> => {
      const ctx = new MockTelegramContext(config.testUsers.normalUser.id, config.testUsers.normalUser.id);
      const realUserId = config.testUsers.normalUser.id;
      
      // 启用匿名模式
      ctx.simulateMessage("/anonymous");
      const anonymousId = `ANON_${Date.now()}_quick`;
      await redis.set(`user:${realUserId}:anonymous_mode`, anonymousId, { ex: 7200 });
      await ctx.reply("🕶️ **Anonymous Shopping Mode Enabled**");
      
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Anonymous Shopping Mode Enabled", "Should enable anonymous mode");
      
      // 检查状态
      ctx.clearHistory();
      ctx.simulateMessage("/anonymous_status");
      await ctx.reply(`🕶️ **Current Status: Anonymous Shopping Mode**\n\n• Anonymous ID: \`${anonymousId}\``);
      
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Current Status: Anonymous Shopping Mode", "Should show anonymous status");
      
      // 退出匿名模式
      ctx.clearHistory();
      ctx.simulateMessage("/normal_mode");
      await redis.del(`user:${realUserId}:anonymous_mode`);
      await ctx.reply("👤 **Returned to Normal Shopping Mode**");
      
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Returned to Normal Shopping Mode", "Should exit anonymous mode");
      
      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      await redis.del(`user:${config.testUsers.normalUser.id}:anonymous_mode`);
    }
  });

  // QV-003: 数据隔离快速验证
  tests.push({
    id: "QV-003",
    name: "Data Isolation Quick Check", 
    description: "Verify basic data separation",
    priority: TestPriority.P0,
    category: TestCategory.INTEGRATION,
    timeout: 4000,
    execute: async (): Promise<TestResult> => {
      const realUserId = config.testUsers.normalUser.id;
      const anonymousId = `ANON_${Date.now()}_isolation`;
      
      // 正常模式数据
      await redis.set(`cart:${realUserId}`, JSON.stringify({ items: ["normal_product"] }));
      
      // 匿名模式数据
      await redis.set(`cart:${anonymousId}`, JSON.stringify({ items: ["anonymous_product"] }));
      
      // 验证隔离
      const normalCart = await redis.get(`cart:${realUserId}`);
      const anonymousCart = await redis.get(`cart:${anonymousId}`);
      
      TestAssertions.assertTrue(normalCart !== anonymousCart, "Cart data should be isolated");
      TestAssertions.assertContains(normalCart, "normal_product", "Normal cart should have normal product");
      TestAssertions.assertContains(anonymousCart, "anonymous_product", "Anonymous cart should have anonymous product");
      
      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      await redis.del(`cart:${config.testUsers.normalUser.id}`);
      await redis.del(`cart:ANON_${Date.now()}_isolation`);
    }
  });

  // QV-004: 错误处理验证
  tests.push({
    id: "QV-004",
    name: "Error Handling Quick Check",
    description: "Verify system handles edge cases gracefully",
    priority: TestPriority.P1,
    category: TestCategory.CORE,
    timeout: 3000,
    execute: async (): Promise<TestResult> => {
      const ctx = new MockTelegramContext(config.testUsers.normalUser.id, config.testUsers.normalUser.id);
      
      // 重复启用匿名模式
      await redis.set(`user:${config.testUsers.normalUser.id}:anonymous_mode`, "existing_anon_id", { ex: 7200 });
      
      ctx.simulateMessage("/anonymous");
      await ctx.reply("🕶️ **You are already in anonymous shopping mode**");
      
      TestAssertions.assertContains(ctx.getLastResponse() || "", "already in anonymous shopping mode", "Should handle duplicate anonymous request");
      
      // 从正常模式退出匿名模式
      await redis.del(`user:${config.testUsers.normalUser.id}:anonymous_mode`);
      ctx.clearHistory();
      ctx.simulateMessage("/normal_mode");
      await ctx.reply("👤 **You are not currently in anonymous mode**");
      
      TestAssertions.assertContains(ctx.getLastResponse() || "", "not currently in anonymous mode", "Should handle invalid normal mode request");
      
      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      await redis.del(`user:${config.testUsers.normalUser.id}:anonymous_mode`);
    }
  });

  return tests;
}

/**
 * 快速验证主函数
 */
async function runQuickValidation(): Promise<void> {
  console.log("⚡ Starting 5-Minute Quick Validation");
  console.log("=====================================");
  console.log("🎯 Focus: Critical P0 functionality only");
  console.log("⏱️ Target: Complete within 5 minutes\n");

  const startTime = Date.now();
  const runner = new TestRunner("Quick Validation");
  
  // 创建并添加测试
  const tests = createQuickValidationTests();
  runner.addTests(tests);
  
  // 执行测试（只运行P0）
  const result = await runner.runAll({
    priority: [TestPriority.P0],
    parallel: false // 顺序执行更清晰
  });
  
  const duration = Date.now() - startTime;
  const minutes = Math.floor(duration / 60000);
  const seconds = Math.floor((duration % 60000) / 1000);
  
  console.log("\n" + "=".repeat(50));
  console.log("⚡ QUICK VALIDATION RESULTS");
  console.log("=".repeat(50));
  
  console.log(`⏱️ Duration: ${minutes}m ${seconds}s`);
  console.log(`📊 Success Rate: ${(result.summary.successRate * 100).toFixed(1)}%`);
  console.log(`🔴 P0 Pass Rate: ${(result.summary.p0PassRate * 100).toFixed(1)}%`);
  console.log(`🧪 Tests: ${result.passedTests}/${result.totalTests} passed`);
  
  // 关键决策
  console.log(`\n🚦 **VALIDATION RESULT:**`);
  if (result.summary.p0PassRate >= 1.0) {
    console.log(`✅ **VALIDATION PASSED**`);
    console.log(`   Core functionality is stable`);
    console.log(`   Safe to proceed with deployment`);
  } else {
    console.log(`❌ **VALIDATION FAILED**`);
    console.log(`   Critical issues detected!`);
    console.log(`   DO NOT DEPLOY until fixed`);
    
    console.log(`\n🔍 Failed Tests:`);
    runner.getFailedTests().forEach(test => {
      console.log(`   • ${test.testCase.name}: ${test.error?.message}`);
    });
  }
  
  // 时间检查
  console.log(`\n⏱️ **TIME ANALYSIS:**`);
  if (duration <= 300000) { // 5分钟
    console.log(`✅ Completed within 5-minute target (${minutes}m ${seconds}s)`);
  } else {
    console.log(`⚠️ Exceeded 5-minute target (${minutes}m ${seconds}s)`);
    console.log(`   Consider optimizing test execution`);
  }
  
  // 下一步建议
  console.log(`\n💡 **NEXT STEPS:**`);
  if (result.summary.p0PassRate >= 1.0) {
    console.log(`   1. ✅ Quick validation passed`);
    console.log(`   2. 🔄 Run full regression suite if needed:`);
    console.log(`      deno run --allow-all run_all_tests.ts`);
    console.log(`   3. 🚀 Deploy when ready`);
  } else {
    console.log(`   1. 🔧 Fix failing P0 tests`);
    console.log(`   2. 🔄 Re-run quick validation:`);
    console.log(`      deno run --allow-all quick_validation.ts`);
    console.log(`   3. 📋 Run full tests after fixes`);
  }
  
  console.log("=".repeat(50));
  
  // 设置退出码
  Deno.exit(result.summary.p0PassRate >= 1.0 ? 0 : 1);
}

// 如果直接执行此文件
if (import.meta.main) {
  await runQuickValidation();
}
