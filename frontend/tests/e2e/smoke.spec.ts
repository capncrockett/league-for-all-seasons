import { expect, test } from '@playwright/test';

const routes = [
  { path: '/', heading: /live playoffs/i },
  { path: '/playoffs/if-today', heading: /if the season ended today/i },
  { path: '/playoffs/live', heading: /live playoffs/i },
  // Exact match: "Standings Glossary" is also a heading once league data loads.
  { path: '/standings', heading: /^standings$/i },
];

test.describe('Happy path smoke', () => {
  test.beforeAll(({}, workerInfo) => {
    const baseURL = workerInfo.project.use?.baseURL ?? 'undefined';
    console.log(`[e2e] Using baseURL: ${baseURL}`);
  });

  test('renders header/footer on home', async ({ page }) => {
    await page.goto('/');

    // Home redirects to the live playoffs page.
    await expect(page).toHaveURL(/\/playoffs\/live/);
    await expect(page.getByRole('heading', { name: /live playoffs/i })).toBeVisible();
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('contentinfo')).toContainText(/league for all seasons playoffs/i);
  });

  routes.forEach(({ path, heading }) => {
    test(`loads ${path} and shows primary heading`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    });
  });

  test('desktop nav links change routes', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.includes('iphone'), 'Nav labels are hidden on mobile width');

    await page.goto('/');
    await page.getByRole('link', { name: /if today/i }).click();
    await expect(page).toHaveURL(/\/playoffs\/if-today/);
    await expect(page.getByRole('heading', { name: /if the season ended today/i })).toBeVisible();

    await page.getByRole('link', { name: /playoffs/i }).click();
    await expect(page).toHaveURL(/\/playoffs\/live/);
    await expect(page.getByRole('heading', { name: /live playoffs/i })).toBeVisible();
  });

  test('shows compact nav on mobile', async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.includes('iphone'), 'Mobile-only coverage');

    await page.goto('/');

    await expect(page.getByText('LFAS', { exact: true })).toBeVisible();
    await expect(page.locator('nav a')).toHaveCount(5);
  });

  test('keeps matchups visible when ESPN game status fails', async ({ page }) => {
    await page.route('**/apis/site/v2/sports/football/nfl/scoreboard**', (route) =>
      route.fulfill({ status: 500, body: 'forced failure' }),
    );

    await page.goto('/matchups');

    await expect(page.getByRole('status')).toContainText(/starter completion is unavailable/i);
    await expect(page.getByTestId('matchup-card').first()).toBeVisible();
  });
});
