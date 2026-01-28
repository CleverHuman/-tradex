/**
 * Redis 模拟器
 * 用于测试时模拟 Redis 操作，支持匿名购物功能的所有Redis操作
 */

export class MockRedis {
  private data: Map<string, any> = new Map();
  private expiry: Map<string, number> = new Map();
  private isConnected: boolean = true;

  constructor() {
    console.log("🔧 MockRedis initialized");
  }

  // 模拟连接状态
  setConnectionState(connected: boolean): void {
    this.isConnected = connected;
  }

  // 检查连接状态
  private checkConnection(): void {
    if (!this.isConnected) {
      throw new Error("Redis connection lost");
    }
  }

  // 设置键值对
  async set(key: string, value: any, options?: { ex?: number }): Promise<void> {
    this.checkConnection();
    this.data.set(key, value);
    
    if (options?.ex) {
      const expiryTime = Date.now() + (options.ex * 1000);
      this.expiry.set(key, expiryTime);
    }
    
    console.log(`📝 Redis SET: ${key} = ${value} ${options?.ex ? `(expires in ${options.ex}s)` : ''}`);
  }

  // 获取键值
  async get(key: string): Promise<any> {
    this.checkConnection();
    
    // 检查是否过期
    if (this.expiry.has(key)) {
      const expiryTime = this.expiry.get(key)!;
      if (Date.now() > expiryTime) {
        this.data.delete(key);
        this.expiry.delete(key);
        console.log(`⏰ Redis key expired: ${key}`);
        return null;
      }
    }
    
    const value = this.data.get(key) || null;
    console.log(`📖 Redis GET: ${key} = ${value}`);
    return value;
  }

  // 删除键
  async del(key: string): Promise<number> {
    this.checkConnection();
    const existed = this.data.has(key);
    this.data.delete(key);
    this.expiry.delete(key);
    console.log(`🗑️ Redis DEL: ${key} ${existed ? '(deleted)' : '(not found)'}`);
    return existed ? 1 : 0;
  }

  // 获取TTL
  async ttl(key: string): Promise<number> {
    this.checkConnection();
    
    if (!this.expiry.has(key)) {
      return -1; // 没有过期时间
    }
    
    const expiryTime = this.expiry.get(key)!;
    const remaining = Math.max(0, Math.floor((expiryTime - Date.now()) / 1000));
    console.log(`⏱️ Redis TTL: ${key} = ${remaining}s`);
    return remaining;
  }

  // 检查键是否存在
  async exists(key: string): Promise<number> {
    this.checkConnection();
    const exists = this.data.has(key) ? 1 : 0;
    console.log(`🔍 Redis EXISTS: ${key} = ${exists}`);
    return exists;
  }

  // 列表操作 - 左推
  async lpush(key: string, ...values: string[]): Promise<number> {
    this.checkConnection();
    let list = this.data.get(key) || [];
    if (!Array.isArray(list)) {
      list = [];
    }
    values.reverse().forEach(value => list.unshift(value));
    this.data.set(key, list);
    console.log(`📝 Redis LPUSH: ${key} = [${list.join(', ')}]`);
    return list.length;
  }

  // 列表操作 - 获取范围
  async lrange(key: string, start: number, stop: number): Promise<string[]> {
    this.checkConnection();
    const list = this.data.get(key) || [];
    if (!Array.isArray(list)) {
      return [];
    }
    const result = list.slice(start, stop === -1 ? undefined : stop + 1);
    console.log(`📖 Redis LRANGE: ${key} [${start}:${stop}] = [${result.join(', ')}]`);
    return result;
  }

  // 哈希操作 - 设置字段
  async hset(key: string, field: string, value: any): Promise<number> {
    this.checkConnection();
    let hash = this.data.get(key) || {};
    if (typeof hash !== 'object' || Array.isArray(hash)) {
      hash = {};
    }
    const isNew = !(field in hash);
    hash[field] = value;
    this.data.set(key, hash);
    console.log(`📝 Redis HSET: ${key}.${field} = ${value}`);
    return isNew ? 1 : 0;
  }

  // 哈希操作 - 获取字段
  async hget(key: string, field: string): Promise<any> {
    this.checkConnection();
    const hash = this.data.get(key) || {};
    if (typeof hash !== 'object' || Array.isArray(hash)) {
      return null;
    }
    const value = hash[field] || null;
    console.log(`📖 Redis HGET: ${key}.${field} = ${value}`);
    return value;
  }

