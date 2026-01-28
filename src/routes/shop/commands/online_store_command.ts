import { log } from "../../../utils/logger.ts";
import { Context, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getCachedProductData } from "../../cart/utils/get_cache.ts";
import { handleSuspensionError } from "../../../utils/suspension_handler.ts";
import { replaceLastMessage } from "../../../utils/message_cleaner.ts";

export async function handleOnlineStoreCommand(ctx: Context) {
  const userId = ctx.from?.id;
  
  if (!userId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  log.debug("🛍️ [handleOnlineStoreCommand] Processing online store request:", {
    userId,
    chatType: ctx.chat?.type
  });

  try {
    // 删除上一条消息，保持聊天界面整洁
    await replaceLastMessage(ctx, userId);
    
    // Show loading message
    const loadingMessage = await ctx.reply("🛍️ Loading online store...");
    
    // Get product data (same as enter_shop.ts)
    let data;
    try {
      data = await getCachedProductData(true, userId);
      log.debug("🛍️ [handleOnlineStoreCommand] Received product data:", JSON.stringify(data, null, 2));
    } catch (error) {
      log.error("❌ [handleOnlineStoreCommand] Error fetching product data:", error);
      
      // 检查是否是因为账户暂停导致的错误
      if ((error as any)?.message?.includes("Alert! Your account has been suspended")) {
        await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
        await handleSuspensionError(ctx, error);
        return;
      }
      
      throw error; // 重新抛出其他错误
    }

    const keyboard = new InlineKeyboard();

    // Check if data has the expected structure (same as enter_shop.ts)
    if (!data || !Array.isArray(data)) {
      await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
      await ctx.reply("⚠️ Invalid data structure received from API. Please try again later.");
      return;
    }

    // Get all products from all categories (same as enter_shop.ts)
    const allProducts = data.flatMap(category => category.products);
    
    log.debug("🛍️ [handleOnlineStoreCommand] Total products found:", allProducts.length);

    if (allProducts.length === 0) {
      await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
      await ctx.reply("📭 No products available at the moment. Please check back later.");
      return;
    }

    // Create keyboard buttons for products (same layout as enter_shop.ts)
    for (let i = 0; i < allProducts.length; i += 2) {
      const p1 = allProducts[i];
      const p2 = allProducts[i + 1];

      if (!p1) continue;

      if (p2) {
        // one row two buttons
        keyboard.text(p1.name, `product_${p1.id}`).text(p2.name, `product_${p2.id}`).row();
      } else {
        // last row one button
        keyboard.text(p1.name, `product_${p1.id}`).row();
      }
    }

    // Store message (same as enter_shop.ts)
    const storeMessage = `🛍️ *Products*

Please see our product listing below.

You can initiate a live chat with our staff at any time by sending a message in the bot.

You can check our Refund/Reship policy by visiting the main menu and clicking the "📜 Shop Policy" button.`;

    log.debug("🛍️ [handleOnlineStoreCommand] Store message generated:", {
      messageLength: storeMessage.length,
      productsCount: allProducts.length,
      keyboardRows: Math.ceil(allProducts.length / 2)
    });
    
    // Delete loading message and send store
    await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
    
    const sentMessage = await ctx.reply(storeMessage, {
      parse_mode: "Markdown",
      reply_markup: keyboard,
    });
    
    // 保存新消息ID供下次导航时删除
    if (sentMessage && sentMessage.message_id) {
      await replaceLastMessage(ctx, userId, sentMessage.message_id);
    }
    
    log.debug("✅ [handleOnlineStoreCommand] Online store message sent successfully");
    
  } catch (error) {
    log.error("❌ [handleOnlineStoreCommand] Error loading online store:", {
      error,
      errorMessage: (error as any)?.message,
      userId
    });
    
    // Try to delete loading message if it exists
    try {
      await ctx.api.deleteMessage(ctx.chat!.id, (await ctx.reply("")).message_id - 1);
    } catch (deleteError) {
      // Ignore delete error
    }
    
    await ctx.reply(
      "❌ **Unable to load online store**\n\n" +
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

// Alternative function for categories view
export async function handleOnlineStoreWithCategories(ctx: Context) {
  const userId = ctx.from?.id;
  
  if (!userId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  log.debug("🛍️ [handleOnlineStoreWithCategories] Processing categorized store request:", {
    userId,
    chatType: ctx.chat?.type
  });

  try {
    const data = await getCachedProductData(true, userId);
    
    if (!data || !Array.isArray(data)) {
      await ctx.reply("⚠️ Unable to load product categories.");
      return;
    }

    const keyboard = new InlineKeyboard();
    let storeMessage = `🛍️ **Product Categories**\n\n`;

    // Show categories with product counts
    for (const category of data) {
      if (category.products && category.products.length > 0) {
        storeMessage += `📂 **${category.name}** (${category.products.length} products)\n`;
        
        // Add first few products as preview
        const previewProducts = category.products.slice(0, 3);
        for (const product of previewProducts) {
          storeMessage += `  • ${product.name}\n`;
        }
        
        if (category.products.length > 3) {
          storeMessage += `  • ... and ${category.products.length - 3} more\n`;
        }
        storeMessage += `\n`;
      }
    }

    // Add all products as buttons (same as main function)
    const allProducts = data.flatMap(category => category.products);
    for (let i = 0; i < allProducts.length; i += 2) {
      const p1 = allProducts[i];
      const p2 = allProducts[i + 1];

      if (!p1) continue;

      if (p2) {
        keyboard.text(p1.name, `product_${p1.id}`).text(p2.name, `product_${p2.id}`).row();
      } else {
        keyboard.text(p1.name, `product_${p1.id}`).row();
      }
    }

    storeMessage += `\n💡 **Tips:**\n`;
    storeMessage += `• Click any product below to view details\n`;
    storeMessage += `• Use /cart to view your shopping cart\n`;
    storeMessage += `• Use /policy to view our policies`;

    await ctx.reply(storeMessage, {
      parse_mode: "Markdown",
      reply_markup: keyboard,
    });
    
    log.debug("✅ [handleOnlineStoreWithCategories] Categorized store sent successfully");
    
  } catch (error) {
    log.error("❌ [handleOnlineStoreWithCategories] Error loading categorized store:", {
      error,
      errorMessage: (error as any)?.message,
      userId
    });
    
    await ctx.reply(
      "❌ Unable to load product categories. Please try /online_store for the standard view."
    );
  }
}




