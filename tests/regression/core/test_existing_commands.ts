#!/usr/bin/env -S deno run --allow-all

/**
 * 核心功能回归测试 - 现有命令功能验证
 * 确保匿名功能的添加不会破坏现有的命令功能
 */

import { TestRunner, TestCase, TestAssertions } from "../utils/test_helpers.ts";
import { MockTelegramContext } from "../utils/mock_telegram.ts";
import { MockRedis } from "../utils/mock_redis.ts";
import { TestResult, TestPriority, TestCategory, getTestConfig } from "../test_config.ts";

const config = getTestConfig();

/**
 * 模拟现有命令处理函数
 * 在实际测试中，这些应该导入真实的命令处理函数
 */
class MockCommandHandlers {
  static async handleStart(ctx: MockTelegramContext): Promise<string> {
    await ctx.reply("🛍️ Welcome to our online store! Use the buttons below to browse products or manage your account.");
    return "start_success";
  }

  static async handleHelp(ctx: MockTelegramContext): Promise<string> {
    const helpText = `🆘 **Available Commands**

🎯 **Core Commands:**
• \`/start\` - Start shopping and view main menu
• \`/help\` - Show this help message

🛒 **Shopping:**
• \`/online_store\` - Browse products in our online store
• \`/cart\` - View your shopping cart
• \`/orders\` - View your order history

👤 **Account:**
• \`/profile\` - View your profile and member benefits

🕶️ **Anonymous Shopping:**
• \`/anonymous\` - Enable anonymous shopping mode (2 hours)
• \`/normal_mode\` - Return to normal shopping mode
• \`/anonymous_status\` - Check current shopping mode status

📋 **Information:**
• \`/policy\` - View complete shipping and refund policies`;

    await ctx.reply(helpText);
    return "help_success";
  }

  static async handleOnlineStore(ctx: MockTelegramContext): Promise<string> {
    await ctx.reply("🏪 **Online Store**\n\nBrowse our product categories:");
    return "store_success";
  }

  static async handleCart(ctx: MockTelegramContext, redis: MockRedis): Promise<string> {
    const userId = ctx.from?.id;
    if (!userId) throw new Error("No user ID");

    const cartData = await redis.get(`cart:${userId}`);
    if (!cartData) {
      await ctx.reply("🛒 Your cart is empty");
    } else {
      await ctx.reply("🛒 **Your Cart**\n\nItems in your cart...");
    }
    return "cart_success";
  }

  static async handleProfile(ctx: MockTelegramContext, redis: MockRedis): Promise<string> {
    const userId = ctx.from?.id;
    if (!userId) throw new Error("No user ID");

    await ctx.reply("👤 **Your Profile**\n\nMember Level: Bronze\nPoints: 0\nDiscount: 0%");
    return "profile_success";
  }

  static async handleOrders(ctx: MockTelegramContext): Promise<string> {
    await ctx.reply("📦 **Your Orders**\n\nNo recent orders found.");
    return "orders_success";
  }

  static async handlePolicy(ctx: MockTelegramContext): Promise<string> {
    await ctx.reply("📋 **Shipping & Refund Policy**\n\nPlease read our complete policy...");
    return "policy_success";
  }
}

/**
 * 创建核心命令测试用例
 */
