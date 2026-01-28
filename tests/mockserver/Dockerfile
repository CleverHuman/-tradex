# 使用官方 Deno 镜像
FROM denoland/deno:alpine-1.39.1

# 设置工作目录
WORKDIR /app

# 拷贝本地代码到容器中
COPY mock_server.ts .

# 声明容器对外暴露的端口（和 mock_server.ts 中的 PORT 一致）
EXPOSE 3000

# 设置容器启动命令
CMD ["run", "--allow-net", "--no-prompt", "mock_server.ts"]

