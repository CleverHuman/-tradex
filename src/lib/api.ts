// lib/api.ts
import { config } from "../middleware/apiauth.ts";

//const BASE_URL = Deno.env.get("API_BASE_URL") || "https://api.example.com/v1";
const TIMEOUT = 5000;

async function fetchWithTimeout(url: string, options: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(id);
    return res;
  } catch (err) {
    let msg = "";
    if (typeof err === "object" && err && "message" in err) {
      msg = (err as any).message;
    } else {
      msg = String(err);
    }
    throw new Error(`Fetch timeout or error: ${msg}`);
  }
}

async function request<T = any>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  endpoint: string,
  data?: Record<string, unknown>,
): Promise<T> {
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${Deno.env.get("API_TOKEN") || ""}`,
  };

  const options: RequestInit = {
    method,
    headers,
  };

  if (data && method !== "GET") {
    options.body = JSON.stringify(data);
  }

  const res = await fetchWithTimeout(`${endpoint}`, options);

  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`API ${res.status} - ${msg}`);
  }

  if (res.status === 204) return null as T;
  return await res.json();
}

// 导出常用方法
export const api = {
  get: <T>(url: string) => request<T>("GET", url),
  post: <T>(url: string, data: any) => request<T>("POST", url, data),
  put: <T>(url: string, data: any) => request<T>("PUT", url, data),
  delete: <T>(url: string) => request<T>("DELETE", url),
};

