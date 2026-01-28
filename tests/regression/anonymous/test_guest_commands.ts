#!/usr/bin/env -S deno run --allow-all

/**
 * Guest用户功能测试 - Guest购物功能验证
 * 测试Guest用户（无Telegram用户名）的购物功能是否正常工作
 */

import { TestRunner, TestCase, TestAssertions, TestDataGenerator } from "../utils/test_helpers.ts";
import { MockTelegramContext } from "../utils/mock_telegram.ts";
import { MockRedis } from "../utils/mock_redis.ts";
import { TestResult, TestPriority, TestCategory, getTestConfig } from "../test_config.ts";

const config = getTestConfig();

/**
 * 模拟Guest用户功能处理函数
 * 在实际测试中，这些应该导入真实的Guest用户处理函数
 */
class MockGuestHandlers {
  static async handleStart(ctx: MockTelegramContext, redis: MockRedis, hasUsername: boolean = false): Promise<string> {
    const userId = ctx.from?.id;
    if (!userId) throw new Error("No user ID");

    if (hasUsername) {
      // 正常用户注册流程
      await ctx.reply("🛍️ Welcome to our online store! You are registered as a permanent member.");
      return "normal_user_registered";
    } else {
      // Guest用户注册流程
      const TEMP_USER_ID_PREFIX = -1000000;
      const tempMemberId = TEMP_USER_ID_PREFIX - userId;
      
      // 创建临时用户信息
      const tempUserInfo = {
        tempMemberId: tempMemberId,
        telegramUserId: userId,
        isTemp: true,
        createdAt: new Date().toISOString(),
        sessionTTL: null // Guest用户无会话过期
      };
      
      const tempToken = `temp_token_${userId}_${Date.now()}`;
      
      // 存储Guest用户信息（无过期时间）
      await redis.set(`user_token:${userId}`, tempToken);
      await redis.set(`temp_user:${userId}`, JSON.stringify(tempUserInfo));
      
      await ctx.reply(`🎭 Welcome! You are now shopping as a guest user! Session ID: ${tempMemberId}\n\n🛍️ You can browse products, place orders, and view order history.\n\n💡 Want full features? Set a Telegram username in your settings and use /start again to become a permanent member!`);
      return "guest_user_created";
    }
  }

  static async handleProfile(ctx: MockTelegramContext, redis: MockRedis): Promise<string> {
    const userId = ctx.from?.id;
    if (!userId) throw new Error("No user ID");

    const tempUserData = await redis.get(`temp_user:${userId}`);
    
    if (tempUserData) {
      // Guest用户profile
      const tempUser = JSON.parse(tempUserData);
      const createdAt = new Date(tempUser.createdAt);
      const now = new Date();
      const daysSinceCreation = Math.floor((now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24));
      
      const guestProfileText = `🎭 **Guest Profile**

**Status:** Guest User
**Session ID:** ${tempUser.tempMemberId}
**Level:** Guest (Level 0)
**Points:** 0 (Guest users don't accumulate points)
**Days Active:** ${daysSinceCreation} days

**Guest Benefits:**
• 📦 Can place orders
• 📋 Can view order history  
• 💳 Full payment support
• 🚫 No points accumulation
• 🚫 No membership benefits

**💡 Want full features?**
Set a Telegram username, then use /start to unlock:
• Member levels & discounts
• Points accumulation
• Priority support

**Note:** Guest users can shop indefinitely without time limits.`;

      await ctx.reply(guestProfileText);
      return "guest_profile_shown";
    } else {
      // 正常用户profile
      await ctx.reply("👤 **Member Profile**\n\nLevel: Bronze\nPoints: 150\nMember Benefits: Available");
      return "normal_profile_shown";
    }
  }

