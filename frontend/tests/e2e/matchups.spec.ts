import { expect, test } from './fixtures';
import { LEAGUE_ID } from '../../src/config/league';
import {
  mockNFLState,
  mockSleeperRosters,
  mockSleeperUsers,
} from '../../src/test/fixtures/sleeper';

test.describe('Matchups page smoke', () => {
  test('renders matchups page shell', async ({ page }) => {
    await page.goto('/matchups');

    const heading = page.getByRole('heading', { name: /matchups/i });
    await expect(heading).toBeVisible();

    const weekSelect = page.getByRole('combobox', { name: /week/i });
    await expect(weekSelect).toBeVisible();
    // Week selector may be disabled if upstream APIs fail; for smoke we only
    // require that the control is rendered.
  });

  test('shows the four idle teams in Week 15 separately, and no cards for an unposted Week 16', async ({
    page,
  }) => {
    // Seeds 1, 2, 7 and 8 sit out Week 15, so Sleeper gives them no matchup id.
    const games: Record<number, number | null> = { 1: null, 2: null, 7: null, 8: null };
    [3, 6, 4, 5, 9, 12, 10, 11].forEach((id, index) => {
      games[id] = Math.floor(index / 2) + 1;
    });
    const rows = Object.entries(games).map(([id, matchup_id]) => ({
      roster_id: Number(id),
      matchup_id,
      points: 0,
      starters: [],
      players: [],
    }));
    await page.route('**/v1/state/nfl', (route) =>
      route.fulfill({ json: { ...mockNFLState, week: 15, display_week: 15 } }),
    );
    await page.route('**/v1/players/nfl', (route) => route.fulfill({ json: {} }));
    await page.route('**/football/nfl/scoreboard**', (route) =>
      route.fulfill({ json: { events: [] } }),
    );
    await page.route(`**/league/${LEAGUE_ID}/users**`, (route) =>
      route.fulfill({ json: mockSleeperUsers }),
    );
    await page.route(`**/league/${LEAGUE_ID}/rosters**`, (route) =>
      route.fulfill({ json: mockSleeperRosters }),
    );
    // Week 16's pairings aren't posted until Week 15 ends, so every id is null.
    await page.route(`**/league/${LEAGUE_ID}/matchups/**`, (route) =>
      route.fulfill({
        json: route.request().url().includes('/matchups/16')
          ? rows.map((row) => ({ ...row, matchup_id: null }))
          : rows,
      }),
    );

    await page.goto('/matchups');

    const cards = page.getByTestId('matchup-card');
    await expect(cards).toHaveCount(8);
    await expect(cards.filter({ hasText: 'No matchup listed' })).toHaveCount(4);
    await expect(cards.filter({ hasText: 'Matchup #' })).toHaveCount(4);
    // Every team appears exactly once.
    for (const { metadata } of mockSleeperUsers) {
      await expect(cards.filter({ hasText: metadata?.team_name })).toHaveCount(1);
    }

    await page.getByRole('button', { name: 'Next week' }).click();
    await expect(page.getByText('Sleeper has no matchups listed for this week.')).toBeVisible();
    await expect(cards).toHaveCount(0);
  });
});
