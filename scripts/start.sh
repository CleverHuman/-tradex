#!/bin/bash

# Startup script - Multi-environment support
# Usage: ./scripts/start.sh [environment]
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
echo "🚀 Starting TradeX Bot..."
echo "🌍 Environment: $ENVIRONMENT"

# Set different configurations based on environment
case $ENVIRONMENT in
    "dev")
        echo "🔧 Development environment configuration"
        export NODE_ENV=dev
        ;;
    "test")
        echo "🧪 Test environment configuration"
        export NODE_ENV=test
        ;;
    "staging")
        echo "🔄 Staging environment configuration"
        export NODE_ENV=staging
        ;;
    "prod")
        echo "🏭 Production environment configuration"
        export NODE_ENV=prod
        ;;
esac

# Start application
echo "📁 Working directory: $(pwd)"
echo "⏰ Start time: $(date)"

# Run application with Deno
deno run -A src/mod.ts

echo "✅ Application started (Environment: $ENVIRONMENT)" 