import { log } from "../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { handleStart } from "./commands/handle_start.ts"; // 你的商城 /start
import { handleCartClick } from "./cart_click_ui.ts"; // 你的查看购物车
import { getRedis } from "../support/context/redis_context.ts";
import { handleDiscountCode } from "./handle_discount_code.ts";
import { clearAwaitingAddress } from "./commands/address_state.ts";
import { handleClientAddressInput } from "./commands/handleChangeAddress.ts";
import { isAwaitingAddress } from "./commands/address_state.ts";
// import其他商城模块...

import { handleCustomQuantityInput } from "./handle_custom_quantity.ts";
import { handleManualAddressInput } from "./commands/handleManualAddress.ts";
import { handleDebugCache } from "../support/commands/debug_cache.ts";
import { getAwaitingSku } from "./state/custom_quantity_state.ts";
import { isAwaitingAddressInput } from "./state/address_input_state.ts";
import { updateUserActivity } from "../../utils/session_manager.ts";
import { handleOrdersCommand } from "./commands/orders_command.ts";
import { handlePolicyCommand, handlePolicyCommandWithSection } from "./commands/policy_command.ts";
import { handleHelpCommand, handleBriefHelp } from "./commands/help_command.ts";
import { handleProfileCommand, handleBriefProfile } from "./commands/profile_command.ts";
import { handleOnlineStoreCommand, handleOnlineStoreWithCategories } from "./commands/online_store_command.ts";
import { handleProductsCommand, handleCategoriesCommand, handleCategoryCommand } from "./commands/products_categories_command.ts";

//import { handleClientMessage } from "../support/client_message.ts"; // 你的原有转发逻辑

export async function handlePrivateMessage(ctx: Context) {
  log.debug("🔍 [DEBUG] handlePrivateMessage called");    log.info("handlePrivateMessage");
  const text = ctx.message?.text || "";
  const userId = ctx.from?.id;

  // 更新用户活动时间
  if (userId) {
    try {
      await updateUserActivity(userId, 'telegram_bot');
    } catch (error) {
      log.warn(`Failed to update user activity for ${userId}:`, error);
    }
  }

  if (text === "/start") {
    return await handleStart(ctx);
  } else if (text.startsWith("/cart")) {
    return await handleCartClick(ctx);
  } else if (text.startsWith("/orders")) {
    return await handleOrdersCommand(ctx);
  } else if (text.startsWith("/policy")) {
    // Parse section parameter if provided (e.g., "/policy shipping")
    const parts = text.split(" ");
    const section = parts.length > 1 ? parts[1] : undefined;
    
    if (section) {
      return await handlePolicyCommandWithSection(ctx, section);
    } else {
      return await handlePolicyCommand(ctx);
    }
  } else if (text.startsWith("/help")) {
    // Parse parameter for brief help if provided (e.g., "/help brief")
    const parts = text.split(" ");
    const helpType = parts.length > 1 ? parts[1] : undefined;
    
    if (helpType === "brief") {
      return await handleBriefHelp(ctx);
    } else {
      return await handleHelpCommand(ctx);
    }
  } else if (text.startsWith("/profile")) {
    // Parse parameter for brief profile if provided (e.g., "/profile brief")
    const parts = text.split(" ");
    const profileType = parts.length > 1 ? parts[1] : undefined;
    
    if (profileType === "brief") {
      return await handleBriefProfile(ctx);
    } else {
      return await handleProfileCommand(ctx);
    }
  } else if (text.startsWith("/online_store") || text.startsWith("/store")) {
    // Parse parameter for categories view if provided (e.g., "/online_store categories")
    const parts = text.split(" ");
    const storeType = parts.length > 1 ? parts[1] : undefined;
    
    if (storeType === "categories") {
      return await handleOnlineStoreWithCategories(ctx);
    } else {
      return await handleOnlineStoreCommand(ctx);
    }
  } else if (text.startsWith("/products")) {
    return await handleProductsCommand(ctx);
  } else if (text.startsWith("/categories")) {
    return await handleCategoriesCommand(ctx);
  } else if (text.startsWith("/category")) {
    // Parse category type parameter (e.g., "/category digital")
    const parts = text.split(" ");
    const categoryType = parts.length > 1 ? parts[1] : undefined;
    return await handleCategoryCommand(ctx, categoryType);
  } else {
    log.debug("handleClientMessage 2");
    return await handleClientMessage(ctx);
  }
}

