#!/bin/bash

echo "🔄 Restarting Telegram Bot..."

# Clean Deno cache
echo "🧹 Cleaning Deno cache..."
rm -rf ~/.cache/deno

# Stop existing processes (if any)
echo "🛑 Stopping existing processes..."
pkill -f "deno run" || true
pkill -f "telegram bot" || true

# Wait for processes to stop completely
sleep 2

# Clean temporary files
echo "🧹 Cleaning temporary files..."
rm -rf tmp/* 2>/dev/null || true

# Restart bot
echo "🚀 Starting Telegram Bot..."
deno run --allow-all src/mod.ts &

echo "✅ Bot restarted successfully!"
echo "📝 Check the logs to see if the 'no order found' message is gone." 