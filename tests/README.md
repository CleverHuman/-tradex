# Super Group 权限检查测试

这个测试用例用于检查 Telegram Super Group 的权限配置是否正确。

## 功能说明

### 获取Bot Token

要使用真实Token进行测试，您需要：

1. **创建Bot**: 在Telegram中与 [@BotFather](https://t.me/botfather) 对话
2. **获取Token**: 使用 `/newbot` 命令创建新Bot，或使用 `/mybots` 查看现有Bot
3. **复制Token**: 复制Bot的API Token（格式如：`123456789:ABCdefGHIjklMNOpqrsTUVwxyz`）

### 检查项目

1. **群组类型检查**
   - 确认群组是否为 Supergroup 类型
   - 普通群组无法支持某些高级功能

2. **Bot 权限检查**
   - 检查 Bot 是否为群组管理员
   - 验证以下权限：
     - 发送消息
     - 发送媒体消息
     - 发送投票
     - 发送其他类型消息
     - 添加网页预览
     - 管理话题

3. **群组设置检查**
   - 检查群组是否有用户名
   - 确认是否为公开群组
   - 验证是否允许通过链接加入

## 运行测试

### 方法1: 使用模拟数据（无需Token）

```bash
deno run --allow-all tests/super_group_permissions_test.ts
```

### 方法2: 使用真实Token进行测试

#### 方式A: 环境变量
```bash
export BOT_TOKEN=your_telegram_bot_token
export SUPPORT_GROUP_ID=-1002538655135
deno run --allow-all tests/run_real_permission_test.ts
```

#### 方式B: 命令行参数
```bash
deno run --allow-all tests/run_real_permission_test.ts --token=your_telegram_bot_token --group=-1002538655135
```

#### 方式C: 混合使用
```bash
export BOT_TOKEN=your_telegram_bot_token
deno run --allow-all tests/run_real_permission_test.ts --group=-1002538655135
```

### 方法3: 使用运行脚本（模拟数据）

```bash
deno run --allow-all tests/run_permission_test.ts
```

### 方法4: 在代码中使用

```typescript
import { SuperGroupPermissionChecker } from "./tests/super_group_permissions_test.ts";

const checker = new SuperGroupPermissionChecker(-1002538655135);
const result = checker.performFullCheck();

if (result.allChecksPassed) {
  console.log("权限配置正确");
} else {
  console.log("需要修复以下问题:");
  result.recommendations.forEach(rec => console.log(`- ${rec}`));
}
```

## 测试输出示例

```
=== 开始 Super Group 权限检查测试 ===

1. 检查群组类型:
   结果: ✓ Supergroup

2. 检查Bot权限:
   管理员状态: ✓ 是管理员
   发送消息: ✓
   发送媒体: ✓
   发送投票: ✓
   发送其他: ✓
   网页预览: ✓
   管理话题: ✓

3. 检查群组设置:
   有用户名: ✓
   公开群组: ✓
   可链接加入: ✓

4. 综合检查结果:
   群组类型: ✓ Supergroup
   Bot权限: ✓ 管理员
   群组设置: ✓ 可链接加入
   整体状态: ✓ 通过

=== 测试完成 ===

📊 测试总结:
✅ 群组类型检查: 通过
✅ Bot权限检查: 通过
✅ 群组设置检查: 通过
✅ 整体检查: 通过

🎉 所有检查都通过了！Super Group 权限配置正确。
```

## 常见问题

### 1. Bot 不是管理员
**解决方案**: 将 Bot 设置为群组管理员，并确保具有以下权限：
- 发送消息
- 删除消息
- 邀请用户
- 管理话题

### 2. 群组不是 Supergroup
**解决方案**: 将普通群组升级为 Supergroup：
1. 在群组设置中点击"升级到 Supergroup"
2. 确认升级操作

### 3. 缺少必要权限
**解决方案**: 在群组设置中为 Bot 添加缺失的权限：
- 进入群组设置
- 找到 Bot 用户
- 编辑权限设置
- 启用缺失的权限

### 4. 群组不允许链接加入
**解决方案**: 在群组设置中启用"通过链接加入"功能：
1. 进入群组设置
2. 找到"邀请链接"选项
3. 创建或启用邀请链接

## 自定义配置

### 修改群组ID

在 `super_group_permissions_test.ts` 文件中修改：

```typescript
const supportGroupId = -1002538655135; // 替换为你的群组ID
```

### 添加新的权限检查

在 `SuperGroupPermissionChecker` 类中添加新的检查方法：

```typescript
checkCustomPermission(): boolean {
  // 添加自定义权限检查逻辑
  return true;
}
```

## 注意事项

1. **测试环境**: 当前使用模拟数据进行测试，实际使用时需要连接真实的 Telegram Bot API
2. **权限范围**: 确保 Bot 具有足够的权限来执行所有必要操作
3. **群组设置**: Supergroup 提供更多功能和更好的性能
4. **定期检查**: 建议定期运行此测试以确保权限配置正确

## 故障排除

如果测试失败，请检查：

1. Bot Token 是否正确
2. 群组ID 是否正确
3. Bot 是否已添加到群组
4. 网络连接是否正常
5. API 限制是否已超出 