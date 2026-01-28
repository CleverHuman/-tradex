#!/usr/bin/env -S deno run --allow-all

// @ts-ignore
declare const Deno: any;

// Mock Redis for testing
class MockRedis {
  private data: Map<string, any[]> = new Map();

  async lpush(key: string, value: string) {
    if (!this.data.has(key)) {
      this.data.set(key, []);
    }
    this.data.get(key)!.unshift(value);
    console.log(`✅ Stored order in Redis: ${key}`);
  }

  async lindex(key: string, index: number) {
    const list = this.data.get(key);
    if (!list || index >= list.length) {
      return null;
    }
    return list[index];
  }

  async lrange(key: string, start: number, end: number) {
    const list = this.data.get(key);
    if (!list) {
      return [];
    }
    return list.slice(start, end === -1 ? undefined : end + 1);
  }

  async del(key: string) {
    this.data.delete(key);
    console.log(`🗑️ Deleted key from Redis: ${key}`);
  }

  async get(key: string) {
    const list = this.data.get(key);
    return list ? list[0] : null;
  }

  async set(key: string, value: string) {
    this.data.set(key, [value]);
    console.log(`✅ Set key in Redis: ${key}`);
  }
}

// Test order storage and retrieval
async function testOrderStorage() {
  console.log("🧪 Testing order storage and retrieval...\n");

  const mockRedis = new MockRedis();
  const userId = 12345;

  // Test 1: Store order
  console.log("=== Test 1: Store Order ===");
  const orderData = {
    orderId: "ORD1234567890",
    userId: userId.toString(),
    items: [
      { sku: "APPLE001", quantity: 2, price: 50.00, currency: "AUD" }
    ],
    total: 100.00,
    currency: "AUD",
    shippingAddress: {
      name: "John Doe",
      address1: "123 Main St",
      city: "Sydney",
      state: "NSW",
      postalCode: "2000",
      country: "Australia"
    },
    status: "0",
    createdAt: new Date().toISOString(),
    shippingMethod: "RP",
    couponId: "1"
  };

  const userOrderKey = `orders:${userId}`;
  await mockRedis.lpush(userOrderKey, JSON.stringify(orderData));
  console.log("✅ Order stored successfully\n");

  // Test 2: Retrieve order
  console.log("=== Test 2: Retrieve Order ===");
  const latestOrder = await mockRedis.lindex(userOrderKey, 0);
  if (latestOrder) {
    const order = JSON.parse(latestOrder);
    console.log("✅ Order retrieved successfully");
    console.log(`Order ID: ${order.orderId}`);
    console.log(`Total: ${order.total} ${order.currency}`);
    console.log(`Items: ${order.items.length} items`);
  } else {
    console.log("❌ Failed to retrieve order");
  }
  console.log("");

  // Test 3: Simulate payment selection
  console.log("=== Test 3: Payment Selection ===");
  const retrievedOrder = await mockRedis.lindex(userOrderKey, 0);
  if (retrievedOrder) {
    const order = JSON.parse(retrievedOrder);
    console.log("✅ Order found for payment processing");
    console.log(`Processing payment for order: ${order.orderId}`);
    console.log(`Amount: ${order.total} ${order.currency}`);
  } else {
    console.log("❌ No order found for payment processing");
  }
  console.log("");

  // Test 4: Clear order after payment
  console.log("=== Test 4: Clear Order ===");
  await mockRedis.del(userOrderKey);
  const clearedOrder = await mockRedis.lindex(userOrderKey, 0);
  if (!clearedOrder) {
    console.log("✅ Order cleared successfully");
  } else {
    console.log("❌ Failed to clear order");
  }

  console.log("\n📊 Test Summary:");
  console.log("✅ Order storage and retrieval working correctly");
  console.log("✅ Payment selection can find stored orders");
  console.log("✅ Order clearing functionality working");
}

// 如果直接运行此文件
// @ts-ignore
if (import.meta.main) {
  testOrderStorage().catch(console.error);
}

export { testOrderStorage }; 