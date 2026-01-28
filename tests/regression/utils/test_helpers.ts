/**
 * 测试辅助工具
 * 提供测试执行、结果验证、报告生成等通用功能
 */

import { TestResult, TestPriority, TestCategory } from "../test_config.ts";

// 测试用例接口
export interface TestCase {
  id: string;
  name: string;
  description: string;
  priority: TestPriority;
  category: TestCategory;
  timeout?: number;
  setup?: () => Promise<void>;
  execute: () => Promise<TestResult>;
  cleanup?: () => Promise<void>;
  expectedResult?: any;
  actualResult?: any;
  error?: Error;
  duration?: number;
}

// 测试套件结果
export interface TestSuiteResult {
  suiteName: string;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  skippedTests: number;
  errorTests: number;
  duration: number;
  testResults: TestCaseResult[];
  summary: {
    successRate: number;
    p0PassRate: number;
    p1PassRate: number;
    p2PassRate: number;
  };
}

// 单个测试结果
export interface TestCaseResult {
  testCase: TestCase;
  result: TestResult;
  duration: number;
  error?: Error;
  logs: string[];
}

/**
 * 测试执行器
 */
export class TestRunner {
  private testCases: TestCase[] = [];
  private results: TestCaseResult[] = [];
  private logs: string[] = [];

  constructor(private suiteName: string) {}

  // 添加测试用例
  addTest(testCase: TestCase): void {
    this.testCases.push(testCase);
  }

  // 批量添加测试用例
  addTests(testCases: TestCase[]): void {
    this.testCases.push(...testCases);
  }

  // 执行所有测试
  async runAll(options?: { 
    priority?: TestPriority[];
    category?: TestCategory[];
    parallel?: boolean;
  }): Promise<TestSuiteResult> {
    const startTime = Date.now();
    this.log(`🚀 Starting test suite: ${this.suiteName}`);

    // 过滤测试用例
    let filteredTests = this.testCases;
    if (options?.priority) {
      filteredTests = filteredTests.filter(test => options.priority!.includes(test.priority));
    }
    if (options?.category) {
      filteredTests = filteredTests.filter(test => options.category!.includes(test.category));
    }

    this.log(`📋 Running ${filteredTests.length} tests`);

    // 执行测试
    if (options?.parallel) {
      await this.runTestsParallel(filteredTests);
    } else {
      await this.runTestsSequential(filteredTests);
    }

    const endTime = Date.now();
    const duration = endTime - startTime;

    // 生成结果
    const result = this.generateSuiteResult(duration);
    this.logSummary(result);

    return result;
  }

  // 顺序执行测试
  private async runTestsSequential(tests: TestCase[]): Promise<void> {
    for (const testCase of tests) {
      await this.runSingleTest(testCase);
    }
  }

  // 并行执行测试
  private async runTestsParallel(tests: TestCase[]): Promise<void> {
    const promises = tests.map(testCase => this.runSingleTest(testCase));
    await Promise.all(promises);
  }

  // 执行单个测试
  private async runSingleTest(testCase: TestCase): Promise<void> {
    const startTime = Date.now();
    const logs: string[] = [];
    
    this.log(`🔍 Running: ${testCase.name}`);

    try {
      // Setup
      if (testCase.setup) {
        await testCase.setup();
        logs.push("Setup completed");
      }

      // Execute with timeout
      const timeout = testCase.timeout || 5000;
      const result = await Promise.race([
        testCase.execute(),
        this.createTimeoutPromise(timeout)
      ]);

      // Cleanup
      if (testCase.cleanup) {
        await testCase.cleanup();
        logs.push("Cleanup completed");
      }

      const duration = Date.now() - startTime;
      this.results.push({
        testCase,
        result,
        duration,
        logs
      });

      this.log(`${this.getResultIcon(result)} ${testCase.name} (${duration}ms)`);

    } catch (error) {
      const duration = Date.now() - startTime;
      this.results.push({
        testCase,
        result: TestResult.ERROR,
        duration,
        error: error as Error,
        logs
      });

      this.log(`❌ ${testCase.name} - ERROR: ${(error as Error).message}`);
    }
  }

