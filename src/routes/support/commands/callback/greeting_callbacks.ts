import { log } from "../../../../utils/logger.ts";
import { fetchWithTorProxy } from "../../../../utils/tor_fetch_wrapper.ts";

// routes/support/callbacks/greeting_callbacks.ts

import { CallbackQueryContext, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getValidToken } from "../../../../utils/token_manager.ts";
import { getEnv } from "../../../../utils/env_loader.ts";
import { parseJsonResponse } from "../../../../utils/response_helper.ts";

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
    let token;
    try {
      token = await getValidToken(userId);
      log.debug("✅ Token obtained for home config");
    } catch (tokenError) {
      log.error("❌ Failed to get token for home config:");
      log.error("   Token error:", tokenError instanceof Error ? tokenError.message : String(tokenError));
      throw new Error(`Token acquisition failed: ${tokenError instanceof Error ? tokenError.message : String(tokenError)}`);
    }
    
    const baseUrl = getEnv("API_REAL_BASE_URL");
    
    if (!baseUrl) {
      throw new Error("Missing API_REAL_BASE_URL in environment.");
    }

    const response = await fetchWithTorProxy(`${baseUrl}/mall/tg-home-config`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch home config: ${response.status} ${response.statusText}`);
    }

    // 使用统一的JSON解析方法
    const json = await parseJsonResponse(response, "SupportHomeConfig");
    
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

export async function handleGreetGeneral(ctx: CallbackQueryContext) {
  try {
    const data = ctx.callbackQuery.data; // e.g., greet_general_123456789
    const matches = data.match(/^greet_general_(\d+)$/);
    if (!matches) return;

    const userId = Number(matches[1]);

    const greetingText = `👋 Hello! Welcome to our support service.

We're happy to assist you with anything you need regarding your order, membership, or delivery.

Please feel free to type your message, and our team will get back to you shortly.`;

    await ctx.api.sendMessage(userId, greetingText);
    await ctx.answerCallbackQuery({ text: "✅ Greeting sent to user!" });
  } catch (err) {
    log.error("Error in handleGreetGeneral:", err);
    await ctx.answerCallbackQuery({ text: "❌ Failed to send greeting." });
  }
}

export async function handleGreetMarket(ctx: CallbackQueryContext) {
  try {
    const data = ctx.callbackQuery.data; // e.g., greet_market_123456789
    const matches = data.match(/^greet_market_(\d+)$/);
    if (!matches) return;

    const userId = Number(matches[1]);

    // 从后台获取首页配置
    const homeConfig = await getHomeConfig(userId);

    // 构建欢迎文本
    const welcomeText = `👋 *${homeConfig.title}*

${homeConfig.description}`;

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

    await ctx.api.sendMessage(userId, welcomeText, {
      parse_mode: "Markdown",
      reply_markup: keyboard,
    });

    await ctx.answerCallbackQuery({ text: "✅ Welcome message sent!" });

  } catch (err) {
    log.error("Error in handleGreetMarket:", err);
    await ctx.answerCallbackQuery({ text: "❌ Failed to send market greeting." });
  }
}

