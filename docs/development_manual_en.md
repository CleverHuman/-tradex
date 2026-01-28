# TradeBotX Development Manual

## Table of Contents

1. [Project Introduction](#project-introduction)  
2. [Project Structure](#project-structure)  
3. [Core Function Modules](#core-function-modules)  
4. [Development and Debugging](#development-and-debugging)  
5. [API Design and Integration](#api-design-and-integration)  
6. [Redis Data Standards](#redis-data-standards)  
7. [Common Issues and Troubleshooting](#common-issues-and-troubleshooting)  
8. [Deployment and Operations](#deployment-and-operations)  
9. [Development Standards and Best Practices](#development-standards-and-best-practices)  
10. [Appendix](#appendix)  

---

## Project Introduction

TradeBotX is an e-commerce platform based on Telegram Bot, supporting product browsing, ordering, payment, customer service, and other functions. It integrates QR code payment, coupon system, membership system, Redis caching, and is suitable for small e-commerce scenarios.

**Core Features:**
- Support for cryptocurrency payments (BTC, USDT, XMR)
- Complete shopping cart and order management
- Coupon and membership system
- Customer service support system
- Redis caching optimization

---

## Project Structure

```
tradex/
├── src/
│   ├── lib/                # Common API utilities
│   │   └── api.ts          # API call encapsulation
│   ├── middleware/         # Middleware (API auth, authorization, etc.)
│   │   ├── apiauth.ts      # API authentication middleware
│   │   └── auth.ts         # User authentication middleware
│   ├── pages/              # Page-related (e.g., order confirmation page)
│   │   └── order/
│   │       └── confirm/
│   │           └── index.tsx
│   ├── routes/             # Routes and business logic
│   │   ├── cart/           # Shopping cart related
│   │   │   ├── commands/   # Cart commands
│   │   │   ├── context/    # Redis context
│   │   │   └── utils/      # Cart utilities
│   │   ├── shop/           # Shop, products, orders related
│   │   │   ├── api/        # Order API
│   │   │   ├── commands/   # Shop commands
│   │   │   ├── utils/      # Shop utilities
│   │   │   │   └── payment/ # Payment processing
│   │   │   └── types/      # Type definitions
│   │   ├── support/        # Customer service and support
│   │   │   ├── commands/   # Customer service commands
│   │   │   ├── context/    # Customer service context
│   │   │   └── callback/   # Callback handling
│   │   ├── start.ts        # Startup routes
│   │   └── utils/          # Utility functions
│   └── utils/              # Common utilities
├── tests/                  # Tests and mock server
├── docker-compose.yml      # Docker orchestration
├── Dockerfile              # Docker image build
├── README.md               # Project description
└── docs/                   # Documentation
```

---

## Core Function Modules

### 1. Products and Shopping Cart

- **Product Browsing**: Support product listing, detail display (images, descriptions)
- **Shopping Cart Management**: Add, delete, modify, query, quantity adjustment, product removal
- **Order Preview**: Display detailed order information before confirmation (products, quantities, unit prices, discounts, shipping, total price, etc.)

### 2. Orders and Payment

- **Order Process**: Create, confirm, pay, track
- **Payment Methods**: Support QR code payment (BTC, USDT, XMR)
- **Payment Status**: Real-time payment status tracking

### 3. Coupons and Membership

- **Coupon System**: Validation, application, Redis caching
- **Membership System**: Levels, exclusive discounts, points management

### 4. Customer Service and Support

- **Customer Service System**: Message handling, ticket management, points operations
- **Support Mode**: Group chat and private chat support
- **Quick Replies**: Configurable quick reply templates

### 5. Caching and Performance

- **Redis Caching**: Product, order, coupon, and other data caching
- **Data Consistency**: Unified data structure, avoid type conflicts

---

## Development and Debugging

### 1. Environment Setup

```bash
# Install dependencies
npm install -g deno

# Start dependency services
docker-compose up -d

# Start main service
deno run -A src/mod.ts
```

### 2. Debugging Tools

- **VSCode**: Recommended, supports breakpoint debugging
- **Log Management**: Can add console.log during development, clean before commit
- **Redis Debugging**: Use redis-cli to view cached data

### 3. Testing

```bash
# Run tests
deno test

# Start mock server
cd tests/mockserver
./start.sh
```

---

## API Design and Integration

### 1. Authentication Standards

- All API calls require authentication header: `Authorization: Bearer <token>`
- Support both user token and system token authentication methods

### 2. Image Processing

- **Format Requirements**: PNG/JPG format, Telegram supported
- **Error Handling**: When encountering IMAGE_PROCESS_FAILED, can send image link
- **QR Code Generation**: Support QR code generation for multiple payment methods

### 3. Payment API

Payment interfaces are not visible here, access backend payment-related interfaces to query payment status, etc.

---

## Redis Data Standards

### 1. Data Type Standards

- **Product Cache**: `set/get` store JSON strings
- **Order Cache**: `set/get` store JSON strings  
- **Coupon Cache**: `set/get` store strings
- **User Data**: `set/get` store JSON strings

### 2. Avoid Type Conflicts

```bash
# Check key type
redis-cli TYPE <key>

# Use set/get uniformly, don't mix with hset/hgetall
```

### 3. Caching Strategy

- **Product Data**: Cache time 30 minutes
- **Order Data**: Cache time 2 hours
- **User Data**: Cache time 1 hour
- **Coupons**: Cache time 10 minutes

---

## Common Issues and Troubleshooting

### 1. QR Code/Image Sending Failure

**Symptoms**: `IMAGE_PROCESS_FAILED` error

**Troubleshooting Steps**:
1. Check if API returned image format is PNG/JPG
2. Verify URL concatenation and authentication headers
3. Test if image link is accessible
4. Use backup QR code generation solution

**Solution**:
```typescript
// Backup solution: Send image link
await ctx.reply(`📱 Please scan QR code to pay:\n${qrCodeUrl}`);
```

### 2. Redis WRONGTYPE Error

**Symptoms**: `WRONGTYPE Operation against a key holding the wrong kind of value`

**Cause**: Mix set/get and hset/hgetall for the same key

**Solution**:
```typescript
// Use set/get uniformly
await redis.set(key, JSON.stringify(data));
const data = JSON.parse(await redis.get(key) || '{}');
```

### 3. Coupon Validation Undefined

**Symptoms**: undefined when processing response

**Cause**: fetch API response can only be read once

**Solution**:
```typescript
const response = await fetch(url);
const text = await response.text();
const data = JSON.parse(text);
// Don't call response.json() repeatedly
```

### 4. Product Details Cannot Display

**Symptoms**: Product details display incomplete

**Troubleshooting Steps**:
1. Check consistency between allProducts and productDetailsMap structure
2. Verify cached data format
3. Confirm API returned fields

---

## Deployment and Operations

### 1. Docker Deployment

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

### 2. Environment Variable Configuration

```bash
# .env
REDIS_URL=redis://localhost:6379
TELEGRAM_BOT_TOKEN=your_bot_token
API_BASE_URL=https://api.example.com
```

### 3. Log Management

- **Development Environment**: console.log output
- **Production Environment**: Integrate log collection system
- **Critical Paths**: Order, payment, customer service operations

### 4. Monitoring and Alerting

- **Redis Connection**: Monitor connection status
- **API Response**: Monitor response time and error rate
- **Payment Status**: Monitor payment success rate

---

## Development Standards and Best Practices

### 1. Code Standards

- **Naming Convention**: Use camelCase, function names start with verbs
- **Comment Standards**: Add comments for important logic
- **Error Handling**: Unified error handling format
- **Type Definitions**: Use TypeScript types

### 2. Commit Standards

```bash
# Pre-commit checks
- Clean debug logs
- Run tests
- Check code format
```

### 3. Performance Optimization

- **Caching Strategy**: Reasonable use of Redis caching
- **API Calls**: Avoid duplicate requests
- **Image Processing**: Compress image size

### 4. Security Considerations

- **Data Validation**: Strict validation of input data
- **Access Control**: API access permission control
- **Sensitive Information**: Avoid logging sensitive information

---

## Appendix

### 1. Common Commands

```bash
# Count code lines
cloc .

# Check Redis key type
redis-cli TYPE <key>

# View Redis data
redis-cli GET <key>

# Clear Redis cache
redis-cli FLUSHDB
```

### 2. Development Tools

- **Editor**: VSCode + Deno plugin
- **API Testing**: Postman or curl
- **Redis Client**: redis-cli or RedisInsight

### 3. Reference Documentation

- [Telegram Bot API](https://core.telegram.org/bots/api)
- [Deno Official Documentation](https://deno.land/manual)
- [Redis Official Documentation](https://redis.io/documentation)
- [Docker Official Documentation](https://docs.docker.com/)

### 4. Project Statistics

- **Code Lines**: Approximately 4500 lines
- **Development Cycle**: 1.5-2 months
- **Function Modules**: E-commerce, payment, customer service, caching, etc.
- **Technology Stack**: Deno, Telegram Bot API, Redis, Docker

---

**Maintainer**: Development Team

**Contact**: For any issues, please contact the technical support team 