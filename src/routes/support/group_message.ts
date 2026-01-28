import { log } from "../../utils/logger.ts";
// routes/support/group_message.ts
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getRedis } from "./context/redis_context.ts";
import { getOrderState, setOrderState, clearOrderState, validateOrderDetails, calculateOrderTotal, generateOrderId, createPaymentLink } from "./context/order_context.ts";
import { handleGreetingCommand } from "./commands/greeting_command.ts";
import { handleBotPermissions } from "./commands/bot_permissions.ts";
import { handleAddPointsCommand } from "./commands/add_points.ts";
import { handleQuickReply, handleSetQuickReply, handleQuickMenu } from "./commands/quick_reply.ts";
import { handleCommandManagement, handleCommandInput, isInCommandManagement } from "./commands/command_management.ts";
import { handlePayment } from "./commands/payment.ts";
import { handleDebugCache } from "./commands/debug_cache.ts";
import { handleOrderInput } from "./commands/payment.ts";
import { handleHelpCommand } from "./commands/help_command.ts";
// Helper function to find a command case-insensitively
async function findCommandDescription(redis: any, commandName: string): Promise<string | null> {
  // Try direct lookup first
  const directResult = await redis.get(`command:${commandName}`);
  if (directResult) return directResult;
  
  // If not found, try case-insensitive search
  const allCommands = await redis.keys("command:*");
  for (const cmdKey of allCommands) {
    const cmd = cmdKey.replace("command:", "");
    if (cmd.toLowerCase() === commandName.toLowerCase()) {
      return await redis.get(cmdKey);
    }
  }
  
  return null;
}

export async function handleGroupMessage(ctx: Context) {
  const SUPPORT_GROUP_ID = Number(Deno.env.get("SUPPORT_GROUP_ID"));
  const chatId = ctx.chat?.id;
  const userId = ctx.from?.id;
  const isTopicMessage = ctx.message?.is_topic_message;
  const topicId = ctx.message?.message_thread_id;
  const text = ctx.message?.text;

  log.debug("👥 HandleGroupMessage Debug Info:", {
    SUPPORT_GROUP_ID,
    chatId,
    userId,
    isTopicMessage,
    topicId,
    hasText: !!text,
    textPreview: text?.substring(0, 50),
    messageType: ctx.message?.text ? "text" : (ctx.message?.photo ? "photo" : "other")
  });

  if (chatId !== SUPPORT_GROUP_ID) {
    log.debug("ℹ️ Message not from support group, skipping:", { chatId, SUPPORT_GROUP_ID });
    return;
  }

  if (!isTopicMessage) {
    log.debug("ℹ️ Message not in topic, skipping:", { chatId, isTopicMessage });
    return;
  }

  log.debug("✅ Processing support group message:", { chatId, topicId, userId });

  // 查找 topic 对应的 userId
  let redis;
  try {
    redis = getRedis();
    log.debug("✅ Redis connection obtained for group message handling");
  } catch (error) {
    log.error("❌ Failed to get Redis connection in handleGroupMessage:", error);
    return;
  }

  const allKeys = await redis.keys("support:topic:*");
  let customerId: number | undefined = undefined;

  for (const key of allKeys) {
    const tid = await redis.get(key);
    if (Number(tid) === topicId) {
      customerId = Number(key.split(":")[2]);
      break;
    }
  }

  if (!customerId) {
    log.error("❗ Cannot find userId for this topicId");
    return;
  }

  if (!text) return;

  // Check for cancel_order command first
  if (text === "/cancel_order" || text.toLowerCase() === "/cancel" || text.toLowerCase() === "cancel") {
    const orderState = await getOrderState(userId || 0);
    if (orderState) {
      await clearOrderState(userId || 0);
      await ctx.api.sendMessage(ctx.chat.id, "✅ Order input cancelled. You can now continue with normal conversation.", {
        message_thread_id: topicId,
        reply_to_message_id: ctx.message?.message_id
      });
      return;
    } else {
      await ctx.api.sendMessage(ctx.chat.id, "ℹ️ No active order input session found.", {
        message_thread_id: topicId,
        reply_to_message_id: ctx.message?.message_id
      });
      return;
    }
  }

  // Check if user is in order input state
  const orderState = await getOrderState(userId || 0);
  if (orderState) {
    await handleOrderInput(ctx);
    return;
  }

  // ✨ 快捷命令识别和处理
  if (text.startsWith("/manage_reply")) {
    await handleCommandManagement(ctx);
    return;
  }

  // Check if user is in command management mode first
  if (userId && await isInCommandManagement(userId)) {
    // Handle command input and return early
    await handleCommandInput(ctx);
    return;
  }

  // Handle command input for command management
  const commandHandled = await handleCommandInput(ctx);
  if (commandHandled) return;

  // Handle custom commands from Redis
  if (text.startsWith("/")) {
    // Parse command with or without @BotUsername
    let commandName = "";
    if (text.includes("@")) {
      // Format is /command@BotUsername
      commandName = text.split("@")[0].substring(1).toLowerCase();
    } else {
      // Regular command format
      commandName = text.split(" ")[0].substring(1).toLowerCase();
    }
    
    // Use case-insensitive command lookup
    const commandDescription = await findCommandDescription(redis, commandName);
    
    if (commandDescription) {
      await ctx.api.sendMessage(customerId, commandDescription);
      return;
    }
  }

  if (text.startsWith("/help")) {
    await handleHelpCommand(ctx);
    return;
  }
  if (text.startsWith("/greeting")) {
    await handleGreetingCommand(ctx, customerId);
    return;
  }
  if (text.startsWith("/tracking")) {
    await ctx.api.sendMessage(customerId, "🚚 Please provide your order number so we can assist you.");
    return;
  }
  if (text.startsWith("/order_issue")) {
    await ctx.api.sendMessage(customerId, "🛒 Please describe the issue with your order, and we will help you resolve it.");
    return;
  }
  if (text.startsWith("/delivery_issue")) {
    await ctx.api.sendMessage(customerId, "📦 Please provide your tracking number and describe the delivery problem.");
    return;
  }
  if (text.startsWith("/it_issue")) {
    await ctx.api.sendMessage(customerId, "🖥️ Please describe the IT issue you are experiencing.");
    return;
  }
  if (text.startsWith("/membership_level")) {
    await ctx.api.sendMessage(customerId, "🎖 Let me check your membership level information...");
    return;
  }
  if (text.startsWith("/add_points")) {
    await handleAddPointsCommand(ctx, customerId);
    return;
  }
  if (text.startsWith("/payment")) {
    await handlePayment(ctx);
    return;
  }
  if (text.startsWith("/debug_cache")) {
    await handleDebugCache(ctx);
    return;
  }
  if (text.startsWith("/complete_conversation")) {
    await ctx.api.sendMessage(customerId, "✅ Thank you for contacting support. We are closing this conversation.");
    return;
  }

  if (text.startsWith("/bot_permissions")) {
    await ctx.reply("🔍 Checking bot permissions...");
    await handleBotPermissions(ctx);
    return;
  }

  // ✨ no command, just normal message, forward it
  await ctx.api.sendMessage(customerId, `💬 Support Reply:\n${ctx.message.text}`);
}

