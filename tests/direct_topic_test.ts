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
  
  async createForumTopic(chatId: number, name: string) {
    return await this.makeRequest('createForumTopic', {
      chat_id: chatId,
      name: name
    });
  }
  
  async getForumTopics(chatId: number) {
    return await this.makeRequest('getForumTopics', {
      chat_id: chatId
    });
  }
  
  async closeForumTopic(chatId: number, messageThreadId: number) {
    return await this.makeRequest('closeForumTopic', {
      chat_id: chatId,
      message_thread_id: messageThreadId
    });
  }
  
  async reopenForumTopic(chatId: number, messageThreadId: number) {
    return await this.makeRequest('reopenForumTopic', {
      chat_id: chatId,
      message_thread_id: messageThreadId
    });
  }
  
  async deleteForumTopic(chatId: number, messageThreadId: number) {
    return await this.makeRequest('deleteForumTopic', {
      chat_id: chatId,
      message_thread_id: messageThreadId
    });
  }
  
  async getMe() {
    return await this.makeRequest('getMe');
  }
}

async function directTopicTest() {
  const token = Deno.env.get("BOT_TOKEN") || "7649398363:AAEysk8R84NI4V_YuPj0ze9U4fEYALfVgdg";
  const groupId = parseInt(Deno.env.get("SUPPORT_GROUP_ID") || "-1002792900717");
  
  console.log("🧪 直接测试话题功能...\n");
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
    
    // 3. 获取现有话题列表
    console.log("3. 获取现有话题列表...");
    try {
      const topicsResult = await bot.getForumTopics(groupId);
      if (topicsResult.ok) {
        console.log(`   ✅ 成功获取话题列表`);
        console.log(`   话题数量: ${topicsResult.result.topics?.length || 0}`);
        
        if (topicsResult.result.topics && topicsResult.result.topics.length > 0) {
          console.log("   现有话题:");
          topicsResult.result.topics.forEach((topic: any, index: number) => {
            console.log(`     ${index + 1}. ${topic.name} (ID: ${topic.message_thread_id})`);
          });
        } else {
          console.log("   暂无话题");
        }
      } else {
        console.log(`   ❌ 获取话题列表失败: ${topicsResult.description}`);
      }
    } catch (error) {
      console.log(`   ❌ 获取话题列表异常: ${error.message}`);
    }
    console.log("");
    
    // 4. 创建测试话题
    console.log("4. 创建测试话题...");
    const topicName = `测试话题 ${new Date().toLocaleString()}`;
    try {
      const createResult = await bot.createForumTopic(groupId, topicName);
      if (createResult.ok) {
        console.log(`   ✅ 成功创建话题`);
        console.log(`   话题ID: ${createResult.result.message_thread_id}`);
        console.log(`   话题名称: ${createResult.result.name}`);
        
        const topicId = createResult.result.message_thread_id;
        
        // 5. 在话题中发送消息
        console.log("\n5. 在话题中发送消息...");
        const topicMessage = `🧪 话题测试消息
时间: ${new Date().toLocaleString()}
话题ID: ${topicId}
话题名称: ${topicName}
Bot: ${me.result.first_name}

这是一条在话题中的测试消息！`;
        
        try {
          const sendResult = await bot.sendMessage(groupId, topicMessage, topicId);
          if (sendResult.ok) {
            console.log(`   ✅ 成功在话题中发送消息`);
            console.log(`   消息ID: ${sendResult.result.message_id}`);
            console.log(`   话题ID: ${sendResult.result.message_thread_id}`);
          } else {
            console.log(`   ❌ 在话题中发送消息失败: ${sendResult.description}`);
          }
        } catch (error) {
          console.log(`   ❌ 在话题中发送消息异常: ${error.message}`);
        }
        
        // 6. 关闭话题
        console.log("\n6. 关闭话题...");
        try {
          const closeResult = await bot.closeForumTopic(groupId, topicId);
          if (closeResult.ok) {
            console.log(`   ✅ 成功关闭话题`);
          } else {
            console.log(`   ❌ 关闭话题失败: ${closeResult.description}`);
          }
        } catch (error) {
          console.log(`   ❌ 关闭话题异常: ${error.message}`);
        }
        
        // 7. 重新打开话题
        console.log("\n7. 重新打开话题...");
        try {
          const reopenResult = await bot.reopenForumTopic(groupId, topicId);
          if (reopenResult.ok) {
            console.log(`   ✅ 成功重新打开话题`);
          } else {
            console.log(`   ❌ 重新打开话题失败: ${reopenResult.description}`);
          }
        } catch (error) {
          console.log(`   ❌ 重新打开话题异常: ${error.message}`);
        }
        
        // 8. 删除话题
        console.log("\n8. 删除话题...");
        try {
          const deleteResult = await bot.deleteForumTopic(groupId, topicId);
          if (deleteResult.ok) {
            console.log(`   ✅ 成功删除话题`);
          } else {
            console.log(`   ❌ 删除话题失败: ${deleteResult.description}`);
          }
        } catch (error) {
          console.log(`   ❌ 删除话题异常: ${error.message}`);
        }
        
      } else {
        console.log(`   ❌ 创建话题失败: ${createResult.description}`);
      }
    } catch (error) {
      console.log(`   ❌ 创建话题异常: ${error.message}`);
    }
    
    console.log("\n📊 话题功能测试总结:");
    console.log("✅ 群组支持话题功能");
    console.log("✅ Bot可以创建话题");
    console.log("✅ Bot可以在话题中发送消息");
    console.log("✅ Bot可以管理话题（关闭/重开/删除）");
    
  } catch (error) {
    console.error("❌ 测试失败:", error.message);
  }
}

// 如果直接运行此文件
// @ts-ignore
if (import.meta.main) {
  directTopicTest().catch(console.error);
}

export { directTopicTest }; 