#!/usr/bin/env -S deno run --allow-all

/**
 * 数据隔离测试 - 验证匿名和正常模式下的数据完全隔离
 * 这是匿名功能的核心安全测试，确保用户隐私得到保护
 */

import { TestRunner, TestCase, TestAssertions, TestDataGenerator } from "../utils/test_helpers.ts";
import { MockTelegramContext } from "../utils/mock_telegram.ts";
import { MockRedis } from "../utils/mock_redis.ts";
import { TestResult, TestPriority, TestCategory, getTestConfig } from "../test_config.ts";

const config = getTestConfig();

/**
 * 模拟购物车操作
 */
class MockCartOperations {
  static async addToCart(userId: string, redis: MockRedis, productData: any): Promise<void> {
    const cartKey = `cart:${userId}`;
    const existingCart = await redis.get(cartKey) || { items: [] };
    
    if (typeof existingCart === 'string') {
      existingCart = JSON.parse(existingCart);
    }
    
    existingCart.items.push(productData);
    await redis.set(cartKey, JSON.stringify(existingCart));
  }

  static async getCart(userId: string, redis: MockRedis): Promise<any> {
    const cartKey = `cart:${userId}`;
    const cartData = await redis.get(cartKey);
    return cartData ? (typeof cartData === 'string' ? JSON.parse(cartData) : cartData) : { items: [] };
  }

  static async clearCart(userId: string, redis: MockRedis): Promise<void> {
    const cartKey = `cart:${userId}`;
    await redis.del(cartKey);
  }
}

/**
 * 模拟用户地址操作
 */
class MockAddressOperations {
  static async setAddress(userId: string, redis: MockRedis, address: any): Promise<void> {
    const addressKey = `user:${userId}:address`;
    await redis.set(addressKey, JSON.stringify(address));
  }

  static async getAddress(userId: string, redis: MockRedis): Promise<any> {
    const addressKey = `user:${userId}:address`;
    const addressData = await redis.get(addressKey);
    return addressData ? (typeof addressData === 'string' ? JSON.parse(addressData) : addressData) : null;
  }
}

/**
 * 模拟匿名会话管理
 */
class MockAnonymousSession {
  static async enableAnonymousMode(realUserId: number, redis: MockRedis): Promise<string> {
    const anonymousId = TestDataGenerator.generateAnonymousId();
    await redis.set(`user:${realUserId}:anonymous_mode`, anonymousId, { ex: 7200 });
    
    // 清除现有数据（模拟真实行为）
    await redis.del(`cart:${realUserId}`);
    await redis.del(`shipping:${realUserId}`);
    await redis.del(`user:${realUserId}:address`);
    
    return anonymousId;
  }

  static async disableAnonymousMode(realUserId: number, redis: MockRedis): Promise<void> {
    const anonymousId = await redis.get(`user:${realUserId}:anonymous_mode`);
    if (anonymousId) {
      await redis.del(`user:${realUserId}:anonymous_mode`);
      await redis.cleanupAnonymousData(anonymousId);
    }
  }

  static async getCurrentUserId(realUserId: number, redis: MockRedis): Promise<string> {
    const anonymousId = await redis.get(`user:${realUserId}:anonymous_mode`);
    return anonymousId || realUserId.toString();
  }
}

/**
 * 创建数据隔离测试用例
 */
