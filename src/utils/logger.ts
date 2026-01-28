// src/utils/logger.ts

export enum LogLevel {
  ERROR = 0,
  WARN = 1,
  INFO = 2,
  DEBUG = 3,
  TRACE = 4
}

export interface LoggerConfig {
  level: LogLevel;
  enableTimestamp?: boolean;
  enableColors?: boolean;
  enableFileOutput?: boolean;
  logFilePath?: string;
}

class Logger {
  private config: LoggerConfig;
  private static instance: Logger;

  private constructor(config: LoggerConfig) {
    this.config = {
      enableTimestamp: true,
      enableColors: true,
      enableFileOutput: false,
      logFilePath: "./logs/app.log",
      ...config
    };
  }

  static getInstance(config?: LoggerConfig): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger(config || { level: LogLevel.INFO });
    }
    return Logger.instance;
  }

  private shouldLog(level: LogLevel): boolean {
    return level <= this.config.level;
  }

  private formatMessage(level: string, message: string, data?: any): string {
    const timestamp = this.config.enableTimestamp ? `[${new Date().toISOString()}]` : '';
    const levelStr = this.config.enableColors ? this.getColoredLevel(level) : `[${level}]`;
    const baseMessage = `${timestamp} ${levelStr} ${message}`;
    
    if (data !== undefined) {
      if (typeof data === 'object') {
        return `${baseMessage}\n${JSON.stringify(data, null, 2)}`;
      }
      return `${baseMessage} ${data}`;
    }
    
    return baseMessage;
  }

  private getColoredLevel(level: string): string {
    const colors = {
      ERROR: '\x1b[31m', // Red
      WARN: '\x1b[33m',  // Yellow
      INFO: '\x1b[36m',  // Cyan
      DEBUG: '\x1b[35m', // Magenta
      TRACE: '\x1b[90m'  // Gray
    };
    const reset = '\x1b[0m';
    return `${colors[level as keyof typeof colors] || ''}[${level}]${reset}`;
  }

  private async writeToFile(message: string): Promise<void> {
    if (!this.config.enableFileOutput) return;
    
    try {
      // 这里可以添加文件写入逻辑
      // 由于Deno的限制，这里只是示例
      console.log(`[FILE] ${message}`);
    } catch (error) {
      console.error('Failed to write to log file:', error);
    }
  }

  error(message: string, data?: any): void {
    if (!this.shouldLog(LogLevel.ERROR)) return;
    const formattedMessage = this.formatMessage('ERROR', message, data);
    console.error(formattedMessage);
    this.writeToFile(formattedMessage);
  }

  warn(message: string, data?: any): void {
    if (!this.shouldLog(LogLevel.WARN)) return;
    const formattedMessage = this.formatMessage('WARN', message, data);
    console.warn(formattedMessage);
    this.writeToFile(formattedMessage);
  }

  info(message: string, data?: any): void {
    if (!this.shouldLog(LogLevel.INFO)) return;
    const formattedMessage = this.formatMessage('INFO', message, data);
    console.log(formattedMessage);
    this.writeToFile(formattedMessage);
  }

  debug(message: string, data?: any): void {
    if (!this.shouldLog(LogLevel.DEBUG)) return;
    const formattedMessage = this.formatMessage('DEBUG', message, data);
    console.log(formattedMessage);
    this.writeToFile(formattedMessage);
  }

  trace(message: string, data?: any): void {
    if (!this.shouldLog(LogLevel.TRACE)) return;
    const formattedMessage = this.formatMessage('TRACE', message, data);
    console.log(formattedMessage);
    this.writeToFile(formattedMessage);
  }

  // 便捷方法，用于特定场景
  cart(message: string, data?: any): void {
    this.debug(`[CART] ${message}`, data);
  }

  api(message: string, data?: any): void {
    this.debug(`[API] ${message}`, data);
  }

  auth(message: string, data?: any): void {
    this.debug(`[AUTH] ${message}`, data);
  }

  support(message: string, data?: any): void {
    this.info(`[SUPPORT] ${message}`, data);
  }

  order(message: string, data?: any): void {
    this.info(`[ORDER] ${message}`, data);
  }

  payment(message: string, data?: any): void {
    this.info(`[PAYMENT] ${message}`, data);
  }

  // 设置日志级别
  setLevel(level: LogLevel): void {
    this.config.level = level;
  }

  // 获取当前配置
  getConfig(): LoggerConfig {
    return { ...this.config };
  }
}

// 导出默认logger实例
export const logger = Logger.getInstance();

// 导出便捷方法
export const log = {
  error: (message: string, data?: any) => logger.error(message, data),
  warn: (message: string, data?: any) => logger.warn(message, data),
  info: (message: string, data?: any) => logger.info(message, data),
  debug: (message: string, data?: any) => logger.debug(message, data),
  trace: (message: string, data?: any) => logger.trace(message, data),
  cart: (message: string, data?: any) => logger.cart(message, data),
  api: (message: string, data?: any) => logger.api(message, data),
  auth: (message: string, data?: any) => logger.auth(message, data),
  support: (message: string, data?: any) => logger.support(message, data),
  order: (message: string, data?: any) => logger.order(message, data),
  payment: (message: string, data?: any) => logger.payment(message, data),
  setLevel: (level: LogLevel) => logger.setLevel(level),
  getConfig: () => logger.getConfig()
}; 