  // 创建超时Promise
  private createTimeoutPromise(timeout: number): Promise<TestResult> {
    return new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error(`Test timeout after ${timeout}ms`));
      }, timeout);
    });
  }

  // 生成测试套件结果
  private generateSuiteResult(duration: number): TestSuiteResult {
    const totalTests = this.results.length;
    const passedTests = this.results.filter(r => r.result === TestResult.PASS).length;
    const failedTests = this.results.filter(r => r.result === TestResult.FAIL).length;
    const skippedTests = this.results.filter(r => r.result === TestResult.SKIP).length;
    const errorTests = this.results.filter(r => r.result === TestResult.ERROR).length;

    // 计算优先级通过率
    const p0Tests = this.results.filter(r => r.testCase.priority === TestPriority.P0);
    const p1Tests = this.results.filter(r => r.testCase.priority === TestPriority.P1);
    const p2Tests = this.results.filter(r => r.testCase.priority === TestPriority.P2);

    const p0PassRate = p0Tests.length > 0 ? 
      p0Tests.filter(r => r.result === TestResult.PASS).length / p0Tests.length : 1;
    const p1PassRate = p1Tests.length > 0 ? 
      p1Tests.filter(r => r.result === TestResult.PASS).length / p1Tests.length : 1;
    const p2PassRate = p2Tests.length > 0 ? 
      p2Tests.filter(r => r.result === TestResult.PASS).length / p2Tests.length : 1;

    return {
      suiteName: this.suiteName,
      totalTests,
      passedTests,
      failedTests,
      skippedTests,
      errorTests,
      duration,
      testResults: this.results,
      summary: {
        successRate: totalTests > 0 ? passedTests / totalTests : 0,
        p0PassRate,
        p1PassRate,
        p2PassRate
      }
    };
  }

  // 记录日志
  private log(message: string): void {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] ${message}`;
    this.logs.push(logMessage);
    console.log(logMessage);
  }

  // 输出测试总结
  private logSummary(result: TestSuiteResult): void {
    this.log("\n" + "=".repeat(50));
    this.log(`📊 Test Suite: ${result.suiteName}`);
    this.log("=".repeat(50));
    this.log(`Total Tests: ${result.totalTests}`);
    this.log(`✅ Passed: ${result.passedTests}`);
    this.log(`❌ Failed: ${result.failedTests}`);
    this.log(`⏭️ Skipped: ${result.skippedTests}`);
    this.log(`💥 Errors: ${result.errorTests}`);
    this.log(`⏱️ Duration: ${result.duration}ms`);
    this.log(`📈 Success Rate: ${(result.summary.successRate * 100).toFixed(1)}%`);
    this.log("");
    this.log("Priority Breakdown:");
    this.log(`🔴 P0 Pass Rate: ${(result.summary.p0PassRate * 100).toFixed(1)}%`);
    this.log(`🟡 P1 Pass Rate: ${(result.summary.p1PassRate * 100).toFixed(1)}%`);
    this.log(`🟢 P2 Pass Rate: ${(result.summary.p2PassRate * 100).toFixed(1)}%`);
    this.log("=".repeat(50));
  }

  // 获取结果图标
  private getResultIcon(result: TestResult): string {
    switch (result) {
      case TestResult.PASS: return "✅";
      case TestResult.FAIL: return "❌";
      case TestResult.SKIP: return "⏭️";
      case TestResult.ERROR: return "💥";
      default: return "❓";
    }
  }

  // 导出详细报告
  exportDetailedReport(): string {
    let report = `# Test Report: ${this.suiteName}\n\n`;
    report += `Generated: ${new Date().toISOString()}\n\n`;

    // 总结
    const result = this.generateSuiteResult(0);
    report += `## Summary\n`;
    report += `- Total Tests: ${result.totalTests}\n`;
    report += `- Passed: ${result.passedTests}\n`;
    report += `- Failed: ${result.failedTests}\n`;
    report += `- Success Rate: ${(result.summary.successRate * 100).toFixed(1)}%\n\n`;

    // 详细结果
    report += `## Detailed Results\n\n`;
    for (const testResult of this.results) {
      report += `### ${testResult.testCase.name}\n`;
      report += `- **Result**: ${testResult.result}\n`;
      report += `- **Priority**: ${testResult.testCase.priority}\n`;
      report += `- **Category**: ${testResult.testCase.category}\n`;
      report += `- **Duration**: ${testResult.duration}ms\n`;
      
      if (testResult.error) {
        report += `- **Error**: ${testResult.error.message}\n`;
      }
      
      report += `- **Description**: ${testResult.testCase.description}\n\n`;
    }

    return report;
  }

  // 获取失败的测试
  getFailedTests(): TestCaseResult[] {
    return this.results.filter(r => 
      r.result === TestResult.FAIL || r.result === TestResult.ERROR
    );
  }

  // 清空结果
  reset(): void {
    this.results = [];
    this.logs = [];
  }
}

/**
 * 断言工具
 */
export class TestAssertions {
  static assertEquals(actual: any, expected: any, message?: string): void {
    if (actual !== expected) {
      throw new Error(message || `Expected ${expected}, but got ${actual}`);
    }
  }

  static assertTrue(condition: boolean, message?: string): void {
    if (!condition) {
      throw new Error(message || "Expected condition to be true");
    }
  }

  static assertFalse(condition: boolean, message?: string): void {
    if (condition) {
      throw new Error(message || "Expected condition to be false");
    }
  }

  static assertContains(text: string, substring: string, message?: string): void {
    if (!text.includes(substring)) {
      throw new Error(message || `Expected "${text}" to contain "${substring}"`);
    }
  }

  static assertNotContains(text: string, substring: string, message?: string): void {
    if (text.includes(substring)) {
      throw new Error(message || `Expected "${text}" to not contain "${substring}"`);
    }
  }

  static assertThrows(fn: () => any, message?: string): void {
    try {
      fn();
      throw new Error(message || "Expected function to throw an error");
    } catch (error) {
      // Expected behavior
    }
  }

  static async assertAsync(fn: () => Promise<any>, message?: string): Promise<void> {
    try {
      await fn();
    } catch (error) {
      throw new Error(message || `Async assertion failed: ${(error as Error).message}`);
    }
  }
}

/**
 * 测试数据生成器
 */
export class TestDataGenerator {
  static generateUserId(): number {
    return Math.floor(Math.random() * 1000000) + 1000000;
  }

  static generateAnonymousId(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substr(2, 9);
    return `ANON_${timestamp}_${random}`;
  }

  static generateTestProduct() {
    const products = [
      { id: "GAM", name: "Test Gummies", sku: "SKU-GAM-10", price: 50.00 },
      { id: "CBD", name: "Test CBD Oil", sku: "SKU-CBD-25", price: 75.50 },
      { id: "THC", name: "Test THC Edibles", sku: "SKU-THC-15", price: 65.00 }
    ];
    return products[Math.floor(Math.random() * products.length)];
  }

  static generateCartData(userId: number | string) {
    const product = this.generateTestProduct();
    return {
      userId,
      items: [
        {
          productId: product.id,
          sku: product.sku,
          quantity: Math.floor(Math.random() * 3) + 1,
          price: product.price
        }
      ],
      timestamp: Date.now()
    };
  }

  static sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
