import { log } from "../../../utils/logger.ts";
/*
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

export async function handleBotPermissions(ctx: Context) {
    const messageText = ctx.message?.text?.trim() || "";
  
    // 处理 /bot_permissions <chat_id>
    if (messageText.startsWith("/bot_permissions")) {
      const parts = messageText.split(" ");
      const chatId = parts[1];
  
      if (!chatId || !/^[-]?\d+$/.test(chatId)) {
        await ctx.reply("⚠️ usage error: please use `/bot_permissions <chat_id>`\nfor example: `/bot_permissions -1001234567890`", {
          parse_mode: "Markdown",
        });
        return;
      }
  
      try {
        const botMember = await ctx.api.getChatMember(chatId, ctx.me.id);
  
        const lines = [
          `🔍 Bot in Group *${chatId}* Permissions:`,
          `- 👤 Identity（status）：${botMember.status}`,
          `- 🛡️ Manage Topics（can_manage_topics）：${botMember.can_manage_topics === true ? "✅ YES" : "❌ NO"}`,
          `- ✉️ Send Messages（can_post_messages / can_send_messages）：${(botMember as any).can_post_messages ?? (botMember as any).can_send_messages ?? "❓Unknown"}`,
          `- 👻 （is_anonymous）：${botMember.is_anonymous === true ? "✅ YES" : "❌ NO"}`,
          `- ❎ delete messages permission：${botMember.can_delete_messages === true ? "✅ YES" : "❌ NO"}`,
        ];
  
        await ctx.api.reply(lines.join("\n"), { parse_mode: "Markdown" });
      } catch (e) {
        log.error("❌ check bot permissions error:", e);
        await ctx.api.reply(`❌ cannot get permissions info.\nmaybe:\n- bot is not in this group\n- chat_id is wrong (ensure it's correct -100... group id)\n- bot has no enough permissions to call getChatMember`);
      }
  
      return; // 已处理，不再执行后续逻辑
    }
  
    // 👉 这里是你已有的群聊逻辑（例如中转消息）
    // ... your logic here
  }
*/

  // routes/support/commands/handleBotPermissions.ts
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

const ADMIN_USER_IDS = [
    7877953849, // ✅ replace with your Telegram user ID
  // add more admin IDs
];

export async function handleBotPermissions(ctx: Context) {
    const fromId = ctx.from?.id;
    const chatId = ctx.chat?.id;
    const topicId = ctx.message?.message_thread_id;
  
    log.debug("🔍 [handleBotPermissions] Processing request:", {
      fromId,
      chatId,
      topicId,
      chatType: ctx.chat?.type
    });
  
    if (!fromId || !chatId) {
      return await ctx.reply("⚠️ Cannot determine user or chat ID.", {
        message_thread_id: topicId
      });
    }
  
    if (!ADMIN_USER_IDS.includes(fromId)) {
      return await ctx.reply("⛔ You are not authorized to use this command.", {
        message_thread_id: topicId
      });
    }
  
    try {
      const botMember = await ctx.api.getChatMember(chatId, ctx.me.id);
  
      const lines = [
        `🔍 **Bot Permissions in this group (${chatId}):**`,
        `- 👤 **Status**: ${botMember.status}`,
        `- 🛡️ **Manage Topics**: ${botMember.can_manage_topics === true ? "✅ YES" : "❌ NO"}`,
        `- ✉️ **Send Messages**: ${(botMember as any).can_post_messages ?? (botMember as any).can_send_messages ?? "❓ Unknown"}`,
        `- 👻 **Anonymous**: ${botMember.is_anonymous === true ? "✅ YES" : "❌ NO"}`,
        `- ❎ **Delete Messages**: ${botMember.can_delete_messages === true ? "✅ YES" : "❌ NO"}`,
        ``,
        `📊 **Additional Info:**`,
        `- 📱 **Chat Type**: ${ctx.chat?.type}`,
        `- 🆔 **Bot ID**: ${ctx.me.id}`,
        `- 👥 **Requested by**: ${ctx.from?.first_name} (${fromId})`
      ];
  
      // 只在Customer Support群组中回复，不发送到客户
      await ctx.reply(lines.join("\n"), { 
        parse_mode: "Markdown",
        message_thread_id: topicId
      });
      
      log.debug("✅ [handleBotPermissions] Permissions info sent to support group");
    } catch (e) {
      log.error("❌ [handleBotPermissions] Check bot permissions error:", e);

      await ctx.reply(
        `❌ **Failed to get permissions information**\n\n` +
        `**Possible reasons:**\n` +
        `• Bot is not in this group\n` +
        `• Insufficient permissions to view member info\n` +
        `• Group type is not supported\n` +
        `• API rate limiting\n\n` +
        `**Error details:** \`${(e as any)?.message || 'Unknown error'}\``,
        { 
          parse_mode: "Markdown",
          message_thread_id: topicId
        }
      );
    }
  }

