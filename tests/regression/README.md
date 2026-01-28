# 🧪 TG Bot 匿名购物功能 - 回归测试套件

## 📁 目录结构

```
tests/regression/
├── README.md                           # 测试说明文档
├── run_all_tests.ts                   # 主测试运行器
├── test_config.ts                     # 测试配置文件
├── core/                              # 核心功能测试
│   ├── test_existing_commands.ts      # 现有命令功能测试
│   ├── test_shopping_flow.ts          # 购物流程测试
│   └── test_user_management.ts        # 用户管理测试
├── anonymous/                         # 匿名功能测试
│   ├── test_anonymous_commands.ts     # 匿名命令测试
│   ├── test_mode_switching.ts         # 模式切换测试
│   └── test_session_management.ts     # 会话管理测试
├── integration/                       # 集成测试
│   ├── test_data_isolation.ts         # 数据隔离测试
│   ├── test_redis_operations.ts       # Redis操作测试
│   └── test_user_id_resolution.ts     # 用户ID解析测试
├── utils/                             # 测试工具
│   ├── mock_telegram.ts               # Telegram API模拟
│   ├── mock_redis.ts                  # Redis模拟
│   ├── test_helpers.ts                # 测试辅助函数
│   └── assertions.ts                  # 自定义断言
└── reports/                           # 测试报告
    ├── test_results.md                # 测试结果模板
    └── coverage_report.md             # 覆盖率报告模板
```

## 🚀 快速开始

### 运行完整测试套件
```bash
cd tradex
deno run --allow-all tests/regression/run_all_tests.ts
```

### 运行特定测试分类
```bash
# 只运行核心功能测试
deno run --allow-all tests/regression/core/test_existing_commands.ts

# 只运行匿名功能测试
deno run --allow-all tests/regression/anonymous/test_anonymous_commands.ts

# 只运行数据隔离测试
deno run --allow-all tests/regression/integration/test_data_isolation.ts
```

### 5分钟快速验证
```bash
# 运行关键测试用例（P0级别）
deno run --allow-all tests/regression/run_all_tests.ts --quick
```

## 📊 测试分级

### 🔴 P0级 - 核心功能 (阻塞发布)
- 现有命令功能完整性
- 基础购物流程
- 匿名模式基本操作

### 🟡 P1级 - 重要功能 (需要修复)
- 数据隔离验证
- 用户身份管理
- Redis数据一致性

### 🟢 P2级 - 兼容性 (可延后修复)
- 边界条件测试
- 错误处理验证
- 性能基准测试

## 📝 测试用例编写规范

每个测试文件应包含：
1. **测试描述**: 清晰的测试目标
2. **前置条件**: 测试环境要求
3. **测试步骤**: 详细的执行步骤
4. **预期结果**: 明确的验证标准
5. **清理操作**: 测试后的数据清理

## 🔧 配置说明

在 `test_config.ts` 中可以配置：
- Mock数据设置
- 测试超时时间
- Redis连接配置
- 测试用户ID

## 📈 报告生成

测试完成后会生成：
- 控制台实时报告
- Markdown格式的详细报告
- 失败用例的错误日志

## 🐛 故障排除

常见问题及解决方案：
1. **权限错误**: 确保使用 `--allow-all` 参数
2. **超时问题**: 调整 `test_config.ts` 中的超时设置
3. **Mock数据**: 检查 `utils/` 目录中的Mock配置

## 🤝 贡献指南

添加新测试用例时：
1. 选择合适的分类目录
2. 遵循命名规范: `test_功能描述.ts`
3. 包含完整的测试文档
4. 更新主测试运行器
