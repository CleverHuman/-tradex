#!/usr/bin/env -S deno run --allow-all

// @ts-ignore
declare const Deno: any;

class TelegramBotAPI {
  private token: string;
  private baseUrl: string;
  
  constructor(token: string) {
    this.token = token;
    this.baseUrl = `https://api.telegram.org/bot${token}`;
  }
  
  async makeRequest(method: string, params?: Record<string, any>) {
    try {
      const url = `${this.baseUrl}/${method}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: params ? JSON.stringify(params) : undefined,
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error(`API请求失败 (${method}):`, error);
      throw error;
    }
  }
  
  async sendMessage(chatId: number, text: string) {
    return await this.makeRequest('sendMessage', {
      chat_id: chatId,
      text: text
    });
  }
  
  async getMe() {
    return await this.makeRequest('getMe');
  }
}

async function testSendMessage() {
  const token = Deno.env.get("BOT_TOKEN") || "7757809721:AAFDWo9hJacsKcMY95jxVe-JpMsw_UZLowc";
  const groupId = parseInt(Deno.env.get("SUPPORT_GROUP_ID") || "-1002576008975");
  
  console.log("🧪 测试发送消息功能...\n");
  console.log(`📋 配置信息:`);
  console.log(`   Bot Token: ${token.substring(0, 10)}...${token.substring(token.length - 4)}`);
  console.log(`   群组 ID: ${groupId}`);
  console.log("");
  
  const bot = new TelegramBotAPI(token);
  
  try {
    // 1. 验证Bot
    console.log("1. 验证Bot...");
    const me = await bot.getMe();
    console.log(`   ✅ Bot信息: ${me.result.first_name} (@${me.result.username})`);
    console.log(`   Bot ID: ${me.result.id}`);
    console.log("");
    
    // 2. 尝试发送消息
    console.log("2. 尝试发送测试消息...");
    const testMessage = `🧪 权限测试消息
时间: ${new Date().toLocaleString()}
Bot: ${me.result.first_name}
群组: CRM-group2

如果您看到这条消息，说明Bot有发送消息的权限！`;
    
    const result = await bot.sendMessage(groupId, testMessage);
    
    if (result.ok) {
      console.log("   ✅ 消息发送成功！");
      console.log(`   消息ID: ${result.result.message_id}`);
      console.log(`   发送时间: ${new Date(result.result.date * 1000).toLocaleString()}`);
      console.log("");
      console.log("🎉 权限检查结果: Bot可以正常发送消息！");
    } else {
      console.log("   ❌ 消息发送失败");
      console.log(`   错误: ${result.description}`);
    }
    
  } catch (error) {
    console.error("❌ 测试失败:", error.message);
    
    if (error.message.includes("403")) {
      console.log("\n💡 建议:");
      console.log("1. 检查Bot是否在群组中");
      console.log("2. 检查Bot是否有发送消息的权限");
      console.log("3. 检查群组是否禁用了消息发送");
    } else if (error.message.includes("400")) {
      console.log("\n💡 建议:");
      console.log("1. 检查群组ID是否正确");
      console.log("2. 检查Bot Token是否正确");
    }
  }
}

// 如果直接运行此文件
// @ts-ignore
if (import.meta.main) {
  testSendMessage().catch(console.error);
}

export { testSendMessage }; 