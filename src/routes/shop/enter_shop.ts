import { log } from "../../utils/logger.ts";
import { CallbackQueryContext, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getCachedProductData } from "../cart/utils/get_cache.ts";
import { safeAnswerCallback } from "./utils/safeAnswerCallback.ts";
import { handleSuspensionError } from "../../utils/suspension_handler.ts";
import { replaceLastMessage } from "../../utils/message_cleaner.ts";

export async function handleEnterShop(ctx: CallbackQueryContext) {
  try {
    const userId = ctx.from?.id;
    if (!userId) {
      return await ctx.reply("⚠️ Failed to identify user");
    }
    
    let data;
    try {
      data = await getCachedProductData(true, userId);
    } catch (error) {
      log.error("Error fetching product data:", error);
      
      // 检查是否是因为账户暂停导致的错误
      if (await handleSuspensionError(ctx, error)) {
        return;
      }
      
      throw error; // 重新抛出其他错误
    }
    log.debug("Received data:", JSON.stringify(data, null, 2));

    const keyboard = new InlineKeyboard();

    // Check if data has the expected structure
    if (!data || !Array.isArray(data)) {
      throw new Error("Invalid data structure received from API");
    }

    // Get all products from all categories
    const allProducts = data.flatMap(category => category.products);

    // Create keyboard buttons for products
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

    await safeAnswerCallback(ctx);
    const sentMessage = await ctx.reply(`🛍️ *Products*

Please see our product listing below.

You can initiate a live chat with our staff at any time by sending a message in the bot.

You can check our Refund/Reship policy by visiting the main menu and clicking the "📜 Shop Policy" button.`, {
      parse_mode: "Markdown",
      reply_markup: keyboard,
    });
    
    // 保存商店消息ID供下次导航时删除
    if (sentMessage && sentMessage.message_id) {
      await replaceLastMessage(ctx, userId, sentMessage.message_id);
    }
  } catch (err) {
    log.error("Error in handleEnterShop:", err);
    await ctx.reply("⚠️ Failed to load products, please try again later.");
  }
}


