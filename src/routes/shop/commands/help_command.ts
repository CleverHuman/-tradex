import { log } from "../../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

export async function handleHelpCommand(ctx: Context) {
  const userId = ctx.from?.id;
  
  if (!userId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  log.debug("❓ [handleHelpCommand] Processing help request:", {
    userId,
    chatType: ctx.chat?.type
  });

  try {
    // 构建帮助文本
    const helpText = `🆘 **Available Commands**

🎯 **Core Commands:**
• \`/start\` - Start shopping and view main menu
• \`/help\` - Show this help message

🛒 **Shopping:**
• \`/online_store\` - Browse products in our online store
• \`/store\` - Same as /online_store (shortcut)
• \`/products\` - Browse products with category filter
• \`/categories\` - View product categories overview
• \`/category [type]\` - Switch to digital or physical products
• \`/cart\` - View your shopping cart
• \`/orders\` - View your order history
• \`/orders [page]\` - View specific page of orders (e.g., \`/orders 2\`)

👤 **Account:**
• \`/profile\` - View your profile and member benefits
• \`/profile brief\` - Quick profile overview

📋 **Information:**
• \`/policy\` - View complete shipping and refund policies

💡 **Usage Tips:**
• Use \`/start\` to access the interactive shopping interface
• Browse products with \`/online_store\` or use \`/products\` with filters
• Switch between digital and physical products with \`/category\`
• Check your order status anytime with \`/orders\`
• View your member level and benefits with \`/profile\`
• Review policies before making purchases with \`/policy\`

🚀 **Quick Actions:**
• Type any message to start a conversation with support
• Use commands above for instant access to information

📞 **Need Help?**
If you have questions or need assistance, just send a message and our support team will help you!`;

    await ctx.reply(helpText, {
      parse_mode: "Markdown"
    });
    
    log.debug("✅ [handleHelpCommand] Help message sent successfully");
    
  } catch (error) {
    log.error("❌ [handleHelpCommand] Error sending help message:", {
      error,
      errorMessage: (error as any)?.message,
      userId
    });
    
    // Fallback with simpler formatting if Markdown fails
    try {
      const fallbackText = `🆘 Available Commands

🎯 Core Commands:
• /start - Start shopping and view main menu
• /help - Show this help message

🛒 Shopping:
• /online_store - Browse products in our online store
• /store - Same as /online_store (shortcut)
• /products - Browse products with category filter
• /categories - View product categories overview
• /category [type] - Switch to digital or physical products
• /cart - View your shopping cart
• /orders - View your order history
• /orders [page] - View specific page of orders

👤 Account:
• /profile - View your profile and member benefits
• /profile brief - Quick profile overview

📋 Information:
• /policy - View complete shipping and refund policies

💡 Usage Tips:
• Use /start to access the interactive shopping interface
• Browse products with /online_store or use /products with filters
• Switch between digital and physical products with /category
• Check your order status anytime with /orders
• View your member level and benefits with /profile
• Review policies before making purchases with /policy

🚀 Quick Actions:
• Type any message to start a conversation with support
• Use commands above for instant access to information

📞 Need Help?
If you have questions or need assistance, just send a message and our support team will help you!`;

      await ctx.reply(fallbackText);
      
      log.debug("✅ [handleHelpCommand] Fallback help message sent successfully");
      
    } catch (fallbackError) {
      log.error("❌ [handleHelpCommand] Even fallback help message failed:", {
        fallbackError,
        errorMessage: (fallbackError as any)?.message,
        userId
      });
      
      await ctx.reply(
        "❌ Unable to display help information. Please try again later or contact support directly."
      );
    }
  }
}

// Alternative function to show brief help
export async function handleBriefHelp(ctx: Context) {
  const userId = ctx.from?.id;
  
  if (!userId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  log.debug("❓ [handleBriefHelp] Processing brief help request:", {
    userId,
    chatType: ctx.chat?.type
  });

  try {
    const briefHelpText = `🆘 **Quick Help**

**Main Commands:**
• \`/start\` - Shopping menu
• \`/online_store\` - Browse products
• \`/products\` - Browse with filters
• \`/categories\` - View categories
• \`/category [type]\` - Switch filter
• \`/cart\` - View cart
• \`/orders\` - Order history
• \`/profile\` - Your profile
• \`/policy\` - Policies
• \`/help\` - Full help

Type \`/help\` for detailed information or send a message for support assistance.`;

    await ctx.reply(briefHelpText, {
      parse_mode: "Markdown"
    });
    
    log.debug("✅ [handleBriefHelp] Brief help message sent successfully");
    
  } catch (error) {
    log.error("❌ [handleBriefHelp] Error sending brief help:", {
      error,
      errorMessage: (error as any)?.message,
      userId
    });
    
    await ctx.reply(
      "Commands: /start /online_store /products /categories /category /cart /orders /profile /policy /help\nType /help for details or send a message for support."
    );
  }
}
