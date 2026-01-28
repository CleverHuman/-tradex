import { InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

export const quickReplies = [
  { label: "👋 Greeting", text: "greeting" },
  { label: "🚚 Tracking Info", text: "tracking_info" },
  { label: "🛒 Order Issue", text: "order_issue" },
  { label: "📦 Delivery Issue", text: "delivery_issue" },
  { label: "🖥️ IT Issue", text: "it_issue" },
  { label: "🎖 Membership Level", text: "membership_level" },
  { label: "🎯 Add Points", text: "add_points" },
  { label: "💵 Payment", text: "payment" },
  { label: "✅ Complete Conversation", text: "complete_conversation" }, // 特殊
];

export function buildQuickReplyKeyboard() {
  const kb = new InlineKeyboard();

  for (const reply of quickReplies) {
    if (!reply.label || !reply.text) continue; // ✅ 完整保护

    if (reply.text === "complete_conversation") {
      kb.text("✅ Complete Conversation", "complete_conversation");
    } else {
      const encoded = btoa(reply.text);
      if (encoded.length > 64) continue; // ✅ callback_data 长度保护
      kb.text(reply.label, `quick_reply_${encoded}`);
    }
    kb.row(); // ✅ 只有有按钮后，才加 row
  }

  return kb;
}
