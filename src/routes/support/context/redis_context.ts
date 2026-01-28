// routes/support/context/redis_context.ts

let redisInstance: any = null;

export function setRedis(redis: any) {
  redisInstance = redis;
}

export function getRedis() {
  if (!redisInstance) {
    throw new Error("Redis instance not set for Support Module.");
  }
  return redisInstance;
}
