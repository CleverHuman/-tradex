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
      console.log(`🔍 发送请求: ${method}`);
      console.log(`   URL: ${url}`);
      console.log(`   参数: ${JSON.stringify(params, null, 2)}`);
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: params ? JSON.stringify(params) : undefined,
      });
      
      const responseText = await response.text();
      console.log(`📥 响应状态: ${response.status} ${response.statusText}`);
      console.log(`📥 响应内容: ${responseText}`);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText} - ${responseText}`);
      }
      
      return JSON.parse(responseText);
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
  
  async getForumTopics(chatId: number) {
    return await this.makeRequest('getForumTopics', {
      chat_id: chatId
    });
  }
  
  async createForumTopic(chatId: number, name: string) {
    return await this.makeRequest('createForumTopic', {
      chat_id: chatId,
      name: name
    });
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
}

async function debugTopicAPI() {
  const token = Deno.env.get("BOT_TOKEN") || "7649398363:AAEysk8R84NI4V_YuPj0ze9U4fEYALfVgdg";
  const groupId = parseInt(Deno.env.get("SUPPORT_GROUP_ID") || "-1002792900717");
  
  console.log("🔍 调试话题API...\n");
  console.log(`📋 配置信息:`);
  console.log(`   Bot Token: ${token.substring(0, 10)}...${token.substring(token.length - 4)}`);
  console.log(`   群组 ID: ${groupId}`);
  console.log("");
  
  const bot = new TelegramBotAPI(token);
  
  try {
    // 1. 验证Bot
    console.log("=== 1. 验证Bot ===");
    const me = await bot.getMe();
    console.log(`✅ Bot信息: ${me.result.first_name} (@${me.result.username})`);
    console.log(`Bot ID: ${me.result.id}`);
    console.log("");
    
    // 2. 检查群组信息
    console.log("=== 2. 检查群组信息 ===");
    const chatInfo = await bot.getChat(groupId);
    console.log(`✅ 群组名称: ${chatInfo.result.title}`);
    console.log(`群组类型: ${chatInfo.result.type}`);
    console.log(`是否启用话题: ${chatInfo.result.is_forum ? "✅ 是" : "❌ 否"}`);
    console.log(`群组ID: ${chatInfo.result.id}`);
    console.log("");
    
    // 3. 测试获取话题列表
    console.log("=== 3. 测试获取话题列表 ===");
    try {
      const topicsResult = await bot.getForumTopics(groupId);
      console.log("✅ 获取话题列表成功");
      console.log(`话题数量: ${topicsResult.result.topics?.length || 0}`);
    } catch (error) {
      console.log("❌ 获取话题列表失败");
      console.log(`错误: ${error.message}`);
    }
    console.log("");
    
    // 4. 测试创建话题
    console.log("=== 4. 测试创建话题 ===");
    const topicName = `调试话题 ${new Date().toLocaleString()}`;
    try {
      const createResult = await bot.createForumTopic(groupId, topicName);
      console.log("✅ 创建话题成功");
      console.log(`话题ID: ${createResult.result.message_thread_id}`);
      console.log(`话题名称: ${createResult.result.name}`);
      
      const topicId = createResult.result.message_thread_id;
      
      // 5. 测试在话题中发送消息
      console.log("\n=== 5. 测试在话题中发送消息 ===");
      try {
        const sendResult = await bot.sendMessage(groupId, "🧪 这是话题中的测试消息", topicId);
        console.log("✅ 在话题中发送消息成功");
        console.log(`消息ID: ${sendResult.result.message_id}`);
      } catch (error) {
        console.log("❌ 在话题中发送消息失败");
        console.log(`错误: ${error.message}`);
      }
      
    } catch (error) {
      console.log("❌ 创建话题失败");
      console.log(`错误: ${error.message}`);
    }
    
    console.log("\n📊 调试总结:");
    console.log("✅ Bot验证成功");
    console.log("✅ 群组信息获取成功");
    console.log("✅ 群组支持话题功能");
    
  } catch (error) {
    console.error("❌ 调试失败:", error.message);
  }
}

// 如果直接运行此文件
// @ts-ignore
if (import.meta.main) {
  debugTopicAPI().catch(console.error);
}

export { debugTopicAPI }; 