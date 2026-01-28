import { log } from "../../../utils/logger.ts";
// routes/shop/utils/image_handler.ts
import { InputFile } from "https://deno.land/x/grammy@v1.18.1/mod.ts";
import { config } from "../../../middleware/apiauth.ts";
import { fetchWithTorProxy } from "../../cart/utils/get_cache.ts";

// 缓存目录配置
const CACHE_DIR = "./image_cache";
const CACHE_EXPIRY = 24 * 60 * 60 * 1000; // 24小时缓存过期时间

// 确保缓存目录存在
async function ensureCacheDir() {
  try {
    await Deno.mkdir(CACHE_DIR, { recursive: true });
  } catch (error) {
    if (error instanceof Deno.errors.AlreadyExists) {
      // 目录已存在，忽略错误
    } else {
      log.error("Failed to create cache directory:", error);
    }
  }
}

// 生成缓存文件名
function generateCacheFileName(imageUrl: string): string {
  // 使用时间戳和URL的简单组合
  const timestamp = Date.now();
  const urlHash = imageUrl.length + imageUrl.charCodeAt(0) + imageUrl.charCodeAt(imageUrl.length - 1);
  const extension = getFileExtension(imageUrl);
  return `img_${timestamp}_${urlHash}${extension}`;
}

// 获取文件扩展名
function getFileExtension(url: string): string {
  const urlObj = new URL(url);
  const pathname = urlObj.pathname;
  const extension = pathname.split('.').pop()?.toLowerCase();
  
  // 如果没有扩展名或扩展名不是图片格式，默认使用.jpg
  if (!extension || !['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(extension)) {
    return '.jpg';
  }
  
  return `.${extension}`;
}

// 构建完整的图片URL
function buildFullImageUrl(imageUrl: string): string {
  // 如果已经是完整URL，直接返回
  if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
    return imageUrl;
  }
  
  // 如果是相对路径，与baseUrl组合
  let baseUrl = config.baseUrl;
  
  // 移除baseUrl中的/api后缀，因为图片通常不在API路径下
  if (baseUrl.endsWith('/api')) {
    baseUrl = baseUrl.replace('/api', '');
    log.debug(`🔄 Removed /api suffix from baseUrl: ${config.baseUrl} -> ${baseUrl}`);
  }
  
  if (imageUrl.startsWith('/')) {
    // 处理产品图片URL，去掉/api前缀
    let processedUrl = imageUrl;
    if (processedUrl.startsWith('/api/')) {
      processedUrl = processedUrl.replace('/api', '');
      log.debug(`🔄 Removed /api prefix from image URL: ${imageUrl} -> ${processedUrl}`);
    }
    return `${baseUrl}${processedUrl}`;
  } else {
    return `${baseUrl}/${imageUrl}`;
  }
}

// 检查缓存文件是否存在且未过期
async function isCacheValid(cacheFilePath: string): Promise<boolean> {
  try {
    const stat = await Deno.stat(cacheFilePath);
    const now = Date.now();
    const fileAge = now - stat.mtime?.getTime() || 0;
    return fileAge < CACHE_EXPIRY;
  } catch (error) {
    return false;
  }
}

