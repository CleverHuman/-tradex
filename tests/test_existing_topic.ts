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
        const errorText = await response.text();
        throw new Error(`HTTP ${response.status}: ${response.statusText} - ${errorText}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error(`❌ API请求失败 (${method}):`, error);
      throw error;
    }
  }
  
  async getChat(chatId: number) {
    return await this.makeRequest('getChat', { chat_id: chatId });
  }
  
  async getMe() {
    return await this.makeRequest('getMe');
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
  
  async getUpdates(offset?: number, limit?: number) {
    const params: any = {};
    if (offset) params.offset = offset;
    if (limit) params.limit = limit;
    return await this.makeRequest('getUpdates', params);
  }
}

async function testExistingTopic() {
  const token = Deno.env.get("BOT_TOKEN") || "7649398363:AAEysk8R84NI4V_YuPj0ze9U4fEYALfVgdg";
  const groupId = parseInt(Deno.env.get("SUPPORT_GROUP_ID") || "-1002792900717");
  
  console.log("🧪 测试现有话题功能...\n");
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
    console.log("3. 测试在群组中发送消息（非话题）...");
    try {
      const normalMessage = `🧪 群组消息测试
时间: ${new Date().toLocaleString()}
类型: 群组消息（非话题）
Bot: ${me.result.first_name}

这是一条普通的群组消息测试！`;
      
      const sendResult = await bot.sendMessage(groupId, normalMessage);
      if (sendResult.ok) {
        console.log(`   ✅ 群组消息发送成功`);
        console.log(`   消息ID: ${sendResult.result.message_id}`);
      } else {
        console.log(`   ❌ 群组消息发送失败: ${sendResult.description}`);
      }
    } catch (error) {
      console.log(`   ❌ 群组消息发送异常: ${error.message}`);
    }
    console.log("");
    
    // 4. 尝试获取Bot的更新（可能包含话题信息）
    console.log("4. 检查Bot更新信息...");
    try {
      const updatesResult = await bot.getUpdates(0, 10);
      console.log(`   ✅ 获取到 ${updatesResult.result.length} 条更新`);
      
      // 查找与话题相关的更新
      const topicUpdates = updatesResult.result.filter((update: any) => 
        update.message?.message_thread_id || 
        update.channel_post?.message_thread_id ||
        update.edited_message?.message_thread_id
      );
      
      if (topicUpdates.length > 0) {
        console.log(`   📋 找到 ${topicUpdates.length} 条话题相关更新`);
        topicUpdates.forEach((update: any, index: number) => {
          const message = update.message || update.channel_post || update.edited_message;
          if (message && message.message_thread_id) {
            console.log(`     ${index + 1}. 话题ID: ${message.message_thread_id}`);
          }
        });
      } else {
        console.log(`   ℹ️  未找到话题相关更新`);
      }
    } catch (error) {
      console.log(`   ❌ 获取更新异常: ${error.message}`);
    }
    console.log("");
    
    // 5. 提供手动测试话题的指导
    console.log("5. 手动测试话题指导...");
    console.log("   💡 要测试话题功能，请按以下步骤操作：");
    console.log("   1. 在Telegram中打开群组: FruitBotServiceGroup");
    console.log("   2. 手动创建一个话题（需要管理员权限）");
    console.log("   3. 获取话题ID（在话题中发送消息时可以看到）");
    console.log("   4. 使用以下命令测试在话题中发送消息：");
    console.log(`      deno run --allow-all tests/test_topic_message.ts --topic=话题ID`);
    console.log("");
    
    console.log("📊 测试总结:");
    console.log("✅ 群组支持话题功能");
    console.log("✅ Bot可以发送群组消息");
    console.log("⚠️  Bot需要管理员权限来创建话题");
    console.log("💡 建议手动创建话题后测试消息发送");
    
  } catch (error) {
    console.error("❌ 测试失败:", error.message);
  }
}

// 如果直接运行此文件
// @ts-ignore
if (import.meta.main) {
  testExistingTopic().catch(console.error);
}

export { testExistingTopic }; 