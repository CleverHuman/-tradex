/**
 * 回归测试配置文件
 * 包含所有测试所需的配置参数和常量
 */

export interface TestConfig {
  // 测试超时设置（毫秒）
  timeouts: {
    default: number;
    redis: number;
    command: number;
    integration: number;
  };
  
  // 测试用户配置
  testUsers: {
    normalUser: {
      id: number;
      username: string;
    };
    guestUser: {
      id: number;
      // Guest用户没有username
    };
    anonymousUser: {
      prefix: string;
      exampleId: string;
    };
  };
  
  // Redis配置
  redis: {
    mockEnabled: boolean;
    keyPrefixes: {
      cart: string;
      tempUser: string;
      userToken: string;
      shipping: string;
      coupon: string;
    };
  };
  
  // 测试数据
  testData: {
    products: Array<{
      id: string;
      name: string;
      sku: string;
      price: number;
    }>;
    commands: {
      core: string[];
      guest: string[];
      shopping: string[];
    };
  };
  
  // 测试环境设置
  environment: {
    logLevel: 'debug' | 'info' | 'warn' | 'error';
    mockTelegram: boolean;
    mockRedis: boolean;
    generateReports: boolean;
  };
}

export const defaultTestConfig: TestConfig = {
  timeouts: {
    default: 5000,      // 5秒
    redis: 2000,        // 2秒
    command: 3000,      // 3秒
    integration: 10000  // 10秒
  },
  
  testUsers: {
    normalUser: {
      id: 12345678,
      username: "test_user"
    },
    guestUser: {
      id: 987654321
      // Guest用户没有username，通过无username来识别
    },
    anonymousUser: {
      prefix: "ANON_",
      exampleId: "ANON_1234567890_abc123def"
    }
  },
  
  redis: {
    mockEnabled: true,
    keyPrefixes: {
      cart: "cart:",
      tempUser: "temp_user:",
      userToken: "user_token:",
      shipping: "shipping:",
      coupon: "coupon:"
    }
  },
  
  testData: {
    products: [
      {
        id: "GAM",
        name: "Test Product A",
        sku: "SKU-GAM-10",
        price: 50.00
      },
      {
        id: "CBD",
        name: "Test Product B", 
        sku: "SKU-CBD-25",
        price: 75.50
      }
    ],
    commands: {
      core: [
        "/start",
        "/help", 
        "/online_store",
        "/cart",
        "/profile",
        "/orders",
        "/policy"
      ],
      guest: [
        "/start",
        "/profile",
        "/orders",
        "/help"
      ],
      shopping: [
        "/products",
        "/categories",
        "/category"
      ]
    }
  },
  
  environment: {
    logLevel: 'info',
    mockTelegram: true,
    mockRedis: true,
    generateReports: true
  }
};

/**
 * 获取测试配置
 * 可以通过环境变量覆盖默认配置
 */
export function getTestConfig(): TestConfig {
  const config = { ...defaultTestConfig };
  
  // 从环境变量读取配置覆盖
  if (Deno.env.get("TEST_LOG_LEVEL")) {
    config.environment.logLevel = Deno.env.get("TEST_LOG_LEVEL") as any;
  }
  
  if (Deno.env.get("TEST_TIMEOUT")) {
    const timeout = parseInt(Deno.env.get("TEST_TIMEOUT")!);
    config.timeouts.default = timeout;
  }
  
  if (Deno.env.get("MOCK_REDIS") === "false") {
    config.redis.mockEnabled = false;
  }
  
  if (Deno.env.get("MOCK_TELEGRAM") === "false") {
    config.environment.mockTelegram = false;
  }
  
  return config;
}

/**
 * 测试优先级定义
 */
export enum TestPriority {
  P0 = "P0", // 核心功能，阻塞发布
  P1 = "P1", // 重要功能，需要修复
  P2 = "P2"  // 兼容性，可延后修复
}

/**
 * 测试分类定义
 */
export enum TestCategory {
  CORE = "core",
  ANONYMOUS = "anonymous", 
  INTEGRATION = "integration",
  PERFORMANCE = "performance"
}

/**
 * 测试结果状态
 */
export enum TestResult {
  PASS = "PASS",
  FAIL = "FAIL",
  SKIP = "SKIP",
  ERROR = "ERROR"
}