// 下载图片到本地缓存
async function downloadImageToCache(imageUrl: string, userId?: number): Promise<string | null> {
  try {
    log.debug(`📥 Downloading image: ${imageUrl}`);
    
    // 准备请求头
    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (compatible; TelegramBot/1.0)'
    };
    
    // 如果是本地URL或需要认证的URL，添加认证头
    if (isLocalUrl(imageUrl) || imageUrl.includes('/api/') || imageUrl.includes('/profile/upload/')) {
      try {
        const { getValidToken } = await import("../../../utils/token_manager.ts");
        const { getEnv } = await import("../../../utils/env_loader.ts");
        
        if (userId) {
          const token = await getValidToken(userId);
          if (token) {
            headers['Authorization'] = `Bearer ${token}`;
            headers['Access-Key'] = getEnv("ACCESS_KEY") || "";
            log.debug("🔐 Added authentication headers for image download");
          }
        }
      } catch (authError) {
        log.warn("Failed to add auth headers:", authError);
      }
    }
    
    const response = await fetchWithTorProxy(imageUrl, { headers });
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const contentType = response.headers.get('content-type');
    
    // 更宽松的内容类型检查
    if (contentType && !contentType.startsWith('image/') && !contentType.includes('octet-stream')) {
      // 尝试读取响应内容来调试
      const responseText = await response.text();
      log.debug(`⚠️ Response is not an image. Content: ${responseText.substring(0, 200)}...`);
      throw new Error(`Response is not an image. Content-type: ${contentType}`);
    }
    
    // 直接从当前响应获取图片数据
    let imageBuffer: ArrayBuffer;
    let imageData: Uint8Array;
    
    try {
      // 直接使用当前响应获取图片数据
      imageBuffer = await response.arrayBuffer();
      imageData = new Uint8Array(imageBuffer);
    } catch (bufferError) {
      log.error("Error reading image buffer:", bufferError);
      log.error("  Buffer error type:", bufferError instanceof Error ? bufferError.constructor.name : typeof bufferError);
      log.error("  Buffer error message:", bufferError instanceof Error ? bufferError.message : String(bufferError));
      
      // 如果读取失败，重新请求
      log.debug("🔄 Retrying image download due to buffer error");
      try {
        const imageResponse = await fetchWithTorProxy(imageUrl, { headers });
        if (!imageResponse.ok) {
          throw new Error(`Retry HTTP error! status: ${imageResponse.status}`);
        }
        imageBuffer = await imageResponse.arrayBuffer();
        imageData = new Uint8Array(imageBuffer);
      } catch (retryError) {
        log.error("Retry also failed:", retryError);
        throw retryError;
      }
    }
    
    // 验证是否为有效的图片数据
    if (imageData.length === 0) {
      throw new Error('Image data is empty');
    }
    
    // 检查文件头是否为图片格式
    const isImage = checkImageHeader(imageData);
    
    if (!isImage) {
      // 如果Content-Type表明是图片，但文件头检查失败，可能是检查逻辑有问题
      if (contentType && contentType.startsWith('image/')) {
        log.warn(`🤔 Content-Type indicates image (${contentType}) but header check failed, proceeding anyway...`);
        // 在这种情况下，我们信任Content-Type，继续处理
      } else {
        throw new Error('Invalid image format');
      }
    }
    
    // 生成缓存文件路径
    const cacheFileName = generateCacheFileName(imageUrl);
    const cacheFilePath = `${CACHE_DIR}/${cacheFileName}`;
    
    // 写入缓存文件
    await Deno.writeFile(cacheFilePath, imageData);
    log.debug(`💾 Image cached: ${cacheFilePath}`);
    
    return cacheFilePath;
  } catch (error) {
    log.error("Failed to download image:");
    log.error("  Error type:", error instanceof Error ? error.constructor.name : typeof error);
    log.error("  Error message:", error instanceof Error ? error.message : String(error));
    log.error("  Full error object:", error);
    if (error instanceof Error && error.stack) {
      log.error("  Stack trace:", error.stack);
    }
    return null;
  }
}

// 检查文件头是否为图片格式
function checkImageHeader(data: Uint8Array): boolean {
  if (data.length < 4) return false;
  
  // JPEG: FF D8 (更宽松的检查，只需要前2字节)
  if (data[0] === 0xFF && data[1] === 0xD8) return true;
  
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (data.length >= 8 && 
      data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4E && data[3] === 0x47 &&
      data[4] === 0x0D && data[5] === 0x0A && data[6] === 0x1A && data[7] === 0x0A) return true;
  
  // GIF: 47 49 46 38 (GIF8)
  if (data[0] === 0x47 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x38) return true;
  
  // BMP: 42 4D
  if (data[0] === 0x42 && data[1] === 0x4D) return true;
  
  // WebP: 52 49 46 46 ... 57 45 42 50
  if (data.length >= 12 && 
      data[0] === 0x52 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x46 &&
      data[8] === 0x57 && data[9] === 0x45 && data[10] === 0x42 && data[11] === 0x50) return true;
  
  // TIFF: 49 49 2A 00 (little endian) or 4D 4D 00 2A (big endian)
  if (data.length >= 4 && 
      ((data[0] === 0x49 && data[1] === 0x49 && data[2] === 0x2A && data[3] === 0x00) ||
       (data[0] === 0x4D && data[1] === 0x4D && data[2] === 0x00 && data[3] === 0x2A))) return true;
  
  return false;
}

// 从缓存获取图片路径，如果不存在则下载
async function getCachedImagePath(imageUrl: string, userId?: number): Promise<string | null> {
  await ensureCacheDir();
  
  const cacheFileName = generateCacheFileName(imageUrl);
  const cacheFilePath = `${CACHE_DIR}/${cacheFileName}`;
  
  // 检查缓存是否有效
  if (await isCacheValid(cacheFilePath)) {
    log.debug(`📁 Using cached image: ${cacheFilePath}`);
    return cacheFilePath;
  }
  
  // 缓存不存在或已过期，下载新图片
  return await downloadImageToCache(imageUrl, userId);
}

