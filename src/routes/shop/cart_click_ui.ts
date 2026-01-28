import { log } from "../../utils/logger.ts";
import { InlineKeyboard } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

import { getCachedProductData, fetchWithTorProxy } from "../cart/utils/get_cache.ts";
import { parseJsonResponse } from "../../utils/response_helper.ts";
import { normalizeRedisArrayToHash } from "../cart/utils/normalize.ts";
import { getShippingFeeByCode } from "./utils/shipping_api.ts";

import { safeAnswerCallback } from "./utils/safeAnswerCallback.ts";
import { handleSuspensionError } from "../../utils/suspension_handler.ts";
import { config } from "../../middleware/apiauth.ts";
import { deleteCallbackMessage, replaceLastMessage } from "../../utils/message_cleaner.ts";

let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}

export async function handleCartClick(ctx: any) {
  try {
    const redis = redisInstance;
    const userId = ctx.from?.id;
    
    if (!userId) {
      log.error("No user ID found in handleCartClick");
      return await ctx.reply("⚠️ Failed to identify user");
    }
    
    // 如果是通过按钮点击进入，删除按钮所在的消息
    await deleteCallbackMessage(ctx);
    
    const cartKey = `cart:${userId}`;
    const raw = await redis.hgetall(cartKey);
    const cart = normalizeRedisArrayToHash(raw);

    log.debug("handleCartClick - Cart data:", cart); // Debug log

    if (!cart || Object.keys(cart).length === 0) {
      // 购物车为空时，提供返回主菜单的按钮
      const emptyCartKeyboard = new InlineKeyboard()
        .text("🛍️ Continue Shopping", "continue_shopping")
        .text("🏠 Back to Main Menu", "back_to_menu");
      
      const sentMessage = await ctx.reply("🛒 Your cart is currently empty.", {
        reply_markup: emptyCartKeyboard
      });
      
      // 保存消息ID
      if (sentMessage && sentMessage.message_id) {
        await replaceLastMessage(ctx, userId, sentMessage.message_id);
      }
      return;
    }

    let cached;
    try {
      cached = await getCachedProductData(true, userId);
    } catch (error) {
      log.error("Error fetching product data:", error);
      
      // 检查是否是因为账户暂停导致的错误
      if (await handleSuspensionError(ctx, error)) {
        return;
      }
      
      throw error; // 重新抛出其他错误
    }
    log.debug("Received data:", JSON.stringify(cached, null, 2));

    // Check if data has the expected structure
    if (!cached || !Array.isArray(cached)) {
      throw new Error("Invalid data structure received from API");
    }

    // Get all products from all categories
    const allProducts = cached.flatMap(category => category.products);
    const skuMap: any = {};

    // Build SKU map from all products
    for (const product of allProducts) {
      for (const variant of product.variants) {
        skuMap[variant.sku.trim().toUpperCase()] = {
          name: product.name,
          model: variant.formattedModel || variant.model, // Use formattedModel if available
          price: variant.price,
          currency: variant.currency,
        };
      }
    }

    let message = "🛒 *Your Cart:*\n\n";
    let lastAddedProduct: { name: string; model: string; price: number; currency: string } | null = null;
    let subtotal = 0;
    let currency = "AUD"; // default currency
    
    // Sort cart items by product name first, then by model size - supports decimal values
    const sortedCartEntries = Object.entries(cart).sort(([skuA], [skuB]) => {
      const infoA = skuMap[skuA.trim().toUpperCase()];
      const infoB = skuMap[skuB.trim().toUpperCase()];
      
      if (!infoA || !infoB) return 0;
      
      // First sort by product name
      const nameCompare = infoA.name.localeCompare(infoB.name);
      if (nameCompare !== 0) return nameCompare;
      
      // If same product, sort by model size (numeric value) - supports decimals
      const aValue = parseFloat(String(infoA.model).replace(/[^\d.]/g, '')) || 0;
      const bValue = parseFloat(String(infoB.model).replace(/[^\d.]/g, '')) || 0;
      
      return aValue - bValue;
    });
    
    for (const [sku, qtyStr] of sortedCartEntries) {
      const info = skuMap[sku.trim().toUpperCase()];
      const qty = parseInt(qtyStr);
      if (!info) {
        message += `🔹 ❓ Unknown Product\n  Quantity: ${qty}\n`;
      } else {
        const itemTotal = info.price * qty;
        subtotal += itemTotal;
        currency = info.currency;
        const total = itemTotal.toFixed(2);
        const priceDisplay = info.price.toFixed(2);
        message += `🔹 ${info.name} (${info.model}) - ${info.currency} ${priceDisplay}\n  Quantity: ${qty} = ${info.currency} ${total}\n\n`;
        // save the last added product info
        lastAddedProduct = info;
      }
    }

    // Get coupon discount information
    let couponDiscount = 0;
    let couponCode = "";
    let couponType = 1; // Default to fixed amount type
    let couponDiscountPercent = 0;
    try {
      const couponData = await redis.get(`coupon:${userId}`);
      if (couponData) {
        const coupon = JSON.parse(couponData);
        if (coupon.couponDataToStore) {
          couponCode = coupon.couponDataToStore.code || "";
          couponType = coupon.couponDataToStore.type || 1;
          couponDiscount = coupon.couponDataToStore.amount || 0;
          couponDiscountPercent = coupon.couponDataToStore.discount || 0;
        }
      }
    } catch (error) {
      log.error("Failed to get coupon data:", error);
    }

    // Get member discount information
    let memberDiscount = 0;
    let memberLevel = "Bronze";
    try {
      const token = await redis.get(`user_token:${userId}`);
      if (token) {
        const response = await fetchWithTorProxy(config.getMemberInfoUrl, {
          method: "GET",
          headers: { 
            "Content-Type": "application/json", 
            "Authorization": `Bearer ${token}` 
          },
        });
        
        if (response.ok) {
          const json = await parseJsonResponse(response, "MemberInfo");
          if (json.code === 200 && json.data) {
            const profile = json.data;
            memberLevel = profile.levelName || "Bronze";
            
            // Calculate member discount based on level and subtotal
            if (profile.fixDiscount && profile.fixDiscount > 0) {
              // Fixed discount (for Silver, Gold)
              memberDiscount = profile.fixDiscount;
            } else if (profile.percentDiscount && profile.percentDiscount > 0) {
              // Percentage discount (for Platinum, Diamond)
              memberDiscount = subtotal * profile.percentDiscount;
            }
          }
        }
      }
    } catch (error) {
      log.error("Failed to get member info:", error);
    }

    // Add summary section
    message += `\n💰 *Cart Summary:*\n`;
    message += `Subtotal: ${currency} ${subtotal.toFixed(2)}\n`;
    
    if (memberDiscount > 0) {
      message += `👑 Member Discount (${memberLevel}): ${currency} -${memberDiscount.toFixed(2)}\n`;
    }
    
    // Calculate coupon discount based on type
    let calculatedCouponDiscount = 0;
    let freeShippingApplied = false;
    if (couponType === 2 && couponDiscountPercent > 0) {
      // Percentage discount (type 2)
      calculatedCouponDiscount = subtotal * couponDiscountPercent;
    } else if (couponType === 1 && couponDiscount > 0) {
      // Fixed amount discount (type 1)
      calculatedCouponDiscount = couponDiscount / 100; // Convert from cents to dollars
    } else if (couponType === 3) {
      // Free shipping discount (type 3) - should be 0 for display purposes
      // The shipping fee will be added to total, then offset by this coupon
      calculatedCouponDiscount = 0; // Free shipping shows as 0 discount
      freeShippingApplied = true;
    }
    
    if (calculatedCouponDiscount > 0) {
      if (couponType === 2) {
        message += `🎟️ Coupon Discount (${couponCode}): ${currency} -${calculatedCouponDiscount.toFixed(2)} (${(couponDiscountPercent * 100).toFixed(0)}% off)\n`;
      } else {
        message += `🎟️ Coupon Discount (${couponCode}): ${currency} -${calculatedCouponDiscount.toFixed(2)}\n`;
      }
    } else if (couponType === 3 && couponCode) {
      // For Free Shipping coupons, always show as 0 discount
      message += `🚚 Free Shipping (${couponCode}): ${currency} -0.00\n`;
    }
    
    // Calculate final total
    let finalTotal = subtotal - memberDiscount - calculatedCouponDiscount;
    
    // For Free Shipping coupons, we need to add shipping fee then subtract it
    if (couponType === 3 && couponCode) {
      // Get shipping method from the same key used by other functions
      const shippingKey = `shipping:${userId}`;
      const shippingDataStr = await redis.get(shippingKey);
      let shippingMethod = "RP"; // default fallback
      
      if (shippingDataStr) {
        try {
          const shippingData = JSON.parse(shippingDataStr);
          shippingMethod = shippingData.code;
        } catch (error) {
          // Fallback for old format (just name string)
          shippingMethod = shippingDataStr.split(' ').map(word => word[0]).join('').toUpperCase();
        }
      }
      
      const shippingFeeInCents = await getShippingFeeByCode(shippingMethod);
      const shippingFee = shippingFeeInCents / 100;
      finalTotal = finalTotal + shippingFee - shippingFee; // Add shipping fee, then subtract it (net effect: 0)
    }
    
    finalTotal = Math.max(0, finalTotal);
    message += `\n💳 *Total: ${currency} ${finalTotal.toFixed(2)}*`;

    const keyboard = new InlineKeyboard();
    
    // Add Remove buttons for each item
    for (const [sku, qtyStr] of Object.entries(cart)) {
      const info = skuMap[sku.trim().toUpperCase()];
      if (info) {
        keyboard.text(`❌ Remove ${info.name}`, `remove_product:${sku}`).row();
      }
    }

    keyboard
      .text("🛍️ Continue Shopping", "continue_shopping")
      .text("🎟️ Add Discount Code", "add_discount").row()
      .text("✅ Checkout", "checkout_click")
      .text("🏠 Back to Main Menu", "back_to_menu");

    const sentMessage = await ctx.reply(message, {
      reply_markup: keyboard,
      parse_mode: "Markdown"
    });
    
    // 保存购物车消息ID供下次导航时删除
    if (sentMessage && sentMessage.message_id) {
      await replaceLastMessage(ctx, userId, sentMessage.message_id);
    }

    await safeAnswerCallback(ctx);
  } catch (err) {
    log.error("Error showing cart:", err);
    log.error("Error details:", JSON.stringify(err, null, 2)); // More detailed error logging
    await ctx.reply("⚠️ Failed to load cart.");
  }
}
