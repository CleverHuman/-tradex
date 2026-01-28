import { log } from "../../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getValidToken } from "../../../utils/token_manager.ts";
import { getEnv } from "../../../utils/env_loader.ts";
import { handleSuspensionError } from "../../../utils/suspension_handler.ts";
import { fetchWithTorProxy } from "../../cart/utils/get_cache.ts";
import { parseJsonResponse } from "../../../utils/response_helper.ts";
import { replaceLastMessage } from "../../../utils/message_cleaner.ts";

// 定义政策配置的接口 (与handle_policy.ts保持一致)
interface PolicyConfig {
  privacy_policy: string;
  terms_of_service: string;
  refund_policy: string;
  shipping_policy: string;
  contact_info: string;
}

// 获取政策配置的函数 (复用handle_policy.ts的逻辑)
async function getPolicyConfig(userId: number): Promise<PolicyConfig> {
  try {
    const token = await getValidToken(userId);
    const baseUrl = getEnv("API_REAL_BASE_URL");
    
    if (!baseUrl) {
      throw new Error("Missing API_REAL_BASE_URL in environment.");
    }

    log.debug("📋 [getPolicyConfig] Fetching policy from API:", {
      endpoint: `${baseUrl}/mall/tg-policy-config`,
      userId
    });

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

    log.debug("📋 [getPolicyConfig] Policy config fetched successfully");
    return json.data;
  } catch (error) {
    log.error("❌ [getPolicyConfig] Error fetching policy config:", error);
    
    // 检查是否是因为账户暂停导致的错误
    if ((error as any).message && (error as any).message.includes("Alert! Your account has been suspended")) {
      throw error; // 重新抛出暂停错误，让上层处理
    }
    
    // 返回默认配置作为fallback
    log.warn("📋 [getPolicyConfig] Using fallback policy config");
    return {
      privacy_policy: "We respect your privacy and are committed to protecting your personal data.",
      terms_of_service: "By using our services, you agree to these terms and conditions.",
      refund_policy: "We offer refunds within 7 days of purchase for digital products.",
      shipping_policy: "We ship worldwide with discreet packaging.",
      contact_info: "For support, please contact us at support@yourdomain.com"
    };
  }
}

export async function handlePolicyCommand(ctx: Context) {
  const userId = ctx.from?.id;
  
  if (!userId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  log.debug("📋 [handlePolicyCommand] Processing policy request:", {
    userId,
    chatType: ctx.chat?.type
  });

  try {
    // Show loading message
    const loadingMessage = await ctx.reply("📋 Loading shipping policy...");
    
    // 从后台获取政策配置
    let policyConfig: PolicyConfig;
    try {
      policyConfig = await getPolicyConfig(userId);
    } catch (error) {
      log.error("❌ [handlePolicyCommand] Error fetching policy config:", error);
      
      // 检查是否是因为账户暂停导致的错误
      if ((error as any).message && (error as any).message.includes("Alert! Your account has been suspended")) {
        await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
        await handleSuspensionError(ctx, error);
        return;
      }
      
      throw error; // 重新抛出其他错误
    }

    // 构建政策文本 (与handle_policy.ts保持相同格式)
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

    log.debug("📋 [handlePolicyCommand] Policy text generated:", {
      textLength: policyText.length,
      textPreview: policyText.substring(0, 200)
    });
    
    // Delete loading message and send policy
    await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
    
    // 创建返回主菜单的按钮
    const keyboard = new InlineKeyboard()
      .text("🏠 Back to Main Menu", "back_to_menu");
    
    const sentMessage = await ctx.reply(policyText, {
      parse_mode: "Markdown",
      reply_markup: keyboard
    });
    
    // 保存消息ID供下次导航时删除
    if (sentMessage && sentMessage.message_id) {
      await replaceLastMessage(ctx, userId, sentMessage.message_id);
    }
    
    log.debug("✅ [handlePolicyCommand] Policy message sent successfully");
    
  } catch (error) {
    log.error("❌ [handlePolicyCommand] Error fetching policy:", {
      error,
      errorMessage: (error as any)?.message,
      userId
    });
    
    // Try to delete loading message if it exists
    try {
      await ctx.api.deleteMessage(ctx.chat!.id, (await ctx.reply("")).message_id - 1);
    } catch (deleteError) {
      // Ignore delete error
    }
    
    await ctx.reply(
      "❌ **Unable to fetch shipping policy**\n\n" +
      "**Possible reasons:**\n" +
      "• Network connectivity issues\n" +
      "• Temporary service unavailability\n" +
      "• Authentication problems\n\n" +
      "Please try again in a few moments. If the problem persists, contact support.",
      {
        parse_mode: "Markdown"
      }
    );
  }
}

// Alternative function for specific policy sections
export async function handlePolicyCommandWithSection(ctx: Context, section?: string) {
  const userId = ctx.from?.id;
  
  if (!userId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  log.debug("📋 [handlePolicyCommandWithSection] Processing policy request:", {
    userId,
    section,
    chatType: ctx.chat?.type
  });

  try {
    const policyConfig = await getPolicyConfig(userId);
    
    let policyText = "";
    
    // If section is specified, show only that section
    switch (section?.toLowerCase()) {
      case "shipping":
        policyText = `🚚 **Shipping Policy**\n\n${policyConfig.shipping_policy}`;
        break;
      case "refund":
        policyText = `📜 **Refund/Reship Policy**\n\n${policyConfig.refund_policy}`;
        break;
      case "terms":
        policyText = `📋 **Terms of Service**\n\n${policyConfig.terms_of_service}`;
        break;
      case "privacy":
        policyText = `🔒 **Privacy Policy**\n\n${policyConfig.privacy_policy}`;
        break;
      case "contact":
        policyText = `📞 **Contact Information**\n\n${policyConfig.contact_info}`;
        break;
      default:
        // Show all policies if no specific section requested
        policyText = `📜 **Refund/Reship Policy**

${policyConfig.refund_policy}

📋 **Terms of Service**

${policyConfig.terms_of_service}

🚚 **Shipping Policy**

${policyConfig.shipping_policy}

🔒 **Privacy Policy**

${policyConfig.privacy_policy}

📞 **Contact Information**

${policyConfig.contact_info}`;
    }
    
    await ctx.reply(policyText, {
      parse_mode: "Markdown"
    });
    
    log.debug("✅ [handlePolicyCommandWithSection] Policy section sent successfully");
    
  } catch (error) {
    log.error("❌ [handlePolicyCommandWithSection] Error fetching policy:", {
      error,
      errorMessage: (error as any)?.message,
      userId,
      section
    });
    
    await ctx.reply(
      "❌ Unable to fetch policy information. Please try again later or contact support.",
      {
        parse_mode: "Markdown"
      }
    );
  }
}
