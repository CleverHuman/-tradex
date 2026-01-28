#!/bin/bash

# Docker startup script - Multi-environment support
# Usage: ./scripts/docker-start.sh [environment]
# Environments: dev, test, staging, prod

# Default environment
DEFAULT_ENV="dev"

# Get environment parameter
ENVIRONMENT=${1:-$DEFAULT_ENV}

# Validate environment parameter
valid_environments=("dev" "test" "staging" "prod")
is_valid=false

for env in "${valid_environments[@]}"; do
    if [ "$ENVIRONMENT" = "$env" ]; then
        is_valid=true
        break
    fi
done

if [ "$is_valid" = false ]; then
    echo "❌ Error: Invalid environment '$ENVIRONMENT'"
    echo "✅ Supported environments: ${valid_environments[*]}"
    echo "📝 Usage: $0 [environment]"
    echo "💡 Example: $0 dev"
    exit 1
fi

# Display startup information
echo "🐳 Starting TradeX Bot (Docker)..."
echo "🌍 Environment: $ENVIRONMENT"

# Set different configurations based on environment
case $ENVIRONMENT in
    "dev")
        echo "🔧 Development environment configuration"
        export NODE_ENV=dev
        COMPOSE_FILE="docker-compose.yml"
        ;;
    "test")
        echo "🧪 Test environment configuration"
        export NODE_ENV=test
        COMPOSE_FILE="docker-compose.test.yml"
        ;;
    "staging")
        echo "🔄 Staging environment configuration"
        export NODE_ENV=staging
        COMPOSE_FILE="docker-compose.staging.yml"
        ;;
    "prod")
        echo "🏭 Production environment configuration"
        export NODE_ENV=prod
        COMPOSE_FILE="docker-compose.prod.yml"
        ;;
esac

# Check if Docker Compose file exists
if [ ! -f "$COMPOSE_FILE" ]; then
    echo "⚠️  Warning: $COMPOSE_FILE not found, using default docker-compose.yml"
    COMPOSE_FILE="docker-compose.yml"
fi

echo "📁 Using configuration file: $COMPOSE_FILE"
echo "⏰ Start time: $(date)"

# Start Docker services
docker-compose -f $COMPOSE_FILE up -d

echo "✅ Docker services started (Environment: $ENVIRONMENT)"
echo "📊 View logs: docker-compose -f $COMPOSE_FILE logs -f" 