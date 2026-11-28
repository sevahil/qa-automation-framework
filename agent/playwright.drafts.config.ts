import { defineConfig, devices } from '@playwright/test';
import * as path from 'path';

export default defineConfig({
  testDir: path.join(__dirname, 'generated'),
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  retries: 0,
  outputDir: path.join(__dirname, 'generated-results'),
  reporter: [['line']],
  use: {
    baseURL: process.env.SAUCEDEMO_BASE_URL || 'https://www.saucedemo.com',
    testIdAttribute: 'data-test',
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  projects: [{ name: 'draft-chromium', use: { ...devices['Desktop Chrome'] } }],
});
