import { log } from "../utils/logger.ts";
import { load } from "https://deno.land/std@0.223.0/dotenv/mod.ts";

/**
 * 环境变量加载模块
 * 支持根据环境（dev、test、staging、prod）自动加载对应的 .env 文件
 */

export interface EnvConfig {
  [key: string]: string;
}

export interface LoadEnvOptions {
  /** 环境名称，默认为 'dev' */
  environment?: 'dev' | 'test' | 'staging' | 'prod';
  /** 是否强制重新加载，默认为 false */
  force?: boolean;
  /** 自定义 .env 文件路径，如果不提供则使用默认命名规则 */
  envFilePath?: string;
  /** 是否在控制台输出加载信息，默认为 true */
  verbose?: boolean;
  /** 是否导出到 Deno.env，默认为 true */
  exportToEnv?: boolean;
}

class EnvLoader {
  private static instance: EnvLoader;
  private loaded = false;
  private currentEnv: string = 'dev';
  private loadedVars: EnvConfig = {};

  private constructor() {}

  static getInstance(): EnvLoader {
    if (!EnvLoader.instance) {
      EnvLoader.instance = new EnvLoader();
    }
    return EnvLoader.instance;
  }

  /**
   * 加载环境变量
   * @param options 加载选项
   */
  async loadEnv(options: LoadEnvOptions = {}): Promise<EnvConfig> {
    const {
      environment = 'dev',
      force = false,
      envFilePath,
      verbose = true,
      exportToEnv = true
    } = options;

    // 如果已经加载过且不强制重新加载，则跳过
    if (this.loaded && !force) {
      if (verbose) {
        log.debug(`🔄 Environment already loaded for ${this.currentEnv}, skipping...`);
      }
      return this.loadedVars;
    }

    try {
      // 确定 .env 文件路径
      const filePath = envFilePath || this.getEnvFilePath(environment);
      
      if (verbose) {
        log.debug(`📁 Loading environment variables from: ${filePath}`);
        log.debug(`🌍 Environment: ${environment}`);
      }

      // 使用 Deno 标准库加载 .env 文件
      const envVars = await this.loadEnvFile(filePath);
      
      // 导出到 Deno.env
      if (exportToEnv) {
        this.setEnvVars(envVars);
      }
      
      this.loaded = true;
      this.currentEnv = environment;
      this.loadedVars = envVars;
      
      if (verbose) {
        log.info(`✅ Environment variables loaded successfully for ${environment}`);
        log.debug(`📊 Loaded ${Object.keys(envVars).length} variables`);
      }

      return envVars;
    } catch (error) {
      log.error(`❌ Failed to load environment variables:`, error);
      throw error;
    }
  }

  /**
   * 根据环境获取对应的 .env 文件路径
   */
  private getEnvFilePath(environment: string): string {
    const envFiles = {
      dev: '.env.dev',
      test: '.env.test', 
      staging: '.env.staging',
      prod: '.env.prod'
    };

    return envFiles[environment as keyof typeof envFiles] || '.env.dev';
  }

  /**
   * 读取 .env 文件内容
   */
  private async loadEnvFile(filePath: string): Promise<EnvConfig> {
    try {
      const envVars = await load({ envPath: filePath });
      return envVars;
    } catch (error) {
      // 如果指定的环境文件不存在，尝试读取默认的 .env 文件
      if (filePath !== '.env') {
        log.warn(`⚠️  Environment file ${filePath} not found, trying .env...`);
        return await this.loadEnvFile('.env');
      }
      throw new Error(`Environment file not found: ${filePath}`);
    }
  }

  /**
   * 将环境变量设置到 Deno.env
   */
  private setEnvVars(envVars: EnvConfig): void {
    for (const [key, value] of Object.entries(envVars)) {
      // 设置环境变量，允许覆盖（但保留系统环境变量的优先级）
      //const existingValue = Deno.env.get(key);
      //if (!existingValue || existingValue === "") {
        Deno.env.set(key, value);
     // }
    }
  }

  /**
   * 获取当前环境
   */
  getCurrentEnvironment(): string {
    return this.currentEnv;
  }

  /**
   * 检查是否已加载
   */
  isLoaded(): boolean {
    return this.loaded;
  }

  /**
   * 重置加载状态
   */
  reset(): void {
    this.loaded = false;
    this.currentEnv = 'dev';
    this.loadedVars = {};
  }

  /**
   * 获取环境变量值
   */
  get(key: string, defaultValue?: string): string | undefined {
    return Deno.env.get(key) || defaultValue;
  }

  /**
   * 获取必需的环境变量值
   */
  getRequired(key: string): string {
    const value = Deno.env.get(key);
    if (!value) {
      throw new Error(`Required environment variable '${key}' is not set`);
    }
    return value;
  }

  /**
   * 检查环境变量是否存在
   */
  has(key: string): boolean {
    return Deno.env.has(key);
  }

  /**
   * 获取已加载的环境变量
   */
  getLoadedVars(): EnvConfig {
    return { ...this.loadedVars };
  }
}

// 导出单例实例
export const envLoader = EnvLoader.getInstance();

// 便捷函数
export async function loadEnv(options?: LoadEnvOptions): Promise<EnvConfig> {
  return await envLoader.loadEnv(options);
}

export function getEnv(key: string, defaultValue?: string): string | undefined {
  return envLoader.get(key, defaultValue);
}

export function getRequiredEnv(key: string): string {
  return envLoader.getRequired(key);
}

export function hasEnv(key: string): boolean {
  return envLoader.has(key);
}

export function getCurrentEnvironment(): string {
  return envLoader.getCurrentEnvironment();
}

export function getLoadedEnvVars(): EnvConfig {
  return envLoader.getLoadedVars();
} 