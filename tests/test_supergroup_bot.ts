// diagnose_bot.ts
// 用Deno运行: deno run --allow-net --allow-env --allow-read test_supergroup_bot.ts [environment]
// 环境参数: dev, test, staging, prod

import { load } from "https://deno.land/std@0.223.0/dotenv/mod.ts";

// 环境变量加载函数
async function loadEnvironmentVariables(environment: string) {
  const envFiles = {
    dev: ".env.dev",
    test: ".env.test", 
    staging: ".env.staging",
    prod: ".env.prod"
  };
  
  const envFile = envFiles[environment as keyof typeof envFiles];
  if (!envFile) {
    throw new Error(`Invalid environment: ${environment}. Supported: dev, test, staging, prod`);
  }
  
  try {
    // 加载上级目录的环境变量文件
    const envPath = `../${envFile}`;
    console.log(`📁 Loading environment variables from: ${envPath}`);
    
    const env = await load({ envPath });
    
    // 设置环境变量到 Deno.env
    for (const [key, value] of Object.entries(env)) {
      Deno.env.set(key, value);
    }
    
    console.log(`✅ Environment variables loaded successfully for ${environment}`);
    console.log(`📊 Loaded ${Object.keys(env).length} variables`);
    
    return env;
  } catch (error) {
    console.error(`❌ Failed to load environment file ${envFile}:`, error.message);
    throw error;
  }
}

// 获取环境变量
function getEnv(key: string, defaultValue?: string): string {
  const value = Deno.env.get(key);
  if (value !== undefined) {
    return value;
  }
  if (defaultValue !== undefined) {
    return defaultValue;
  }
  throw new Error(`Environment variable ${key} is required but not set`);
}

interface ChatMember {
  status: string;
  can_manage_topics?: boolean;
  can_post_messages?: boolean;
  can_edit_messages?: boolean;
  can_delete_messages?: boolean;
  can_restrict_members?: boolean;
  can_promote_members?: boolean;
  can_change_info?: boolean;
  can_invite_users?: boolean;
  can_pin_messages?: boolean;
}

interface Chat {
  title: string;
  type: string;
  is_forum?: boolean;
  member_count?: number;
}

interface User {
  id: number;
  username?: string;
  first_name: string;
}

interface ApiResponse<T> {
  ok: boolean;
  result?: T;
  error_code?: number;
  description?: string;
}

class TelegramBot {
  private token: string;
  private baseUrl: string;

  constructor(token: string) {
    this.token = token;
    this.baseUrl = `https://api.telegram.org/bot${token}`;
  }

