import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import type { SleeperRoster } from '../../src/api/sleeper';
import { LEAGUE_ID } from '../../src/config/league';
import {
  mockNFLState,
  mockSleeperRosters,
  mockSleeperRostersAfter,
  mockSleeperUsers,
} from '../../src/test/fixtures/sleeper';

// The fixture rosters stand at 13 of 14 games; mockSleeperRostersAfter(14) is a final season.
async function routeSleeper(page: Page, rosters: SleeperRoster[]) {
  await page.route('**/v1/state/nfl', (route) =>
    route.fulfill({ json: { ...mockNFLState, week: 15, display_week: 15 } }),
  );
  await page.route(`**/league/${LEAGUE_ID}/users**`, (route) =>
    route.fulfill({ json: mockSleeperUsers }),
  );
  await page.route(`**/league/${LEAGUE_ID}/rosters**`, (route) => route.fulfill({ json: rosters }));
  await page.route(`**/league/${LEAGUE_ID}/matchups/**`, (route) => route.fulfill({ json: [] }));
}

test.describe('Playoffs', () => {
  test('opens on If Today, and Live waits, until the regular season is final', async ({ page }) => {
    await routeSleeper(page, mockSleeperRosters);
    await page.goto('/');

    await expect(page).toHaveURL(/\/playoffs\/if-today$/);
    await expect(page.getByRole('heading', { name: /if the season ended today/i })).toBeVisible();

    await page.goto('/playoffs/live');
    const notice = page.getByTestId('playoffs-not-live');
    await expect(notice).toContainText('once Week 14 is officially final on Sleeper');
    await expect(page.getByRole('heading', { name: 'Champ Bowl', exact: true })).toBeHidden();
    await notice.getByRole('link', { name: 'If Today' }).click();
    await expect(page).toHaveURL(/\/playoffs\/if-today$/);

    // The header's Playoffs item opens If Today too, not the notice.
    await page.goto('/standings');
    await page.getByRole('banner').getByRole('link', { name: 'Playoffs' }).click();
    await expect(page).toHaveURL(/\/playoffs\/if-today$/);
  });

  test('opens on Live once the regular season is final', async ({ page }) => {
    await routeSleeper(page, mockSleeperRostersAfter(14));
    await page.goto('/playoffs');

    await expect(page).toHaveURL(/\/playoffs\/live$/);
    await expect(page.getByRole('heading', { name: 'Champ Bowl', exact: true })).toBeVisible();
    await expect(page.getByTestId('playoffs-not-live')).toHaveCount(0);
  });

  test('switches between Live and If Today under one Playoffs tab', async ({ page }) => {
    await routeSleeper(page, mockSleeperRostersAfter(14));
    await page.goto('/playoffs');

    const tab = page.getByRole('banner').getByRole('link', { name: 'Playoffs' });
    const views = page.getByRole('navigation', { name: 'Playoff view' });
    const live = views.getByRole('link', { name: 'Live Playoffs' });
    const ifToday = views.getByRole('link', { name: 'If Today' });
    await expect(live).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: 'Live Playoffs' })).toBeVisible();

    await ifToday.click();
    await expect(page).toHaveURL(/\/playoffs\/if-today$/);
    await expect(page.getByRole('heading', { name: /if the season ended today/i })).toBeVisible();
    await expect(ifToday).toHaveAttribute('aria-current', 'page');
    await expect(live).not.toHaveAttribute('aria-current');
    await expect(tab).toHaveClass(/btn-active/);

    await page.goBack();
    await expect(page).toHaveURL(/\/playoffs\/live$/);
    await expect(live).toHaveAttribute('aria-current', 'page');
    await expect(tab).toHaveClass(/btn-active/);
  });

  for (const path of ['/playoffs/live', '/playoffs/if-today']) {
    test(`keeps the Score/Reward switch in reach on ${path}`, async ({ page }) => {
      await routeSleeper(page, mockSleeperRostersAfter(14));
      await page.goto(path);
      const champHeading = page.getByRole('heading', { name: 'Champ Bowl', exact: true });
      const reward = page.getByRole('button', { name: 'Reward mode' });
      await expect(champHeading).toBeVisible();

      // At rest it sits on the heading's line, to the right of the words.
      const [headingBox, rewardBox] = await Promise.all([
        champHeading.boundingBox(),
        reward.boundingBox(),
      ]);
      if (!headingBox || !rewardBox) throw new Error('Heading or switch not laid out');
      const middle = (box: { y: number; height: number }) => box.y + box.height / 2;
      expect(Math.abs(middle(rewardBox) - middle(headingBox))).toBeLessThan(2);
      const headingTextRight = await champHeading.evaluate((heading) => {
        const range = document.createRange();
        range.selectNodeContents(heading);
        return range.getBoundingClientRect().right;
      });
      expect(rewardBox.x).toBeGreaterThan(headingTextRight);

      // Down at the Toilet Bowl it is still on screen, clear of the site header, and works.
      await page
        .getByRole('heading', { name: 'Toilet Bowl', exact: true })
        .scrollIntoViewIfNeeded();
      await expect(champHeading).not.toBeInViewport();
      await expect(reward).toBeInViewport({ ratio: 1 });
      const siteHeader = await page.getByRole('banner').boundingBox();
      const pinned = await reward.boundingBox();
      if (!siteHeader || !pinned) throw new Error('Header or switch not laid out');
      expect(pinned.y).toBeGreaterThanOrEqual(siteHeader.y + siteHeader.height);

      const scrolled = await page.evaluate(() => window.scrollY);
      await reward.click();
      await expect(reward).toHaveClass(/btn-primary/);
      expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    });
  }
});
