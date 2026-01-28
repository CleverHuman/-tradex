import { log } from "../../../utils/logger.ts";
import { CallbackQueryContext, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { safeAnswerCallback } from "../utils/safeAnswerCallback.ts";
import { getValidToken } from "../../../utils/token_manager.ts";
import { getEnv } from "../../../utils/env_loader.ts";
import { handleSuspensionError } from "../../../utils/suspension_handler.ts";
import { fetchWithTorProxy } from "../../cart/utils/get_cache.ts";
import { parseJsonResponse } from "../../../utils/response_helper.ts";

// 定义政策配置的接口
interface PolicyConfig {
  privacy_policy: string;
  terms_of_service: string;
  refund_policy: string;
  shipping_policy: string;
  contact_info: string;
}

// 获取政策配置的函数
async function getPolicyConfig(userId: number): Promise<PolicyConfig> {
  try {
    const token = await getValidToken(userId);
    const baseUrl = getEnv("API_REAL_BASE_URL");
    
    if (!baseUrl) {
      throw new Error("Missing API_REAL_BASE_URL in environment.");
    }

    const response = await fetchWithTorProxy(`${baseUrl}/mall/tg-policy-config`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch policy config: ${response.status} ${response.statusText}`);
    }

    // 使用统一的JSON解析方法
    const json = await parseJsonResponse(response, "PolicyConfig");
    
    if (json.code !== 200) {
      throw new Error(`API Error: ${json.msg || json.message}`);
    }

    return json.data;
  } catch (error) {
    log.error("Error fetching policy config:", error);
    
    // 检查是否是因为账户暂停导致的错误
    if (error.message && error.message.includes("Alert! Your account has been suspended")) {
      throw error; // 重新抛出暂停错误，让上层处理
    }
    
    // 返回默认配置作为fallback
    return {
      privacy_policy: "We respect your privacy and are committed to protecting your personal data.",
      terms_of_service: "By using our services, you agree to these terms and conditions.",
      refund_policy: "We offer refunds within 7 days of purchase for digital products.",
      shipping_policy: "We ship worldwide with discreet packaging.",
      contact_info: "For support, please contact us at support@yourdomain.com"
    };
  }
}

export async function handleViewPolicy(ctx: CallbackQueryContext) {
  try {
    await safeAnswerCallback(ctx);

    const userId = ctx.from?.id;
    if (!userId) {
      await ctx.reply("⚠️ Failed to identify user.");
      return;
    }

    // 从后台获取政策配置
    let policyConfig;
    try {
      policyConfig = await getPolicyConfig(userId);
    } catch (error) {
      log.error("Error fetching policy config:", error);
      
      // 检查是否是因为账户暂停导致的错误
      if (await handleSuspensionError(ctx, error)) {
        return;
      }
      
      throw error; // 重新抛出其他错误
    }

    // 构建政策文本
    const policyText = `📜 **Refund/Reship Policy**

${policyConfig.refund_policy}

📋 **Terms of Service**

${policyConfig.terms_of_service}

🚚 **Shipping Policy**

${policyConfig.shipping_policy}

🔒 **Privacy Policy**

${policyConfig.privacy_policy}

📞 **Contact Information**

${policyConfig.contact_info}`;

    const keyboard = new InlineKeyboard().text("❌ Close", "close_policy");

    await ctx.reply(policyText, {
      parse_mode: "Markdown",
      reply_markup: keyboard,
    });
  } catch (err) {
    log.error("Error in handleViewPolicy:", err);
    await ctx.reply("⚠️ Failed to load policy, please try again later.");
  }
}

export async function handleClosePolicy(ctx: CallbackQueryContext) {
  try {
    // 删除用户看到的消息（必须是 bot 自己发的）
    await ctx.deleteMessage();
  } catch (err) {
    log.error("❌ Failed to delete policy message:", err);
    await ctx.reply("⚠️ Unable to delete the message.");
  }
}
