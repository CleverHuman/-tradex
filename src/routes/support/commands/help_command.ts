import { log } from "../../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

// 管理员用户ID列表
const ADMIN_USER_IDS = [
  7877953849, // ✅ replace with your Telegram user ID
  // add more admin IDs
];

// 检查用户是否为管理员
function isAdmin(userId: number): boolean {
  return ADMIN_USER_IDS.includes(userId);
}

export async function handleHelpCommand(ctx: Context) {
  const userId = ctx.from?.id;
  const topicId = ctx.message?.message_thread_id;
  
  if (!userId) {
    await ctx.reply("⚠️ Cannot determine user ID.", {
      message_thread_id: topicId
    });
    return;
  }
  
  const isUserAdmin = isAdmin(userId);
  
  log.debug("🆘 [handleHelpCommand] Processing help request:", {
    userId,
    topicId,
    chatType: ctx.chat?.type,
    isAdmin: isUserAdmin
  });

  // 构建基础帮助内容（所有支持人员都能看到）
  let helpMessage = `🆘 **Customer Support Commands**\n\n` +
    `**🎯 Core Commands:**\n` +
    `• \`/help\` - Show this help message\n` +
    `• \`/greeting\` - Send greeting to client\n` +
    `• \`/tracking\` - Request tracking information\n` +
    `• \`/payment\` - Process customer payment\n` +
    `• \`/complete_conversation\` - Close support session\n\n` +
    
    `**🛒 Order Related:**\n` +
    `• \`/order_issue\` - Report order problems\n` +
    `• \`/delivery_issue\` - Report delivery problems\n` +
    `• \`/cancel_order\` or \`/cancel\` - Cancel order input\n\n` +
    
    `**👤 Customer Management:**\n` +
    `• \`/membership_level\` - Check membership level\n` +
    `• \`/add_points\` - Add loyalty points to customer\n\n` +
    
    `**🔧 Technical Support:**\n` +
    `• \`/it_issue\` - Report technical issues\n\n`;

  // 🔒 管理员专用命令 (只有管理员能看到)
  if (isUserAdmin) {
    helpMessage += `**🔐 Admin Commands:**\n` +
      `• \`/manage_reply\` - Manage support commands (Admin only)\n` +
      `• \`/debug_cache\` - Debug cache information\n` +
      `• \`/bot_permissions\` - Check bot permissions\n\n`;
  }
  
  // 通用使用说明
  helpMessage += `**📝 Order Input Format:**\n` +
    `\`\`\`\nSKU, Amount, Quantity, ShippingCode, Name, Address, City, State, Postcode\n\nExample:\nGAM, 10, 2, EP, Mike Thomas, 19 Mulgrave Road, Perth, WA, 6000\`\`\`\n\n` +
    
    `**💡 Usage Tips:**\n` +
    `• Use \`/payment\` first to start order processing\n` +
    `• All messages are automatically forwarded to customers\n` +
    `• Use specific commands for better customer experience\n` +
    `• Type \`/cancel\` to stop any ongoing order input\n\n` +
    
    `**🚀 Quick Actions:**\n` +
    `• Forward messages directly to customers\n` +
    `• Access detailed order information via payment flow`;

  // 🔒 为管理员添加额外的管理员功能说明
  if (isUserAdmin) {
    helpMessage += `\n• Use custom commands set via \`/manage_reply\`\n` +
      `• Debug system information via \`/debug_cache\`\n` +
      `• Check bot permissions via \`/bot_permissions\``;
  }

  // 添加用户身份标识
  helpMessage += `\n\n👤 **Your Role:** ${isUserAdmin ? '🔐 Administrator' : '👥 Support Agent'}`;

  try {
    await ctx.reply(helpMessage, {
      parse_mode: "Markdown",
      message_thread_id: topicId
    });
    
    log.debug("✅ [handleHelpCommand] Help message sent successfully");
  } catch (error) {
    log.error("❌ [handleHelpCommand] Failed to send help message:", {
      error,
      errorMessage: (error as any)?.message,
      userId,
      topicId
    });
    
    // Fallback without markdown if formatting fails
    try {
      let fallbackMessage = "🆘 Customer Support Commands\n\n" +
        "Core Commands:\n" +
        "/help - Show this help message\n" +
        "/greeting - Send greeting to client\n" +
        "/tracking - Request tracking information\n" +
        "/payment - Process customer payment\n" +
        "/complete_conversation - Close support session\n\n" +
        "Order Related:\n" +
        "/order_issue - Report order problems\n" +
        "/delivery_issue - Report delivery problems\n" +
        "/cancel_order or /cancel - Cancel order input\n\n" +
        "Customer Management:\n" +
        "/membership_level - Check membership level\n" +
        "/add_points - Add loyalty points\n\n" +
        "Technical Support:\n" +
        "/it_issue - Report technical issues\n\n";

      // 🔒 管理员专用命令 (fallback版本)
      if (isUserAdmin) {
        fallbackMessage += "Admin Commands:\n" +
          "/manage_reply - Manage support commands (Admin only)\n" +
          "/debug_cache - Debug cache information\n" +
          "/bot_permissions - Check bot permissions\n\n";
      }

      fallbackMessage += "For detailed order format, please ask support for assistance.\n\n" +
        `Your Role: ${isUserAdmin ? 'Administrator' : 'Support Agent'}`;

      await ctx.reply(fallbackMessage, {
        message_thread_id: topicId
      });
    } catch (fallbackError) {
      log.error("❌ [handleHelpCommand] Even fallback help message failed:", fallbackError);
    }
  }
}
