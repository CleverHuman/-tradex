#!/bin/bash

# Remove old compose version warning
sed -i.bak '/^version:/d' docker-compose.yml

# Define container names (matching container_name in compose)
CONTAINERS=("my-redis-amd" "fruit-mocker" "fruit-bot-draft")

# Print title
echo "========== Starting Service Restart =========="
echo "Services to restart: ${CONTAINERS[*]}"
echo "----------------------------------"

# Force stop and remove all related containers
for container in "${CONTAINERS[@]}"; do
  echo "🛑 Stopping and removing container: ${container}"
  docker rm -f "$container" 2>/dev/null || echo "ℹ️ Container ${container} doesn't exist or already removed"
done

# Clean up networks
echo "🧹 Cleaning up residual networks..."
docker network rm fruit-net 2>/dev/null || echo "ℹ️ Network fruit-net doesn't exist or already removed"

# Rebuild all services
echo "🚀 Rebuilding all services..."
docker-compose up -d --build --force-recreate

# Print log monitoring instructions
echo -e "\n🔍 Starting real-time log monitoring (Press Ctrl+C to stop monitoring but keep services running)"
echo "----------------------------------"

# Start log monitoring (all services combined display)
docker-compose logs -f &

# Capture Ctrl+C to stop log monitoring but keep services running
trap 'echo -e "\n🛑 Stopping log monitoring (services continue running)"; exit 0' SIGINT

# Keep script running to continuously display logs
wait

# Restore original compose file
mv docker-compose.yml.bak docker-compose.yml 2>/dev/null || true
