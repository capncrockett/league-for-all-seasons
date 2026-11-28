import { expect, test } from '@playwright/test';
import { mockSleeperRosters, mockSleeperUsers } from '../../src/test/fixtures/sleeper';
import { LEAGUE_ID } from '../../src/config/league';

test.describe('If Today race panels', () => {
  test('expand, collapse, and show odds in their headers', async ({ page }, testInfo) => {
    await page.route(`**/league/${LEAGUE_ID}/users**`, (route) =>
      route.fulfill({ json: mockSleeperUsers }),
    );
    await page.route(`**/league/${LEAGUE_ID}/rosters**`, (route) =>
      route.fulfill({ json: mockSleeperRosters }),
    );
    // The fixture rosters have played 13 games: thirteen scored weeks plus
    // the final week's pairings, so the race odds can load.
    await page.route(`**/league/${LEAGUE_ID}/matchups/**`, (route) => {
      const week = Number(new URL(route.request().url()).pathname.split('/').pop());
      const rows = mockSleeperRosters.map(({ roster_id: rosterId }) => ({
        roster_id: rosterId,
        matchup_id: Math.ceil(rosterId / 2),
        points: week === 14 ? 0 : 140 - rosterId * 4,
        starters: [],
        players: [],
      }));
      return route.fulfill({ json: rows });
    });

    await page.goto('/playoffs/if-today');
    await expect(page.getByRole('heading', { name: /if the season ended today/i })).toBeVisible();

    const isPhone = testInfo.project.name.includes('iphone');
    for (const title of ['Bubble Watch', 'Bye Chase', 'Division Races']) {
      const panel = page
        .locator('details')
        .filter({ has: page.locator('summary', { hasText: title }) });
      const summary = panel.locator('summary');
      await expect(summary.getByTestId('race-chevron')).toBeVisible();
      if (title !== 'Division Races') {
        await expect(summary.getByTestId('race-odds')).toContainText(/odds: .+%/);
      }
      await expect(summary.getByText('Expand', { exact: true })).toBeVisible({ visible: !isPhone });

      await summary.click();
      await expect(panel).toHaveAttribute('open', '');
      await expect(panel.locator('ul').first()).toBeVisible();
      if (!isPhone) {
        await expect(summary.getByText('Collapse', { exact: true })).toBeVisible();
      }

      await summary.click();
      await expect(panel).not.toHaveAttribute('open', '');
    }

    // Keyboard: the summary takes focus and toggles with Enter.
    const bubble = page
      .locator('details')
      .filter({ has: page.locator('summary', { hasText: 'Bubble Watch' }) });
    await bubble.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(bubble).toHaveAttribute('open', '');

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  });
});
