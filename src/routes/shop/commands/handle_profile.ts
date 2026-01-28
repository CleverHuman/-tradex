import { log } from "../../../utils/logger.ts";
import { CallbackQueryContext } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getRedis } from "../../support/context/redis_context.ts";
import { config as apiConfig } from "../../../middleware/apiauth.ts";
import { safeAnswerCallback } from "../utils/safeAnswerCallback.ts";
import { deleteCallbackMessage, replaceLastMessage } from "../../../utils/message_cleaner.ts";

import { api} from "../../../lib/api.ts";
import { fetchWithTorProxy } from "../../cart/utils/get_cache.ts";
import { parseJsonResponse } from "../../../utils/response_helper.ts";

// 配置接口
interface ProfileConfig {
  useTestEndpoint: boolean;
  productionEndpoint: string;
  testEndpoint: string;
}

// 默认配置
const defaultConfig: ProfileConfig = {
  useTestEndpoint: false,
  productionEndpoint: "https://api.tradex.com/v1",
  testEndpoint: "https://test-api.tradex.com/v1"
};

let config: ProfileConfig = { ...defaultConfig };

// 设置配置的函数
export function setProfileConfig(newConfig: Partial<ProfileConfig>) {
  config = { ...defaultConfig, ...newConfig };
}

// 获取当前使用的端点
function getCurrentEndpoint(): string {
  return config.useTestEndpoint ? config.testEndpoint : config.productionEndpoint;
}

export async function handleViewProfile(ctx: CallbackQueryContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await safeAnswerCallback(ctx, "⚠️ Failed to identify user");
    }

    // 删除上一条消息，保持聊天界面整洁
    await deleteCallbackMessage(ctx);
    await safeAnswerCallback(ctx);

    // 检查是否为临时用户
    const { isTempUser, getTempUserInfo } = await import("../../../middleware/apiauth.ts");
    const isTemp = await isTempUser(userId);
    
    if (isTemp) {
      // 临时用户：显示简化的profile信息
      await displayGuestProfileCallback(ctx, userId);
      return;
    }

    const baseUrl = apiConfig.getMemberInfoUrl;
    if (!baseUrl) {
      return await ctx.reply("⚠️ Configuration error: missing API_REAL_BASE_URL.");
    }

    const redisInstance = await getRedis();
    const redisKey = `user_token:${userId}`;
    const token = await redisInstance.get(redisKey);

    if (!token) {
      return await ctx.reply("⚠️ Failed to load profile data.1");
    }
    
    const response = await fetchWithTorProxy(`${baseUrl}`, {
        method: "GET",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        //body: JSON.stringify({userId: userId }),
      });


    if (!response.ok) {
      return await ctx.reply("⚠️ Failed to fetch profile.2 Please try again later.");
    }

    // 使用统一的JSON解析方法
    const json = await parseJsonResponse(response, "UserProfile");
    log.debug("Profile data:", JSON.stringify(json, null, 2));

    if (json.code !== 200 || !json.data) {
      return await ctx.reply("⚠️ Failed to load profile data.3");
    }

    const profile = json.data;

    // 根据等级获取折扣描述
    const getDiscountDescription = (levelName: string) => {
        switch (levelName) {
            case 'Bronze':
                return 'Exclusive discounts & Access to community support';
            case 'Silver':
                return '$10 Discount & Live chat support';
            case 'Gold':
                return '$20 Discount & Live chat support';
            case 'Platinum':
                return '3% Discount & Free shipping & Dedicated Account Manager';
            case 'Diamond':
                return '5% Discount & Free shipping & Dedicated Account Manager';
            default:
                return 'N/A';
        }
    };

    // 格式化PCSP信息
    const formatPcspInfo = () => {
      if (profile.pcspStatus === 1 && profile.pcspExpiryDate) {
        // PCSP有效
        try {
          const expiryDate = new Date(profile.pcspExpiryDate);
          const formattedDate = expiryDate.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
          }).replace(/\//g, '-');
          return `✨ Active (Expires: ${formattedDate})`;
        } catch (e) {
          return '✨ Active';
        }
      } else {
        return 'Not Active';
      }
    };

    const profileText = `👤 <b>Your Profile                                                                   </b>\n
Username: ${profile.tgUsername}
Linked Account: ${profile.linkedAccountUsername || 'N/A'}
First Joined: ${profile.createTime}
Last Seen: ${profile.lastSeen}
Level: ${profile.levelName}
Points: ${parseFloat(profile.currentPoint || 0).toString()}
PCSP: ${formatPcspInfo()}
Discount: ${getDiscountDescription(profile.levelName)}`;
    /*
    const profileText = `👤 <b>Your Profile                                                                   </b>\n
Username: ${profile.username}
Linked Account: ${profile.linkedusername}
First Joined: ${profile.firstjoined}
Last Seen: ${profile.lastseen}
Level: ${profile.level}
Points: ${profile.points}
Discount: ${profile.discount}%`;
*/

    // 创建返回主菜单的按钮
    const keyboard = new InlineKeyboard()
      .text("🏠 Back to Main Menu", "back_to_menu");

    const sentMessage = await ctx.reply(profileText, { 
      parse_mode: "HTML",
      reply_markup: keyboard
    });
    
    // 保存消息ID供下次导航时删除
    if (sentMessage && sentMessage.message_id) {
      await replaceLastMessage(ctx, userId, sentMessage.message_id);
    }
  } catch (err) {
    log.error("Error in handleViewProfile:", err);
    await ctx.reply("⚠️ An error occurred while fetching profile.");
  }
}