function createDataIsolationTests(redis: MockRedis): TestCase[] {
  const tests: TestCase[] = [];

  // TC-D001: 购物车数据隔离测试
  tests.push({
    id: "TC-D001",
    name: "Shopping Cart Data Isolation",
    description: "Verify cart data is completely isolated between normal and anonymous modes",
    priority: TestPriority.P0,
    category: TestCategory.INTEGRATION,
    execute: async (): Promise<TestResult> => {
      const realUserId = config.testUsers.normalUser.id;
      
      // Step 1: 正常模式下添加产品A
      const productA = config.testData.products[0];
      await MockCartOperations.addToCart(realUserId.toString(), redis, productA);
      
      const normalCart = await MockCartOperations.getCart(realUserId.toString(), redis);
      TestAssertions.assertEquals(normalCart.items.length, 1, "Normal mode cart should have 1 item");
      TestAssertions.assertEquals(normalCart.items[0].id, productA.id, "Should be product A");

      // Step 2: 切换到匿名模式
      const anonymousId = await MockAnonymousSession.enableAnonymousMode(realUserId, redis);
      
      // Step 3: 匿名模式下添加产品B
      const productB = config.testData.products[1];
      await MockCartOperations.addToCart(anonymousId, redis, productB);
      
      const anonymousCart = await MockCartOperations.getCart(anonymousId, redis);
      TestAssertions.assertEquals(anonymousCart.items.length, 1, "Anonymous cart should have 1 item");
      TestAssertions.assertEquals(anonymousCart.items[0].id, productB.id, "Should be product B");

      // Step 4: 验证数据隔离
      const normalCartAfter = await MockCartOperations.getCart(realUserId.toString(), redis);
      TestAssertions.assertEquals(normalCartAfter.items.length, 0, "Normal cart should be empty after anonymous switch");

      // Step 5: 切换回正常模式
      await MockAnonymousSession.disableAnonymousMode(realUserId, redis);
      
      // Step 6: 验证正常模式数据恢复，匿名数据清除
      const finalNormalCart = await MockCartOperations.getCart(realUserId.toString(), redis);
      TestAssertions.assertEquals(finalNormalCart.items.length, 0, "Normal cart should remain empty");
      
      const finalAnonymousCart = await MockCartOperations.getCart(anonymousId, redis);
      TestAssertions.assertEquals(finalAnonymousCart.items.length, 0, "Anonymous cart should be cleaned up");

      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      await redis.del(`cart:${config.testUsers.normalUser.id}`);
      await redis.del(`user:${config.testUsers.normalUser.id}:anonymous_mode`);
    }
  });

  // TC-D002: 用户地址数据隔离测试
  tests.push({
    id: "TC-D002",
    name: "User Address Data Isolation",
    description: "Verify address data is isolated between normal and anonymous modes",
    priority: TestPriority.P1,
    category: TestCategory.INTEGRATION,
    execute: async (): Promise<TestResult> => {
      const realUserId = config.testUsers.normalUser.id;
      
      // Step 1: 正常模式设置地址
      const normalAddress = {
        name: "John Doe",
        street: "123 Main St",
        city: "Sydney",
        state: "NSW",
        postcode: "2000"
      };
      await MockAddressOperations.setAddress(realUserId.toString(), redis, normalAddress);
      
      const savedNormalAddress = await MockAddressOperations.getAddress(realUserId.toString(), redis);
      TestAssertions.assertEquals(savedNormalAddress.name, normalAddress.name, "Normal address should be saved");

      // Step 2: 切换到匿名模式
      const anonymousId = await MockAnonymousSession.enableAnonymousMode(realUserId, redis);
      
      // Step 3: 匿名模式设置不同地址
      const anonymousAddress = {
        name: "Anonymous User",
        street: "456 Privacy St",
        city: "Melbourne", 
        state: "VIC",
        postcode: "3000"
      };
      await MockAddressOperations.setAddress(anonymousId, redis, anonymousAddress);
      
      const savedAnonymousAddress = await MockAddressOperations.getAddress(anonymousId, redis);
      TestAssertions.assertEquals(savedAnonymousAddress.name, anonymousAddress.name, "Anonymous address should be saved");

      // Step 4: 验证地址隔离
      const normalAddressCheck = await MockAddressOperations.getAddress(realUserId.toString(), redis);
      TestAssertions.assertTrue(normalAddressCheck === null, "Normal address should be cleared during anonymous switch");

      // Step 5: 切换回正常模式
      await MockAnonymousSession.disableAnonymousMode(realUserId, redis);
      
      // Step 6: 验证匿名地址已清除
      const finalAnonymousAddress = await MockAddressOperations.getAddress(anonymousId, redis);
      TestAssertions.assertTrue(finalAnonymousAddress === null, "Anonymous address should be cleaned up");

      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      await redis.del(`user:${config.testUsers.normalUser.id}:address`);
      await redis.del(`user:${config.testUsers.normalUser.id}:anonymous_mode`);
    }
  });

  // TC-D003: 多用户并发隔离测试
  tests.push({
    id: "TC-D003",
    name: "Multi-User Concurrent Isolation",
    description: "Verify data isolation works correctly with multiple users in different modes",
    priority: TestPriority.P1,
    category: TestCategory.INTEGRATION,
    execute: async (): Promise<TestResult> => {
      const user1Id = TestDataGenerator.generateUserId();
      const user2Id = TestDataGenerator.generateUserId();
      
      // User 1: 正常模式添加产品
      const product1 = config.testData.products[0];
      await MockCartOperations.addToCart(user1Id.toString(), redis, product1);
      
      // User 2: 匿名模式添加产品
      const user2AnonymousId = await MockAnonymousSession.enableAnonymousMode(user2Id, redis);
      const product2 = config.testData.products[1];
      await MockCartOperations.addToCart(user2AnonymousId, redis, product2);
      
      // 验证用户1的正常模式数据
      const user1Cart = await MockCartOperations.getCart(user1Id.toString(), redis);
      TestAssertions.assertEquals(user1Cart.items.length, 1, "User 1 cart should have 1 item");
      TestAssertions.assertEquals(user1Cart.items[0].id, product1.id, "User 1 should have product 1");
      
      // 验证用户2的匿名模式数据
      const user2Cart = await MockCartOperations.getCart(user2AnonymousId, redis);
      TestAssertions.assertEquals(user2Cart.items.length, 1, "User 2 anonymous cart should have 1 item");
      TestAssertions.assertEquals(user2Cart.items[0].id, product2.id, "User 2 should have product 2");
      
      // 验证数据不会混淆
      TestAssertions.assertTrue(user1Cart.items[0].id !== user2Cart.items[0].id, "Users should have different products");
      
      // User 1 也切换到匿名模式
      const user1AnonymousId = await MockAnonymousSession.enableAnonymousMode(user1Id, redis);
      const product3 = config.testData.products[2] || config.testData.products[0]; // 取第三个产品或回到第一个
      await MockCartOperations.addToCart(user1AnonymousId, redis, product3);
      
      // 验证两个用户的匿名ID不同
      TestAssertions.assertTrue(user1AnonymousId !== user2AnonymousId, "Anonymous IDs should be different");
      
      // 验证匿名购物车也是隔离的
      const user1AnonymousCart = await MockCartOperations.getCart(user1AnonymousId, redis);
      const user2AnonymousCartCheck = await MockCartOperations.getCart(user2AnonymousId, redis);
      
      TestAssertions.assertEquals(user1AnonymousCart.items.length, 1, "User 1 anonymous cart should have 1 item");
      TestAssertions.assertEquals(user2AnonymousCartCheck.items.length, 1, "User 2 anonymous cart should still have 1 item");
      TestAssertions.assertTrue(user1AnonymousCart.items[0].id !== user2AnonymousCartCheck.items[0].id, "Anonymous carts should be different");

      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      // 清理测试数据比较复杂，使用通配符清理
      const keys = await redis.keys("*");
      for (const key of keys) {
        if (key.includes("ANON_") || key.includes("cart:") || key.includes("user:")) {
          await redis.del(key);
        }
      }
    }
  });

  // TC-D004: Redis键命名空间隔离测试
  tests.push({
    id: "TC-D004",
    name: "Redis Key Namespace Isolation",
    description: "Verify Redis keys are properly namespaced and don't conflict",
    priority: TestPriority.P1,
    category: TestCategory.INTEGRATION,
    execute: async (): Promise<TestResult> => {
      const realUserId = config.testUsers.normalUser.id;
      
      // 启用匿名模式
      const anonymousId = await MockAnonymousSession.enableAnonymousMode(realUserId, redis);
      
      // 添加各种类型的数据
      await redis.set(`cart:${realUserId}`, "normal_cart_data");
      await redis.set(`cart:${anonymousId}`, "anonymous_cart_data");
      await redis.set(`shipping:${realUserId}`, "normal_shipping_data");
      await redis.set(`shipping:${anonymousId}`, "anonymous_shipping_data");
      await redis.set(`user:${realUserId}:address`, "normal_address_data");
      await redis.set(`user:${anonymousId}:address`, "anonymous_address_data");
      
      // 验证键的存在性和值的正确性
      const normalCart = await redis.get(`cart:${realUserId}`);
      const anonymousCart = await redis.get(`cart:${anonymousId}`);
      const normalShipping = await redis.get(`shipping:${realUserId}`);
      const anonymousShipping = await redis.get(`shipping:${anonymousId}`);
      const normalAddress = await redis.get(`user:${realUserId}:address`);
      const anonymousAddress = await redis.get(`user:${anonymousId}:address`);
      
      TestAssertions.assertEquals(normalCart, "normal_cart_data", "Normal cart data should be correct");
      TestAssertions.assertEquals(anonymousCart, "anonymous_cart_data", "Anonymous cart data should be correct");
      TestAssertions.assertEquals(normalShipping, "normal_shipping_data", "Normal shipping data should be correct");
      TestAssertions.assertEquals(anonymousShipping, "anonymous_shipping_data", "Anonymous shipping data should be correct");
      TestAssertions.assertEquals(normalAddress, "normal_address_data", "Normal address data should be correct");
      TestAssertions.assertEquals(anonymousAddress, "anonymous_address_data", "Anonymous address data should be correct");
      
      // 验证键的模式匹配
      const cartKeys = await redis.keys("cart:*");
      const shippingKeys = await redis.keys("shipping:*");
      const userKeys = await redis.keys("user:*");
      
      TestAssertions.assertTrue(cartKeys.length >= 2, "Should have at least 2 cart keys");
      TestAssertions.assertTrue(shippingKeys.length >= 2, "Should have at least 2 shipping keys");
      TestAssertions.assertTrue(userKeys.length >= 3, "Should have at least 3 user keys"); // address + anonymous_mode
      
      // 验证Redis的数据隔离功能
      const isolationResult = redis.verifyDataIsolation(realUserId, anonymousId);
      TestAssertions.assertTrue(isolationResult.isolated, `Data should be isolated: ${isolationResult.details.join(', ')}`);

      return TestResult.PASS;
    },
    cleanup: async (): Promise<void> => {
      const keys = await redis.keys("*");
      for (const key of keys) {
        await redis.del(key);
      }
    }
  });

  // TC-D005: 数据清理完整性测试
  tests.push({
    id: "TC-D005",
    name: "Data Cleanup Integrity",
    description: "Verify all anonymous data is completely cleaned up when exiting anonymous mode",
    priority: TestPriority.P0,
    category: TestCategory.INTEGRATION,
    execute: async (): Promise<TestResult> => {
      const realUserId = config.testUsers.normalUser.id;
      
      // 启用匿名模式
      const anonymousId = await MockAnonymousSession.enableAnonymousMode(realUserId, redis);
      
      // 创建各种匿名数据
      await redis.set(`cart:${anonymousId}`, JSON.stringify({ items: [config.testData.products[0]] }));
      await redis.set(`shipping:${anonymousId}`, "ESP");
      await redis.set(`user:${anonymousId}:address`, JSON.stringify({ city: "Sydney" }));
      await redis.set(`coupon:${anonymousId}`, "DISCOUNT10");
      
      // 验证数据已创建
      const cartExists = await redis.exists(`cart:${anonymousId}`);
      const shippingExists = await redis.exists(`shipping:${anonymousId}`);
      const addressExists = await redis.exists(`user:${anonymousId}:address`);
      const couponExists = await redis.exists(`coupon:${anonymousId}`);
      
      TestAssertions.assertEquals(cartExists, 1, "Anonymous cart should exist");
      TestAssertions.assertEquals(shippingExists, 1, "Anonymous shipping should exist");
      TestAssertions.assertEquals(addressExists, 1, "Anonymous address should exist");
      TestAssertions.assertEquals(couponExists, 1, "Anonymous coupon should exist");
      
      // 退出匿名模式
      await MockAnonymousSession.disableAnonymousMode(realUserId, redis);
      
      // 验证所有匿名数据已清理
      const cartExistsAfter = await redis.exists(`cart:${anonymousId}`);
      const shippingExistsAfter = await redis.exists(`shipping:${anonymousId}`);
      const addressExistsAfter = await redis.exists(`user:${anonymousId}:address`);
      const couponExistsAfter = await redis.exists(`coupon:${anonymousId}`);
      const sessionExistsAfter = await redis.exists(`user:${realUserId}:anonymous_mode`);
      
      TestAssertions.assertEquals(cartExistsAfter, 0, "Anonymous cart should be cleaned up");
      TestAssertions.assertEquals(shippingExistsAfter, 0, "Anonymous shipping should be cleaned up");
      TestAssertions.assertEquals(addressExistsAfter, 0, "Anonymous address should be cleaned up");
      TestAssertions.assertEquals(couponExistsAfter, 0, "Anonymous coupon should be cleaned up");
      TestAssertions.assertEquals(sessionExistsAfter, 0, "Anonymous session should be cleaned up");
      
      return TestResult.PASS;
    }
  });

  return tests;
}

