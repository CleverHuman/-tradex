import { log } from "../../utils/logger.ts";


import { Bot } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

export async function setupSupportCommands(bot: Bot) {
  const SUPPORT_GROUP_ID = Number(Deno.env.get("SUPPORT_GROUP_ID"));
  log.debug("SUPPORT_GROUP_ID", SUPPORT_GROUP_ID);
  const commands = [
    { command: "help", description: "Show all available commands and usage" },
    { command: "greeting", description: "Send greeting to client" },
    { command: "tracking", description: "Request tracking info" },
    { command: "order_issue", description: "Report order issue" },
    { command: "delivery_issue", description: "Report delivery problem" },
    { command: "it_issue", description: "Report technical issue" },
    { command: "membership_level", description: "Check membership level" },
    { command: "add_points", description: "Add loyalty points" },
    { command: "payment", description: "Confirm payment" },
   // { command: "complete_conversation", description: "Close support session" },
   // { command: "faqmenu", description: "Show quick reply menu" },
   // { command: "faq", description: "Show quick reply" },
   // { command: "setreply", description: "Set quick reply, use /setreply <keyword> <reply content>" },
    { command: "manage_reply", description: "Manage support commands (Admin only)" },
  ];

  try {
    // 首先验证群组是否存在和类型
    const chat = await bot.api.getChat(SUPPORT_GROUP_ID);
    log.info(`✅ Found support group: ${chat.title} (${chat.type})`);
    
    // 检查群组类型
    if (chat.type === "supergroup") {
      // Supergroup - 可以设置特定群组命令
      await bot.api.setMyCommands(commands, {
        scope: { type: "chat", chat_id: SUPPORT_GROUP_ID },
      });
      log.info("✅ Support commands registered for Supergroup!");
    } else {
      // 普通群组 - 使用全局命令
      log.debug("⚠️ Group is not a Supergroup, using global commands instead");
      await bot.api.setMyCommands(commands);
      log.info("✅ Support commands registered globally!");
    }
    
  } catch (error) {
    log.error("❌ Failed to setup support commands:", error);
    log.error("Please check:");
    log.error("1. SUPPORT_GROUP_ID is correct");
    log.error("2. Bot is added to the group");
    log.error("3. Bot has admin permissions");
    log.error("4. Group is a Supergroup (recommended)");
    
    // 尝试使用全局命令作为后备方案
    try {
      log.info("🔄 Trying to set global commands as fallback...");
      await bot.api.setMyCommands(commands);
      log.info("✅ Support commands registered globally as fallback!");
    } catch (fallbackError) {
      log.error("❌ Failed to set global commands as well:", fallbackError);
      log.debug("⚠️ Continuing without support commands...");
    }
  }
}