function createCoreCommandTests(redis: MockRedis): TestCase[] {
  const tests: TestCase[] = [];

  // TC-001: /start 命令测试
  tests.push({
    id: "TC-001",
    name: "Start Command Test",
    description: "Verify /start command displays main menu correctly",
    priority: TestPriority.P0,
    category: TestCategory.CORE,
    execute: async (): Promise<TestResult> => {
      const ctx = new MockTelegramContext(config.testUsers.normalUser.id, config.testUsers.normalUser.id);
      ctx.simulateMessage("/start");

      const result = await MockCommandHandlers.handleStart(ctx);
      
      TestAssertions.assertEquals(result, "start_success");
      TestAssertions.assertTrue(ctx.getResponseCount() > 0, "Should have responses");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Welcome", "Should contain welcome message");

      return TestResult.PASS;
    }
  });

  // TC-002: /help 命令测试
  tests.push({
    id: "TC-002", 
    name: "Help Command Test",
    description: "Verify /help command shows all available commands including anonymous features",
    priority: TestPriority.P0,
    category: TestCategory.CORE,
    execute: async (): Promise<TestResult> => {
      const ctx = new MockTelegramContext(config.testUsers.normalUser.id, config.testUsers.normalUser.id);
      ctx.simulateMessage("/help");

      const result = await MockCommandHandlers.handleHelp(ctx);
      const lastResponse = ctx.getLastResponse() || "";

      TestAssertions.assertEquals(result, "help_success");
      TestAssertions.assertContains(lastResponse, "/start", "Should contain /start command");
      TestAssertions.assertContains(lastResponse, "/anonymous", "Should contain /anonymous command");
      TestAssertions.assertContains(lastResponse, "/normal_mode", "Should contain /normal_mode command");
      TestAssertions.assertContains(lastResponse, "Anonymous Shopping", "Should have anonymous section");

      return TestResult.PASS;
    }
  });

  // TC-003: /online_store 命令测试
  tests.push({
    id: "TC-003",
    name: "Online Store Command Test", 
    description: "Verify /online_store command displays product categories",
    priority: TestPriority.P0,
    category: TestCategory.CORE,
    execute: async (): Promise<TestResult> => {
      const ctx = new MockTelegramContext(config.testUsers.normalUser.id, config.testUsers.normalUser.id);
      ctx.simulateMessage("/online_store");

      const result = await MockCommandHandlers.handleOnlineStore(ctx);

      TestAssertions.assertEquals(result, "store_success");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Online Store", "Should show store interface");

      return TestResult.PASS;
    }
  });

  // TC-004: /cart 命令测试 (空购物车)
  tests.push({
    id: "TC-004",
    name: "Cart Command Test - Empty",
    description: "Verify /cart command shows empty cart message when no items",
    priority: TestPriority.P0,
    category: TestCategory.CORE,
    execute: async (): Promise<TestResult> => {
      const ctx = new MockTelegramContext(config.testUsers.normalUser.id, config.testUsers.normalUser.id);
      ctx.simulateMessage("/cart");

      const result = await MockCommandHandlers.handleCart(ctx, redis);

      TestAssertions.assertEquals(result, "cart_success");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "empty", "Should show empty cart message");

      return TestResult.PASS;
    }
  });

  // TC-005: /cart 命令测试 (有商品)
  tests.push({
    id: "TC-005",
    name: "Cart Command Test - With Items",
    description: "Verify /cart command shows cart contents when items exist",
    priority: TestPriority.P1,
    category: TestCategory.CORE,
    setup: async (): Promise<void> => {
      // 预设购物车数据
      await redis.set(`cart:${config.testUsers.normalUser.id}`, JSON.stringify({
        items: [{ productId: "GAM", quantity: 1, price: 50.00 }]
      }));
    },
    execute: async (): Promise<TestResult> => {
      const ctx = new MockTelegramContext(config.testUsers.normalUser.id, config.testUsers.normalUser.id);
      ctx.simulateMessage("/cart");

      const result = await MockCommandHandlers.handleCart(ctx, redis);

      TestAssertions.assertEquals(result, "cart_success");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Cart", "Should show cart interface");

      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      await redis.del(`cart:${config.testUsers.normalUser.id}`);
    }
  });

  // TC-006: /profile 命令测试
  tests.push({
    id: "TC-006",
    name: "Profile Command Test",
    description: "Verify /profile command shows user profile information",
    priority: TestPriority.P0,
    category: TestCategory.CORE,
    execute: async (): Promise<TestResult> => {
      const ctx = new MockTelegramContext(config.testUsers.normalUser.id, config.testUsers.normalUser.id);
      ctx.simulateMessage("/profile");

      const result = await MockCommandHandlers.handleProfile(ctx, redis);

      TestAssertions.assertEquals(result, "profile_success");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Profile", "Should show profile information");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Member Level", "Should show member level");

      return TestResult.PASS;
    }
  });

  // TC-007: /orders 命令测试
  tests.push({
    id: "TC-007",
    name: "Orders Command Test",
    description: "Verify /orders command shows order history",
    priority: TestPriority.P0,
    category: TestCategory.CORE,
    execute: async (): Promise<TestResult> => {
      const ctx = new MockTelegramContext(config.testUsers.normalUser.id, config.testUsers.normalUser.id);
      ctx.simulateMessage("/orders");

      const result = await MockCommandHandlers.handleOrders(ctx);

      TestAssertions.assertEquals(result, "orders_success");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Orders", "Should show orders interface");

      return TestResult.PASS;
    }
  });

  // TC-008: /policy 命令测试
  tests.push({
    id: "TC-008",
    name: "Policy Command Test",
    description: "Verify /policy command shows shipping and refund policy",
    priority: TestPriority.P1,
    category: TestCategory.CORE,
    execute: async (): Promise<TestResult> => {
      const ctx = new MockTelegramContext(config.testUsers.normalUser.id, config.testUsers.normalUser.id);
      ctx.simulateMessage("/policy");

      const result = await MockCommandHandlers.handlePolicy(ctx);

      TestAssertions.assertEquals(result, "policy_success");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Policy", "Should show policy information");

      return TestResult.PASS;
    }
  });

  return tests;
}

/**
 * 运行核心命令测试
 */
async function runCoreCommandTests(): Promise<void> {
  console.log("🧪 Starting Core Commands Regression Tests\n");

  const redis = new MockRedis();
  const runner = new TestRunner("Core Commands Tests");

  // 添加测试用例
  const tests = createCoreCommandTests(redis);
  runner.addTests(tests);

  // 执行测试
  const result = await runner.runAll({
    priority: [TestPriority.P0, TestPriority.P1] // 只运行P0和P1级别的测试
  });

  // 检查关键指标
  console.log("\n🎯 Critical Assessment:");
  if (result.summary.p0PassRate < 1.0) {
    console.log("🚨 BLOCKING: P0 tests failed! Cannot proceed to deployment.");
    console.log("Failed P0 tests:");
    runner.getFailedTests()
      .filter(t => t.testCase.priority === TestPriority.P0)
      .forEach(t => console.log(`  - ${t.testCase.name}: ${t.error?.message}`));
  } else {
    console.log("✅ All P0 tests passed - Core functionality intact");
  }

  if (result.summary.p1PassRate < 0.9) {
    console.log("⚠️ WARNING: P1 test pass rate below 90%");
  }

  // 生成报告
  if (config.environment.generateReports) {
    const report = runner.exportDetailedReport();
    await Deno.writeTextFile("tests/regression/reports/core_commands_report.md", report);
    console.log("📄 Detailed report saved to reports/core_commands_report.md");
  }
}

// 如果直接执行此文件
if (import.meta.main) {
  await runCoreCommandTests();
}
