#!/usr/bin/env -S deno run --allow-all

// @ts-ignore
declare const Deno: any;

import { SuperGroupPermissionChecker, runSuperGroupPermissionTestsWithRealToken } from "./super_group_permissions_test.ts";

// 示例1: 使用真实Token进行权限检查
async function exampleWithRealToken() {
  console.log("=== 示例1: 使用真实Token进行权限检查 ===\n");
  
  const token = "your_bot_token_here"; // 替换为您的Bot Token
  const groupId = -1002538655135; // 替换为您的群组ID
  
  try {
    const result = await runSuperGroupPermissionTestsWithRealToken(token, groupId);
    
    if (result.allChecksPassed) {
      console.log("✅ 权限配置正确，可以正常使用Bot功能");
    } else {
      console.log("❌ 发现权限问题，需要修复:");
      result.recommendations.forEach((rec, index) => {
        console.log(`   ${index + 1}. ${rec}`);
      });
    }
  } catch (error) {
    console.error("❌ 检查失败:", error.message);
  }
}

// 示例2: 在代码中直接使用检查器
async function exampleDirectUsage() {
  console.log("\n=== 示例2: 直接使用检查器 ===\n");
  
  const token = "your_bot_token_here"; // 替换为您的Bot Token
  const groupId = -1002538655135; // 替换为您的群组ID
  
  const checker = new SuperGroupPermissionChecker(token, groupId);
  
  try {
    // 单独检查各项权限
    const isSuperGroup = await checker.checkIsSuperGroup();
    console.log(`群组类型: ${isSuperGroup ? "Supergroup" : "普通群组"}`);
    
    const botPermissions = await checker.checkBotPermissions();
    console.log(`Bot权限: ${botPermissions.isAdmin ? "管理员" : "普通成员"}`);
    console.log(`发送消息权限: ${botPermissions.permissions.canSendMessages ? "有" : "无"}`);
    
    const groupSettings = await checker.checkGroupSettings();
    console.log(`群组设置: ${groupSettings.canJoinByLink ? "可链接加入" : "不可链接加入"}`);
    
    // 综合检查
    const fullCheck = await checker.performFullCheck();
    console.log(`整体状态: ${fullCheck.allChecksPassed ? "通过" : "失败"}`);
    
  } catch (error) {
    console.error("❌ 检查失败:", error.message);
  }
}

// 示例3: 批量检查多个群组
async function exampleBatchCheck() {
  console.log("\n=== 示例3: 批量检查多个群组 ===\n");
  
  const token = "your_bot_token_here"; // 替换为您的Bot Token
  const groupIds = [
    -1002538655135, // 支持群组
    -1001234567890, // 其他群组1
    -1009876543210  // 其他群组2
  ];
  
  for (const groupId of groupIds) {
    console.log(`\n检查群组 ${groupId}:`);
    
    try {
      const checker = new SuperGroupPermissionChecker(token, groupId);
      const result = await checker.performFullCheck();
      
      console.log(`  状态: ${result.allChecksPassed ? "✅ 通过" : "❌ 失败"}`);
      
      if (!result.allChecksPassed) {
        console.log(`  问题: ${result.recommendations.join(", ")}`);
      }
    } catch (error) {
      console.log(`  ❌ 检查失败: ${error.message}`);
    }
  }
}

// 示例4: 条件执行
async function exampleConditionalExecution() {
  console.log("\n=== 示例4: 条件执行 ===\n");
  
  const token = "your_bot_token_here"; // 替换为您的Bot Token
  const groupId = -1002538655135; // 替换为您的群组ID
  
  const checker = new SuperGroupPermissionChecker(token, groupId);
  
  try {
    const result = await checker.performFullCheck();
    
    if (result.allChecksPassed) {
      console.log("✅ 权限检查通过，开始执行Bot功能...");
      // 这里可以执行您的Bot逻辑
      await executeBotFunctions();
    } else {
      console.log("❌ 权限检查失败，跳过Bot功能执行");
      console.log("需要修复的问题:");
      result.recommendations.forEach((rec, index) => {
        console.log(`   ${index + 1}. ${rec}`);
      });
    }
  } catch (error) {
    console.error("❌ 权限检查异常:", error.message);
  }
}

// 模拟Bot功能执行
async function executeBotFunctions() {
  console.log("🤖 执行Bot功能...");
  // 这里放置您的Bot逻辑
  await new Promise(resolve => setTimeout(resolve, 1000));
  console.log("✅ Bot功能执行完成");
}

// 主函数
async function main() {
  console.log("🚀 权限检查使用示例\n");
  
  // 注意：要运行真实示例，请先替换Token和群组ID
  console.log("⚠️  注意：以下示例中的Token和群组ID需要替换为真实值");
  console.log("当前使用模拟数据进行演示\n");
  
  // 运行示例
  await exampleWithRealToken();
  await exampleDirectUsage();
  await exampleBatchCheck();
  await exampleConditionalExecution();
  
  console.log("\n📚 更多使用方式请参考 README.md");
}

// 如果直接运行此文件
// @ts-ignore
if (import.meta.main) {
  main().catch(console.error);
}

export { 
  exampleWithRealToken, 
  exampleDirectUsage, 
  exampleBatchCheck, 
  exampleConditionalExecution 
}; 