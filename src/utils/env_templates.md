# 环境文件模板示例

## .env.dev (开发环境)
```bash
# 开发环境配置

# Bot Token (开发环境)
BOT_TOKEN=7265242127:AAHVDhhx3XEuOGvWmPg0AEji1Sqw7HaRA8I

# API 配置 (开发环境)
API_REAL_BASE_URL=http://localhost:8080/api
API_MOCK_BASE_URL=http://localhost:3000/api

# Redis 配置 (开发环境)
REDIS_HOST=localhost
REDIS_PORT=6379

# 缓存配置
PRODUCT_CACHE_TTL=1200
USE_AUTO_CACHE_FETCH=true

# 密钥配置
SECRET_KEY=SK17a9f829ad3e43ad938a8d62e40d93f3
ACCESS_KEY=AKc9df44db23be4b98

# 支持群组 (开发环境)
SUPPORT_GROUP_ID=-1002170190527

# 开发环境特定配置
DEBUG_MODE=true
LOG_LEVEL=debug
```

## .env.test (测试环境)
```bash
# 测试环境配置

# Bot Token (测试环境)
BOT_TOKEN=test_bot_token_here

# API 配置 (测试环境)
API_REAL_BASE_URL=http://test-api.example.com/api
API_MOCK_BASE_URL=http://test-mock.example.com/api

# Redis 配置 (测试环境)
REDIS_HOST=test-redis.example.com
REDIS_PORT=6379

# 缓存配置
PRODUCT_CACHE_TTL=600
USE_AUTO_CACHE_FETCH=true

# 密钥配置
SECRET_KEY=test_secret_key
ACCESS_KEY=test_access_key

# 支持群组 (测试环境)
SUPPORT_GROUP_ID=-1002170190527

# 测试环境特定配置
DEBUG_MODE=true
LOG_LEVEL=info
```

## .env.staging (预发布环境)
```bash
# 预发布环境配置

# Bot Token (预发布环境)
BOT_TOKEN=staging_bot_token_here

# API 配置 (预发布环境)
API_REAL_BASE_URL=https://staging-api.example.com/api
API_MOCK_BASE_URL=https://staging-mock.example.com/api

# Redis 配置 (预发布环境)
REDIS_HOST=staging-redis.example.com
REDIS_PORT=6379

# 缓存配置
PRODUCT_CACHE_TTL=1800
USE_AUTO_CACHE_FETCH=true

# 密钥配置
SECRET_KEY=staging_secret_key
ACCESS_KEY=staging_access_key

# 支持群组 (预发布环境)
SUPPORT_GROUP_ID=-1002570732925

# 预发布环境特定配置
DEBUG_MODE=false
LOG_LEVEL=info
```

## .env.prod (生产环境)
```bash
# 生产环境配置

# Bot Token (生产环境)
BOT_TOKEN=prod_bot_token_here

# API 配置 (生产环境)
API_REAL_BASE_URL=https://api.example.com/api
API_MOCK_BASE_URL=https://mock.example.com/api

# Redis 配置 (生产环境)
REDIS_HOST=redis.example.com
REDIS_PORT=6379

# 缓存配置
PRODUCT_CACHE_TTL=3600
USE_AUTO_CACHE_FETCH=true

# 密钥配置
SECRET_KEY=prod_secret_key
ACCESS_KEY=prod_access_key

# 支持群组 (生产环境)
SUPPORT_GROUP_ID=-1002576008975

# 生产环境特定配置
DEBUG_MODE=false
LOG_LEVEL=warn
```

## 使用说明

1. **复制模板**：根据你的项目需求复制对应的模板文件
2. **重命名**：将模板重命名为对应的环境文件名（如 `.env.dev`）
3. **修改配置**：根据实际环境修改配置值
4. **安全注意**：
   - 不要将包含真实密钥的 `.env` 文件提交到版本控制
   - 在 `.gitignore` 中添加 `*.env*` 来忽略所有环境文件
   - 使用环境变量或密钥管理服务来管理敏感信息

## 在项目中使用

```typescript
import { loadEnv } from "./utils/env_loader.ts";

// 根据 NODE_ENV 或其他环境变量决定加载哪个环境
const environment = Deno.env.get("NODE_ENV") || "dev";
await loadEnv({ environment: environment as any });

// 或者直接指定环境
await loadEnv({ environment: 'prod' });
``` 