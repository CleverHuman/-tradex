#!/usr/bin/env -S deno run --allow-all

// @ts-ignore
declare const Deno: any;

// 验证图片URL是否有效
async function validateImageUrl(url: string): Promise<boolean> {
  try {
    console.log(`🔍 Validating image URL: ${url}`);
    const response = await fetch(url, { method: 'HEAD' });
    console.log(`📥 Response status: ${response.status} ${response.statusText}`);
    
    if (!response.ok) {
      console.log(`❌ Response failed: ${response.status}`);
      return false;
    }
    
    const contentType = response.headers.get('content-type');
    console.log(`📋 Content-Type: ${contentType}`);
    
    const isValid = contentType?.startsWith('image/') || false;
    console.log(`✅ Is image: ${isValid}`);
    
    return isValid;
  } catch (error) {
    console.warn("❌ Failed to validate image URL:", error);
    return false;
  }
}

// 尝试修复图片URL
function fixImageUrl(url: string): string {
  // 如果是HTTP链接，尝试转换为HTTPS
  if (url.startsWith('http://')) {
    const fixedUrl = url.replace('http://', 'https://');
    console.log(`🔄 Fixing URL: ${url} -> ${fixedUrl}`);
    return fixedUrl;
  }
  return url;
}

// 测试图片下载
async function testImageDownload(url: string): Promise<boolean> {
  try {
    console.log(`📥 Attempting to download image: ${url}`);
    const response = await fetch(url);
    
    if (!response.ok) {
      console.log(`❌ Download failed: ${response.status} ${response.statusText}`);
      return false;
    }
    
    const contentType = response.headers.get('content-type');
    console.log(`📋 Download Content-Type: ${contentType}`);
    
    if (!contentType?.startsWith('image/')) {
      console.log(`❌ Not image format: ${contentType}`);
      return false;
    }
    
    const buffer = await response.arrayBuffer();
    console.log(`✅ Image download successful, size: ${buffer.byteLength} bytes`);
    
    return true;
  } catch (error) {
    console.error("❌ Image download failed:", error);
    return false;
  }
}

async function testImageUrls() {
  const testUrls = [
    "http://176.97.64.34/profile/upload/2025/07/16/AppleFile_20250716190257A006.png",
    "https://176.97.64.34/profile/upload/2025/07/16/AppleFile_20250716190257A006.png",
    "https://i.imgur.com/0dLxZgS.png", // 已知可用的图片
    "https://httpbin.org/image/png", // 测试图片
  ];
  
  console.log("🧪 Starting image URL tests...\n");
  
  for (const url of testUrls) {
    console.log(`\n=== Testing URL: ${url} ===`);
    
    // 1. 验证URL
    const isValid = await validateImageUrl(url);
    console.log(`Validation result: ${isValid ? "✅ Valid" : "❌ Invalid"}`);
    
    // 2. 尝试修复URL
    const fixedUrl = fixImageUrl(url);
    if (fixedUrl !== url) {
      console.log(`Trying fixed URL: ${fixedUrl}`);
      const fixedIsValid = await validateImageUrl(fixedUrl);
      console.log(`Fixed URL validation result: ${fixedIsValid ? "✅ Valid" : "❌ Invalid"}`);
    }
    
    // 3. 测试下载
    const canDownload = await testImageDownload(url);
    console.log(`Download test: ${canDownload ? "✅ Success" : "❌ Failed"}`);
    
    console.log("---");
  }
  
  console.log("\n📊 Test Summary:");
  console.log("✅ If URL validation fails, it indicates server configuration issues");
  console.log("✅ If download fails, it means Telegram cannot access the URL");
  console.log("✅ Recommend using HTTPS links and reliable image hosting services");
}

// 如果直接运行此文件
// @ts-ignore
if (import.meta.main) {
  testImageUrls().catch(console.error);
}

export { validateImageUrl, fixImageUrl, testImageDownload }; 