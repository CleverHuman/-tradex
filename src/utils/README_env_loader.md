# 环境变量加载模块

这是一个可复用的环境变量加载模块，支持根据环境（dev、test、staging、prod）自动加载对应的 .env 文件，并将其内容设置为全局 Deno.env 中可用。

## 功能特性

- ✅ 支持多环境配置（dev、test、staging、prod）
- ✅ 自动加载对应的 .env 文件
- ✅ 单例模式，避免重复加载
- ✅ 支持强制重新加载
- ✅ 支持自定义 .env 文件路径
- ✅ 支持只加载不导出到 Deno.env
- ✅ 提供便捷的获取环境变量函数
- ✅ 支持获取必需的环境变量（抛出错误）
- ✅ 详细的日志输出

## 文件结构

```
src/utils/
├── env_loader.ts          # 主模块
├── env_loader_example.ts  # 使用示例
└── README_env_loader.md   # 本文档
```

## 环境文件命名规则

模块会根据环境自动查找对应的 .env 文件：

- 开发环境：`.env.dev`
- 测试环境：`.env.test`
- 预发布环境：`.env.staging`
- 生产环境：`.env.prod`
- 默认：`.env`

## 基本使用

### 1. 导入模块

```typescript
import { loadEnv, getEnv, getRequiredEnv } from "./utils/env_loader.ts";
```

### 2. 加载环境变量

```typescript
// 加载开发环境
await loadEnv({ environment: 'dev' });

// 加载生产环境
await loadEnv({ environment: 'prod' });

// 强制重新加载
await loadEnv({ environment: 'test', force: true });
```

### 3. 获取环境变量

```typescript
// 获取环境变量（支持默认值）
const botToken = getEnv('BOT_TOKEN', 'default_token');

// 获取必需的环境变量（如果不存在会抛出错误）
const requiredToken = getRequiredEnv('BOT_TOKEN');
```

## 高级用法

### 自定义 .env 文件路径

```typescript
await loadEnv({ 
  envFilePath: 'custom.env',
  verbose: true 
});
```

### 只加载不导出到 Deno.env

```typescript
const envVars = await loadEnv({ 
  environment: 'dev', 
  exportToEnv: false 
});

console.log(envVars.BOT_TOKEN); // 直接访问对象
```

### 获取当前环境

```typescript
import { getCurrentEnvironment } from "./utils/env_loader.ts";

const currentEnv = getCurrentEnvironment();
console.log(`当前环境: ${currentEnv}`);
```

### 检查环境变量是否存在

```typescript
import { hasEnv } from "./utils/env_loader.ts";

if (hasEnv('BOT_TOKEN')) {
  console.log('BOT_TOKEN 已设置');
}
```

## API 参考

### loadEnv(options?: LoadEnvOptions): Promise<EnvConfig>

加载环境变量。

**参数：**
- `environment`: 环境名称 ('dev' | 'test' | 'staging' | 'prod')，默认为 'dev'
- `force`: 是否强制重新加载，默认为 false
- `envFilePath`: 自定义 .env 文件路径
- `verbose`: 是否在控制台输出加载信息，默认为 true
- `exportToEnv`: 是否导出到 Deno.env，默认为 true

**返回值：**
- 加载的环境变量对象

### getEnv(key: string, defaultValue?: string): string | undefined

获取环境变量值。

**参数：**
- `key`: 环境变量名
- `defaultValue`: 默认值（可选）

**返回值：**
- 环境变量值或默认值

### getRequiredEnv(key: string): string

获取必需的环境变量值。

**参数：**
- `key`: 环境变量名

**返回值：**
- 环境变量值

**异常：**
- 如果环境变量不存在，抛出错误

### getCurrentEnvironment(): string

获取当前环境名称。

**返回值：**
- 当前环境名称

### hasEnv(key: string): boolean

检查环境变量是否存在。

**参数：**
- `key`: 环境变量名

**返回值：**
- 是否存在

## 在项目中使用

### 1. 在 mod.ts 中初始化

```typescript
import { loadEnv } from "./utils/env_loader.ts";

// 在应用启动时加载环境变量
await loadEnv({ environment: 'dev' });

// 然后正常使用 Deno.env
const bot = new Bot(Deno.env.get("BOT_TOKEN")!);
```

### 2. 在模块中使用

```typescript
import { getEnv, getRequiredEnv } from "../utils/env_loader.ts";

// 获取配置
const redisHost = getEnv('REDIS_HOST', 'localhost');
const botToken = getRequiredEnv('BOT_TOKEN');
```

## 环境文件示例

### .env.dev
```
BOT_TOKEN=your_dev_bot_token
REDIS_HOST=localhost
REDIS_PORT=6379
API_BASE_URL=http://localhost:3000/api
```

### .env.prod
```
BOT_TOKEN=your_prod_bot_token
REDIS_HOST=redis.production.com
REDIS_PORT=6379
API_BASE_URL=https://api.production.com
```

## 注意事项

1. **文件优先级**：如果指定的环境文件不存在，会自动尝试加载 `.env` 文件
2. **环境变量覆盖**：模块只会设置未存在的环境变量，不会覆盖系统环境变量
3. **单例模式**：模块使用单例模式，确保只加载一次（除非使用 force 选项）
4. **错误处理**：如果必需的环境文件不存在，会抛出错误
5. **日志输出**：默认会输出详细的加载信息，可以通过 `verbose: false` 关闭

## 迁移现有代码

如果你的项目已经在使用 `load` 函数，可以这样迁移：

**原来的代码：**
```typescript
import { load } from "https://deno.land/std@0.223.0/dotenv/mod.ts";

const env = await load();
Deno.env.set("BOT_TOKEN", env["BOT_TOKEN"]);
```

**迁移后的代码：**
```typescript
import { loadEnv } from "./utils/env_loader.ts";

await loadEnv({ environment: 'dev' });
// 环境变量已经自动设置到 Deno.env
const botToken = Deno.env.get("BOT_TOKEN");
``` 