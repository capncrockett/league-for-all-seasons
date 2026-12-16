import { expect, test } from './fixtures';
import { LEAGUE_ID } from '../../src/config/league';
import { mockSleeperRostersAfter } from '../../src/test/fixtures/sleeper';

const routes = [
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

  test('lands home on Standings during the regular season', async ({ page }) => {
    await page.route('**/state/nfl**', (route) =>
      route.fulfill({ json: { season: '2026', season_type: 'regular', week: 13 } }),
    );
    await page.goto('/');

    await expect(page).toHaveURL(/\/standings$/);
    await expect(page.getByRole('heading', { name: /^standings$/i })).toBeVisible();
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('contentinfo')).toContainText(/environment/i);
    await expect(page.getByRole('link', { name: /source on github/i })).toBeVisible();
  });

  test('lands home on the live bracket once the playoffs start', async ({ page }) => {
    await page.route('**/state/nfl**', (route) =>
      route.fulfill({ json: { season: '2026', season_type: 'regular', week: 15 } }),
    );
    await page.route(`**/league/${LEAGUE_ID}/rosters**`, (route) =>
      route.fulfill({ json: mockSleeperRostersAfter(14) }),
    );
    await page.goto('/');

    await expect(page).toHaveURL(/\/playoffs\/live$/);
    await expect(page.getByRole('heading', { name: /live playoffs/i })).toBeVisible();
  });

  routes.forEach(({ path, heading }) => {
    test(`loads ${path} and shows primary heading`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    });
  });

  test('desktop nav links change routes', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name.includes('iphone'), 'Nav labels are hidden on mobile width');

    // Start from a settled landing page so the clicks below are the only navigation.
    // LandingRedirect.test.tsx covers a click made while the landing redirect is pending.
    await page.route('**/state/nfl**', (route) =>
      route.fulfill({ json: { season: '2026', season_type: 'regular', week: 13 } }),
    );
    await page.route(`**/league/${LEAGUE_ID}/rosters**`, (route) =>
      route.fulfill({ json: mockSleeperRostersAfter(14) }),
    );
    await page.goto('/');
    await expect(page).toHaveURL(/\/standings$/);
    await page.getByRole('link', { name: 'Matchups' }).click();
    await expect(page).toHaveURL(/\/matchups$/);
    await expect(page.getByRole('heading', { name: 'Matchups' })).toBeVisible();

    await page.getByRole('link', { name: 'Playoffs' }).click();
    await expect(page).toHaveURL(/\/playoffs\/live/);
    await expect(page.getByRole('heading', { name: /live playoffs/i })).toBeVisible();
  });

  test('shows compact nav on mobile', async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.includes('iphone'), 'Mobile-only coverage');

    await page.goto('/standings');

    const header = page.getByRole('banner');
    await expect(header.getByText('LFAS', { exact: true })).toBeVisible();
    await expect(header.getByRole('navigation').getByRole('link')).toHaveCount(4);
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