async function handleClientMessage(ctx: any) {
    const text = ctx.message?.text || "";
    const redis = getRedis();
  
    if (!ctx.chat?.type.startsWith("private")) return;
  
    const SUPPORT_GROUP_ID = Number(Deno.env.get("SUPPORT_GROUP_ID"));
  
    const userId = ctx.from?.id;
    if (!userId) return;
  
    if (text.startsWith("/")) {
      // system command, not forward to support, ignore
      return;
    } 

    //add discount code
    const state = await redis.get(`state:${userId}`);

    if (state === "awaiting_discount_code") {
        await handleDiscountCode(ctx, text);
        await redis.del(`state:${userId}`);
        return;
    }

    const awaitingAddress = await isAwaitingAddress(userId);
    if (awaitingAddress) {
      await handleClientAddressInput(ctx);
      return;
    }
    const customQuantityState = await getAwaitingSku(userId);
    if (customQuantityState) {
      await handleCustomQuantityInput(ctx);
      return;
    }
    
    const manualAddressState = await isAwaitingAddressInput(userId);
    if (manualAddressState) {
      await handleManualAddressInput(ctx);
      return;
    }
  
    // 检查 text 是否为空（避免发送空消息到 Support Group）
    if (!text || text.trim() === '') {
      log.debug(`Skipping empty message from user ${userId} - no text content (might be sticker/image/file)`);
      return;
    }
  
    let topicId = await redis.get(`support:topic:${userId}`);
  
    log.debug("topicId", topicId);
    log.debug("SUPPORT_GROUP_ID", SUPPORT_GROUP_ID);

    // 尝试发送消息到支持群组
    try {
      if (topicId) {
        // 如果有缓存的topicId，尝试使用它
        try {
          await ctx.api.sendMessage(SUPPORT_GROUP_ID, text, { message_thread_id: topicId });
          //await ctx.reply("✅ Your message has been sent to our support team!");
          return; // 成功发送，退出
        } catch (error) {
          log.support("Failed to send to existing topic, will create new topic");
          // 清除无效的topicId
          await redis.del(`support:topic:${userId}`);
        }
      }
      
      // 创建新主题
      try {
        const topic = await ctx.api.createForumTopic(SUPPORT_GROUP_ID, {
          name: `🧑‍💻 Support - ${ctx.from?.first_name ?? "Customer"}`,
        });
        topicId = topic.message_thread_id.toString();
        await redis.set(`support:topic:${userId}`, topicId);
        
        // 发送到新创建的主题
        await ctx.api.sendMessage(SUPPORT_GROUP_ID, text, { message_thread_id: topicId });
        //await ctx.reply("✅ Your message has been sent to our support team!");
      } catch (createTopicError) {
        log.error("Failed to create forum topic:", createTopicError);
        
        // 降级方案：直接发送到群组，不使用主题
        try {
          await ctx.api.sendMessage(SUPPORT_GROUP_ID, `📨 New message from ${ctx.from?.first_name ?? "Customer"} (ID: ${userId}):\n\n${text}`);
          //await ctx.reply("✅ Your message has been sent to our support team. We'll get back to you soon!");
        } catch (sendError) {
          log.error("Failed to send message to support group:", sendError);
          await ctx.reply("⚠️ Sorry, we're experiencing technical difficulties. Please try again later or contact us through other channels.");
        }
      }
    } catch (error) {
      log.error("Error in messageRouter:", error);
      await ctx.reply("⚠️ Failed to send your message. Please try again later.");
    }
  }
  