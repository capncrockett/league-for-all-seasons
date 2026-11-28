import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  SleeperDraft,
  SleeperDraftPick,
  SleeperLeague,
  SleeperRoster,
  SleeperUser,
} from '../../frontend/src/api/sleeper.ts';
import { buildDraftHistory, type DraftHistoryDependencies } from './updateDraftHistory.ts';

const league = (id: string, season: string, previous?: string): SleeperLeague => ({
  total_rosters: 2,
  status: 'complete',
  sport: 'nfl',
  settings: {},
  season_type: 'regular',
  season,
  scoring_settings: {},
  roster_positions: [],
  name: `League ${season}`,
  league_id: id,
  draft_id: `draft-${season}`,
  previous_league_id: previous,
});

const draft = (season: string, rounds: number, status = 'complete'): SleeperDraft =>
  ({
    draft_id: `draft-${season}`,
    league_id: `league-${season}`,
    season,
    status,
    type: 'linear',
    settings: { rounds, teams: 2 },
    slot_to_roster_id: { '1': 1, '2': 2 },
  }) as SleeperDraft;

const pick = (pickNo: number, slot: number, rosterId: number): SleeperDraftPick => ({
  draft_id: 'draft',
  draft_slot: slot,
  pick_no: pickNo,
  round: Math.ceil(pickNo / 2),
  picked_by: '',
  player_id: `player-${pickNo.toString()}`,
  roster_id: rosterId,
  metadata: {
    first_name: 'First',
    last_name: `Last${pickNo.toString()}`,
    position: 'WR',
    team: 'KC',
  },
});

// Manager "alpha" renamed the team between seasons; each season keeps its own name.
const usersBySeason: Record<string, SleeperUser[]> = {
  '2025': [
    { user_id: 'a', username: 'alpha', display_name: 'Alpha', metadata: { team_name: 'New Name' } },
    { user_id: 'b', username: 'beta', display_name: 'Beta' },
  ] as SleeperUser[],
  '2024': [
    { user_id: 'a', username: 'alpha', display_name: 'Alpha', metadata: { team_name: 'Old Name' } },
    { user_id: 'b', username: 'beta', display_name: 'Beta' },
  ] as SleeperUser[],
  '2023': [
    { user_id: 'a', username: 'alpha', display_name: 'Alpha' },
    { user_id: 'b', username: 'beta', display_name: 'Beta' },
  ] as SleeperUser[],
};

const leagues = new Map([
  ['league-2026', league('league-2026', '2026', 'league-2025')],
  ['league-2025', league('league-2025', '2025', 'league-2024')],
  ['league-2024', league('league-2024', '2024', 'league-2023')],
  ['league-2023', league('league-2023', '2023')],
]);
const drafts = new Map([
  ['draft-2026', draft('2026', 2, 'drafting')],
  ['draft-2025', draft('2025', 2)],
  ['draft-2024', draft('2024', 2, 'pre_draft')],
  ['draft-2023', draft('2023', 20)],
]);
const seasonOf = (leagueId: string) => leagueId.replace('league-', '');

const fakeSleeper: DraftHistoryDependencies = {
  getLeague: (id) => Promise.resolve(leagues.get(id) ?? league(id, '0')),
  getLeagueUsers: (id) => Promise.resolve(usersBySeason[seasonOf(id)] ?? []),
  getLeagueRosters: () =>
    Promise.resolve([
      { roster_id: 1, owner_id: 'a' },
      { roster_id: 2, owner_id: 'b' },
    ] as SleeperRoster[]),
  getDraft: (id) => Promise.resolve(drafts.get(id) ?? draft('0', 1)),
  // Pick 2 was traded: slot 2 belongs to roster 2, but roster 1 made the pick.
  getDraftPicks: () => Promise.resolve([pick(2, 2, 1), pick(1, 1, 1)]),
};

describe('buildDraftHistory', () => {
  it('archives completed drafts before the current season, newest first', async () => {
    const store = await buildDraftHistory('league-2026', fakeSleeper);

    // 2026 is the live season, 2024's draft never completed, and 2023's 20-round
    // draft is the Fleaflicker roster migration.
    assert.deepEqual(
      store.seasons.map((season) => season.season),
      ['2025'],
    );
  });

  it('keeps each season’s team names and the roster that made each pick', async () => {
    const store = await buildDraftHistory('league-2026', fakeSleeper);
    const season2025 = store.seasons[0];

    assert.equal(season2025.franchises[0].teamName, 'New Name');
    assert.equal(season2025.franchises[1].teamName, 'Beta');
    assert.deepEqual(
      season2025.picks.map((archivedPick) => [
        archivedPick.pickNo,
        archivedPick.slot,
        archivedPick.rosterId,
      ]),
      [
        [1, 1, 1],
        [2, 2, 1],
      ],
    );
    assert.equal(season2025.picks[1].lastName, 'Last2');
  });

  it('skips only a long first-season draft, keeping a first-season rookie draft', async () => {
    const withRookieFirstSeason: DraftHistoryDependencies = {
      ...fakeSleeper,
      getDraft: (id) =>
        Promise.resolve(id === 'draft-2023' ? draft('2023', 4) : (drafts.get(id) ?? draft('0', 1))),
    };
    const store = await buildDraftHistory('league-2026', withRookieFirstSeason);

    assert.deepEqual(
      store.seasons.map((season) => [season.season, season.kind]),
      [
        ['2025', 'rookie'],
        ['2023', 'rookie'],
      ],
    );
  });
});
