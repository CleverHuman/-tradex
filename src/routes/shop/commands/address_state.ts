let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
}

export const PREFIX = "state:awaiting_address";

export async function setAwaitingAddress(userId: number) {
  await redisInstance.set(`${PREFIX}:${userId}`, "1");
}

export async function clearAwaitingAddress(userId: number) {
  await redisInstance.del(`${PREFIX}:${userId}`);
}

export async function isAwaitingAddress(userId: number): Promise<boolean> {
  const value = await redisInstance.get(`${PREFIX}:${userId}`);
  return value === "1";
}