/**
 * 运行数据隔离测试
 */
async function runDataIsolationTests(): Promise<void> {
  console.log("🔒 Starting Data Isolation Tests\n");

  const redis = new MockRedis();
  const runner = new TestRunner("Data Isolation Tests");

  // 添加测试用例
  const tests = createDataIsolationTests(redis);
  runner.addTests(tests);

  // 执行测试
  const result = await runner.runAll({
    priority: [TestPriority.P0, TestPriority.P1]
  });

  // 检查关键指标
  console.log("\n🎯 Data Privacy Assessment:");
  if (result.summary.p0PassRate < 1.0) {
    console.log("🚨 SECURITY RISK: Data isolation P0 tests failed!");
    console.log("This indicates potential privacy breaches!");
    runner.getFailedTests()
      .filter(t => t.testCase.priority === TestPriority.P0)
      .forEach(t => console.log(`  - ${t.testCase.name}: ${t.error?.message}`));
  } else {
    console.log("✅ All data isolation P0 tests passed - Privacy protection working");
  }

  if (result.summary.p1PassRate < 0.95) {
    console.log("⚠️ WARNING: Data isolation P1 test pass rate below 95%");
    console.log("Consider reviewing data handling procedures.");
  }

  // 生成报告
  if (config.environment.generateReports) {
    const report = runner.exportDetailedReport();
    await Deno.writeTextFile("tests/regression/reports/data_isolation_report.md", report);
    console.log("📄 Data isolation report saved to reports/data_isolation_report.md");
  }
}

// 如果直接执行此文件
if (import.meta.main) {
  await runDataIsolationTests();
}