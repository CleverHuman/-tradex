
export function normalizeRedisArrayToHash(arr: any): Record<string, string> {
    if (Array.isArray(arr)) {
      const obj: Record<string, string> = {};
      for (let i = 0; i < arr.length; i += 2) {
        obj[arr[i]] = arr[i + 1];
      }
      return obj;
    }
    return arr;
  }