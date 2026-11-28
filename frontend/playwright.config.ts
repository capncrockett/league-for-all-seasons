import * as dotenv from 'dotenv';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

// Load env (repo root preferred), then allow local override inside frontend/.env if present
dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

// `||`, not `??`: a blank `E2E_BASE_URL=` in .env must fall back to staging too.
const baseURL = process.env.E2E_BASE_URL || 'https://league-for-all-seasons-staging.vercel.app';
const automationBypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
// `npm run test:e2e:local` targets the checked-out code: Playwright starts Vite
// (or reuses a dev server already running locally) instead of hitting a deployment.
const isLocalRun = /^http:\/\/(localhost|127\.0\.0\.1):5173\/?$/.test(baseURL);
const frontendRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  testDir: './tests/e2e',
  webServer: isLocalRun
    ? {
        command: 'npm run dev -- --host 127.0.0.1 --port 5173 --strictPort',
        cwd: frontendRoot,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      }
    : undefined,
  fullyParallel: true,
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  reporter: 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 10_000,
    extraHTTPHeaders: automationBypassSecret
      ? {
          'x-vercel-protection-bypass': automationBypassSecret,
          'x-vercel-set-bypass-cookie': 'samesitenone',
        }
      : undefined,
  },
  projects: [
    {
      name: 'chromium-desktop',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'iphone-12',
      use: { ...devices['iPhone 12'] },
    },
  ],
});