// 显示guest用户的简化profile信息（callback版本）
async function displayGuestProfileCallback(ctx: CallbackQueryContext, userId: number) {
  try {
    const { getTempUserInfo } = await import("../../../middleware/apiauth.ts");
    const { fetchWithTorProxy } = await import("../../cart/utils/get_cache.ts");
    const { parseJsonResponse } = await import("../../../utils/response_helper.ts");
    const tempUserInfo = await getTempUserInfo(userId);
    
    log.debug("🔍 [displayGuestProfileCallback] tempUserInfo:", JSON.stringify(tempUserInfo, null, 2));
    
    if (!tempUserInfo) {
      log.warn("⚠️ [displayGuestProfileCallback] No temp user info found for userId:", userId);
      await ctx.reply("⚠️ Guest session not found. Please try /start to initialize your session.");
      await safeAnswerCallback(ctx);
      return;
    }
    
    // Validate required fields
    if (!tempUserInfo.tempMemberId) {
      log.error("❌ [displayGuestProfileCallback] Missing tempMemberId in tempUserInfo");
      throw new Error("Invalid guest session data: missing tempMemberId");
    }
    
    if (!tempUserInfo.createdAt) {
      log.warn("⚠️ [displayGuestProfileCallback] Missing createdAt, using current date");
      tempUserInfo.createdAt = new Date().toISOString();
    }
    
    // 查询Guest用户的PCSP状态
    let pcspInfo = "Not Active";
    try {
      const tempMemberId = tempUserInfo.tempMemberId;
      const pcspUrl = `${apiConfig.baseUrl}/mall/member/pcsp/check/${tempMemberId}`;
      log.debug(`📊 [displayGuestProfileCallback] Checking PCSP for guest user ${tempMemberId}: ${pcspUrl}`);
      
      const pcspResponse = await fetchWithTorProxy(pcspUrl, {
        headers: { 'Content-Type': 'application/json' }
      });
      
      const pcspResult = await parseJsonResponse(pcspResponse, "GuestPcspStatus");
      log.debug(`📊 [displayGuestProfileCallback] PCSP check result:`, JSON.stringify(pcspResult, null, 2));
      
      if (pcspResult?.data && pcspResult.data.hasPcsp === true) {
        const expiryDate = pcspResult.data.expiryDate;
        if (expiryDate) {
          const expiry = new Date(expiryDate);
          const formatted = `${String(expiry.getDate()).padStart(2, '0')}-${String(expiry.getMonth() + 1).padStart(2, '0')}-${expiry.getFullYear()}`;
          pcspInfo = `✨ Active (Expires: ${formatted})`;
        } else {
          pcspInfo = "✨ Active";
        }
        log.info(`✅ [displayGuestProfileCallback] Guest user ${tempMemberId} has active PCSP`);
      } else {
        log.info(`📊 [displayGuestProfileCallback] Guest user ${tempMemberId} does not have active PCSP`);
      }
    } catch (err) {
      log.error("❌ [displayGuestProfileCallback] Error checking guest PCSP status:", {
        error: err,
        message: (err as any)?.message,
        stack: (err as any)?.stack
      });
      // 继续执行，默认显示 Not Active
    }
    
    // 计算Guest用户使用时间（仅作为信息显示）
    const createdAt = new Date(tempUserInfo.createdAt);
    const now = new Date();
    const daysSinceCreation = Math.floor((now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24));
    
    const guestProfileText = `🎭 <b>Guest Profile</b>

<b>Status:</b> Guest User
<b>Session ID:</b> ${tempUserInfo.tempMemberId}
<b>Level:</b> Guest (Level 0)
<b>Points:</b> 0 (Guest users don't accumulate points)
<b>PCSP:</b> ${pcspInfo}
<b>Days Active:</b> ${daysSinceCreation} days

<b>Guest Benefits:</b>
• 📦 Can place orders
• 📋 Can view order history  
• 💳 Full payment support
• 🚫 No points accumulation
• 🚫 No membership benefits${pcspInfo.includes('Active') ? '\n• ✨ PCSP: Immediate tracking access' : ''}

<b>💡 Want full features?</b>
Set a Telegram username, then use /start to unlock:
• Member levels &amp; discounts
• Points accumulation
• Priority support

<b>Available Commands:</b>
• /orders - View order history
• /online_store - Browse products
• /help - Get help

<i>Note: Guest users can shop indefinitely without time limits</i>`;

    // 创建返回主菜单的按钮
    const keyboard = new InlineKeyboard()
      .text("🏠 Back to Main Menu", "back_to_menu");

    const sentMessage = await ctx.reply(guestProfileText, {
      parse_mode: "HTML",
      reply_markup: keyboard
    });
    
    // 保存消息ID供下次导航时删除
    if (sentMessage && sentMessage.message_id) {
      await replaceLastMessage(ctx, userId, sentMessage.message_id);
    }
    
    log.debug("✅ [displayGuestProfileCallback] Guest profile sent successfully");
    
  } catch (error) {
    log.error("❌ [displayGuestProfileCallback] Error displaying guest profile:", {
      error,
      errorMessage: (error as any)?.message,
      errorStack: (error as any)?.stack,
      userId
    });
    
    // More specific error message
    const errorMsg = (error as any)?.message || "Unknown error";
    await ctx.reply(`❌ Unable to load guest profile: ${errorMsg}\n\nPlease try /start to refresh your session.`);
    await safeAnswerCallback(ctx);
  }
}
