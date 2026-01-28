
let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}

const PREFIX = "state:custom_qty";

export async function setAwaitingCustomQty(userId: number, sku: string, stock: number) {
  const value = JSON.stringify({ sku, stock });
  await redisInstance.set(`${PREFIX}:${userId}`, value, { ex: 180 }); // 3 分钟过期
}

export async function getAwaitingSku(userId: number): Promise<{ sku: string; stock: number } | null> {
  const raw = await redisInstance.get(`${PREFIX}:${userId}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

export async function clearAwaitingCustomQty(userId: number) {
  await redisInstance.del(`${PREFIX}:${userId}`);
}
