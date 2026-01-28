/**
 * Telegram Bot API 模拟器
 * 用于测试时模拟 Telegram Context 和相关API调用
 */

export interface MockTelegramUser {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
  is_bot?: boolean;
}

export interface MockTelegramChat {
  id: number;
  type: "private" | "group" | "supergroup" | "channel";
  title?: string;
  username?: string;
}

export interface MockTelegramMessage {
  message_id: number;
  from?: MockTelegramUser;
  chat: MockTelegramChat;
  date: number;
  text?: string;
  reply_to_message?: MockTelegramMessage;
}

export class MockTelegramContext {
  public from?: MockTelegramUser;
  public chat?: MockTelegramChat;
  public message?: MockTelegramMessage;
  private responses: string[] = [];
  private photos: string[] = [];
  private callbacks: string[] = [];

  constructor(userId: number, chatId: number, messageText?: string) {
    this.from = {
      id: userId,
      username: `user_${userId}`,
      first_name: "Test",
      last_name: "User",
      is_bot: false
    };

    this.chat = {
      id: chatId,
      type: "private"
    };

    if (messageText) {
      this.message = {
        message_id: Date.now(),
        from: this.from,
        chat: this.chat,
        date: Math.floor(Date.now() / 1000),
        text: messageText
      };
    }
  }

  // 模拟回复消息
  async reply(text: string, options?: any): Promise<any> {
    this.responses.push(text);
    console.log(`📤 Mock Reply: ${text}`);
    return {
      message_id: Date.now(),
      text: text,
      chat: this.chat,
      from: { id: 0, is_bot: true, first_name: "Bot" }
    };
  }

  // 模拟发送图片
  async replyWithPhoto(photo: string, options?: any): Promise<any> {
    this.photos.push(photo);
    console.log(`📷 Mock Photo: ${photo}`);
    return {
      message_id: Date.now(),
      photo: [{ file_id: photo }],
      chat: this.chat,
      from: { id: 0, is_bot: true, first_name: "Bot" }
    };
  }

  // 模拟回调查询应答
  async answerCallbackQuery(options?: any): Promise<any> {
    if (options?.text) {
      this.callbacks.push(options.text);
      console.log(`🔔 Mock Callback: ${options.text}`);
    }
    return { ok: true };
  }

  // 模拟编辑消息
  async editMessageText(text: string, options?: any): Promise<any> {
    this.responses.push(`[EDITED] ${text}`);
    console.log(`✏️ Mock Edit: ${text}`);
    return {
      message_id: options?.message_id || Date.now(),
      text: text,
      chat: this.chat,
      from: { id: 0, is_bot: true, first_name: "Bot" }
    };
  }

  // 获取所有响应记录
  getResponses(): string[] {
    return [...this.responses];
  }

  // 获取最后一条响应
  getLastResponse(): string | undefined {
    return this.responses[this.responses.length - 1];
  }

  // 获取所有图片记录
  getPhotos(): string[] {
    return [...this.photos];
  }

  // 获取所有回调记录
  getCallbacks(): string[] {
    return [...this.callbacks];
  }

  // 清空记录
  clearHistory(): void {
    this.responses = [];
    this.photos = [];
    this.callbacks = [];
  }

  // 检查是否包含特定响应
  hasResponse(text: string): boolean {
    return this.responses.some(response => response.includes(text));
  }

  // 检查响应数量
  getResponseCount(): number {
    return this.responses.length;
  }

  // 模拟用户发送新消息
  simulateMessage(text: string): void {
    this.message = {
      message_id: Date.now(),
      from: this.from,
      chat: this.chat!,
      date: Math.floor(Date.now() / 1000),
      text: text
    };
  }

  // 创建匿名用户上下文
  static createAnonymousContext(realUserId: number, anonymousId: string): MockTelegramContext {
    const ctx = new MockTelegramContext(realUserId, realUserId);
    // 在实际使用中，getCurrentUserId() 会返回 anonymousId
    return ctx;
  }

  // 批量创建测试上下文
  static createTestContexts(userIds: number[]): MockTelegramContext[] {
    return userIds.map(id => new MockTelegramContext(id, id));
  }
}

/**
 * Telegram API 模拟工厂
 */
export class MockTelegramFactory {
  static createPrivateChat(userId: number, messageText?: string): MockTelegramContext {
    return new MockTelegramContext(userId, userId, messageText);
  }

  static createGroupChat(userId: number, groupId: number, messageText?: string): MockTelegramContext {
    const ctx = new MockTelegramContext(userId, groupId, messageText);
    if (ctx.chat) {
      ctx.chat.type = "supergroup";
      ctx.chat.title = "Test Group";
    }
    return ctx;
  }

  static createBatch(userIds: number[], messageText?: string): MockTelegramContext[] {
    return userIds.map(id => MockTelegramFactory.createPrivateChat(id, messageText));
  }
}
