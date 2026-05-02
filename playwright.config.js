const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30000,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    actionTimeout: 8000,
    screenshot: 'only-on-failure',
    video: 'off',
  },
  workers: 1, // Electron tests must run serially
});
