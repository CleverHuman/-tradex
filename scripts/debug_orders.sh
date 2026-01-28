#!/bin/bash

echo "🔍 Debugging order data in Redis..."

# Check if Redis is running
if ! redis-cli ping > /dev/null 2>&1; then
    echo "❌ Redis is not running. Please start Redis first."
    exit 1
fi

echo "✅ Redis is running"

# Check all order-related keys
echo "📋 Checking order-related keys in Redis:"
redis-cli keys "*orders*" | head -10

# Check orders for specific user (if any)
echo ""
echo "👤 Checking orders for user 12345 (example):"
redis-cli lrange "orders:12345" 0 -1

echo ""
echo "🛒 Checking cart data:"
redis-cli keys "*cart*" | head -5

echo ""
echo "🚚 Checking shipping data:"
redis-cli keys "*shipping*" | head -5

echo ""
echo "💳 Checking coupon data:"
redis-cli keys "*coupon*" | head -5

echo ""
echo "🏠 Checking address data:"
redis-cli keys "*address*" | head -5

echo ""
echo "📊 Redis memory usage:"
redis-cli info memory | grep "used_memory_human"

echo ""
echo "✅ Debug complete. If you see 'no order found' message, it might be because:"
echo "1. No order data in Redis"
echo "2. Bot process needs restart"
echo "3. Deno cache needs clearing" 