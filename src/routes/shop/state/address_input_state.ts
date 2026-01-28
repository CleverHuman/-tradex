
// address_input_state.ts
let redisInstance: any = null;
export function setRedis(redis: any) {
  redisInstance = redis;
}

const PREFIX = "state:manual_address";

export async function setAwaitingAddressInput(userId: number) {
  await redisInstance.set(`${PREFIX}:${userId}`, "1", { ex: 300 });
}

export async function isAwaitingAddressInput(userId: number): Promise<boolean> {
  const value = await redisInstance.get(`${PREFIX}:${userId}`);
  return value === "1";
}

export async function clearAwaitingAddressInput(userId: number) {
  await redisInstance.del(`${PREFIX}:${userId}`);
}


