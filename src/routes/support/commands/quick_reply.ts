import { log } from "../../../utils/logger.ts";
// 📁 src/commands/quick_reply.ts
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getRedis } from "../context/redis_context.ts";
import { CallbackQueryContext } from "https://deno.land/x/grammy@v1.18.1/mod.ts";




// 快捷回复预设键值（用于生成按钮）
export const quickReplyDefs = [
    { label: "👋 Greeting", key: "greeting" },
    { label: "🚚 Tracking Info", key: "tracking" },
    { label: "🛒 Order Issue", key: "order_issue" },
    { label: "📦 Delivery Issue", key: "delivery_issue" },
    { label: "🖥️ IT Issue", key: "it_issue" },
    { label: "🎖 Membership Level", key: "membership" },
    { label: "🎯 Add Points", key: "add_points" },
    { label: "💵 Payment", key: "payment" },
    { label: "✅ Complete Conversation", key: "complete" },
  ];
  
  // 构建快捷按钮键盘（从 Redis 获取真实存在的 key）
  export async function buildDynamicQuickReplyKeyboard(userId?: number): Promise<InlineKeyboard> {
    const kb = new InlineKeyboard();
    const redis = getRedis();
    const keys = await redis.keys("quickreply:*");
  
    if (!keys.length) {
      kb.text("⚠️ no reply", "noop").row();
      return kb;
    }
  
    for (const fullKey of keys) {
      const key = fullKey.replace("quickreply:", "");
      const labelDef = quickReplyDefs.find((d) => d.key === key);
      const label = labelDef?.label || key;
      const data = userId ? `quick_reply_${key}::${userId}` : `quick_reply_${key}`;
      kb.text(label, data).row();
      log.debug("buildDynamicQuickReplyKeyboard:" + label);
      log.debug("buildDynamicQuickReplyKeyboard data:" + data);
    }
  
    return kb;
  }
  
  // 处理 /faq <key> 命令
  export async function handleQuickReply(ctx: Context) {
    const msg = ctx.message?.text;
    if (!msg?.startsWith("/faq")) return;
  
    const parts = msg.split(" ");
    const key = parts[1]?.trim();
    if (!key) return await ctx.reply("❌ usage: /faq <keyword>", { reply_to_message_id: ctx.message?.message_id });
  
    const redis = getRedis();
    const value = await redis.get(`quickreply:${key}`);
    if (!value) return await ctx.reply(`⚠️ Couldn't find reply for “${key}”.`, { reply_to_message_id: ctx.message?.message_id });
  
    return await ctx.reply(value, { reply_to_message_id: ctx.message?.message_id });
  }
  

  export async function handleSetQuickReply(ctx: Context) {
    const msg = ctx.message?.text;
    if (!msg?.startsWith("/setreply")) return;
  
    const userId = ctx.from?.id ?? 0;
    const SUPPORT_GROUP_ID = Number(Deno.env.get("SUPPORT_GROUP_ID"));
    log.debug("handleSetQuickReply userId:" + userId);
    log.debug("handleSetQuickReply SUPPORT_GROUP_ID:" + SUPPORT_GROUP_ID);
    try {
      const member = await ctx.api.getChatMember(SUPPORT_GROUP_ID, userId);
      const isAdmin = ["administrator", "creator"].includes(member.status);
  
      if (!isAdmin) {
        return await ctx.reply("🚫 You don't have permission to set quick replies.", {
          reply_to_message_id: ctx.message?.message_id,
        });
      }
  
      const parts = msg.split(" ");
      const key = parts[1];
      const value = parts.slice(2).join(" ");
      if (!key || !value) {
        return await ctx.reply("❌ Usage: /setreply <keyword> <reply content>", {
          reply_to_message_id: ctx.message?.message_id,
        });
      }
  
      const redis = getRedis();
      await redis.set(`quickreply:${key}`, value);
  
      return await ctx.reply(`✅ Quick reply set for “${key}”.`, {
        reply_to_message_id: ctx.message?.message_id,
      });
  
    } catch (err) {
      log.error("❌ Error checking admin status:", err);
      return await ctx.reply("⚠️ Failed to verify your permissions.");
    }
  }

  
  // 显示按钮菜单 /faqmenu（动态读取 Redis 内容）
  export async function handleQuickMenu(ctx: Context,userId?: number) {
    const replyToUserId = ctx.message?.reply_to_message?.from?.id;
    if (!replyToUserId) {
      return await ctx.reply("⚠️ Please reply to a user's message before using /faqmenu.", {
        reply_to_message_id: ctx.message?.message_id,
      });
    }
    log.debug("handleQuickMenu userId:" + userId);
    //const replyToUserId = ctx.message?.reply_to_message?.from?.id;
    const keyboard = await buildDynamicQuickReplyKeyboard(userId);
    return await ctx.reply("📋 Quick reply menu:", {
      reply_markup: keyboard,
      reply_to_message_id: ctx.message?.message_id,
    });
  }
  
  // 处理按钮点击
  export async function handleCallbackQuery(ctx: Context) {
    const data = ctx.callbackQuery?.data;
    if (!data?.startsWith("quick_reply_")) return;

    log.debug("handleCallbackQuery data:" + data);
  
    const payload = data.replace("quick_reply_", "");
    const [key, userIdStr] = payload.split("::");
    const redis = getRedis();
    const value = await redis.get(`quickreply:${key}`);
    if (!value) {
      return await ctx.answerCallbackQuery({ text: "⚠️ No reply found" });
    }
  
    const targetUserId = userIdStr ? parseInt(userIdStr) : ctx.callbackQuery?.message?.reply_to_message?.from?.id || ctx.callbackQuery?.from?.id;
    if (targetUserId) {
      await ctx.api.sendMessage(targetUserId, value);
    } else {
      await ctx.reply(value);
    }
  
    await ctx.answerCallbackQuery();
  }