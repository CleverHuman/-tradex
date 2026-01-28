# 🧪 回归测试使用指南

## 🚀 快速开始

### 发布前5分钟验证
```bash
cd tradex
deno run --allow-all tests/regression/quick_validation.ts
```

### 完整回归测试
```bash
cd tradex
deno run --allow-all tests/regression/run_all_tests.ts
```

### 只运行核心功能测试
```bash
deno run --allow-all tests/regression/core/test_existing_commands.ts
```

### 只运行匿名功能测试
```bash
deno run --allow-all tests/regression/anonymous/test_anonymous_commands.ts
```

### 只运行数据隔离测试
```bash
deno run --allow-all tests/regression/integration/test_data_isolation.ts
```

## 📋 推荐的测试流程

### 1. 开发阶段
在开发匿名功能时：
```bash
# 持续运行匿名功能测试
deno run --allow-all tests/regression/anonymous/test_anonymous_commands.ts
```

### 2. 功能完成后
```bash
# 先运行快速验证
deno run --allow-all tests/regression/quick_validation.ts

# 如果通过，运行完整测试
deno run --allow-all tests/regression/run_all_tests.ts
```

### 3. 发布前验证
```bash
# 最终5分钟验证
deno run --allow-all tests/regression/quick_validation.ts

# 检查退出码
echo "Exit code: $?"
```

## 🎯 测试结果解读

### 退出码
- `0` - 所有P0测试通过，可以部署
- `1` - 有P0测试失败，阻塞部署

### 通过标准
- **P0级别**: 必须100%通过
- **P1级别**: 建议90%以上通过  
- **P2级别**: 80%以上通过即可

### 关键指标
```
🔴 P0 Pass Rate: 100.0% ✅    <- 必须100%
🟡 P1 Pass Rate: 95.0% ✅     <- 建议90%+
🟢 P2 Pass Rate: 85.0% ✅     <- 可接受80%+
```

## 🛠️ 故障排除

### 权限错误
```bash
# 确保使用 --allow-all 参数
deno run --allow-all tests/regression/quick_validation.ts
```

### 超时问题
```bash
# 检查网络连接
# 调整 test_config.ts 中的超时设置
```

### Mock数据问题
```bash
# 检查 utils/mock_*.ts 文件
# 确保模拟数据配置正确
```

## 📊 自定义测试配置

编辑 `test_config.ts` 文件：

```typescript
export const defaultTestConfig: TestConfig = {
  timeouts: {
    default: 5000,      // 调整默认超时
    // ...
  },
  environment: {
    logLevel: 'debug',  // 调整日志级别
    // ...
  }
}
```

## 📈 持续集成建议

### Git钩子设置
在 `.git/hooks/pre-push` 中添加：
```bash
#!/bin/bash
cd tradex
deno run --allow-all tests/regression/quick_validation.ts
if [ $? -ne 0 ]; then
    echo "❌ Quick validation failed! Push blocked."
    exit 1
fi
```

### CI/CD流水线
```yaml
# 示例 GitHub Actions
- name: Run Regression Tests
  run: |
    cd tradex
    deno run --allow-all tests/regression/run_all_tests.ts
```

## 🔍 调试技巧

### 查看详细日志
```bash
# 设置调试级别
export TEST_LOG_LEVEL=debug
deno run --allow-all tests/regression/quick_validation.ts
```

### 运行特定测试
```bash
# 只运行核心和匿名测试
deno run --allow-all tests/regression/run_all_tests.ts --suites "core,anonymous"

# 只运行P0级别测试
deno run --allow-all tests/regression/run_all_tests.ts --priority P0
```

### 查看生成的报告
```bash
# 报告保存在 reports/ 目录
ls tests/regression/reports/
cat tests/regression/reports/regression_report_*.md
```

## ⚠️ 常见问题

### Q: 测试一直失败怎么办？
A: 检查匿名功能的核心文件是否有TypeScript编译错误：
```bash
deno check src/utils/anonymous_user.ts
deno check src/routes/shop/commands/anonymous_commands.ts
```

### Q: 如何添加新的测试用例？
A: 在相应的测试文件中添加新的 `TestCase` 对象：
```typescript
tests.push({
  id: "TC-NEW",
  name: "New Test Case",
  description: "Test description",
  priority: TestPriority.P1,
  category: TestCategory.CORE,
  execute: async (): Promise<TestResult> => {
    // 测试逻辑
    return TestResult.PASS;
  }
});
```

### Q: 如何模拟真实的Telegram交互？
A: 使用 `MockTelegramContext` 类：
```typescript
const ctx = new MockTelegramContext(userId, chatId);
ctx.simulateMessage("/anonymous");
await someHandler(ctx);
TestAssertions.assertContains(ctx.getLastResponse(), "expected text");
```

## 📚 进阶用法

### 并行执行测试
```bash
# 使用并行模式（实验性）
deno run --allow-all tests/regression/run_all_tests.ts --parallel
```

### 生成覆盖率报告
```bash
# 启用覆盖率报告
export GENERATE_COVERAGE=true
deno run --allow-all tests/regression/run_all_tests.ts
```

### 性能基准测试
```bash
# 记录执行时间进行性能回归检测
time deno run --allow-all tests/regression/quick_validation.ts
```
