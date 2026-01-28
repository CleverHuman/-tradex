import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { log } from "../../../utils/logger.ts";
import { generateAnonymousUserId, isInAnonymousMode, getAnonymousTimeRemaining, clearAnonymousData } from "../../../utils/anonymous_user.ts";

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
}

/**
 * Enable anonymous shopping mode
 */
export async function handleAnonymousMode(ctx: Context) {
  const realUserId = ctx.from?.id;
  
  if (!realUserId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  if (!redisInstance) {
    await ctx.reply("⚠️ System error. Please try again later.");
    return;
  }

  log.debug("🕶️ [handleAnonymousMode] Processing anonymous mode request:", {
    userId: realUserId,
    chatType: ctx.chat?.type
  });

  try {
    // Check if already in anonymous mode
    const isAnonymous = await isInAnonymousMode(realUserId);
    if (isAnonymous) {
      const remainingTime = await getAnonymousTimeRemaining(realUserId);
      await ctx.reply(`🕶️ **You are already in anonymous shopping mode**\n\n` +
        `• Time remaining: ${remainingTime} minutes\n` +
        `• Use \`/normal_mode\` to return to normal mode\n` +
        `• Use \`/anonymous_status\` to check detailed status`, 
        { parse_mode: "Markdown" });
      return;
    }

    const anonymousId = generateAnonymousUserId();
    
    // Set anonymous session (2 hours validity)
    await redisInstance.set(`user:${realUserId}:anonymous_mode`, anonymousId, { ex: 7200 });
    
    // Clear existing cart and address (avoid data confusion)
    await redisInstance.del(`cart:${realUserId}`);
    await redisInstance.del(`shipping:${realUserId}`);
    await redisInstance.del(`user:${realUserId}:address`);
    await redisInstance.del(`coupon:${realUserId}`);
    
    log.info(`✅ Anonymous mode enabled for user ${realUserId} with ID: ${anonymousId}`);
    
    await ctx.reply(`🕶️ **Anonymous Shopping Mode Enabled**\n\n` +
      `• You can now browse and purchase products completely anonymously\n` +
      `• Anonymous session will automatically expire after 2 hours\n` +
      `• Use \`/normal_mode\` to return to normal mode anytime\n` +
      `• Use \`/anonymous_status\` to check current status\n` +
      `• Anonymous orders are stored independently and not linked to your account\n\n` +
      `🔒 **Privacy Protection**: Your real identity will be completely hidden`,
      { parse_mode: "Markdown" });
      
  } catch (error) {
    log.error("❌ [handleAnonymousMode] Error enabling anonymous mode:", {
      error,
      errorMessage: (error as any)?.message,
      userId: realUserId
    });
    
    await ctx.reply(
      "❌ **Failed to Enable Anonymous Mode**\n\n" +
      "Please try again later. If the problem persists, please contact customer service.",
      { parse_mode: "Markdown" }
    );
  }
}

/**
 * Return to normal shopping mode
 */
export async function handleNormalMode(ctx: Context) {
  const realUserId = ctx.from?.id;
  
  if (!realUserId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  if (!redisInstance) {
    await ctx.reply("⚠️ System error. Please try again later.");
    return;
  }

  log.debug("👤 [handleNormalMode] Processing normal mode request:", {
    userId: realUserId,
    chatType: ctx.chat?.type
  });

  try {
    // Check if currently in anonymous mode
    const anonymousId = await redisInstance.get(`user:${realUserId}:anonymous_mode`);
    if (!anonymousId) {
      await ctx.reply(`👤 **You are not currently in anonymous mode**\n\n` +
        `• Use \`/anonymous\` to enable anonymous shopping\n` +
        `• Anonymous shopping completely protects your privacy`,
        { parse_mode: "Markdown" });
      return;
    }
    
    // Clear anonymous mode
    await redisInstance.del(`user:${realUserId}:anonymous_mode`);
    
    // Clear anonymous shopping cart data
    await clearAnonymousData(anonymousId);
    
    log.info(`✅ Normal mode restored for user ${realUserId}, cleared anonymous ID: ${anonymousId}`);
    
    await ctx.reply(`👤 **Returned to Normal Shopping Mode**\n\n` +
      `• You are now shopping with your formal account\n` +
      `• Anonymous session data has been cleared\n` +
      `• You can view order history and member information\n` +
      `• Use \`/profile\` to view account information`,
      { parse_mode: "Markdown" });
      
  } catch (error) {
    log.error("❌ [handleNormalMode] Error returning to normal mode:", {
      error,
      errorMessage: (error as any)?.message,
      userId: realUserId
    });
    
    await ctx.reply(
      "❌ **Failed to Return to Normal Mode**\n\n" +
      "Please try again later. If the problem persists, please contact customer service.",
      { parse_mode: "Markdown" }
    );
  }
}

/**
 * View anonymous mode status
 */
export async function handleAnonymousStatus(ctx: Context) {
  const realUserId = ctx.from?.id;
  
  if (!realUserId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  if (!redisInstance) {
    await ctx.reply("⚠️ System error. Please try again later.");
    return;
  }

  log.debug("�� [handleAnonymousStatus] Processing status request:", {
    userId: realUserId,
    chatType: ctx.chat?.type
  });

  try {
    const anonymousId = await redisInstance.get(`user:${realUserId}:anonymous_mode`);
    
    if (anonymousId) {
      const remainingTime = await getAnonymousTimeRemaining(realUserId);
      const hours = Math.floor(remainingTime / 60);
      const minutes = remainingTime % 60;
      
      let timeDisplay;
      if (hours > 0) {
        timeDisplay = `${hours} hours ${minutes} minutes`;
      } else {
        timeDisplay = `${minutes} minutes`;
      }
      
      await ctx.reply(`🕶️ **Current Status: Anonymous Shopping Mode**\n\n` +
        `• Anonymous ID: \`${anonymousId}\`\n` +
        `• Time remaining: ${timeDisplay}\n` +
        `• Privacy protection: ✅ Enabled\n\n` +
        `**Available commands:**\n` +
        `• \`/normal_mode\` - Return to normal mode\n` +
        `• \`/products\` - Browse products\n` +
        `• \`/cart\` - View shopping cart`,
        { parse_mode: "Markdown" });
    } else {
      await ctx.reply(`👤 **Current Status: Normal Shopping Mode**\n\n` +
        `• Shopping with real account\n` +
        `• Can view order history and member information\n\n` +
        `**Available commands:**\n` +
        `• \`/anonymous\` - Enable anonymous shopping\n` +
        `• \`/profile\` - View account information\n` +
        `• \`/orders\` - View order history`,
        { parse_mode: "Markdown" });
    }
    
  } catch (error) {
    log.error("❌ [handleAnonymousStatus] Error checking status:", {
      error,
      errorMessage: (error as any)?.message,
      userId: realUserId
    });
    
    await ctx.reply(
      "❌ **Failed to Get Status**\n\n" +
      "Please try again later. If the problem persists, please contact customer service.",
      { parse_mode: "Markdown" }
    );
  }
}
