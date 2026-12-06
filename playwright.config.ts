import { defineConfig, devices } from '@playwright/test';
import { saucedemo } from './src/config/env';
import { STORAGE_STATE } from './src/constants';

const uiBrowserProject = {
  storageState: STORAGE_STATE,
  baseURL: saucedemo.baseURL,
};

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [
    ['html', { open: 'never' }],
    ['junit', { outputFile: 'results/junit.xml' }],
    ['list'],
    ['blob'],
    ['allure-playwright', { resultsDir: 'allure-results' }],
    [
      'playwright-ctrf-json-reporter',
      {
        outputDir: 'ctrf',
        outputFile: process.env.CTRF_OUTPUT_FILE ?? 'ctrf-report.json',
        runId: process.env.GITHUB_RUN_ID,
      },
    ],
  ],
  expect: { timeout: saucedemo.timeouts.expect },
  use: {
    baseURL: saucedemo.baseURL,
    testIdAttribute: 'data-test',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'on-first-retry',
    actionTimeout: saucedemo.timeouts.action,
    navigationTimeout: saucedemo.timeouts.navigation,
  },
  projects: [
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], ...uiBrowserProject },
      dependencies: ['setup'],
      testMatch: [
        'ui/**/*.spec.ts',
        'security/**/*.spec.ts',
        'accessibility/**/*.spec.ts',
        'visual/**/*.spec.ts',
        'ui-api/**/*.spec.ts',
      ],
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], ...uiBrowserProject },
      dependencies: ['setup'],
      testMatch: ['ui/**/*.spec.ts'],
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], ...uiBrowserProject },
      dependencies: ['setup'],
      testMatch: ['ui/**/*.spec.ts'],
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 5'], ...uiBrowserProject },
      dependencies: ['setup'],
      testMatch: ['ui/**/*.spec.ts'],
    },
    {
      name: 'api',
      testMatch: ['api/**/*.spec.ts', 'agent/**/*.spec.ts'],
    },
  ],
});