  private async makeRequest<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const url = `${this.baseUrl}/${method}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });

    const data: ApiResponse<T> = await response.json();

    if (!data.ok) {
      throw new Error(`Telegram API Error ${data.error_code}: ${data.description}`);
    }
    return data.result as T;
  }

  async getMe(): Promise<User> {
    return this.makeRequest<User>("getMe");
  }

  async getChat(params: { chat_id: number | string }): Promise<Chat> {
    return this.makeRequest<Chat>("getChat", params);
  }

  async getChatMember(params: { chat_id: number | string; user_id: number }): Promise<ChatMember> {
    return this.makeRequest<ChatMember>("getChatMember", params);
  }

  async sendMessage(params: { 
    chat_id: number | string; 
    text: string; 
    disable_notification?: boolean;
    message_thread_id?: number;
  }): Promise<{ message_id: number }> {
    // 只取message_id, 其他不需要
    return this.makeRequest<any>("sendMessage", params);
  }

  async deleteMessage(params: { chat_id: number | string; message_id: number }) {
    return this.makeRequest<any>("deleteMessage", params);
  }
}

async function diagnoseBotPermissions() {
  // 从命令行参数获取环境
  const args = Deno.args;
  const environment = args[0] || "dev";
  
  console.log(`🌍 Environment: ${environment}`);
  
  try {
    // 加载环境变量
    await loadEnvironmentVariables(environment);
    
    // 从环境变量获取配置
    const BOT_TOKEN = getEnv("BOT_TOKEN");
    const SUPPORT_GROUP_ID = parseInt(getEnv("SUPPORT_GROUP_ID"));
    
    console.log(`🤖 Bot Token: ${BOT_TOKEN.substring(0, 10)}...`);
    console.log(`📱 Support Group ID: ${SUPPORT_GROUP_ID}`);
    
    const bot = new TelegramBot(BOT_TOKEN);
    
    console.log("开始诊断Bot权限...");
    // 1. 获取Bot信息
    const botInfo: User = await bot.getMe();
    console.log(`Bot信息: ${botInfo.first_name} @${botInfo.username ?? ""}, id=${botInfo.id}`);
    
    // 2. 获取群组信息
    let chatInfo: Chat;
    try {
      chatInfo = await bot.getChat({ chat_id: SUPPORT_GROUP_ID });
      console.log(`群组: ${chatInfo.title}（类型:${chatInfo.type} 论坛:${!!chatInfo.is_forum}）`);
    } catch (e) {
      console.error("❌ 获取群组信息失败:", e.message);
      return;
    }

    // 3. 获取Bot在群里的权限
    let chatMember: ChatMember;
    try {
      chatMember = await bot.getChatMember({ chat_id: SUPPORT_GROUP_ID, user_id: botInfo.id });
      console.log(`Bot在群中的状态: ${chatMember.status}`);
      if (chatMember.status === "administrator" || chatMember.status === "creator") {
        console.log("Bot是管理员");
        // 输出主要权限
        const permissions: Record<string, string> = {
          can_manage_topics: "管理主题",
          can_post_messages: "发消息",
          can_edit_messages: "编辑消息",
          can_delete_messages: "删消息",
          can_restrict_members: "限制成员",
          can_promote_members: "加管理员",
          can_change_info: "改群资料",
          can_invite_users: "邀请成员",
          can_pin_messages: "置顶消息",
        };
        for (const [key, desc] of Object.entries(permissions)) {
          const has = (chatMember as any)[key];
          console.log(`  ${desc}: ${has ? "✅" : "❌"}`);
        }
      } else if (chatMember.status === "member") {
        console.log("Bot为普通成员");
      } else if (chatMember.status === "left") {
        console.log("❌ Bot不在群里");
        return;
      } else if (chatMember.status === "kicked") {
        console.log("❌ Bot被踢出群组");
        return;
      }
    } catch (e) {
      console.error("❌ 获取Bot成员状态失败:", e.message);
      return;
    }

    // 4. 测试发消息和删除消息
    try {
      const testMsg = await bot.sendMessage({
        chat_id: SUPPORT_GROUP_ID,
        text: "🤖 权限诊断测试消息",
        disable_notification: true,
      });
      console.log("✅ Bot能成功发送消息");
      await bot.deleteMessage({ chat_id: SUPPORT_GROUP_ID, message_id: testMsg.message_id });
      console.log("✅ Bot能删除自己发送的消息");
    } catch (e) {
      console.log("❌ 测试发/删消息失败:", e.message);
    }

    // 5. 建议
    if (chatMember.status !== "administrator" && chatMember.status !== "creator") {
      console.log("❌ 建议: 请将Bot设置为管理员");
    } else {
      if (!chatMember.can_manage_topics) {
        console.log("❌ 建议: 在群组设置中为Bot开启'管理主题'权限");
      }
      if (!chatInfo.is_forum) {
        console.log("⚠️ 建议: 在群组设置中启用'论坛'功能以使用主题功能");
      }
    }
  } catch (e) {
    console.error("❌ 发生错误:", e.message);
  }
}

// 运行主函数
if (import.meta.main) {
  await diagnoseBotPermissions();
  console.log("诊断完成");
}

