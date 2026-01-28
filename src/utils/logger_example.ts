// src/utils/logger_example.ts
// 展示如何使用分级日志系统的示例

import { log, LogLevel } from "./logger.ts";

// 示例1: 基本使用
export function exampleBasicUsage() {
  log.debug("=== 基本日志使用示例 ===");
  
  log.error("这是一个错误消息");
  log.warn("这是一个警告消息");
  log.info("这是一个信息消息");
  log.debug("这是一个调试消息");
  log.trace("这是一个跟踪消息");
}

// 示例2: 带数据的日志
export function exampleWithData() {
  log.debug("\n=== 带数据的日志示例 ===");
  
  const userData = {
    id: 123456789,
    username: "testuser",
    email: "test@example.com"
  };
  
  log.info("用户登录", userData);
  log.debug("处理用户数据", { userId: userData.id, action: "login" });
}

// 示例3: 特定场景的日志
export function exampleSpecificScenarios() {
  log.debug("\n=== 特定场景日志示例 ===");
  
  // 购物车相关
  log.cart("添加商品到购物车", { sku: "PROD001", quantity: 2 });
  log.cart("购物车更新", { totalItems: 5, totalPrice: 99.99 });
  
  // API相关
  log.api("调用产品API", { endpoint: "/products", method: "GET" });
  log.api("API响应", { status: 200, responseTime: "150ms" });
  
  // 认证相关
  log.auth("用户认证", { userId: 123, method: "token" });
  log.auth("认证成功", { userId: 123, token: "abc123..." });
  
  // 支持相关
  log.support("用户请求支持", { userId: 123, issue: "payment" });
  log.support("支持工单创建", { ticketId: "TICKET001", priority: "high" });
  
  // 订单相关
  log.order("订单创建", { orderId: "ORDER001", amount: 99.99 });
  log.order("订单状态更新", { orderId: "ORDER001", status: "confirmed" });
  
  // 支付相关
  log.payment("支付处理", { orderId: "ORDER001", method: "BTC" });
  log.payment("支付成功", { orderId: "ORDER001", amount: 99.99 });
}

// 示例4: 日志级别控制
export function exampleLogLevels() {
  log.debug("\n=== 日志级别控制示例 ===");
  
  // 设置日志级别为ERROR，只显示错误
  log.setLevel(LogLevel.ERROR);
  log.debug("当前日志级别: ERROR");
  log.error("这个会显示");
  log.warn("这个不会显示");
  log.info("这个不会显示");
  log.debug("这个不会显示");
  
  // 设置日志级别为INFO，显示错误、警告和信息
  log.setLevel(LogLevel.INFO);
  log.debug("\n当前日志级别: INFO");
  log.error("这个会显示");
  log.warn("这个会显示");
  log.info("这个会显示");
  log.debug("这个不会显示");
  
  // 设置日志级别为DEBUG，显示所有日志
  log.setLevel(LogLevel.DEBUG);
  log.debug("\n当前日志级别: DEBUG");
  log.error("这个会显示");
  log.warn("这个会显示");
  log.info("这个会显示");
  log.debug("这个会显示");
}

// 示例5: 实际应用场景
export function exampleRealWorldUsage() {
  log.debug("\n=== 实际应用场景示例 ===");
  
  // 模拟购物车操作
  log.cart("用户开始购物", { userId: 123, sessionId: "sess_abc" });
  
  try {
    // 模拟API调用
    log.api("获取产品列表", { userId: 123, category: "electronics" });
    
    // 模拟添加商品
    log.cart("添加商品", { sku: "LAPTOP001", quantity: 1, price: 999.99 });
    
    // 模拟支付
    log.payment("开始支付", { orderId: "ORDER123", method: "BTC" });
    log.payment("支付成功", { orderId: "ORDER123", amount: 999.99 });
    
    // 模拟订单创建
    log.order("订单创建成功", { 
      orderId: "ORDER123", 
      items: ["LAPTOP001"], 
      total: 999.99 
    });
    
  } catch (error) {
    log.error("操作失败: { error: error.message", stack: error.stack });
  }
}

// 运行示例的函数
export function runExamples() {
  exampleBasicUsage();
  exampleWithData();
  exampleSpecificScenarios();
  exampleLogLevels();
  exampleRealWorldUsage();
} 