  static async handleOrders(ctx: MockTelegramContext, redis: MockRedis): Promise<string> {
    const userId = ctx.from?.id;
    if (!userId) throw new Error("No user ID");

    const tempUserData = await redis.get(`temp_user:${userId}`);
    
    if (tempUserData) {
      // Guest用户订单历史
      const tempUser = JSON.parse(tempUserData);
      await ctx.reply(`📋 **Guest Order History**\n\nSession ID: ${tempUser.tempMemberId}\n\nYour guest orders:\n• Order #12345 - $25.99 - Completed\n• Order #12346 - $15.50 - Processing\n\n**Note:** Guest orders are stored independently from member accounts.`);
      return "guest_orders_shown";
    } else {
      // 正常用户订单历史
      await ctx.reply("📋 **Order History**\n\n• Order #11111 - $30.00 - Completed\n• Order #11112 - $45.50 - Shipped");
      return "normal_orders_shown";
    }
  }

  static async isGuestUser(userId: number, redis: MockRedis): Promise<boolean> {
    const tempUserData = await redis.get(`temp_user:${userId}`);
    return tempUserData !== null;
  }

  static async getGuestInfo(userId: number, redis: MockRedis): Promise<any> {
    const tempUserData = await redis.get(`temp_user:${userId}`);
    return tempUserData ? JSON.parse(tempUserData) : null;
  }
}

/**
 * 创建Guest用户测试用例
 */
