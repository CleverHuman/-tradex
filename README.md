# Telegram E-commerce Bot

一个基于 Telegram Bot API 的电商机器人，支持商品浏览、购物车管理、订单处理、多种支付方式（BTC、USDT、XMR）、优惠券和会员系统，以及客户支持功能。

## 功能特性

- 🛍️ **商品浏览**: 支持商品分类展示和详情查看
- 🛒 **购物车管理**: 添加、删除商品，查看购物车
- 💳 **多种支付方式**: 支持 BTC、USDT、XMR 支付
- 🎫 **优惠券系统**: 支持优惠券验证和使用
- 👥 **会员系统**: 会员等级和积分管理
- 🎯 **客户支持**: 私聊转群组支持，主题管理
- 📦 **订单管理**: 订单历史查看和状态跟踪

## 环境要求

- **Deno**: 1.40.0 或更高版本
- **Redis**: 6.0 或更高版本
- **Node.js**: 18.0 或更高版本（用于某些依赖）

## 快速开始

### 1. 克隆项目

```bash
git clone <repository-url>
cd tradex
```

### 2. 安装 Deno

如果还没有安装 Deno，请按照官方文档安装：

```bash
# macOS/Linux
curl -fsSL https://deno.land/x/install/install.sh | sh
curl -fsSL https://deno.land/install.sh | sh


# Windows
iwr https://deno.land/x/install/install.ps1 -useb | iex
```

### 3. 配置环境变量

创建 `.env` 文件并配置以下变量：

```env
# Bot 配置
BOT_TOKEN=your_telegram_bot_token
SUPPORT_GROUP_ID=-1002538655135

# API 配置
API_REAL_BASE_URL=http://localhost:8080/api
ACCESS_KEY=your_access_key
SECRET_KEY=your_secret_key

# Redis 配置
REDIS_HOST=localhost
REDIS_PORT=16379

# 缓存配置
USE_AUTO_CACHE_FETCH=true
```

### 4. 启动 Redis

使用 Docker 启动 Redis：

```bash
# 启动 Redis 容器
docker run -d \
  --name redis-tradex \
  -p 16379:6379 \
  -v $(pwd)/redis-data:/data \
  redis:7-alpine

# 或者使用 docker-compose
docker-compose up -d redis
```

### 5. 启动后端服务

确保后端 API 服务在 `http://localhost:8080` 运行。

### 6. 运行机器人

```bash
# 使用 Deno 运行
deno run --allow-all src/mod.ts


```

## 项目结构

```
tradex/
├── src/
│   ├── mod.ts                 # 主入口文件
│   ├── lib/
│   │   └── api.ts            # API 工具函数
│   ├── middleware/
│   │   ├── apiauth.ts        # API 认证中间件
│   │   └── auth.ts           # 认证中间件
│   ├── routes/
│   │   ├── start.ts          # 启动命令处理
│   │   ├── cart/             # 购物车相关功能
│   │   ├── shop/             # 商城相关功能
│   │   └── support/          # 客户支持功能
│   └── utils/
│       ├── order.ts          # 订单工具函数
│       └── token_manager.ts  # Token 管理
├── docs/                     # 文档
├── tests/                    # 测试文件
├── docker-compose.yml        # Docker 配置
└── README.md                # 项目说明
```

## 主要功能模块

### 商城功能 (`src/routes/shop/`)
- 商品浏览和选择
- 购物车管理
- 订单确认和支付
- 地址管理
- 优惠券使用

### 客户支持 (`src/routes/support/`)
- 私聊消息转发到群组
- 主题管理
- 快捷回复
- 订单问题处理

### 购物车功能 (`src/routes/cart/`)
- 添加/删除商品
- 购物车查看
- 订单确认

## 开发指南

### 添加新功能

1. 在相应的模块目录下创建新文件
2. 在 `src/mod.ts` 中注册新路由
3. 更新相关文档

### 调试

```bash
# 启用详细日志
DEBUG=true deno run --allow-all src/mod.ts

# 查看 Redis 数据
redis-cli -p 16379
```

### 测试

```bash
# 运行测试
deno test --allow-all
```

## 部署

### Docker 部署

```bash
# 构建镜像
docker build -t tradex-bot .

# 运行容器
docker run -d \
  --name tradex-bot \
  --env-file .env \
  tradex-bot
```

### 使用 docker-compose

```bash
# 启动所有服务
docker-compose up -d

# 查看日志
docker-compose logs -f
```

## 常见问题

### 1. Bot Token 错误
确保在 `.env` 文件中设置了正确的 `BOT_TOKEN`。

### 2. Redis 连接失败
检查 Redis 服务是否正常运行，端口是否正确。

### 3. API 服务不可用
确保后端 API 服务在 `http://localhost:8080` 正常运行。

### 4. 群组权限问题
确保 Bot 在支持群组中具有管理员权限。

## 贡献

欢迎提交 Issue 和 Pull Request！

## 许可证

MIT License

## 联系方式



