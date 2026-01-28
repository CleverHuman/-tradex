import { log } from "../../../utils/logger.ts";
import { Context, InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { getCachedProductData } from "../../cart/utils/get_cache.ts";
import { handleSuspensionError } from "../../../utils/suspension_handler.ts";
import { getRedis } from "../../support/context/redis_context.ts";

// Types for product categorization
type ProductFilter = 'digital' | 'physical';

// Helper function to determine if a category/product is digital
function isDigitalCategory(categoryName: string): boolean {
  const digitalKeywords = ['digital', 'account', 'gaming', 'virtual', 'online', 'service', 'software'];
  const categoryLower = categoryName.toLowerCase();
  return digitalKeywords.some(keyword => categoryLower.includes(keyword));
}

// Store user's current filter preference
async function setUserFilter(userId: number, filter: ProductFilter): Promise<void> {
  const redis = getRedis();
  await redis.set(`user:${userId}:product_filter`, filter, { ex: 3600 }); // 1 hour expiry
}

async function getUserFilter(userId: number): Promise<ProductFilter | null> {
  const redis = getRedis();
  const filter = await redis.get(`user:${userId}:product_filter`);
  return filter as ProductFilter | null;
}

// Filter products based on type
function filterProductsByType(data: any[], filter: ProductFilter): any[] {
  return data.filter(category => {
    const isDigital = isDigitalCategory(category.name);
    return filter === 'digital' ? isDigital : !isDigital;
  });
}

// /products command - show products with current filter
export async function handleProductsCommand(ctx: Context) {
  const userId = ctx.from?.id;
  
  if (!userId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  log.debug("📦 [handleProductsCommand] Processing products request:", {
    userId,
    chatType: ctx.chat?.type
  });

  try {
    // Show loading message
    const loadingMessage = await ctx.reply("📦 Loading products...");
    
    // Get current filter preference
    const currentFilter = await getUserFilter(userId);
    
    // Get product data
    const data = await getCachedProductData(true, userId);
    
    if (!data || !Array.isArray(data)) {
      await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
      await ctx.reply("⚠️ Unable to load product data.");
      return;
    }

    let filteredData = data;
    let filterText = "All Products";
    let filterEmoji = "🛍️";

    // Apply filter if set
    if (currentFilter) {
      filteredData = filterProductsByType(data, currentFilter);
      filterText = currentFilter === 'digital' ? 'Digital Products' : 'Physical Products';
      filterEmoji = currentFilter === 'digital' ? '💻' : '📦';
    }
    
    if (filteredData.length === 0) {
      await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
      await ctx.reply(
        `📭 No ${currentFilter || ''} products found.\n\n` +
        `Use \`/category digital\` or \`/category physical\` to switch categories.`,
        { parse_mode: "Markdown" }
      );
      return;
    }

    const keyboard = new InlineKeyboard();
    const allProducts = filteredData.flatMap(category => category.products || []);

    // Create keyboard buttons for products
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

    const productsMessage = `${filterEmoji} **${filterText}**

📊 **Available:** ${allProducts.length} products

🔄 **Switch Categories:**
• Use \`/category digital\` for digital products
• Use \`/category physical\` for physical products

�� **Tips:**
• Click any product below to view details and purchase
• Use \`/categories\` to see category overview
• Use \`/cart\` to view your shopping cart`;

    // Delete loading message and send products
    await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
    
    await ctx.reply(productsMessage, {
      parse_mode: "Markdown",
      reply_markup: keyboard,
    });
    
    log.debug("✅ [handleProductsCommand] Products message sent successfully");
    
  } catch (error) {
    log.error("❌ [handleProductsCommand] Error loading products:", {
      error,
      errorMessage: (error as any)?.message,
      userId
    });
    
    // Check for suspension error
    if ((error as any)?.message?.includes("Alert! Your account has been suspended")) {
      await handleSuspensionError(ctx, error);
      return;
    }
    
    await ctx.reply(
      "❌ **Unable to load products**\n\n" +
      "Please try again in a few moments. If the problem persists, contact support.",
      { parse_mode: "Markdown" }
    );
  }
}

// /categories command - show category overview
export async function handleCategoriesCommand(ctx: Context) {
  const userId = ctx.from?.id;
  
  if (!userId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  log.debug("📂 [handleCategoriesCommand] Processing categories request:", {
    userId,
    chatType: ctx.chat?.type
  });

  try {
    // Show loading message
    const loadingMessage = await ctx.reply("📂 Loading categories...");
    
    // Get current filter preference
    const currentFilter = await getUserFilter(userId);
    
    // Get product data
    const data = await getCachedProductData(true, userId);
    
    if (!data || !Array.isArray(data)) {
      await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
      await ctx.reply("⚠️ Unable to load category data.");
      return;
    }

    // Separate digital and physical categories
    const digitalCategories = data.filter(cat => isDigitalCategory(cat.name));
    const physicalCategories = data.filter(cat => !isDigitalCategory(cat.name));
    
    const digitalProductCount = digitalCategories.reduce((sum, cat) => sum + (cat.products?.length || 0), 0);
    const physicalProductCount = physicalCategories.reduce((sum, cat) => sum + (cat.products?.length || 0), 0);

    let categoriesMessage = `📂 **Product Categories**\n\n`;

    // Current filter indicator
    if (currentFilter) {
      const filterEmoji = currentFilter === 'digital' ? '💻' : '📦';
      categoriesMessage += `${filterEmoji} **Current Filter:** ${currentFilter.charAt(0).toUpperCase() + currentFilter.slice(1)}\n\n`;
    }

    // Categories overview
    categoriesMessage += `📦 **Physical Products** - ${physicalProductCount} products\n`;
    categoriesMessage += `💻 **Digital Products** - ${digitalProductCount} products\n\n`;

    categoriesMessage += `**Quick Switch:**\n`;
    categoriesMessage += `• \`/category physical\` - View physical products\n`;
    categoriesMessage += `• \`/category digital\` - View digital products\n`;
    categoriesMessage += `• \`/products\` - Browse current selection`;

    // Delete loading message and send categories
    await ctx.api.deleteMessage(ctx.chat!.id, loadingMessage.message_id);
    
    await ctx.reply(categoriesMessage, {
      parse_mode: "Markdown"
    });
    
    log.debug("✅ [handleCategoriesCommand] Categories message sent successfully");
    
  } catch (error) {
    log.error("❌ [handleCategoriesCommand] Error loading categories:", {
      error,
      errorMessage: (error as any)?.message,
      userId
    });
    
    await ctx.reply(
      "❌ **Unable to load categories**\n\n" +
      "Please try again in a few moments. If the problem persists, contact support.",
      { parse_mode: "Markdown" }
    );
  }
}

// /category command - switch between digital/physical
export async function handleCategoryCommand(ctx: Context, categoryType?: string) {
  const userId = ctx.from?.id;
  
  if (!userId) {
    await ctx.reply("⚠️ Unable to identify user. Please try again.");
    return;
  }

  log.debug("🔄 [handleCategoryCommand] Processing category switch:", {
    userId,
    categoryType,
    chatType: ctx.chat?.type
  });

  try {
    // If no type specified, show current filter and options
    if (!categoryType) {
      const currentFilter = await getUserFilter(userId);
      
      let helpMessage = `🔄 **Category Filter**\n\n`;
      
      if (currentFilter) {
        const filterEmoji = currentFilter === 'digital' ? '💻' : '📦';
        helpMessage += `${filterEmoji} **Current:** ${currentFilter.charAt(0).toUpperCase() + currentFilter.slice(1)} Products\n\n`;
      } else {
        helpMessage += `🛍️ **Current:** All Products\n\n`;
      }
      
      helpMessage += `**Available Options:**\n`;
      helpMessage += `• \`/category digital\` - View digital products only\n`;
      helpMessage += `• \`/category physical\` - View physical products only\n\n`;
      helpMessage += `**Quick Commands:**\n`;
      helpMessage += `• \`/products\` - Browse products with current filter\n`;
      helpMessage += `• \`/categories\` - View category overview`;

      await ctx.reply(helpMessage, {
        parse_mode: "Markdown"
      });
      return;
    }

    // Validate category type
    const validTypes: ProductFilter[] = ['digital', 'physical'];
    const normalizedType = categoryType.toLowerCase() as ProductFilter;
    
    if (!validTypes.includes(normalizedType)) {
      await ctx.reply(
        "❌ **Invalid category type**\n\n" +
        "Valid options: `digital`, `physical`\n\n" +
        "Example: `/category digital`",
        { parse_mode: "Markdown" }
      );
      return;
    }

    // Set new filter
    await setUserFilter(userId, normalizedType);
    
    // Get product count for confirmation
    const data = await getCachedProductData(true, userId);
    const filteredData = filterProductsByType(data || [], normalizedType);
    const productCount = filteredData.reduce((sum, cat) => sum + (cat.products?.length || 0), 0);
    
    const filterEmoji = normalizedType === 'digital' ? '💻' : '📦';
    const filterText = normalizedType.charAt(0).toUpperCase() + normalizedType.slice(1);
    
    const confirmMessage = `✅ **Category switched to ${filterText} Products**\n\n` +
      `${filterEmoji} **Now showing:** ${filterText} Products\n` +
      `📊 **Available:** ${productCount} products\n\n` +
      `Use \`/products\` to browse ${normalizedType} products`;

    await ctx.reply(confirmMessage, {
      parse_mode: "Markdown"
    });
    
    log.debug("✅ [handleCategoryCommand] Category filter updated successfully");
    
  } catch (error) {
    log.error("❌ [handleCategoryCommand] Error switching category:", {
      error,
      errorMessage: (error as any)?.message,
      userId,
      categoryType
    });
    
    await ctx.reply(
      "❌ **Unable to switch category**\n\n" +
      "Please try again in a few moments. If the problem persists, contact support.",
      { parse_mode: "Markdown" }
    );
  }
}