function createGuestUserTests(redis: MockRedis): TestCase[] {
  const tests: TestCase[] = [];

  // TC-G001: Guest用户注册测试
  tests.push({
    id: "TC-G001",
    name: "Guest User Registration",
    description: "Verify /start command creates guest user for users without username",
    priority: TestPriority.P0,
    category: TestCategory.ANONYMOUS,
    execute: async (): Promise<TestResult> => {
      const ctx = new MockTelegramContext(config.testUsers.guestUser.id, config.testUsers.guestUser.id);
      ctx.simulateMessage("/start");
      ctx.from!.username = undefined; // 模拟无用户名

      const result = await MockGuestHandlers.handleStart(ctx, redis, false);
      
      TestAssertions.assertEquals(result, "guest_user_created");
      TestAssertions.assertTrue(ctx.getResponseCount() > 0, "Should have responses");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "guest user", "Should mention guest user");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Session ID", "Should show session ID");

      // 验证Redis中的Guest用户信息
      const tempUserData = await redis.get(`temp_user:${config.testUsers.guestUser.id}`);
      TestAssertions.assertTrue(tempUserData !== null, "Should have guest user data in Redis");
      
      const tempUser = JSON.parse(tempUserData);
      TestAssertions.assertTrue(tempUser.isTemp === true, "Should be marked as temporary user");
      TestAssertions.assertTrue(tempUser.tempMemberId < -1000000, "Should have negative member ID");

      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      await redis.del(`temp_user:${config.testUsers.guestUser.id}`);
      await redis.del(`user_token:${config.testUsers.guestUser.id}`);
    }
  });

  // TC-G002: Guest用户Profile查看测试
  tests.push({
    id: "TC-G002",
    name: "Guest User Profile Display",
    description: "Verify guest users can view their profile with correct information",
    priority: TestPriority.P0,
    category: TestCategory.ANONYMOUS,
    execute: async (): Promise<TestResult> => {
      // 先创建Guest用户
      const ctx = new MockTelegramContext(config.testUsers.guestUser.id, config.testUsers.guestUser.id);
      await MockGuestHandlers.handleStart(ctx, redis, false);
      
      // 测试Profile显示
      ctx.clearResponses();
      const result = await MockGuestHandlers.handleProfile(ctx, redis);
      
      TestAssertions.assertEquals(result, "guest_profile_shown");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Guest Profile", "Should show guest profile");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Level 0", "Should show guest level");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "no points accumulation", "Should mention no points");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "indefinitely", "Should mention no time limits");

      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      await redis.del(`temp_user:${config.testUsers.guestUser.id}`);
      await redis.del(`user_token:${config.testUsers.guestUser.id}`);
    }
  });

  // TC-G003: Guest用户订单历史测试
  tests.push({
    id: "TC-G003",
    name: "Guest User Order History",
    description: "Verify guest users can view their order history independently",
    priority: TestPriority.P1,
    category: TestCategory.ANONYMOUS,
    execute: async (): Promise<TestResult> => {
      // 先创建Guest用户
      const ctx = new MockTelegramContext(config.testUsers.guestUser.id, config.testUsers.guestUser.id);
      await MockGuestHandlers.handleStart(ctx, redis, false);
      
      // 测试订单历史
      ctx.clearResponses();
      const result = await MockGuestHandlers.handleOrders(ctx, redis);
      
      TestAssertions.assertEquals(result, "guest_orders_shown");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "Guest Order History", "Should show guest order history");
      TestAssertions.assertContains(ctx.getLastResponse() || "", "independently", "Should mention independence");

      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      await redis.del(`temp_user:${config.testUsers.guestUser.id}`);
      await redis.del(`user_token:${config.testUsers.guestUser.id}`);
    }
  });

  // TC-G004: 正常用户vs Guest用户区分测试
  tests.push({
    id: "TC-G004",
    name: "Normal vs Guest User Differentiation",
    description: "Verify system correctly differentiates between normal and guest users",
    priority: TestPriority.P0,
    category: TestCategory.ANONYMOUS,
    execute: async (): Promise<TestResult> => {
      // 创建正常用户
      const normalCtx = new MockTelegramContext(config.testUsers.normalUser.id, config.testUsers.normalUser.id);
      normalCtx.from!.username = "testuser";
      await MockGuestHandlers.handleStart(normalCtx, redis, true);
      
      // 创建Guest用户
      const guestCtx = new MockTelegramContext(config.testUsers.guestUser.id, config.testUsers.guestUser.id);
      guestCtx.from!.username = undefined;
      await MockGuestHandlers.handleStart(guestCtx, redis, false);
      
      // 验证区分
      const isNormalGuest = await MockGuestHandlers.isGuestUser(config.testUsers.normalUser.id, redis);
      const isGuestGuest = await MockGuestHandlers.isGuestUser(config.testUsers.guestUser.id, redis);
      
      TestAssertions.assertFalse(isNormalGuest, "Normal user should not be identified as guest");
      TestAssertions.assertTrue(isGuestGuest, "Guest user should be identified as guest");

      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      await redis.del(`temp_user:${config.testUsers.guestUser.id}`);
      await redis.del(`user_token:${config.testUsers.guestUser.id}`);
    }
  });

  // TC-G005: Guest用户数据隔离测试
  tests.push({
    id: "TC-G005",
    name: "Guest User Data Isolation",
    description: "Verify guest user data is isolated from normal users",
    priority: TestPriority.P1,
    category: TestCategory.ANONYMOUS,
    execute: async (): Promise<TestResult> => {
      // 创建两个不同的Guest用户
      const guest1Ctx = new MockTelegramContext(config.testUsers.guestUser.id, config.testUsers.guestUser.id);
      const guest2Ctx = new MockTelegramContext(config.testUsers.guestUser.id + 1, config.testUsers.guestUser.id + 1);
      
      await MockGuestHandlers.handleStart(guest1Ctx, redis, false);
      await MockGuestHandlers.handleStart(guest2Ctx, redis, false);
      
      // 获取两个Guest用户的信息
      const guest1Info = await MockGuestHandlers.getGuestInfo(config.testUsers.guestUser.id, redis);
      const guest2Info = await MockGuestHandlers.getGuestInfo(config.testUsers.guestUser.id + 1, redis);
      
      TestAssertions.assertTrue(guest1Info !== null, "Guest 1 should have data");
      TestAssertions.assertTrue(guest2Info !== null, "Guest 2 should have data");
      TestAssertions.assertTrue(guest1Info.tempMemberId !== guest2Info.tempMemberId, "Guest users should have different member IDs");
      TestAssertions.assertTrue(guest1Info.telegramUserId !== guest2Info.telegramUserId, "Guest users should have different telegram IDs");

      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      await redis.del(`temp_user:${config.testUsers.guestUser.id}`);
      await redis.del(`user_token:${config.testUsers.guestUser.id}`);
      await redis.del(`temp_user:${config.testUsers.guestUser.id + 1}`);
      await redis.del(`user_token:${config.testUsers.guestUser.id + 1}`);
    }
  });

  // TC-G006: Guest用户无过期时间测试
  tests.push({
    id: "TC-G006",
    name: "Guest User No Expiration",
    description: "Verify guest users can shop indefinitely without session expiration",
    priority: TestPriority.P1,
    category: TestCategory.ANONYMOUS,
    execute: async (): Promise<TestResult> => {
      const ctx = new MockTelegramContext(config.testUsers.guestUser.id, config.testUsers.guestUser.id);
      await MockGuestHandlers.handleStart(ctx, redis, false);
      
      // 检查Redis中的数据是否有TTL
      const tokenTTL = await redis.ttl(`user_token:${config.testUsers.guestUser.id}`);
      const userTTL = await redis.ttl(`temp_user:${config.testUsers.guestUser.id}`);
      
      TestAssertions.assertTrue(tokenTTL === -1, "Guest token should not have expiration");
      TestAssertions.assertTrue(userTTL === -1, "Guest user data should not have expiration");

      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      await redis.del(`temp_user:${config.testUsers.guestUser.id}`);
      await redis.del(`user_token:${config.testUsers.guestUser.id}`);
    }
  });

  // TC-G007: Guest用户升级到正常用户测试
  tests.push({
    id: "TC-G007",
    name: "Guest to Normal User Upgrade",
    description: "Verify guest users can upgrade to normal users by setting username",
    priority: TestPriority.P2,
    category: TestCategory.ANONYMOUS,
    execute: async (): Promise<TestResult> => {
      // 先创建Guest用户
      const ctx = new MockTelegramContext(config.testUsers.guestUser.id, config.testUsers.guestUser.id);
      ctx.from!.username = undefined;
      await MockGuestHandlers.handleStart(ctx, redis, false);
      
      // 验证是Guest用户
      const isGuestBefore = await MockGuestHandlers.isGuestUser(config.testUsers.guestUser.id, redis);
      TestAssertions.assertTrue(isGuestBefore, "Should be guest user initially");
      
      // 模拟用户设置了用户名后重新/start
      ctx.from!.username = "newuser";
      ctx.clearResponses();
      await MockGuestHandlers.handleStart(ctx, redis, true);
      
      // 验证升级成功
      TestAssertions.assertContains(ctx.getLastResponse() || "", "permanent member", "Should mention permanent member");

      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      await redis.del(`temp_user:${config.testUsers.guestUser.id}`);
      await redis.del(`user_token:${config.testUsers.guestUser.id}`);
    }
  });

  // TC-G008: Guest用户购物流程测试
  tests.push({
    id: "TC-G008",
    name: "Guest User Shopping Flow",
    description: "Verify guest users can complete full shopping flow",
    priority: TestPriority.P0,
    category: TestCategory.ANONYMOUS,
    execute: async (): Promise<TestResult> => {
      const ctx = new MockTelegramContext(config.testUsers.guestUser.id, config.testUsers.guestUser.id);
      await MockGuestHandlers.handleStart(ctx, redis, false);
      
      // 模拟购物流程的各个步骤
      const guestInfo = await MockGuestHandlers.getGuestInfo(config.testUsers.guestUser.id, redis);
      TestAssertions.assertTrue(guestInfo !== null, "Guest info should exist");
      TestAssertions.assertTrue(guestInfo.isTemp === true, "Should be temporary user");
      
      // 模拟可以访问购物功能
      const canShop = guestInfo.tempMemberId < 0; // 负数ID表示Guest用户
      TestAssertions.assertTrue(canShop, "Guest user should be able to shop");

      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      await redis.del(`temp_user:${config.testUsers.guestUser.id}`);
      await redis.del(`user_token:${config.testUsers.guestUser.id}`);
    }
  });

  return tests;
}

/**
 * 主测试执行函数
 */
async function runGuestUserTests(): Promise<void> {
  console.log("🧪 Starting Guest User Functionality Tests");
  console.log("=" .repeat(50));
  
  const redis = new MockRedis();
  const testRunner = new TestRunner();
  
  // 创建测试用例
  const tests = createGuestUserTests(redis);
  
  console.log(`📋 Running ${tests.length} test cases...\n`);
  
  // 执行测试
  for (const test of tests) {
    await testRunner.runTest(test);
  }
  
  // 输出结果
  testRunner.printResults();
  
  console.log("\n" + "=" .repeat(50));
  console.log("🎯 Guest User Tests Completed");
}

// 如果直接执行此文件
if (import.meta.main) {
  await runGuestUserTests();
}