/*
async function handleOrderInput(ctx: Context) {
  const message = ctx.message?.text;
  if (!message) return;

  const userId = ctx.from?.id;
  if (!userId) return;

  const orderState = await getOrderState(userId);
  if (!orderState) return;

  const topicId = ctx.message?.message_thread_id;
  if (!topicId) return;

  // Parse order details
  const [sku, amount, quantity, shippingCode, ...addressParts] = message.split(",").map(part => part.trim());
  const quantityNum = parseInt(quantity);
  const amountNum = parseFloat(amount);

  const address = addressParts.filter(part => part.length > 0);

  // Validate order details
  const validation = await validateOrderDetails(
    sku,
    amountNum,
    quantityNum,
    shippingCode,
    address
  );
  if (!validation.valid) {
    await ctx.api.sendMessage(ctx.chat.id, `❌ ${validation.message}`, {
      message_thread_id: topicId,
      reply_to_message_id: ctx.message?.message_id
    });
    return;
  }

  // Calculate total
  const { total, currency } = await calculateOrderTotal(sku, Number(quantity), shippingCode, userId);

  // Generate order ID and payment link
  const orderId = await generateOrderId();
  const paymentLink = await createPaymentLink(orderId, total, currency, orderState.paymentMethod);

  // Send order confirmation
  await ctx.api.sendMessage(ctx.chat.id,
    `✅ Order created successfully!\n\n` +
    `Order ID: ${orderId}\n` +
    `Total: ${(total / 100).toFixed(2)} ${currency}\n` +
    `Payment Method: ${orderState.paymentMethod}\n\n` +
    `Please scan the QR code to complete payment:`,
    {
      message_thread_id: topicId,
      reply_to_message_id: ctx.message?.message_id
    }
  );

  // Send QR code image
  await ctx.api.sendPhoto(ctx.chat.id, paymentLink, {
    message_thread_id: topicId,
    caption: `Order ID: ${orderId}\nAmount: ${(total / 100).toFixed(2)} ${currency}`,
    reply_to_message_id: ctx.message?.message_id
  });

  // Clear order state
  await clearOrderState(userId);
}
*/



 

