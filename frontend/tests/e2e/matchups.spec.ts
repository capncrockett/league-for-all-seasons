import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { LEAGUE_ID } from '../../src/config/league';
import {
  mockNFLState,
  mockSleeperRosters,
  mockSleeperUsers,
} from '../../src/test/fixtures/sleeper';

// Seeds 4 and 6 win in Week 15, so seed 1 plays 6, the lowest seed left.
const WEEK_16_GAMES = ['1-6', '2-4', '3-8', '5-7', '9-12', '10-11'];
const WEEK_17_GAMES = ['1-2', '4-6', '3-5', '7-8', '9-10', '11-12'];

type PlayoffWeek = { pairs: string[]; winners?: number[] };

/** Serves a finished regular season in which every roster id is also its seed. */
async function routePlayoffs(
  page: Page,
  currentWeek: number,
  weeks: Partial<Record<number, PlayoffWeek>>,
) {
  // Records fall as ids rise, and the top three teams are in different divisions.
  const rosters = mockSleeperRosters.map((roster) => ({
    ...roster,
    division_id: ((roster.roster_id - 1) % 3) + 1,
    settings: {
      ...roster.settings,
      wins: 14 - roster.roster_id,
      losses: roster.roster_id,
      ties: 0,
    },
  }));
  await page.route('**/state/nfl**', (route) =>
    route.fulfill({ json: { ...mockNFLState, week: currentWeek, display_week: currentWeek } }),
  );
  await page.route('**/v1/players/nfl', (route) => route.fulfill({ json: {} }));
  await page.route('**/football/nfl/scoreboard**', (route) =>
    route.fulfill({ json: { events: [] } }),
  );
  await page.route(`**/league/${LEAGUE_ID}/users**`, (route) =>
    route.fulfill({ json: mockSleeperUsers }),
  );
  await page.route(`**/league/${LEAGUE_ID}/rosters**`, (route) => route.fulfill({ json: rosters }));
  await page.route(`**/league/${LEAGUE_ID}/matchups/**`, (route) => {
    const week = Number(new URL(route.request().url()).pathname.split('/').pop());
    const { pairs = [], winners = [] } = weeks[week] ?? {};
    const rows = rosters.map(({ roster_id }) => {
      const pair = pairs.findIndex((game) => game.split('-').includes(roster_id.toString()));
      return {
        roster_id,
        matchup_id: pair < 0 ? null : pair + 1,
        points: winners.includes(roster_id) ? 123.45 : winners.length > 0 ? 50 : 0,
        starters: [],
        players: [],
      };
    });
    return route.fulfill({ json: rows });
  });
}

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

  test('shows only the two Champ games in Week 15, and the known games ahead', async ({ page }) => {
    await routePlayoffs(page, 15, {
      // As Sleeper lists Week 15: consolation games for seeds 9-12 that the
      // league does not play, and no matchup for seeds 1, 2, 7 and 8.
      15: { pairs: ['3-6', '4-5', '9-12', '10-11'] },
    });
    await page.goto('/matchups');

    const cards = page.getByTestId('matchup-card');
    await expect(cards).toHaveCount(10);
    await expect(cards.filter({ hasText: 'Matchup #' })).toHaveCount(2);
    await expect(cards.filter({ hasText: /Matchup #(3-6|4-5)/ })).toHaveCount(2);
    await expect(cards.filter({ hasText: 'Bye to the Champ Semis' })).toHaveCount(2);
    await expect(cards.filter({ hasText: 'Middling Bowl starts Week 16' })).toHaveCount(2);
    await expect(cards.filter({ hasText: 'Toilet Bowl starts Week 16' })).toHaveCount(4);
    // Every team appears exactly once.
    for (const { metadata } of mockSleeperUsers) {
      await expect(cards.filter({ hasText: metadata?.team_name })).toHaveCount(1);
    }

    // Only the Toilet Bowl's Week 16 games don't depend on Week 15.
    await page.getByRole('button', { name: 'Next week' }).click();
    await expect(page.getByText('The other games are set once Week 15 is final.')).toBeVisible();
    await expect(cards).toHaveCount(2);
    await expect(cards.filter({ hasText: /Matchup #(9-12|10-11)/ })).toHaveCount(2);

    await page.getByRole('button', { name: 'Next week' }).click();
    await expect(page.getByText("This week's games are set once Week 16 is final.")).toBeVisible();
    await expect(cards).toHaveCount(0);
  });

  // Sleeper's pairings here are wrong on purpose, as they were in past seasons.
  const laterWeeks = [
    { week: 16, sleeper: ['1-4', '2-6', '3-5', '7-12', '8-9', '10-11'], league: WEEK_16_GAMES },
    { week: 17, sleeper: ['1-2', '4-6', '9-11', '10-12'], league: WEEK_17_GAMES },
  ];
  for (const { week, sleeper, league } of laterWeeks) {
    test(`pairs Week ${week.toString()} by the league bracket, not by Sleeper`, async ({
      page,
    }) => {
      await routePlayoffs(page, week, {
        15: { pairs: ['3-6', '4-5'], winners: [4, 6] },
        16: { pairs: sleeper, winners: [1, 2, 3, 5, 9, 10] },
        17: { pairs: sleeper },
      });
      await page.goto('/matchups');

      const labels = page.getByTestId('matchup-card').getByText(/Matchup #/);
      await expect(labels).toHaveText(league.map((game) => `Matchup #${game}`));
      await expect(page.getByText('No matchup listed')).toHaveCount(0);
      await expect(page.getByText(/games are set once/)).toHaveCount(0);
      const seeds = league.flatMap((game) => game.split('-').map((seed) => `Seed ${seed}`));
      await expect(page.getByTestId('matchup-card').getByTestId('seed-badge')).toHaveText(seeds);

      // The bracket names the same seeds in this week's games, clear of the scores.
      await page.goto('/playoffs/live');
      const slotIds =
        week === 16
          ? ['champ_r2_g1', 'champ_r2_g2', 'keeper_m1', 'keeper_m2', 'toilet_r2_g1', 'toilet_r2_g2']
          : [
              'champ_finals',
              'champ_3rd',
              'keeper_5th_6th',
              'keeper_7th_8th',
              'toilet_finals',
              'toilet_9th_10th',
            ];
      for (const [index, slotId] of slotIds.entries()) {
        const badges = page.locator(`[data-slot-id="${slotId}"]`).getByTestId('seed-badge');
        await expect(badges).toHaveCount(2);
        const shown = (await badges.allTextContents()).map((text) => Number(text.slice(5)));
        expect(shown.sort((a, b) => a - b).join('-')).toBe(league[index]);
      }
      const overlaps = await page.getByTestId('seed-badge').evaluateAll((badges) =>
        badges
          .filter((badge) => {
            const score = badge.parentElement?.querySelector('.bracket-score');
            return (
              score == null ||
              badge.getBoundingClientRect().right > score.getBoundingClientRect().left
            );
          })
          .map((badge) => badge.textContent),
      );
      expect(overlaps).toEqual([]);

      // Cards hide whatever passes their edges, so a pushed-out score loses digits.
      if ((page.viewportSize()?.width ?? 0) >= 768) return;
      for (const width of [320, 360]) {
        await page.setViewportSize({ width, height: 800 });
        await expect(page.locator('.bracket-score', { hasText: '123.45' }).first()).toBeVisible();
        const clipped = await page.locator('.bracket-score').evaluateAll((scores) =>
          scores.flatMap((score) => {
            const text = document.createRange();
            text.selectNodeContents(score);
            const { left, right } = text.getBoundingClientRect();
            const row = score.closest('.overflow-hidden')?.getBoundingClientRect();
            return row && left >= row.left - 0.5 && right <= row.right + 0.5
              ? []
              : [score.textContent];
          }),
        );
        expect(clipped, `at ${width.toString()}px`).toEqual([]);
      }
    });
  }

  test("counts finished starters from ESPN's game status", async ({ page }) => {
    await routePlayoffs(page, 15, { 15: { pairs: ['4-5', '3-6'] } });
    // ESPN writes WSH for the team Sleeper calls WAS.
    const players = { chief: 'KC', commander: 'WAS', bill: 'BUF', jet: 'NYJ' };
    await page.route('**/v1/players/nfl', (route) =>
      route.fulfill({
        json: Object.fromEntries(
          Object.entries(players).map(([id, team]) => [id, { player_id: id, team }]),
        ),
      }),
    );
    const game = (teams: string[], completed: boolean) => ({
      competitions: [
        {
          competitors: teams.map((abbreviation) => ({ team: { abbreviation } })),
          status: { type: { completed } },
        },
      ],
    });
    await page.route('**/football/nfl/scoreboard**', (route) => {
      const thisWeek = new URL(route.request().url()).searchParams.get('week') === '15';
      return route.fulfill({
        json: { events: thisWeek ? [game(['KC', 'WSH'], true), game(['BUF', 'NYJ'], false)] : [] },
      });
    });
    const starters: Partial<Record<number, string[]>> = {
      4: ['chief', 'commander', 'bill'],
      5: ['bill', 'jet'],
    };
    await page.route(`**/league/${LEAGUE_ID}/matchups/15**`, (route) =>
      route.fulfill({
        json: mockSleeperRosters.map(({ roster_id }) => ({
          roster_id,
          matchup_id: null,
          points: 0,
          starters: starters[roster_id] ?? [],
          players: [],
        })),
      }),
    );
    await page.goto('/matchups');

    const card = page.getByTestId('matchup-card').filter({ hasText: 'Matchup #4-5' });
    await expect(card.getByText(/finished/)).toHaveText(['2/3 finished', '0/2 finished']);
    await expect(page.getByText(/starter completion is unavailable/i)).toHaveCount(0);
  });
});
