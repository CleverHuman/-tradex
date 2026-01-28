#!/usr/bin/env -S deno run --allow-all

// @ts-ignore
declare const Deno: any;

import { SuperGroupPermissionChecker } from "./super_group_permissions_test.ts";

async function detailedPermissionCheck(token: string, groupId: number) {
  console.log("🔍 详细权限检查\n");
  
  const checker = new SuperGroupPermissionChecker(token, groupId);
  
  try {
    // 获取Bot信息
    console.log("📋 Bot信息:");
    const botUserId = await checker['getBotUserId']();
    console.log(`   Bot ID: ${botUserId}`);
    console.log(`   Bot Token: ${token.substring(0, 10)}...${token.substring(token.length - 4)}`);
    console.log("");
    
    // 获取群组信息
    console.log("📋 群组信息:");
    const chatInfo = await checker['bot']['getChat'](groupId);
    console.log(`   群组ID: ${chatInfo.result.id}`);
    console.log(`   群组类型: ${chatInfo.result.type}`);
    console.log(`   群组名称: ${chatInfo.result.title}`);
    console.log(`   用户名: ${chatInfo.result.username || '无'}`);
    console.log(`   描述: ${chatInfo.result.description || '无'}`);
    console.log("");
    
    // 获取Bot在群组中的详细信息
    console.log("📋 Bot权限详细信息:");
    const memberInfo = await checker['bot']['getChatMember'](groupId, botUserId);
    
    if (!memberInfo.ok) {
      console.log(`   ❌ 无法获取成员信息: ${memberInfo.description}`);
      return;
    }
    
    const member = memberInfo.result;
    console.log(`   用户ID: ${member.user.id}`);
    console.log(`   用户名: ${member.user.first_name} ${member.user.last_name || ''}`);
    console.log(`   用户名: @${member.user.username || '无'}`);
    console.log(`   状态: ${member.status}`);
    console.log("");
    
    // 显示所有权限
    console.log("📋 详细权限列表:");
    const permissions = member.permissions || {};
    
    const permissionList = [
      { key: 'can_send_messages', name: '发送消息', desc: '发送文本消息' },
      { key: 'can_send_media_messages', name: '发送媒体', desc: '发送图片、视频、文件等' },
      { key: 'can_send_polls', name: '发送投票', desc: '创建投票' },
      { key: 'can_send_other_messages', name: '发送其他', desc: '发送贴纸、GIF等' },
      { key: 'can_add_web_page_previews', name: '网页预览', desc: '在消息中添加链接预览' },
      { key: 'can_change_info', name: '修改信息', desc: '修改群组信息' },
      { key: 'can_invite_users', name: '邀请用户', desc: '邀请其他用户' },
      { key: 'can_pin_messages', name: '置顶消息', desc: '置顶消息' },
      { key: 'can_manage_topics', name: '管理话题', desc: '管理话题（仅超级群组）' },
      { key: 'can_manage_chat', name: '管理群组', desc: '管理群组设置' },
      { key: 'can_delete_messages', name: '删除消息', desc: '删除消息' },
      { key: 'can_restrict_members', name: '限制成员', desc: '限制、封禁成员' },
      { key: 'can_promote_members', name: '提升成员', desc: '提升成员为管理员' },
      { key: 'can_edit_messages', name: '编辑消息', desc: '编辑消息' },
      { key: 'can_post_messages', name: '发布消息', desc: '在频道发布消息' },
      { key: 'can_edit_info', name: '编辑信息', desc: '编辑群组信息' },
      { key: 'can_invite_users_via_chat_link', name: '链接邀请', desc: '通过链接邀请用户' }
    ];
    
    let enabledCount = 0;
    let totalCount = 0;
    
    for (const perm of permissionList) {
      const isEnabled = permissions[perm.key] || false;
      const status = isEnabled ? "✅" : "❌";
      console.log(`   ${status} ${perm.name}: ${perm.desc}`);
      
      if (isEnabled) enabledCount++;
      totalCount++;
    }
    
    console.log("");
    console.log(`📊 权限统计: ${enabledCount}/${totalCount} 个权限已启用`);
    console.log(`   启用率: ${Math.round((enabledCount / totalCount) * 100)}%`);
    
    // 检查关键权限
    console.log("\n🔍 关键权限检查:");
    const criticalPermissions = [
      'can_send_messages',
      'can_send_media_messages', 
      'can_send_polls',
      'can_send_other_messages',
      'can_add_web_page_previews'
    ];
    
    let criticalEnabled = 0;
    for (const permKey of criticalPermissions) {
      const isEnabled = permissions[permKey] || false;
      const permName = permissionList.find(p => p.key === permKey)?.name || permKey;
      const status = isEnabled ? "✅" : "❌";
      console.log(`   ${status} ${permName}`);
      
      if (isEnabled) criticalEnabled++;
    }
    
    console.log(`\n📊 关键权限: ${criticalEnabled}/${criticalPermissions.length} 个已启用`);
    
    if (criticalEnabled === criticalPermissions.length) {
      console.log("🎉 所有关键权限都已启用！Bot可以正常发送消息。");
    } else {
      console.log("⚠️  部分关键权限未启用，Bot可能无法正常发送消息。");
    }
    
  } catch (error) {
    console.error("❌ 检查失败:", error.message);
  }
}

// 主函数
async function main() {
  const token = Deno.env.get("BOT_TOKEN") || "7757809721:AAFDWo9hJacsKcMY95jxVe-JpMsw_UZLowc";
  const groupId = parseInt(Deno.env.get("SUPPORT_GROUP_ID") || "-1002576008975");
  
  console.log("🚀 开始详细权限检查...\n");
  console.log(`📋 配置信息:`);
  console.log(`   Bot Token: ${token.substring(0, 10)}...${token.substring(token.length - 4)}`);
  console.log(`   群组 ID: ${groupId}`);
  console.log("");
  
  await detailedPermissionCheck(token, groupId);
}

// 如果直接运行此文件
// @ts-ignore
if (import.meta.main) {
  main().catch(console.error);
}

export { detailedPermissionCheck }; 