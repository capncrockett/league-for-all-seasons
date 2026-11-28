import type { BrowserContext } from '@playwright/test';
import { expect, scopeVercelBypass, test } from './fixtures';

// Everything is answered locally: no request leaves the machine and no real secret is used.
const DEPLOYMENT = 'https://deployment.example.test';
const SLEEPER_STATE = 'https://api.sleeper.app/v1/state/nfl';

/**
 * Records the headers of every request after the bypass handler has run, and answers
 * each one locally. Registered before scopeVercelBypass, so it runs after it.
 */
async function recordRequests(context: BrowserContext) {
  const headersByUrl = new Map<string, Record<string, string>>();
  await context.route('**/*', async (route) => {
    const request = route.request();
    headersByUrl.set(request.url(), await request.allHeaders());
    if (request.url().startsWith(DEPLOYMENT)) {
      await route.fulfill({
        contentType: 'text/html',
        body: `<script>fetch('${SLEEPER_STATE}').then(() => { document.title = 'loaded'; });</script>`,
      });
    } else {
      await route.fulfill({
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: '{}',
      });
    }
  });
  return headersByUrl;
}

test.describe('Vercel protection bypass', () => {
  test('sends the bypass headers to the deployment and never to other origins', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const headersByUrl = await recordRequests(context);
    await scopeVercelBypass(context, DEPLOYMENT, 'dummy-secret');

    const page = await context.newPage();
    await page.goto(`${DEPLOYMENT}/standings`);
    await expect(page).toHaveTitle('loaded');

    expect(headersByUrl.get(`${DEPLOYMENT}/standings`)).toMatchObject({
      'x-vercel-protection-bypass': 'dummy-secret',
      'x-vercel-set-bypass-cookie': 'samesitenone',
    });
    const sleeper = headersByUrl.get(SLEEPER_STATE);
    expect(sleeper).toBeDefined();
    expect(sleeper).not.toHaveProperty('x-vercel-protection-bypass');
    expect(sleeper).not.toHaveProperty('x-vercel-set-bypass-cookie');
    await context.close();
  });

  test('adds nothing without a secret', async ({ browser }) => {
    const context = await browser.newContext();
    const headersByUrl = await recordRequests(context);
    await scopeVercelBypass(context, DEPLOYMENT, undefined);

    const page = await context.newPage();
    await page.goto(`${DEPLOYMENT}/standings`);
    await expect(page).toHaveTitle('loaded');

    expect(headersByUrl.get(`${DEPLOYMENT}/standings`)).not.toHaveProperty(
      'x-vercel-protection-bypass',
    );
    await context.close();
  });
});
