import fs from 'node:fs';
import { chromium, defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT || 3100);
const baseURL = process.env.E2E_BASE_URL || `http://127.0.0.1:${port}`;

const fallbackHeadlessShell = '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';
const resolvedExecutablePath =
  process.env.PLAYWRIGHT_EXECUTABLE_PATH ||
  (!fs.existsSync(chromium.executablePath()) && fs.existsSync(fallbackHeadlessShell)
    ? fallbackHeadlessShell
    : undefined);

const standaloneServer = '.next/standalone/apps/web/server.js';
const webServerCommand = fs.existsSync(standaloneServer)
  ? `node ${standaloneServer}`
  : `npx next start -p ${port} -H 127.0.0.1`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    launchOptions: resolvedExecutablePath ? { executablePath: resolvedExecutablePath } : undefined,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: webServerCommand,
        url: `${baseURL}/search`,
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
          ...process.env,
          NODE_ENV: 'production',
          PORT: String(port),
          HOSTNAME: '127.0.0.1',
        },
      },
});
