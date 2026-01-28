import { log } from "./logger.ts";

/**
 * 清理chunked编码响应的辅助函数
 */
export function cleanChunkedResponse(responseText: string): string {
  let cleaned = responseText;
  
  // 移除开头的hex长度标记（如 "1c\n"）
  cleaned = cleaned.replace(/^[0-9a-fA-F]+\r?\n/, '');
  
  // 移除结尾的 "0\r\n\r\n"
  cleaned = cleaned.replace(/\r?\n0\r?\n\r?\n?$/, '');
  
  // 移除其他可能的chunked编码标记
  cleaned = cleaned.replace(/\r?\n[0-9a-fA-F]+\r?\n/g, '');
  
  return cleaned.trim();
}

/**
 * 统一的响应JSON解析方法
 * 自动处理chunked编码并解析JSON
 * @param response Response对象
 * @param contextName 上下文名称，用于错误日志
 * @returns 解析后的JSON对象
 */
export async function parseJsonResponse(response: Response, contextName: string = "API"): Promise<any> {
  try {
    // 获取原始文本
    const responseText = await response.text();
    
    // 清理chunked编码
    const cleanedText = cleanChunkedResponse(responseText);
    
    // 解析JSON
    try {
      const json = JSON.parse(cleanedText);
      log.debug(`✅ ${contextName} JSON parsing successful`);
      return json;
    } catch (parseError) {
      log.error(`❌ ${contextName} JSON parse error:`);
      log.error("  Raw response:", responseText);
      log.error("  Cleaned response:", cleanedText);
      log.error("  Parse error:", parseError instanceof Error ? parseError.message : String(parseError));
      
      const errorMessage = parseError instanceof Error ? parseError.message : String(parseError);
      throw new Error(`JSON parse error in ${contextName}: ${errorMessage}`);
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes("JSON parse error")) {
      throw error; // 重新抛出我们自己的错误
    }
    
    log.error(`❌ ${contextName} response reading error:`, error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`Response reading error in ${contextName}: ${errorMessage}`);
  }
}

/**
 * 完整的API响应处理方法
 * 包含状态码检查、JSON解析和业务逻辑验证
 * @param response Response对象
 * @param contextName 上下文名称，用于错误日志
 * @param allowedCodes 允许的业务状态码（默认只允许200）
 * @returns 解析后的数据部分
 */
export async function handleApiResponse(
  response: Response, 
  contextName: string = "API",
  allowedCodes: number[] = [200]
): Promise<any> {
  
  // 检查HTTP状态码
  if (!response.ok) {
    throw new Error(`${contextName} HTTP error: ${response.status} ${response.statusText}`);
  }
  
  // 解析JSON
  const json = await parseJsonResponse(response, contextName);
  
  // 检查业务状态码
  if (json.code !== undefined) {
    if (!allowedCodes.includes(json.code)) {
      const errorMsg = json.msg || json.message || `Unknown error (code: ${json.code})`;
      throw new Error(`${contextName} error: ${errorMsg}`);
    }
  }
  
  log.debug(`✅ ${contextName} response processed successfully`);
  
  // 返回数据部分，如果没有data字段则返回整个对象
  return json.data !== undefined ? json.data : json;
}

/**
 * 便捷的fetchWithTorProxy + 响应处理组合方法
 * @param url 请求URL
 * @param options 请求选项
 * @param contextName 上下文名称
 * @param allowedCodes 允许的业务状态码
 * @returns 解析后的数据
 */
export async function fetchAndParseJson(
  url: string,
  options: RequestInit = {},
  contextName: string = "API",
  allowedCodes: number[] = [200]
): Promise<any> {
  // 动态导入fetchWithTorProxy（现在使用Deno.createHttpClient）
  const { fetchWithTorProxy } = await import("./tor_fetch_wrapper.ts");
  
  log.debug(`📡 ${contextName} request to: ${url}`);
  
  const response = await fetchWithTorProxy(url, options);
  return await handleApiResponse(response, contextName, allowedCodes);
} 