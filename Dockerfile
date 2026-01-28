# Dockerfile for telegram_fruit_bot
FROM denoland/deno:alpine-2.2.1
#FROM denoland/deno:alpine-1.39.1

# 添加构建参数用于环境区分
# ARG ENV=dev

# Create app directory
WORKDIR /app

# Copy source code and lock files
COPY .. /app/

# Environment variables (recommended to use --env-file in production)
# ENV BOT_TOKEN_DEV=your_dev_token
# ENV REDIS_HOST_DEV=127.0.0.1
# ENV REDIS_PORT_DEV=6379

RUN deno cache --allow-import --lock=deno.lock src/mod.ts


# Set entrypoint and command
ENTRYPOINT ["deno"]
CMD ["run", "-A", "--cached-only","--lock=deno.lock", "src/mod.ts"]