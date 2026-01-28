#!/usr/bin/env -S deno run --allow-all

// @ts-ignore
declare const Deno: any;

import { SuperGroupPermissionChecker } from "./super_group_permissions_test.ts";

class TopicPermissionChecker {
  private bot: any;
  private groupId: number;
  
  constructor(token: string, groupId: number) {
    this.bot = new SuperGroupPermissionChecker(token, groupId)['bot'];
    this.groupId = groupId;
  }
  
  async checkTopicPermissions() {
    console.log("🔍 话题权限详细检查\n");
    
    try {
      // 1. 检查群组是否支持话题
      console.log("1. 检查群组话题支持:");
      const chatInfo = await this.bot.getChat(this.groupId);
      const isSupergroup = chatInfo.result.type === "supergroup";
      const hasTopics = chatInfo.result.is_forum || false;
      
      console.log(`   群组类型: ${chatInfo.result.type}`);
      console.log(`   是否超级群组: ${isSupergroup ? "✅ 是" : "❌ 否"}`);
      console.log(`   是否启用话题: ${hasTopics ? "✅ 是" : "❌ 否"}`);
      console.log("");
      
      // 2. 检查Bot的话题权限
      console.log("2. 检查Bot话题权限:");
      const botUserId = await this.getBotUserId();
      const memberInfo = await this.bot.getChatMember(this.groupId, botUserId);
      
      if (!memberInfo.ok) {
        console.log("   ❌ 无法获取Bot成员信息");
        return;
      }
      
      const permissions = memberInfo.result.permissions || {};
      const topicPermissions = {
        can_manage_topics: permissions.can_manage_topics || false,
        can_create_topics: permissions.can_create_topics || false,
        can_edit_topics: permissions.can_edit_topics || false,
        can_delete_topics: permissions.can_delete_topics || false,
        can_pin_topics: permissions.can_pin_topics || false,
        can_close_topics: permissions.can_close_topics || false,
        can_reopen_topics: permissions.can_reopen_topics || false,
        can_hide_topics: permissions.can_hide_topics || false,
        can_show_topics: permissions.can_show_topics || false
      };
      
      console.log(`   管理话题: ${topicPermissions.can_manage_topics ? "✅" : "❌"}`);
      console.log(`   创建话题: ${topicPermissions.can_create_topics ? "✅" : "❌"}`);
      console.log(`   编辑话题: ${topicPermissions.can_edit_topics ? "✅" : "❌"}`);
      console.log(`   删除话题: ${topicPermissions.can_delete_topics ? "✅" : "❌"}`);
      console.log(`   置顶话题: ${topicPermissions.can_pin_topics ? "✅" : "❌"}`);
      console.log(`   关闭话题: ${topicPermissions.can_close_topics ? "✅" : "❌"}`);
      console.log(`   重开话题: ${topicPermissions.can_reopen_topics ? "✅" : "❌"}`);
      console.log(`   隐藏话题: ${topicPermissions.can_hide_topics ? "✅" : "❌"}`);
      console.log(`   显示话题: ${topicPermissions.can_show_topics ? "✅" : "❌"}`);
      console.log("");
      
      // 3. 尝试获取话题列表
      console.log("3. 尝试获取话题列表:");
      try {
        const topicsResult = await this.bot.makeRequest('getForumTopics', {
          chat_id: this.groupId
        });
        
        if (topicsResult.ok) {
          console.log(`   ✅ 成功获取话题列表`);
          console.log(`   话题数量: ${topicsResult.result.topics?.length || 0}`);
          
          if (topicsResult.result.topics && topicsResult.result.topics.length > 0) {
            console.log("   现有话题:");
            topicsResult.result.topics.slice(0, 5).forEach((topic: any, index: number) => {
              console.log(`     ${index + 1}. ${topic.name} (ID: ${topic.message_thread_id})`);
            });
            if (topicsResult.result.topics.length > 5) {
              console.log(`     ... 还有 ${topicsResult.result.topics.length - 5} 个话题`);
            }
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
      
      // 4. 尝试创建话题
      console.log("4. 尝试创建测试话题:");
      try {
        const createTopicResult = await this.bot.makeRequest('createForumTopic', {
          chat_id: this.groupId,
          name: `测试话题 ${new Date().toLocaleString()}`
        });
        
        if (createTopicResult.ok) {
          console.log(`   ✅ 成功创建话题`);
          console.log(`   话题ID: ${createTopicResult.result.message_thread_id}`);
          console.log(`   话题名称: ${createTopicResult.result.name}`);
          
          // 尝试在话题中发送消息
          const sendMessageResult = await this.bot.makeRequest('sendMessage', {
            chat_id: this.groupId,
            message_thread_id: createTopicResult.result.message_thread_id,
            text: "🧪 这是话题中的测试消息"
          });
          
          if (sendMessageResult.ok) {
            console.log(`   ✅ 成功在话题中发送消息`);
          } else {
            console.log(`   ❌ 在话题中发送消息失败: ${sendMessageResult.description}`);
          }
          
          // 尝试关闭话题
          const closeTopicResult = await this.bot.makeRequest('closeForumTopic', {
            chat_id: this.groupId,
            message_thread_id: createTopicResult.result.message_thread_id
          });
          
          if (closeTopicResult.ok) {
            console.log(`   ✅ 成功关闭话题`);
          } else {
            console.log(`   ❌ 关闭话题失败: ${closeTopicResult.description}`);
          }
          
        } else {
          console.log(`   ❌ 创建话题失败: ${createTopicResult.description}`);
        }
      } catch (error) {
        console.log(`   ❌ 创建话题异常: ${error.message}`);
      }
      console.log("");
      
      // 5. 总结
      console.log("5. 话题权限总结:");
      const enabledTopicPermissions = Object.values(topicPermissions).filter(p => p).length;
      const totalTopicPermissions = Object.keys(topicPermissions).length;
      
      console.log(`   话题权限启用: ${enabledTopicPermissions}/${totalTopicPermissions}`);
      console.log(`   群组支持话题: ${hasTopics ? "✅" : "❌"}`);
      console.log(`   Bot是管理员: ${memberInfo.result.status === "administrator" ? "✅" : "❌"}`);
      
      if (hasTopics && enabledTopicPermissions > 0) {
        console.log("   🎉 话题功能配置正确！");
      } else if (!hasTopics) {
        console.log("   ⚠️  群组未启用话题功能");
      } else {
        console.log("   ⚠️  Bot缺少话题权限");
      }
      
    } catch (error) {
      console.error("❌ 话题权限检查失败:", error.message);
    }
  }
  
  private async getBotUserId(): Promise<number> {
    const me = await this.bot.getMe();
    return me.result.id;
  }
}

async function main() {
  const token = Deno.env.get("BOT_TOKEN") || "7757809721:AAFDWo9hJacsKcMY95jxVe-JpMsw_UZLowc";
  const groupId = parseInt(Deno.env.get("SUPPORT_GROUP_ID") || "-1002576008975");
  
  console.log("🚀 开始话题权限检查...\n");
  console.log(`📋 配置信息:`);
  console.log(`   Bot Token: ${token.substring(0, 10)}...${token.substring(token.length - 4)}`);
  console.log(`   群组 ID: ${groupId}`);
  console.log("");
  
  const checker = new TopicPermissionChecker(token, groupId);
  await checker.checkTopicPermissions();
}

// 如果直接运行此文件
// @ts-ignore
if (import.meta.main) {
  main().catch(console.error);
}

export { TopicPermissionChecker }; 