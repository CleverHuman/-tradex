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
  
  async getChat(chatId: number) {
    return await this.makeRequest('getChat', { chat_id: chatId });
  }
  
  async sendMessage(chatId: number, text: string, messageThreadId?: number) {
    const params: any = {
      chat_id: chatId,
      text: text
    };
    
    if (messageThreadId) {
      params.message_thread_id = messageThreadId;
    }
    
    return await this.makeRequest('sendMessage', params);
  }
  
  async getMe() {
    return await this.makeRequest('getMe');
  }
}

async function testTopicMessage() {
  const token = Deno.env.get("BOT_TOKEN") || "7757809721:AAFDWo9hJacsKcMY95jxVe-JpMsw_UZLowc";
  const groupId = parseInt(Deno.env.get("SUPPORT_GROUP_ID") || "-1002576008975");
  
  console.log("🧪 测试话题消息发送功能...\n");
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
    
    // 2. 检查群组信息
    console.log("2. 检查群组信息...");
    const chatInfo = await bot.getChat(groupId);
    console.log(`   ✅ 群组名称: ${chatInfo.result.title}`);
    console.log(`   群组类型: ${chatInfo.result.type}`);
    console.log(`   是否启用话题: ${chatInfo.result.is_forum ? "✅ 是" : "❌ 否"}`);
    console.log("");
    
    // 3. 测试在群组中发送消息（非话题）
    console.log("3. 测试在群组中发送消息...");
    const normalMessage = `🧪 普通消息测试
时间: ${new Date().toLocaleString()}
类型: 群组消息
Bot: ${me.result.first_name}`;
    
    const normalResult = await bot.sendMessage(groupId, normalMessage);
    
    if (normalResult.ok) {
      console.log("   ✅ 群组消息发送成功！");
      console.log(`   消息ID: ${normalResult.result.message_id}`);
    } else {
      console.log("   ❌ 群组消息发送失败");
      console.log(`   错误: ${normalResult.description}`);
    }
    console.log("");
    
    // 4. 测试在话题中发送消息（如果有话题ID）
    console.log("4. 测试在话题中发送消息...");
    console.log("   注意: 需要手动提供话题ID进行测试");
    console.log("   您可以在Telegram中查看话题的ID，然后运行:");
    console.log(`   deno run --allow-all tests/test_topic_message.ts --topic=话题ID`);
    console.log("");
    
    // 检查是否有命令行参数提供话题ID
    const args = Deno.args;
    let topicId: number | undefined;
    
    for (let i = 0; i < args.length; i++) {
      if (args[i] === "--topic" && i + 1 < args.length) {
        topicId = parseInt(args[i + 1]);
        break;
      }
      if (args[i].startsWith("--topic=")) {
        topicId = parseInt(args[i].substring(8));
        break;
      }
    }
    
    if (topicId) {
      console.log(`   使用提供的话题ID: ${topicId}`);
      const topicMessage = `🧪 话题消息测试
时间: ${new Date().toLocaleString()}
类型: 话题消息
话题ID: ${topicId}
Bot: ${me.result.first_name}`;
      
      try {
        const topicResult = await bot.sendMessage(groupId, topicMessage, topicId);
        
        if (topicResult.ok) {
          console.log("   ✅ 话题消息发送成功！");
          console.log(`   消息ID: ${topicResult.result.message_id}`);
          console.log(`   话题ID: ${topicResult.result.message_thread_id}`);
        } else {
          console.log("   ❌ 话题消息发送失败");
          console.log(`   错误: ${topicResult.description}`);
        }
      } catch (error) {
        console.log(`   ❌ 话题消息发送异常: ${error.message}`);
      }
    } else {
      console.log("   ℹ️  未提供话题ID，跳过话题消息测试");
      console.log("   💡 提示: 在Telegram中查看话题，获取话题ID后重新测试");
    }
    
    console.log("");
    console.log("📊 测试总结:");
    console.log(`   群组消息: ${normalResult.ok ? "✅ 成功" : "❌ 失败"}`);
    console.log(`   话题消息: ${topicId ? (normalResult.ok ? "✅ 成功" : "❌ 失败") : "⏭️  跳过"}`);
    
  } catch (error) {
    console.error("❌ 测试失败:", error.message);
  }
}

// 如果直接运行此文件
// @ts-ignore
if (import.meta.main) {
  testTopicMessage().catch(console.error);
}

export { testTopicMessage }; 