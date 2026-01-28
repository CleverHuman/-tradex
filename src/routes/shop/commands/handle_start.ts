import { log } from "../../../utils/logger.ts";
// routes/shop/commands/handle_start.ts
import { InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { performRegister, performLogin } from "../../../middleware/apiauth.ts";
import { fetchWithTorProxy } from "../../cart/utils/get_cache.ts";
import { getEnv } from "../../../utils/env_loader.ts";
import { sendImageWithFallback } from "../utils/image_handler.ts";
import { updateUserActivity } from "../../../utils/session_manager.ts";
import { getValidToken } from "../../../utils/token_manager.ts";
import { handleSuspensionError } from "../../../utils/suspension_handler.ts";
import { parseJsonResponse } from "../../../utils/response_helper.ts";
import { replaceLastMessage } from "../../../utils/message_cleaner.ts";

// 定义首页配置的接口
interface HomeConfig {
  banner_image?: string;
  title: string;
  description: string;
  buttons: Array<{
    label: string;
    action: string;
  }>;
}

// 获取首页配置的函数
async function getHomeConfig(userId: number): Promise<HomeConfig> {
  try {
    const baseUrl = getEnv("API_REAL_BASE_URL");
    
    if (!baseUrl) {
      throw new Error("Missing API_REAL_BASE_URL in environment.");
    }

    // 检查是否为临时用户，临时用户使用匿名API调用
    const { isTempUser } = await import("../../../middleware/apiauth.ts");
    const isTemp = await isTempUser(userId);
    
    let headers: Record<string, string> = { "Content-Type": "application/json" };
    
    if (!isTemp) {
      // 正常用户：使用token认证
      try {
        const token = await getValidToken(userId);
        log.debug("✅ Token obtained for home config");
        headers["Authorization"] = `Bearer ${token}`;
      } catch (tokenError) {
        log.error("❌ Failed to get token for home config:");
        log.error("   Token error:", tokenError instanceof Error ? tokenError.message : String(tokenError));
        throw new Error(`Token acquisition failed: ${tokenError instanceof Error ? tokenError.message : String(tokenError)}`);
      }
    } else {
      log.debug("🎭 Temporary user: using anonymous API call for home config");
    }

    const response = await fetchWithTorProxy(`${baseUrl}/mall/tg-home-config`, {
      method: "GET",
      headers,
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch home config: ${response.status} ${response.statusText}`);
    }

    // 使用统一的JSON解析方法
    const json = await parseJsonResponse(response, "HomeConfig");
    
    if (json.code !== 200) {
      throw new Error(`API Error: ${json.msg || json.message}`);
    }

    return json.data;
  } catch (error) {
    log.error("Error fetching home config:");
    log.error("  Error type:", error?.constructor?.name || 'Unknown');
    log.error("  Error message:", error instanceof Error ? error.message : String(error));
    log.error("  Full error object:", error);
    
    // 如果有stack trace，也输出
    if (error instanceof Error && error.stack) {
      log.error("  Stack trace:", error.stack);
    }
    
    // 返回默认配置作为fallback
    return {
      title: "Welcome to our Telegram Store!",
      description: "Welcome to our store. We provide a variety of products with secure payment options.",
      buttons: [
        { label: "📜 Shop Policy", action: "view_policy" },
        { label: "👤 Profile", action: "view_profile" },
        { label: "📦 Online Store", action: "enter_shop" },
        { label: "🛍️ Local Trade", action: "enter_local_trade" },
        { label: "🛒 My Cart", action: "view_cart" },
        { label: "📚 Order History", action: "view_orders" }
      ]
    };
  }
}

export async function handleStart(ctx: any) {
  log.debug("handleStart");

  const userId = ctx.from?.id;
  const username = ctx.from?.username;

  if (!userId) return log.debug("⚠️ Failed to identify user.");

  log.debug(`🎭 handleStart - userId: ${userId}, username: ${username || 'N/A'}, isGuest: ${!username}`);
  
  // 删除上一条消息，保持聊天界面整洁
  await replaceLastMessage(ctx, userId);

  try {
    // 修改后的注册逻辑：支持临时用户（username为可选参数）
    const registerResult = await performRegister(userId, username);
    await performLogin(userId);
    
    // 更新用户活动状态
    await updateUserActivity(userId, 'telegram_bot');
    
    if (username) {
      log.info("✅ You are now registered and logged in!");
    } else {
      log.info(`✅ You are now shopping as a guest user! Session ID: ${registerResult.data?.tempMemberId}`);
    }
  } catch (err) {
    log.error("Auth error:", err);
    log.debug("⚠️ Registration or login failed.");
    
    // 检查是否是账户暂停错误
    if (await handleSuspensionError(ctx, err)) {
      return;
    }
  }

  // 从后台获取首页配置
  let homeConfig;
  try {
    homeConfig = await getHomeConfig(userId);
  } catch (error) {
    log.error("Error fetching home config (second location):");
    log.error("  Error type:", error?.constructor?.name || 'Unknown');
    log.error("  Error message:", error instanceof Error ? error.message : String(error));
    log.error("  Full error object:", error);
    
    // 如果有stack trace，也输出
    if (error instanceof Error && error.stack) {
      log.error("  Stack trace:", error.stack);
    }
    
    // 检查是否是因为账户暂停导致的错误
    if (await handleSuspensionError(ctx, error)) {
      return;
    }
    
    // 其他错误使用默认配置
    homeConfig = {
      title: "Welcome to our Telegram Store!",
      description: "Welcome to our store. We provide a variety of products with secure payment options.",
      buttons: [
        { label: "📜 Shop Policy", action: "view_policy" },
        { label: "👤 Profile", action: "view_profile" },
        { label: "📦 Online Store", action: "enter_shop" },
        { label: "🛍️ Local Trade", action: "enter_local_trade" },
        { label: "🛒 My Cart", action: "view_cart" },
        { label: "📚 Order History", action: "view_orders" }
      ]
    };
  }

  // Helper function to escape Markdown special characters (Markdown V1)
  const escapeMarkdown = (text: string): string => {
    if (!text) return '';
    // Escape only the essential Markdown V1 special characters: _ * [ ]
    // Do NOT escape: . - ! and other punctuation as they don't need escaping in Markdown V1
    return text.replace(/([_*\[\]`])/g, '\\$1');
  };

  // 构建欢迎文本
  const tempNotice = !username ? "\n\n🎭 *You are shopping as a guest user*\n📝 Set a Telegram username to become a permanent member and unlock member benefits" : "";
  
  // Escape the description to prevent Markdown parsing errors
  const escapedDescription = escapeMarkdown(homeConfig.description);
  const escapedTitle = escapeMarkdown(homeConfig.title);
  
  const welcomeText = `👋 *${escapedTitle}*

${escapedDescription}${tempNotice}`;

  // 根据后台配置创建按钮
  const keyboard = new InlineKeyboard();
  
  // 每行最多2个按钮
  for (let i = 0; i < homeConfig.buttons.length; i += 2) {
    const row = homeConfig.buttons.slice(i, i + 2);
    if (row.length === 1) {
      keyboard.text(row[0].label, row[0].action);
    } else {
      keyboard.text(row[0].label, row[0].action).text(row[1].label, row[1].action);
    }
    if (i + 2 < homeConfig.buttons.length) {
      keyboard.row();
    }
  }

  // 如果有banner图片，先发送图片
  if (homeConfig.banner_image) {
    let imageUrl = homeConfig.banner_image;
    
    log.debug(`🖼️ Processing banner image: ${imageUrl}`);
    
    // 处理相对路径
    if (imageUrl.startsWith('/')) {
      const baseUrl = getEnv("API_REAL_BASE_URL");
      if (baseUrl) {
        // 移除 /api 后缀，因为图片通常不在API路径下
        const imageBaseUrl = baseUrl.replace('/api', '');
        imageUrl = `${imageBaseUrl}${imageUrl}`;
        log.debug(`🔄 Converted relative path to: ${imageUrl}`);
      } else {
        log.warn("⚠️ No API_REAL_BASE_URL configured, cannot convert relative path");
      }
    }
    
    // 使用新的图片处理工具
    const imageSent = await sendImageWithFallback(ctx, imageUrl, welcomeText, {
      reply_markup: keyboard,
    }, userId);
    
    // 如果图片发送失败，使用文本消息
    if (!imageSent) {
      log.warn("📝 Banner image sending failed, using text message");
      const sentMessage = await ctx.reply(welcomeText, {
        parse_mode: "Markdown",
        reply_markup: keyboard,
      });
      // 保存消息ID
      if (sentMessage && sentMessage.message_id) {
        await replaceLastMessage(ctx, userId, sentMessage.message_id);
      }
    }
  } else {
    // 没有banner图片，直接发送文本
    const sentMessage = await ctx.reply(welcomeText, {
      parse_mode: "Markdown",
      reply_markup: keyboard,
    });
    // 保存消息ID
    if (sentMessage && sentMessage.message_id) {
      await replaceLastMessage(ctx, userId, sentMessage.message_id);
    }
  }
}
