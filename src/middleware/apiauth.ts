import { log } from "../utils/logger.ts";
import CryptoJS from "https://esm.sh/crypto-js@4.2.0";
import { Bot } from "https://deno.land/x/grammy@v1.18.1/mod.ts";

import { getEnv } from "../utils/env_loader.ts";
import { fetchWithTorProxy } from "../utils/tor_fetch_wrapper.ts";

let redisInstance: any;

// 清理chunked编码响应的辅助函数
function cleanChunkedResponse(responseText: string): string {
  let cleaned = responseText;
  
  // 移除开头的hex长度标记（如 "1c\n"）
  cleaned = cleaned.replace(/^[0-9a-fA-F]+\r?\n/, '');
  
  // 移除结尾的 "0\r\n\r\n"
  cleaned = cleaned.replace(/\r?\n0\r?\n\r?\n?$/, '');
  
  // 移除其他可能的chunked编码标记
  cleaned = cleaned.replace(/\r?\n[0-9a-fA-F]+\r?\n/g, '');
  
  return cleaned.trim();
}

// 延迟获取环境变量的函数
function getConfig() {
  const realBaseUrl = getEnv("API_REAL_BASE_URL") || "http://real-backend/api";
  //const mockBaseUrl = getEnv("API_MOCK_BASE_URL") || "http://localhost:3000/api";

  return {
    baseUrl: realBaseUrl,
    loginUrl: `${realBaseUrl}/mall/login`,
    registerUrl: `${realBaseUrl}/mall/register`,
    getMemberInfoUrl: `${realBaseUrl}/mall/getMemberInfo`,
    getMemberBenefitUrl: `${realBaseUrl}/mall/getMemberBenefit`,
    getMemberOrderHistoryUrl: `${realBaseUrl}/mall/getMemberOrderHistory`,

    //add coupon
    addCouponUrl: `${realBaseUrl}/mall/coupon/add`,
    verifyCouponUrl: `${realBaseUrl}/mall/coupon`,
    getCouponListUrl: `${realBaseUrl}/mall/coupon/list`,

    //add order
    addOrderUrl: `${realBaseUrl}/mall/order/add`,

    shippingOptionsUrl: `${realBaseUrl}/mall/shipping/active`,
    shippingOptionsByCodeUrl: `${realBaseUrl}/mall/shipping/{code}`,
    
    //member links
    memberLinksUrl: `${realBaseUrl}/mall/member/links`,

    // btc payments
    btcCreateInvoiceUrl: `${realBaseUrl}/payments/btc/create-invoice`,
    btcStatusUrl: `${realBaseUrl}/payments/btc/status`,

    // keys from environment
    accessKey: getEnv("ACCESS_KEY") || "defaultAccessKey",
    secretKey: getEnv("SECRET_KEY") || "defaultSecretKey",
  };
}

// 导出配置对象，使用Proxy实现动态获取
export const config = new Proxy({} as any, {
  get(target, prop) {
    const currentConfig = getConfig();
    return currentConfig[prop as keyof typeof currentConfig];
  }
});

// redis功能
export function setRedis(redis: any) {
  redisInstance = redis;
  const currentConfig = getConfig();
  log.api("realBaseUrl", currentConfig.baseUrl);
  log.api("getMemberBenefitUrl", currentConfig.getMemberBenefitUrl);
}

// 工具函数：检查是否为临时用户
export async function isTempUser(telegramUserId: number): Promise<boolean> {
  const tempUserData = await redisInstance.get(`temp_user:${telegramUserId}`);
  return !!tempUserData;
}

// 工具函数：获取临时用户信息
export async function getTempUserInfo(telegramUserId: number): Promise<any | null> {
  const tempUserData = await redisInstance.get(`temp_user:${telegramUserId}`);
  return tempUserData ? JSON.parse(tempUserData) : null;
}

// 工具函数：生成临时member_id
export function generateTempMemberId(telegramUserId: number): number {
  const TEMP_USER_ID_PREFIX = -1000000;
  return TEMP_USER_ID_PREFIX - telegramUserId;
}

export async function generateLoginSignature(body: any, secretKey: string) {
  const timestamp = Date.now();
  
  // 规范化JSON：按key排序以确保与后端一致
  const normalizedBody = JSON.stringify(body, Object.keys(body).sort());
  
  // 签名内容格式：timestamp + normalizedBody （与Java后端一致）
  const signContent = `${timestamp}${normalizedBody}`;
  
  log.debug("Signature generation:");
  log.debug("  timestamp:", timestamp);
  log.debug("  normalizedBody:", normalizedBody);
  log.debug("  signContent:", signContent);
  log.debug("  secretKey:", secretKey.substring(0, 6) + "...");
  
  // 使用HMAC-SHA256生成签名并转为Base64
  const signature = CryptoJS.HmacSHA256(signContent, secretKey).toString(CryptoJS.enc.Base64);
  
  log.debug("  generated signature:", signature);
  
  return { timestamp, signature };
}

export async function performRegister(userId: number, username?: string) {
  if (!username) {
    // 无用户名用户：使用临时用户策略，不调用后台注册API
    return await createTempUser(userId);
  } else {
    // 有用户名用户：正常注册流程
    // 如果用户之前是Guest，需要先清除Guest数据
    await cleanupGuestUserData(userId);
    return await registerNormalUser(userId, username);
  }
}

