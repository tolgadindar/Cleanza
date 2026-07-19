// @ts-check
const path = require('path');
const { defineConfig } = require('@playwright/test');

const toolingRoot = path.resolve(__dirname, '../../.tooling/playwright');

module.exports = defineConfig({
  testDir: __dirname,
  timeout: 180000,
  expect: { timeout: 30000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: path.resolve(__dirname, '../../.tool-results/phase03-live/playwright-report.json') }]],
  use: {
    baseURL: 'http://localhost:5000',
    browserName: 'chromium',
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'off',
    actionTimeout: 45000,
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  // Resolve playwright from isolated tooling install
  // NODE_PATH set by runner script
});
