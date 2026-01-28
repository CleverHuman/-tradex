/**
 * 环境配置管理模块
 * 支持动态环境选择和配置
 */

export type Environment = 'dev' | 'test' | 'staging' | 'prod';

export interface EnvironmentConfig {
  environment: Environment;
  isProduction: boolean;
  isDevelopment: boolean;
  isTest: boolean;
  isStaging: boolean;
  debugMode: boolean;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}

class EnvironmentManager {
  private static instance: EnvironmentManager;
  private currentConfig: EnvironmentConfig | null = null;

  private constructor() {}

  static getInstance(): EnvironmentManager {
    if (!EnvironmentManager.instance) {
      EnvironmentManager.instance = new EnvironmentManager();
    }
    return EnvironmentManager.instance;
  }

  /**
   * 获取当前环境
   */
  getCurrentEnvironment(): Environment {
    // 优先级：命令行参数 > 环境变量 > 默认值
    const envFromArgs = this.getEnvironmentFromArgs();
    const envFromEnv = Deno.env.get("NODE_ENV") || Deno.env.get("ENVIRONMENT");
    const environment = (envFromArgs || envFromEnv || "dev") as Environment;
    
    return environment;
  }

  /**
   * 从命令行参数获取环境
   */
  private getEnvironmentFromArgs(): string | null {
    const args = Deno.args;
    const envIndex = args.findIndex(arg => arg === '--env' || arg === '-e');
    
    if (envIndex !== -1 && envIndex + 1 < args.length) {
      return args[envIndex + 1];
    }
    
    // 检查 --env=value 格式
    const envArg = args.find(arg => arg.startsWith('--env='));
    if (envArg) {
      return envArg.split('=')[1];
    }
    
    return null;
  }

  /**
   * 获取环境配置
   */
  getEnvironmentConfig(): EnvironmentConfig {
    if (this.currentConfig) {
      return this.currentConfig;
    }

    const environment = this.getCurrentEnvironment();
    
    const config: EnvironmentConfig = {
      environment,
      isProduction: environment === 'prod',
      isDevelopment: environment === 'dev',
      isTest: environment === 'test',
      isStaging: environment === 'staging',
      debugMode: environment === 'dev' || environment === 'test',
      logLevel: this.getLogLevel(environment),
    };

    this.currentConfig = config;
    return config;
  }

  /**
   * 根据环境获取日志级别
   */
  private getLogLevel(environment: Environment): 'debug' | 'info' | 'warn' | 'error' {
    switch (environment) {
      case 'dev':
        return 'debug';
      case 'test':
        return 'info';
      case 'staging':
        return 'info';
      case 'prod':
        return 'warn';
      default:
        return 'info';
    }
  }

  /**
   * 验证环境是否有效
   */
  isValidEnvironment(environment: string): environment is Environment {
    return ['dev', 'test', 'staging', 'prod'].includes(environment);
  }

  /**
   * 获取环境显示名称
   */
  getEnvironmentDisplayName(environment: Environment): string {
    const names = {
      dev: '开发环境',
      test: '测试环境',
      staging: '预发布环境',
      prod: '生产环境'
    };
    return names[environment];
  }

  /**
   * 重置配置（用于测试）
   */
  reset(): void {
    this.currentConfig = null;
  }
}

// 导出单例实例
export const environmentManager = EnvironmentManager.getInstance();

// 便捷函数
export function getCurrentEnvironment(): Environment {
  return environmentManager.getCurrentEnvironment();
}

export function getEnvironmentConfig(): EnvironmentConfig {
  return environmentManager.getEnvironmentConfig();
}

export function isValidEnvironment(environment: string): environment is Environment {
  return environmentManager.isValidEnvironment(environment);
}

export function getEnvironmentDisplayName(environment: Environment): string {
  return environmentManager.getEnvironmentDisplayName(environment);
} 