// 清理过期缓存文件
async function cleanupExpiredCache(): Promise<void> {
  try {
    await ensureCacheDir();
    
    for await (const entry of Deno.readDir(CACHE_DIR)) {
      if (entry.isFile) {
        const filePath = `${CACHE_DIR}/${entry.name}`;
        if (!(await isCacheValid(filePath))) {
          await Deno.remove(filePath);
          log.debug(`🗑️ Removed expired cache: ${filePath}`);
        }
      }
    }
  } catch (error) {
    log.error("Failed to cleanup cache:", error);
  }
}

// 验证图片URL是否有效
export async function validateImageUrl(url: string): Promise<boolean> {
  try {
    const response = await fetchWithTorProxy(url, { method: 'HEAD' });
    if (!response.ok) return false;
    
    const contentType = response.headers.get('content-type');
    return contentType?.startsWith('image/') || false;
  } catch (error) {
    log.warn("Failed to validate image URL:: url", error);
    return false;
  }
}

// 检查是否为本地URL（Telegram无法访问）
export function isLocalUrl(url: string): boolean {
  return url.includes('localhost') || 
         url.includes('127.0.0.1') || 
         url.includes('::1') ||
         url.startsWith('file://');
}

// 处理图片URL，返回可用的URL或null
export function processImageUrl(url: string): string | null {
  if (!url) return null;
  
  // 检查是否为本地URL
  if (isLocalUrl(url)) {
    log.warn(`⚠️ Local URL detected: ${url}. Will use caching mechanism.`);
    return url; // 返回URL，让缓存机制处理
  }
  
  // 验证URL格式
  if (!url.startsWith('http://') && !url.startsWith('https://') && !url.startsWith('/')) {
    log.warn(`⚠️ Invalid image URL format: ${url}`);
    return null;
  }
  
  return url;
}

// 尝试发送图片，如果失败则返回false
export async function trySendImage(
  ctx: any, 
  imagePath: string, 
  caption: string, 
  options: any = {}
): Promise<boolean> {
  try {
    log.debug(`🔄 Attempting to send image: ${imagePath}`);
    
    // 检查文件是否存在
    try {
      await Deno.stat(imagePath);
    } catch (error) {
      log.error("Image file not found:", imagePath);
      return false;
    }
    
    await ctx.replyWithPhoto(new InputFile(imagePath), {
      caption,
      parse_mode: "Markdown",
      ...options
    });
    log.info("✅ Image sent successfully");
    return true;
  } catch (error) {
    log.warn("❌ Failed to send image:", error);
    return false;
  }
}

// 完整的图片发送流程，包括缓存和fallback
export async function sendImageWithFallback(
  ctx: any,
  imageUrl: string,
  caption: string,
  options: any = {},
  userId?: number
): Promise<boolean> {
  // 处理图片URL
  const processedUrl = processImageUrl(imageUrl);
  if (!processedUrl) {
    log.warn("📝 No valid image URL available, will use text message");
    return false;
  }
  
  // 构建完整URL
  const fullImageUrl = buildFullImageUrl(processedUrl);
  log.debug(`🔗 Full image URL: ${fullImageUrl}`);
  
  // 获取缓存图片路径
  const cachedImagePath = await getCachedImagePath(fullImageUrl, userId);
  if (!cachedImagePath) {
    log.warn("❌ Failed to cache image, will use text message");
    return false;
  }
  
  // 尝试发送缓存的图片
  if (await trySendImage(ctx, cachedImagePath, caption, options)) {
    return true;
  }
  
  // 如果发送失败，清理缓存并重试
  try {
    await Deno.remove(cachedImagePath);
    log.debug(`🗑️ Removed failed cache: ${cachedImagePath}`);
  } catch (error) {
    // 忽略删除错误
  }
  
  // 重新下载并发送
  const newCachedPath = await downloadImageToCache(fullImageUrl, userId);
  if (newCachedPath) {
    return await trySendImage(ctx, newCachedPath, caption, options);
  }
  
  return false;
}

// 定期清理缓存（可以在应用启动时调用）
export async function startCacheCleanup(): Promise<void> {
  // 立即清理一次
  await cleanupExpiredCache();
  
  // 每小时清理一次
  setInterval(async () => {
    await cleanupExpiredCache();
  }, 60 * 60 * 1000);
} 