  // 获取所有键
  async keys(pattern: string): Promise<string[]> {
    this.checkConnection();
    const allKeys = Array.from(this.data.keys());
    
    // 简单的模式匹配（支持 * 通配符）
    let filteredKeys: string[];
    if (pattern === '*') {
      filteredKeys = allKeys;
    } else if (pattern.includes('*')) {
      const regex = new RegExp(pattern.replace(/\*/g, '.*'));
      filteredKeys = allKeys.filter(key => regex.test(key));
    } else {
      filteredKeys = allKeys.filter(key => key === pattern);
    }
    
    console.log(`🔍 Redis KEYS: ${pattern} = [${filteredKeys.join(', ')}]`);
    return filteredKeys;
  }

  // 清空所有数据
  async flushall(): Promise<void> {
    this.checkConnection();
    this.data.clear();
    this.expiry.clear();
    console.log(`🧹 Redis FLUSHALL: All data cleared`);
  }

  // 获取数据库大小
  async dbsize(): Promise<number> {
    this.checkConnection();
    const size = this.data.size;
    console.log(`📊 Redis DBSIZE: ${size} keys`);
    return size;
  }

  // 测试工具方法
  
  // 获取所有数据（用于调试）
  getAllData(): Record<string, any> {
    const result: Record<string, any> = {};
    for (const [key, value] of this.data.entries()) {
      result[key] = value;
    }
    return result;
  }

  // 获取过期信息（用于调试）
  getExpiryInfo(): Record<string, number> {
    const result: Record<string, number> = {};
    for (const [key, expiry] of this.expiry.entries()) {
      result[key] = expiry;
    }
    return result;
  }

  // 检查键是否过期
  isExpired(key: string): boolean {
    if (!this.expiry.has(key)) {
      return false;
    }
    return Date.now() > this.expiry.get(key)!;
  }

  // 手动触发过期清理
  cleanupExpired(): number {
    let cleaned = 0;
    for (const [key, expiryTime] of this.expiry.entries()) {
      if (Date.now() > expiryTime) {
        this.data.delete(key);
        this.expiry.delete(key);
        cleaned++;
      }
    }
    console.log(`🧹 Cleaned up ${cleaned} expired keys`);
    return cleaned;
  }

  // 创建匿名用户会话的预设数据
  setupAnonymousSession(realUserId: number, anonymousId: string): void {
    this.set(`user:${realUserId}:anonymous_mode`, anonymousId, { ex: 7200 });
    console.log(`🕶️ Set up anonymous session: ${realUserId} -> ${anonymousId}`);
  }

  // 清理匿名用户数据
  async cleanupAnonymousData(anonymousId: string): Promise<void> {
    const keysToDelete = [
      `cart:${anonymousId}`,
      `shipping:${anonymousId}`,
      `user:${anonymousId}:address`,
      `coupon:${anonymousId}`
    ];
    
    for (const key of keysToDelete) {
      await this.del(key);
    }
    console.log(`🧹 Cleaned up anonymous data for: ${anonymousId}`);
  }

  // 验证数据隔离
  verifyDataIsolation(realUserId: number, anonymousId: string): {
    isolated: boolean;
    details: string[];
  } {
    const details: string[] = [];
    let isolated = true;

    const realUserCart = this.data.get(`cart:${realUserId}`);
    const anonymousCart = this.data.get(`cart:${anonymousId}`);

    if (realUserCart && anonymousCart) {
      if (JSON.stringify(realUserCart) === JSON.stringify(anonymousCart)) {
        isolated = false;
        details.push("Cart data is not isolated between real and anonymous user");
      }
    }

    details.push(`Real user cart: ${realUserCart ? 'exists' : 'empty'}`);
    details.push(`Anonymous cart: ${anonymousCart ? 'exists' : 'empty'}`);

    return { isolated, details };
  }
}

/**
 * Redis 模拟工厂
 */
export class MockRedisFactory {
  static create(): MockRedis {
    return new MockRedis();
  }

  static createWithData(initialData: Record<string, any>): MockRedis {
    const redis = new MockRedis();
    for (const [key, value] of Object.entries(initialData)) {
      redis.set(key, value);
    }
    return redis;
  }

  static createForAnonymousTest(realUserId: number, anonymousId: string): MockRedis {
    const redis = new MockRedis();
    redis.setupAnonymousSession(realUserId, anonymousId);
    return redis;
  }
}
