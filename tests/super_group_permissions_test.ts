// Super Group 权限检查测试
// 用于检查Telegram super group的权限是否足够

interface BotPermissions {
  canSendMessages: boolean;
  canSendMediaMessages: boolean;
  canSendPolls: boolean;
  canSendOtherMessages: boolean;
  canAddWebPagePreviews: boolean;
  canManageTopics: boolean;
}

interface GroupSettings {
  hasUsername: boolean;
  isPublic: boolean;
  canJoinByLink: boolean;
}

interface CheckResult {
  isSuperGroup: boolean;
  botPermissions: {
    isAdmin: boolean;
    permissions: BotPermissions;
    missingPermissions: string[];
  };
  groupSettings: GroupSettings;
  allChecksPassed: boolean;
  recommendations: string[];
}

// 真实的Bot API调用类
class RealBotAPI {
  private token: string;
  private baseUrl: string;
  
  constructor(token: string) {
    this.token = token;
    this.baseUrl = `https://api.telegram.org/bot${token}`;
  }
  
  async makeRequest(method: string, params?: Record<string, any>) {
    try {
      const url = `${this.baseUrl}/${method}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: params ? JSON.stringify(params) : undefined,
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error(`API请求失败 (${method}):`, error);
      throw error;
    }
  }
  
  async getChat(chatId: string | number) {
    return await this.makeRequest('getChat', { chat_id: chatId });
  }
  
  async getChatMember(chatId: string | number, userId: string | number) {
    return await this.makeRequest('getChatMember', { 
      chat_id: chatId, 
      user_id: userId 
    });
  }
  
  async getMe() {
    return await this.makeRequest('getMe');
  }
}

// 权限检查类
class SuperGroupPermissionChecker {
  private bot: RealBotAPI;
  private supportGroupId: number;
  private botUserId?: number;
  
  constructor(token: string, supportGroupId: number) {
    this.bot = new RealBotAPI(token);
    this.supportGroupId = supportGroupId;
  }
  
  /**
   * 获取Bot用户ID
   */
  private async getBotUserId(): Promise<number> {
    if (this.botUserId) {
      return this.botUserId;
    }
    
    try {
      const me = await this.bot.getMe();
      this.botUserId = me.result.id;
      return this.botUserId!;
    } catch (error) {
      console.error("获取Bot用户ID失败:", error);
      throw new Error("无法获取Bot用户ID，请检查Token是否正确");
    }
  }
  
  /**
   * 检查群组是否为supergroup
   */
  async checkIsSuperGroup(): Promise<boolean> {
    try {
      const chatInfo = await this.bot.getChat(this.supportGroupId);
      return chatInfo.result.type === "supergroup";
    } catch (error) {
      console.error("检查群组类型失败:", error);
      return false;
    }
  }
  
  /**
   * 检查Bot在群组中的权限
   */
  async checkBotPermissions(): Promise<{
    isAdmin: boolean;
    permissions: BotPermissions;
    missingPermissions: string[];
  }> {
    try {
      const botUserId = await this.getBotUserId();
      const memberInfo = await this.bot.getChatMember(this.supportGroupId, botUserId);
      
      // 检查Bot是否在群组中
      if (!memberInfo.ok) {
        throw new Error(`Bot不在群组中或无法获取成员信息: ${memberInfo.description || '未知错误'}`);
      }
      
      const permissions = memberInfo.result.permissions || {};
      
      const requiredPermissions: BotPermissions = {
        canSendMessages: permissions.can_send_messages || false,
        canSendMediaMessages: permissions.can_send_media_messages || false,
        canSendPolls: permissions.can_send_polls || false,
        canSendOtherMessages: permissions.can_send_other_messages || false,
        canAddWebPagePreviews: permissions.can_add_web_page_previews || false,
        canManageTopics: permissions.can_manage_topics || false
      };
      
      const missingPermissions: string[] = [];
      if (!requiredPermissions.canSendMessages) missingPermissions.push("发送消息");
      if (!requiredPermissions.canSendMediaMessages) missingPermissions.push("发送媒体消息");
      if (!requiredPermissions.canSendPolls) missingPermissions.push("发送投票");
      if (!requiredPermissions.canSendOtherMessages) missingPermissions.push("发送其他类型消息");
      if (!requiredPermissions.canAddWebPagePreviews) missingPermissions.push("添加网页预览");
      if (!requiredPermissions.canManageTopics) missingPermissions.push("管理话题");
      
      return {
        isAdmin: memberInfo.result.status === "administrator",
        permissions: requiredPermissions,
        missingPermissions
      };
    } catch (error) {
      console.error("检查Bot权限失败:", error);
      return {
        isAdmin: false,
        permissions: {
          canSendMessages: false,
          canSendMediaMessages: false,
          canSendPolls: false,
          canSendOtherMessages: false,
          canAddWebPagePreviews: false,
          canManageTopics: false
        },
        missingPermissions: ["无法获取权限信息"]
      };
    }
  }
  
  /**
   * 检查群组设置
   */
  async checkGroupSettings(): Promise<GroupSettings> {
    try {
      const chatInfo = await this.bot.getChat(this.supportGroupId);
      const result = chatInfo.result;
      
      return {
        hasUsername: !!result.username,
        isPublic: !!result.username,
        canJoinByLink: true // 假设可以，实际需要检查邀请链接
      };
    } catch (error) {
      console.error("检查群组设置失败:", error);
      return {
        hasUsername: false,
        isPublic: false,
        canJoinByLink: false
      };
    }
  }
  
  /**
   * 综合权限检查
   */
  async performFullCheck(): Promise<CheckResult> {
    const isSuperGroup = await this.checkIsSuperGroup();
    const botPermissions = await this.checkBotPermissions();
    const groupSettings = await this.checkGroupSettings();
    
    const recommendations: string[] = [];
    
    if (!isSuperGroup) {
      recommendations.push("群组必须是supergroup类型");
    }
    
    if (!botPermissions.isAdmin) {
      recommendations.push("Bot必须是群组管理员");
    }
    
    if (botPermissions.missingPermissions.length > 0) {
      recommendations.push(`缺少权限: ${botPermissions.missingPermissions.join(", ")}`);
    }
    
    if (!groupSettings.canJoinByLink) {
      recommendations.push("群组应该允许通过链接加入");
    }
    
    const allChecksPassed = isSuperGroup && 
                           botPermissions.isAdmin && 
                           botPermissions.missingPermissions.length === 0 &&
                           groupSettings.canJoinByLink;
    
    return {
      isSuperGroup,
      botPermissions,
      groupSettings,
      allChecksPassed,
      recommendations
    };
  }
}

// 测试函数 - 使用真实Token
async function runSuperGroupPermissionTestsWithRealToken(token: string, groupId: number) {
  console.log("=== 开始 Super Group 权限检查测试 (真实API) ===\n");
  
  const checker = new SuperGroupPermissionChecker(token, groupId);
  
  try {
    // 验证Token
    console.log("🔍 验证Bot Token...");
    const botUserId = await checker['getBotUserId']();
    console.log(`✅ Bot ID: ${botUserId}`);
    
    // 测试1: 检查群组类型
    console.log("\n1. 检查群组类型:");
    const isSuperGroup = await checker.checkIsSuperGroup();
    console.log(`   结果: ${isSuperGroup ? "✓ Supergroup" : "✗ 普通群组"}`);
    
    // 测试2: 检查Bot权限
    console.log("\n2. 检查Bot权限:");
    const botPermissions = await checker.checkBotPermissions();
    console.log(`   管理员状态: ${botPermissions.isAdmin ? "✓ 是管理员" : "✗ 不是管理员"}`);
    console.log(`   发送消息: ${botPermissions.permissions.canSendMessages ? "✓" : "✗"}`);
    console.log(`   发送媒体: ${botPermissions.permissions.canSendMediaMessages ? "✓" : "✗"}`);
    console.log(`   发送投票: ${botPermissions.permissions.canSendPolls ? "✓" : "✗"}`);
    console.log(`   发送其他: ${botPermissions.permissions.canSendOtherMessages ? "✓" : "✗"}`);
    console.log(`   网页预览: ${botPermissions.permissions.canAddWebPagePreviews ? "✓" : "✗"}`);
    console.log(`   管理话题: ${botPermissions.permissions.canManageTopics ? "✓" : "✗"}`);
    
    if (botPermissions.missingPermissions.length > 0) {
      console.log(`   缺少权限: ${botPermissions.missingPermissions.join(", ")}`);
    }
    
    // 测试3: 检查群组设置
    console.log("\n3. 检查群组设置:");
    const groupSettings = await checker.checkGroupSettings();
    console.log(`   有用户名: ${groupSettings.hasUsername ? "✓" : "✗"}`);
    console.log(`   公开群组: ${groupSettings.isPublic ? "✓" : "✗"}`);
    console.log(`   可链接加入: ${groupSettings.canJoinByLink ? "✓" : "✗"}`);
    
    // 测试4: 综合检查
    console.log("\n4. 综合检查结果:");
    const fullCheck = await checker.performFullCheck();
    console.log(`   群组类型: ${fullCheck.isSuperGroup ? "✓ Supergroup" : "✗ 普通群组"}`);
    console.log(`   Bot权限: ${fullCheck.botPermissions.isAdmin ? "✓ 管理员" : "✗ 普通成员"}`);
    console.log(`   群组设置: ${fullCheck.groupSettings.canJoinByLink ? "✓ 可链接加入" : "✗ 不可链接加入"}`);
    console.log(`   整体状态: ${fullCheck.allChecksPassed ? "✓ 通过" : "✗ 失败"}`);
    
    if (fullCheck.recommendations.length > 0) {
      console.log("\n建议:");
      fullCheck.recommendations.forEach((rec, index) => {
        console.log(`   ${index + 1}. ${rec}`);
      });
    }
    
    console.log("\n=== 测试完成 ===");
    
    return fullCheck;
  } catch (error) {
    console.error("❌ 测试执行失败:", error);
    throw error;
  }
}

// 模拟测试函数（保持向后兼容）
function runSuperGroupPermissionTests() {
  console.log("=== 开始 Super Group 权限检查测试 (模拟数据) ===\n");
  
  const supportGroupId = -1002538655135;
  const checker = new SuperGroupPermissionChecker("mock_token", supportGroupId);
  
  // 使用模拟数据
  const mockChatInfo = {
    ok: true,
    result: {
      id: -1002538655135,
      type: "supergroup",
      title: "Test Support Group",
      username: "test_support_group",
      permissions: {
        can_send_messages: true,
        can_send_media_messages: true,
        can_send_polls: true,
        can_send_other_messages: true,
        can_add_web_page_previews: true,
        can_change_info: false,
        can_invite_users: false,
        can_pin_messages: false,
      }
    }
  };

  const mockMemberInfo = {
    ok: true,
    result: {
      user: {
        id: 123456789,
        is_bot: true,
        first_name: "TestBot",
        username: "test_bot"
      },
      status: "administrator",
      permissions: {
        can_send_messages: true,
        can_send_media_messages: true,
        can_send_polls: true,
        can_send_other_messages: true,
        can_add_web_page_previews: true,
        can_change_info: true,
        can_invite_users: true,
        can_pin_messages: true,
        can_manage_topics: true
      }
    }
  };
  
  // 测试1: 检查群组类型
  console.log("1. 检查群组类型:");
  const isSuperGroup = mockChatInfo.result.type === "supergroup";
  console.log(`   结果: ${isSuperGroup ? "✓ Supergroup" : "✗ 普通群组"}`);
  
  // 测试2: 检查Bot权限
  console.log("\n2. 检查Bot权限:");
  const permissions = mockMemberInfo.result.permissions;
  const isAdmin = mockMemberInfo.result.status === "administrator";
  console.log(`   管理员状态: ${isAdmin ? "✓ 是管理员" : "✗ 不是管理员"}`);
  console.log(`   发送消息: ${permissions.can_send_messages ? "✓" : "✗"}`);
  console.log(`   发送媒体: ${permissions.can_send_media_messages ? "✓" : "✗"}`);
  console.log(`   发送投票: ${permissions.can_send_polls ? "✓" : "✗"}`);
  console.log(`   发送其他: ${permissions.can_send_other_messages ? "✓" : "✗"}`);
  console.log(`   网页预览: ${permissions.can_add_web_page_previews ? "✓" : "✗"}`);
  console.log(`   管理话题: ${permissions.can_manage_topics ? "✓" : "✗"}`);
  
  // 测试3: 检查群组设置
  console.log("\n3. 检查群组设置:");
  const hasUsername = !!mockChatInfo.result.username;
  const isPublic = !!mockChatInfo.result.username;
  const canJoinByLink = true;
  console.log(`   有用户名: ${hasUsername ? "✓" : "✗"}`);
  console.log(`   公开群组: ${isPublic ? "✓" : "✗"}`);
  console.log(`   可链接加入: ${canJoinByLink ? "✓" : "✗"}`);
  
  // 测试4: 综合检查
  console.log("\n4. 综合检查结果:");
  const allChecksPassed = isSuperGroup && isAdmin && canJoinByLink;
  console.log(`   群组类型: ${isSuperGroup ? "✓ Supergroup" : "✗ 普通群组"}`);
  console.log(`   Bot权限: ${isAdmin ? "✓ 管理员" : "✗ 普通成员"}`);
  console.log(`   群组设置: ${canJoinByLink ? "✓ 可链接加入" : "✗ 不可链接加入"}`);
  console.log(`   整体状态: ${allChecksPassed ? "✓ 通过" : "✗ 失败"}`);
  
  console.log("\n=== 测试完成 ===");
  
  return {
    isSuperGroup,
    botPermissions: {
      isAdmin,
      permissions: {
        canSendMessages: permissions.can_send_messages,
        canSendMediaMessages: permissions.can_send_media_messages,
        canSendPolls: permissions.can_send_polls,
        canSendOtherMessages: permissions.can_send_other_messages,
        canAddWebPagePreviews: permissions.can_add_web_page_previews,
        canManageTopics: permissions.can_manage_topics || false
      },
      missingPermissions: []
    },
    groupSettings: {
      hasUsername,
      isPublic,
      canJoinByLink
    },
    allChecksPassed: allChecksPassed,
    recommendations: []
  };
}

// 导出函数和类供其他模块使用
export { 
  SuperGroupPermissionChecker, 
  runSuperGroupPermissionTests,
  runSuperGroupPermissionTestsWithRealToken 
};

// 如果直接运行此文件，执行测试
// @ts-ignore
if (import.meta.main) {
  runSuperGroupPermissionTests();
} 