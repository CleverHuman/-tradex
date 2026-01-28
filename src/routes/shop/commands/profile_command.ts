import { log } from "../../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getRedis } from "../../support/context/redis_context.ts";
import { config as apiConfig } from "../../../middleware/apiauth.ts";
import { fetchWithTorProxy } from "../../cart/utils/get_cache.ts";
import { parseJsonResponse } from "../../../utils/response_helper.ts";
import { handleSuspensionError } from "../../../utils/suspension_handler.ts";

export async function handleProfileCommand(ctx: Context) {
  const userId = ctx.from?.id;
  
  if (!userId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  log.debug("👤 [handleProfileCommand] Processing profile request:", {
    userId,
    chatType: ctx.chat?.type
  });

  try {
    // Show loading message
    const loadingMessage = await ctx.reply("👤 Loading your profile...");
    
    // 检查是否为临时用户
    const { isTempUser, getTempUserInfo } = await import("../../../middleware/apiauth.ts");
    const isTemp = await isTempUser(userId);
    
    if (isTemp) {
      // 临时用户：显示简化的profile信息
      await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
      await displayGuestProfile(ctx, userId);
      return;
    }
    
    const baseUrl = apiConfig.getMemberInfoUrl;
    if (!baseUrl) {
      await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
      await ctx.reply("⚠️ Configuration error: missing API_REAL_BASE_URL.");
      return;
    }

    const redisInstance = await getRedis();
    const redisKey = `user_token:${userId}`;
    const token = await redisInstance.get(redisKey);

    if (!token) {
      await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
      await ctx.reply("⚠️ Failed to load profile data. Please try /start to login again.");
      return;
    }
    
    log.debug("👤 [handleProfileCommand] Fetching profile from API:", {
      endpoint: baseUrl,
      userId
    });

    const response = await fetchWithTorProxy(`${baseUrl}`, {
      method: "GET",
      headers: { 
        "Content-Type": "application/json", 
        "Authorization": `Bearer ${token}` 
      },
    });

    if (!response.ok) {
      await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
      await ctx.reply("⚠️ Failed to fetch profile. Please try again later.");
      return;
    }

    // 使用统一的JSON解析方法
    const json = await parseJsonResponse(response, "UserProfile");
    log.debug("👤 [handleProfileCommand] Profile data:", JSON.stringify(json, null, 2));

    if (json.code !== 200 || !json.data) {
      await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
      await ctx.reply("⚠️ Failed to load profile data.");
      return;
    }

    const profile = json.data;

    // 根据等级获取折扣描述 (与handle_profile.ts保持一致)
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

    // 构建profile文本 (与handle_profile.ts保持一致格式)
    const profileText = `👤 <b>Your Profile                                                                   </b>\n
Username: ${profile.tgUsername}
Linked Account: ${profile.linkedAccountUsername || 'N/A'}
First Joined: ${profile.createTime}
Last Seen: ${profile.lastSeen}
Level: ${profile.levelName}
Points: ${parseFloat(profile.currentPoint || 0).toString()}
PCSP: ${formatPcspInfo()}
Discount: ${getDiscountDescription(profile.levelName)}`;

    log.debug("👤 [handleProfileCommand] Profile text generated:", {
      textLength: profileText.length,
      textPreview: profileText.substring(0, 200)
    });
    
    // Delete loading message and send profile
    await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
    
    await ctx.reply(profileText, { 
      parse_mode: "HTML" 
    });
    
    log.debug("✅ [handleProfileCommand] Profile message sent successfully");
    
  } catch (error) {
    log.error("❌ [handleProfileCommand] Error fetching profile:", {
      error,
      errorMessage: (error as any)?.message,
      userId
    });
    
    // Check if it's an account suspension error
    if ((error as any)?.message?.includes("Alert! Your account has been suspended")) {
      await handleSuspensionError(ctx, error);
      return;
    }
    
    // Try to delete loading message if it exists
    try {
      await ctx.api.deleteMessage(ctx.chat!.id, (await ctx.reply("")).message_id - 1);
    } catch (deleteError) {
      // Ignore delete error
    }
    
    await ctx.reply(
      "❌ **Unable to fetch your profile**\n\n" +
      "**Possible reasons:**\n" +
      "• Network connectivity issues\n" +
      "• Temporary service unavailability\n" +
      "• Authentication problems\n\n" +
      "Please try again in a few moments. If the problem persists, try /start to refresh your session.",
      {
        parse_mode: "Markdown"
      }
    );
  }
}

// Alternative function for brief profile display
export async function handleBriefProfile(ctx: Context) {
  const userId = ctx.from?.id;
  
  if (!userId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  log.debug("👤 [handleBriefProfile] Processing brief profile request:", {
    userId,
    chatType: ctx.chat?.type
  });

  try {
    const baseUrl = apiConfig.getMemberInfoUrl;
    if (!baseUrl) {
      await ctx.reply("⚠️ Configuration error.");
      return;
    }

    const redisInstance = await getRedis();
    const redisKey = `user_token:${userId}`;
    const token = await redisInstance.get(redisKey);

    if (!token) {
      await ctx.reply("⚠️ Please try /start to login again.");
      return;
    }

    const response = await fetchWithTorProxy(`${baseUrl}`, {
      method: "GET",
      headers: { 
        "Content-Type": "application/json", 
        "Authorization": `Bearer ${token}` 
      },
    });

    if (!response.ok) {
      await ctx.reply("⚠️ Failed to fetch profile.");
      return;
    }

    const json = await parseJsonResponse(response, "UserProfile");
    
    if (json.code !== 200 || !json.data) {
      await ctx.reply("⚠️ Failed to load profile data.");
      return;
    }

    const profile = json.data;

    // Brief profile format
    const briefProfileText = `👤 **Quick Profile**

**Level:** ${profile.levelName}
**Points:** ${parseFloat(profile.currentPoint || 0).toString()}
**Username:** ${profile.tgUsername}

Type \`/profile\` for detailed information.`;

    await ctx.reply(briefProfileText, {
      parse_mode: "Markdown"
    });
    
    log.debug("✅ [handleBriefProfile] Brief profile sent successfully");
    
  } catch (error) {
    log.error("❌ [handleBriefProfile] Error fetching brief profile:", {
      error,
      errorMessage: (error as any)?.message,
      userId
    });
    
    await ctx.reply(
      "❌ Unable to fetch profile. Please try again later or use /start to refresh your session."
    );
  }
}

// 显示guest用户的简化profile信息
async function displayGuestProfile(ctx: Context, userId: number) {
  try {
    const { getTempUserInfo } = await import("../../../middleware/apiauth.ts");
    const tempUserInfo = await getTempUserInfo(userId);
    
    if (!tempUserInfo) {
      await ctx.reply("⚠️ Guest session not found. Please try /start to initialize your session.");
      return;
    }
    
    // 查询Guest用户的PCSP状态
    let pcspInfo = "Not Active";
    try {
      const tempMemberId = tempUserInfo.tempMemberId;
      const pcspUrl = `${apiConfig.baseUrl}/mall/member/pcsp/check/${tempMemberId}`;
      log.debug(`📊 [displayGuestProfile] Checking PCSP for guest user ${tempMemberId}: ${pcspUrl}`);
      
      const pcspResponse = await fetchWithTorProxy(pcspUrl, {
        headers: { 'Content-Type': 'application/json' }
      });
      
      const pcspResult = await parseJsonResponse(pcspResponse, "GuestPcspStatus");
      
      if (pcspResult?.data && pcspResult.data.hasPcsp === true) {
        const expiryDate = pcspResult.data.expiryDate;
        if (expiryDate) {
          const expiry = new Date(expiryDate);
          const formatted = `${String(expiry.getDate()).padStart(2, '0')}-${String(expiry.getMonth() + 1).padStart(2, '0')}-${expiry.getFullYear()}`;
          pcspInfo = `✨ Active (Expires: ${formatted})`;
        } else {
          pcspInfo = "✨ Active";
        }
        log.info(`✅ [displayGuestProfile] Guest user ${tempMemberId} has active PCSP`);
      }
    } catch (err) {
      log.error("❌ [displayGuestProfile] Error checking guest PCSP status:", err);
      // 继续执行，默认显示 Not Active
    }
    
    // 计算Guest用户使用时间（仅作为信息显示）
    const createdAt = new Date(tempUserInfo.createdAt);
    const now = new Date();
    const daysSinceCreation = Math.floor((now.getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24));
    
    const guestProfileText = `🎭 **Guest Profile**

**Status:** Guest User
**Session ID:** ${tempUserInfo.tempMemberId}
**Level:** Guest (Level 0)
**Points:** 0 (Guest users don't accumulate points)
**PCSP:** ${pcspInfo}
**Days Active:** ${daysSinceCreation} days

**Guest Benefits:**
• 📦 Can place orders
• 📋 Can view order history  
• 💳 Full payment support
• 🚫 No points accumulation
• 🚫 No membership benefits${pcspInfo.includes('Active') ? '\n• ✨ PCSP: Immediate tracking access' : ''}

**💡 Want full features?**
Set a Telegram username in your Telegram settings, then use /start to become a permanent member and unlock:
• Member levels (Bronze, Silver, Gold, Diamond)
• Points accumulation and rewards
• Exclusive member discounts
• Priority support

**Commands Available:**
• \`/orders\` - View your order history
• \`/online_store\` - Browse products
• \`/help\` - Get help

**Note:** Guest users can shop indefinitely without time limits.`;

    await ctx.reply(guestProfileText, {
      parse_mode: "Markdown"
    });
    
    log.debug("✅ [displayGuestProfile] Guest profile sent successfully");
    
  } catch (error) {
    log.error("❌ [displayGuestProfile] Error displaying guest profile:", {
      error,
      errorMessage: (error as any)?.message,
      userId
    });
    
    await ctx.reply(
      "❌ Unable to load guest profile. Please try /start to refresh your session."
    );
  }
}