// 清理 Guest 用户数据（当用户升级为注册用户时）
async function cleanupGuestUserData(telegramUserId: number) {
  try {
    const tempUserData = await redisInstance.get(`temp_user:${telegramUserId}`);
    
    if (tempUserData) {
      log.info(`🔄 [cleanupGuestUserData] User ${telegramUserId} upgrading from Guest to Registered user`);
      
      // 删除 Guest 用户相关的 Redis 数据
      await redisInstance.del(`temp_user:${telegramUserId}`);
      await redisInstance.del(`user_token:${telegramUserId}`);
      
      // 清理可能存在的购物车数据（使用临时ID）
      const TEMP_USER_ID_PREFIX = -1000000;
      const tempMemberId = TEMP_USER_ID_PREFIX - telegramUserId;
      await redisInstance.del(`cart:${telegramUserId}`);
      await redisInstance.del(`cart:${tempMemberId}`);
      
      log.info(`✅ [cleanupGuestUserData] Guest data cleaned for user ${telegramUserId}`);
    } else {
      log.debug(`ℹ️ [cleanupGuestUserData] No Guest data found for user ${telegramUserId}`);
    }
  } catch (error) {
    log.error(`❌ [cleanupGuestUserData] Error cleaning guest data for user ${telegramUserId}:`, error);
    // 不抛出错误，继续注册流程
  }
}

// 创建临时用户（无用户名）
async function createTempUser(telegramUserId: number) {
  const TEMP_USER_ID_PREFIX = -1000000;
  const tempMemberId = TEMP_USER_ID_PREFIX - telegramUserId;
  
  log.debug(`🎭 createTempUser - TelegramID: ${telegramUserId}, TempMemberID: ${tempMemberId}`);
  
  // 生成临时token（不依赖后台）
  const tempToken = `temp_token_${telegramUserId}_${Date.now()}`;
  
  // 在Redis中存储临时用户信息
  const tempUserInfo = {
    tempMemberId: tempMemberId,
    telegramUserId: telegramUserId,
    isTemp: true,
    createdAt: new Date().toISOString(),
    sessionTTL: null // Guest用户无会话过期
  };
  
  // Guest用户token和信息永久存储，无过期时间
  await redisInstance.set(`user_token:${telegramUserId}`, tempToken);
  await redisInstance.set(`temp_user:${telegramUserId}`, JSON.stringify(tempUserInfo));
  
  log.info(`✅ Created temporary user: TG=${telegramUserId}, TempMemberID=${tempMemberId}`);
  
  return {
    code: 200,
    msg: "Guest user created successfully",
    data: {
      isTemp: true,
      tempMemberId: tempMemberId,
      telegramUserId: telegramUserId
    }
  };
}

// 注册正常用户（有用户名）
async function registerNormalUser(userId: number, username: string) {
  log.debug(`👤 registerNormalUser - userId: ${userId}, username: ${username}`);
  
  const registerBody = { 
    tgId: userId, 
    tgUsername: username, 
    sourceType: 1
  };
  
  // 使用 Tor 代理的 fetch
  const response = await fetchWithTorProxy(config.registerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Access-Key": config.accessKey },
    body: JSON.stringify(registerBody),
  });

  log.api("registerNormalUser", response);
  if (!response.ok) throw new Error(`HTTP Register error! Status: ${response.status}`);
 
  // 获取原始文本并清理chunked编码
  const responseText = await response.text();
  const cleanedText = cleanChunkedResponse(responseText);
  
  try {
    const json = JSON.parse(cleanedText);
    if (json.code !== 200 && json.code !== 500) throw new Error(`API in registerNormalUser Error: ${json.msg}`);
    return json;
  } catch (parseError) {
    log.error("Failed to parse register response:", parseError);
    log.debug("Raw response:", responseText);
    log.debug("Cleaned response:", cleanedText);
    const errorMessage = parseError instanceof Error ? parseError.message : String(parseError);
    throw new Error(`Register response parse error: ${errorMessage}`);
  }
}

export async function performLogin(userId: number) {
  // 首先检查是否为临时用户
  const tempUserData = await redisInstance.get(`temp_user:${userId}`);
  
  if (tempUserData) {
    // 临时用户：直接返回成功，不调用后台登录API
    log.debug(`🎭 performLogin - Temporary user login: ${userId}`);
    const tempUser = JSON.parse(tempUserData);
    
    return {
      code: 200,
      msg: "Guest user login successful",
      data: {
        isTemp: true,
        tempMemberId: tempUser.tempMemberId,
        telegramUserId: tempUser.telegramUserId
      }
    };
  }
  
  // 正常用户：调用后台登录API
  log.debug(`👤 performLogin - Normal user login: ${userId}`);
  
  const loginBody = { tgId: userId, sourceType: 1 };
  const { timestamp, signature } = await generateLoginSignature(loginBody, config.secretKey);

  // 使用 Tor 代理的 fetch
  log.debug("performLogin", config.loginUrl);
  const response = await fetchWithTorProxy(config.loginUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Access-Key": config.accessKey,
      "X-Timestamp": timestamp.toString(),
      "X-Signature": signature,
    },
    body: JSON.stringify(loginBody),
  });

  if (!response.ok) throw new Error(`HTTP Login error! Status: ${response.status}`);
  
  // 获取原始文本并清理chunked编码
  const responseText = await response.text();
  const cleanedText = cleanChunkedResponse(responseText);
  
  try {
    const json = JSON.parse(cleanedText);
    if (json.code !== 200) throw new Error(`API in performLogin Error: ${json.msg}`);

    const data = json;
    if (data.token) {
      const redisKey = `user_token:${userId}`;
      log.auth(`set ${redisKey} to ${data.token}`);
      await redisInstance.set(redisKey, data.token, { ex: 600 });
    }

    return data;
  } catch (parseError) {
    log.error("Failed to parse login response:", parseError);
    log.debug("Raw response:", responseText);
    log.debug("Cleaned response:", cleanedText);
    const errorMessage = parseError instanceof Error ? parseError.message : String(parseError);
    throw new Error(`Login response parse error: ${errorMessage}`);
  }
}
