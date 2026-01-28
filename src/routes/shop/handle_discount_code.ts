import { log } from "../../utils/logger.ts";
import { Context } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { api } from "../../lib/api.ts";
import { config } from "../../middleware/apiauth.ts";
import { fetchWithTorProxy } from "../cart/utils/get_cache.ts";
import { handleCartClick } from "./cart_click_ui.ts";
import { getRedis } from "../support/context/redis_context.ts";
import { createOrder } from "./api/order_api.ts";
import type { CreateOrderRequest } from "./types/order.ts";
import { normalizeRedisArrayToHash } from "../cart/utils/normalize.ts";
import { cleanChunkedResponse } from "../../utils/response_helper.ts";

interface CouponData {
    couponId: number;
    name: string;
    code: string;
    type: number;
    amount: number;
    discount: number | null;
    minPoint: number | null;
    startTime: string;
    endTime: string;
    totalCount: number;
    usedCount: number;
    status: number;
}

interface ApiResponse {
    msg: string;
    code: number;
    data: CouponData;
}

export async function handleDiscountCode(ctx: Context, code: string) {
    if (code.toLowerCase() === "skip") {
        await ctx.reply("⏩ No discount code applied. Proceeding to checkout.");
        return await handleCartClick(ctx);
    }

    log.debug("handleDiscountCode", code);
    const isValid = await verifyDiscountCodeFromAPI(ctx, code);
    if (isValid) {
        await ctx.reply(`✅ Discount code applied successfully! Proceeding to checkout.`);
    } else {
        await ctx.reply(`⚠️ Invalid discount code. Proceeding without discount.`);
    }

    await handleCartClick(ctx);
}

export async function verifyDiscountCodeFromAPI(ctx: Context, code: string): Promise<boolean> {
    try {
        const redis = getRedis();
        const userId = ctx.from?.id;
        const baseUrl = config.verifyCouponUrl;

        if (!userId) {
            log.error("No user ID found for discount code verification");
            return false;
        }
        
        log.api("baseUrl in verifyDiscountCodeFromAPI", baseUrl);
        
        // 检查是否为临时用户
        const { isTempUser } = await import("../../middleware/apiauth.ts");
        const isTemp = await isTempUser(userId);
        
        let headers: Record<string, string> = {
            'Content-Type': 'application/json'
        };
        
        // 如果不是临时用户，尝试获取token
        if (!isTemp) {
            const redisKey = `user_token:${userId}`;
            const token = await redis.get(redisKey);
            if (!token) {
                log.error("No user token found for discount code verification (normal user)");
                return false;
            }
            headers['Authorization'] = `Bearer ${token}`;
            log.debug("Using authenticated request for normal user");
        } else {
            log.debug("Using anonymous request for temporary user");
        }

        const targetUrl = `${baseUrl}/${code}`;
        log.debug("targetUrl in verifyDiscountCodeFromAPI", targetUrl);

        // Call API to verify coupon (anonymous for temp users, authenticated for normal users)
        const response = await fetchWithTorProxy(targetUrl, {
            headers: headers
        });

        //log.debug("Status:", response.status);
        const text = await response.text();
        //log.debug("Raw response:", text);

        // 使用统一的响应清理方法
        const cleanedText = cleanChunkedResponse(text);
        
        let json;
        try {
            json = JSON.parse(cleanedText);
        } catch (e) {
            log.debug("JSON parse error:", e);
            log.debug("Raw text:", text);
            log.debug("Cleaned text:", cleanedText);
            return false;
        }
        //log.debug("Parsed JSON:", json);

        if (json && json.code === 200 && json.data) {
            const couponData = json.data;
            if (!couponData || couponData.status !== 1) {
                log.error("Invalid coupon data:", couponData);
                return false;
            }

            // Check if coupon is still valid based on time
            const now = new Date();
            const startTime = new Date(couponData.startTime);
            const endTime = new Date(couponData.endTime);
            
            if (now < startTime || now > endTime) {
                log.error("Coupon is not valid due to time constraints");
                return false;
            }

            // Check if user already has free shipping benefit for Free Shipping coupons
            if (couponData.type === 3) { // Free Shipping coupon
                // 只有非临时用户才检查会员等级，临时用户直接允许使用免费运输券
                if (!isTemp) {
                    try {
                        const memberResponse = await fetchWithTorProxy(config.getMemberInfoUrl, {
                            method: "GET",
                            headers: headers
                        });
                    
                        if (memberResponse.ok) {
                            const memberJson = await memberResponse.json();
                            if (memberJson.code === 200 && memberJson.data) {
                                const memberData = memberJson.data;
                                const memberLevel = memberData.levelName || "Bronze";
                                
                                // Check if member level already includes free shipping
                                if (memberLevel === "Platinum" || memberLevel === "Diamond") {
                                    await ctx.reply(`ℹ️ Your current ${memberLevel} level already includes free shipping benefits. No need to use this coupon code.`);
                                    return false;
                                }
                            }
                        }
                    } catch (error) {
                        log.error("Failed to check member level for free shipping:", error);
                        // Continue with coupon validation even if member check fails
                    }
                } else {
                    log.debug("Temporary user can use free shipping coupon without level check");
                }
            }

            // Get cart data from Redis
            const cartKey = `cart:${userId}`;
            const raw = await redis.hgetall(cartKey);
            log.cart("Raw cart data:", raw);
            const cartData = normalizeRedisArrayToHash(raw);
            if (!cartData) {
                log.error("No cart data found for user");
                return false;
            }

            // Store the valid coupon in Redis for later use
            const couponDataToStore = {
                code: code.toUpperCase(),
                couponId: couponData.couponId,
                type: couponData.type, // Add coupon type
                amount: couponData.amount * 100, // Convert from dollars to cents to match product prices
                discount: couponData.discount,
                timestamp: Date.now()
            }
            log.debug("Coupon data to store:", couponDataToStore);

            await redis.set(`coupon:${userId}`, JSON.stringify({
                couponDataToStore
            }), { ex: 3600 }); // Store for 1 hour

            

            return true;
        } else {
            log.api("API returned error or missing data:", json);
            return false;
        }
    } catch (error) {
        log.error("Error verifying discount code:", error);
        return false;
    }
} 