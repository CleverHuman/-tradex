# TradeBotX 开发手册

## 目录

1. [项目简介](#项目简介)  
2. [项目结构说明](#项目结构说明)  
3. [主要功能模块](#主要功能模块)  
4. [开发与调试](#开发与调试)  
5. [API 设计与集成](#api-设计与集成)  
6. [Redis 数据规范](#redis-数据规范)  
7. [常见问题与排查](#常见问题与排查)  
8. [部署与运维](#部署与运维)  
9. [开发规范与建议](#开发规范与建议)  
10. [附录](#附录)  

---

## 项目简介

TradeBotX 是基于 Telegram Bot 的电商平台，支持商品浏览、下单、支付、客服等功能，集成二维码支付、优惠券、会员体系、Redis 缓存等，适合小型电商场景。

**核心特性：**
- 支持加密货币支付（BTC、USDT、XMR）
- 完整的购物车和订单管理
- 优惠券和会员体系
- 客服支持系统
- Redis 缓存优化

---

## 项目结构说明

```
tradex/
├── src/
│   ├── lib/                # 通用API工具
│   │   └── api.ts          # API调用封装
│   ├── middleware/         # 中间件（API认证、鉴权等）
│   │   ├── apiauth.ts      # API认证中间件
│   │   └── auth.ts         # 用户认证中间件
│   ├── pages/              # 页面相关（如订单确认页）
│   │   └── order/
│   │       └── confirm/
│   │           └── index.tsx
│   ├── routes/             # 路由与业务逻辑
│   │   ├── cart/           # 购物车相关
│   │   │   ├── commands/   # 购物车命令
│   │   │   ├── context/    # Redis上下文
│   │   │   └── utils/      # 购物车工具
│   │   ├── shop/           # 商店、商品、订单相关
│   │   │   ├── api/        # 订单API
│   │   │   ├── commands/   # 商店命令
│   │   │   ├── utils/      # 商店工具
│   │   │   │   └── payment/ # 支付处理
│   │   │   └── types/      # 类型定义
│   │   ├── support/        # 客服与支持
│   │   │   ├── commands/   # 客服命令
│   │   │   ├── context/    # 客服上下文
│   │   │   └── callback/   # 回调处理
│   │   ├── start.ts        # 启动路由
│   │   └── utils/          # 工具函数
│   └── utils/              # 通用工具
├── tests/                  # 测试与mock server
├── docker-compose.yml      # Docker编排
├── Dockerfile              # Docker镜像构建
├── README.md               # 项目说明
└── docs/                   # 说明文档
```

---

## 主要功能模块

### 1. 商品与购物车

- **商品浏览**：支持商品列表、详情展示（图片、描述）
- **购物车管理**：增删改查、数量调整、商品移除
- **订单预览**：确认前展示详细订单信息（商品、数量、单价、折扣、运费、总价等）

### 2. 订单与支付

- **订单流程**：创建、确认、支付、跟踪
- **支付方式**：支持二维码支付（BTC、USDT、XMR）
- **支付状态**：实时跟踪支付状态

### 3. 优惠券与会员

- **优惠券系统**：校验、应用、Redis缓存
- **会员体系**：等级、专属折扣、积分管理

### 4. 客服与支持

- **客服系统**：消息处理、工单管理、积分操作
- **支持模式**：群聊与私聊支持
- **快速回复**：可配置的快速回复模板

### 5. 缓存与性能

- **Redis缓存**：商品、订单、优惠券等数据缓存
- **数据一致性**：统一数据结构，避免类型冲突

---

## 开发与调试

### 1. 环境准备

```bash
# 安装依赖
npm install -g deno

# 启动依赖服务
docker-compose up -d

# 启动主服务
deno run -A src/mod.ts
```

### 2. 调试工具

- **VSCode**：推荐使用，支持断点调试
- **日志管理**：开发阶段可加console.log，提交前清理
- **Redis调试**：使用redis-cli查看缓存数据

### 3. 测试

```bash
# 运行测试
deno test

# 启动mock server
cd tests/mockserver
./start.sh
```

---

## API 设计与集成

### 1. 认证规范

- 所有API调用需带认证头：`Authorization: Bearer <token>`
- 支持用户token和系统token两种认证方式

### 2. 图片处理

- **格式要求**：PNG/JPG格式，Telegram支持
- **错误处理**：遇到IMAGE_PROCESS_FAILED时，可发送图片链接
- **二维码生成**：支持多种支付方式的二维码生成

### 3. 支付API

支付这里看不见，访问后端backend的payment相关的接口，可查询支付状态等；


---

## Redis 数据规范

### 1. 数据类型规范

- **商品缓存**：`set/get` 存储JSON字符串
- **订单缓存**：`set/get` 存储JSON字符串  
- **优惠券缓存**：`set/get` 存储字符串
- **用户数据**：`set/get` 存储JSON字符串

### 2. 避免类型冲突

```bash
# 检查key类型
redis-cli TYPE <key>

# 统一使用set/get，不要混用hset/hgetall
```

### 3. 缓存策略

- **商品数据**：缓存时间30分钟
- **订单数据**：缓存时间2小时
- **用户数据**：缓存时间1小时
- **优惠券**：缓存时间10分钟

---

## 常见问题与排查

### 1. 二维码/图片发送失败

**症状**：`IMAGE_PROCESS_FAILED` 错误

**排查步骤**：
1. 检查API返回图片格式是否为PNG/JPG
2. 验证URL拼接和认证头
3. 测试图片链接是否可访问
4. 使用备用二维码生成方案

**解决方案**：
```typescript
// 备用方案：发送图片链接
await ctx.reply(`📱 请扫描二维码支付：\n${qrCodeUrl}`);
```

### 2. Redis WRONGTYPE 错误

**症状**：`WRONGTYPE Operation against a key holding the wrong kind of value`

**原因**：对同一key混用set/get和hset/hgetall

**解决方案**：
```typescript
// 统一使用set/get
await redis.set(key, JSON.stringify(data));
const data = JSON.parse(await redis.get(key) || '{}');
```

### 3. 优惠券校验undefined

**症状**：response处理时出现undefined

**原因**：fetch API的response只能读取一次

**解决方案**：
```typescript
const response = await fetch(url);
const text = await response.text();
const data = JSON.parse(text);
// 不要重复调用response.json()
```

### 4. 产品详情无法展示

**症状**：产品详情显示不完整

**排查步骤**：
1. 检查allProducts和productDetailsMap结构一致性
2. 验证缓存数据格式
3. 确认API返回字段

---

## 部署与运维

### 1. Docker部署

```yaml
# docker-compose.yml
version: '3.8'
services:
  redis:
    image: redis:alpine
    ports:
      - "6379:6379"
  
  tradebotx:
    build: .
    environment:
      - REDIS_URL=redis://redis:6379
    depends_on:
      - redis
```

### 2. 环境变量配置

```bash
# .env
REDIS_URL=redis://localhost:6379
TELEGRAM_BOT_TOKEN=your_bot_token
API_BASE_URL=https://api.example.com
```

### 3. 日志管理

- **开发环境**：console.log输出
- **生产环境**：接入日志收集系统
- **关键路径**：订单、支付、客服操作

### 4. 监控告警

- **Redis连接**：监控连接状态
- **API响应**：监控响应时间和错误率
- **支付状态**：监控支付成功率

---

## 开发规范与建议

### 1. 代码规范

- **命名规范**：使用camelCase，函数名动词开头
- **注释规范**：重要逻辑加注释
- **错误处理**：统一错误处理格式
- **类型定义**：使用TypeScript类型

### 2. 提交规范

```bash
# 提交前检查
- 清理调试日志
- 运行测试
- 检查代码格式
```

### 3. 性能优化

- **缓存策略**：合理使用Redis缓存
- **API调用**：避免重复请求
- **图片处理**：压缩图片大小

### 4. 安全考虑

- **数据验证**：输入数据严格验证
- **权限控制**：API访问权限控制
- **敏感信息**：避免日志中记录敏感信息

---

## 附录

### 1. 常用命令

```bash
# 统计代码行数
cloc .

# 检查Redis key类型
redis-cli TYPE <key>

# 查看Redis数据
redis-cli GET <key>

# 清理Redis缓存
redis-cli FLUSHDB
```

### 2. 开发工具

- **编辑器**：VSCode + Deno插件
- **API测试**：Postman或curl
- **Redis客户端**：redis-cli或RedisInsight

### 3. 参考文档

- [Telegram Bot API](https://core.telegram.org/bots/api)
- [Deno官方文档](https://deno.land/manual)
- [Redis官方文档](https://redis.io/documentation)
- [Docker官方文档](https://docs.docker.com/)

### 4. 项目统计

- **代码行数**：约4500行
- **开发周期**：1.5-2个月
- **功能模块**：电商、支付、客服、缓存等
- **技术栈**：Deno、Telegram Bot API、Redis、Docker

---


**维护者**：开发团队

**联系方式**：如有问题请联系技术支持团队 