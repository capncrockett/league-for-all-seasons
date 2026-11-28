import {
  findMatchupForTeam,
  getLatestCompletedWeek,
  getMatchupMarginsForWeek,
  getStoredMatchups,
  selectMatchupsForScope,
} from './matchupHistory';
import type { StoredMatchup } from './matchupHistoryTypes';

const row = (overrides: Partial<StoredMatchup>): StoredMatchup => ({
  leagueId: 'league-2025',
  season: 2025,
  week: 1,
  team: 'Alpha',
  opponent: 'Beta',
  pointsFor: 100,
  pointsAgainst: 90,
  margin: 10,
  finished: true,
  ...overrides,
});

describe('matchupHistory scoping', () => {
  // Week numbers repeat every season; each Sleeper dynasty season is its own league.
  const history: StoredMatchup[] = [
    row({ leagueId: 'league-2023', season: 2023, week: 1, margin: 23 }),
    row({ leagueId: 'league-2025', season: 2025, week: 1, margin: 25 }),
    row({ leagueId: 'league-2025', season: 2025, week: 3, margin: 5, finished: false }),
    row({ leagueId: 'league-other', season: 2025, week: 1, margin: 99 }),
  ];

  it('selects only the requested league season', () => {
    const scoped = selectMatchupsForScope(history, { leagueId: 'league-2025', season: 2025 });

    expect(scoped.map((matchup) => matchup.margin)).toEqual([25, 5]);
  });

  it('keeps week margins and latest completed week inside the scope', () => {
    const scoped = selectMatchupsForScope(history, { leagueId: 'league-2025', season: 2025 });

    expect(getMatchupMarginsForWeek(1, scoped).get('Alpha')).toBe(25);
    expect(getLatestCompletedWeek(scoped)).toBe(1);
  });

  it('returns nothing for a season without stored history', () => {
    expect(selectMatchupsForScope(history, { leagueId: 'league-2026', season: 2026 })).toEqual([]);
  });

  it('reads the checked-in store one season at a time', () => {
    const scope = { leagueId: '980544337282936832', season: 2023 };
    const stored = getStoredMatchups(scope);

    expect(stored.length).toBeGreaterThan(0);
    expect(stored.every((m) => m.leagueId === scope.leagueId && m.season === 2023)).toBe(true);
  });
});

describe('matchupHistory store', () => {
  it('normalizes names when building margins', () => {
    const sample: StoredMatchup[] = [
      {
        leagueId: 'league-a',
        season: 2025,
        week: 1,
        team: "Big Ol' TDs",
        opponent: 'Opponent',
        pointsFor: 100,
        pointsAgainst: 90,
        margin: 10,
        finished: true,
      },
    ];

    const margins = getMatchupMarginsForWeek(1, sample);
    expect(margins.get("Big Ol' TDs")).toBeDefined();
    expect(margins.get("big ol' tds")).toEqual(margins.get("Big Ol' TDs"));
  });

  it('finds matchups by week and falls back to earliest entry', () => {
    const sample: StoredMatchup[] = [
      {
        leagueId: 'league-a',
        season: 2025,
        week: 1,
        team: 'Alpha',
        opponent: 'Beta',
        pointsFor: 100,
        pointsAgainst: 90,
        margin: 10,
        finished: true,
      },
      {
        leagueId: 'league-a',
        season: 2025,
        week: 2,
        team: 'Gamma',
        opponent: 'Beta',
        pointsFor: 101,
        pointsAgainst: 110,
        margin: -9,
        finished: true,
      },
      {
        leagueId: 'league-a',
        season: 2025,
        week: 1,
        team: 'Beta',
        opponent: 'Alpha',
        pointsFor: 90,
        pointsAgainst: 100,
        margin: -10,
        finished: true,
      },
      {
        leagueId: 'league-a',
        season: 2025,
        week: 2,
        team: 'Beta',
        opponent: 'Gamma',
        pointsFor: 110,
        pointsAgainst: 101,
        margin: 9,
        finished: true,
      },
    ];

    expect(findMatchupForTeam('beta', { week: 1, matchups: sample })?.opponent).toBe('Alpha');
    expect(findMatchupForTeam('beta', { matchups: sample })?.week).toBe(1);
  });

  it('ignores unfinished weeks when determining latest completed week', () => {
    const base: StoredMatchup[] = [
      {
        leagueId: 'league-a',
        season: 2025,
        week: 1,
        team: 'Alpha',
        opponent: 'Beta',
        pointsFor: 100,
        pointsAgainst: 90,
        margin: 10,
        finished: true,
      },
      {
        leagueId: 'league-a',
        season: 2025,
        week: 1,
        team: 'Beta',
        opponent: 'Alpha',
        pointsFor: 90,
        pointsAgainst: 100,
        margin: -10,
        finished: true,
      },
      {
        leagueId: 'league-a',
        season: 2025,
        week: 2,
        team: 'Gamma',
        opponent: 'Delta',
        pointsFor: 110,
        pointsAgainst: 105,
        margin: 5,
        finished: true,
      },
      {
        leagueId: 'league-a',
        season: 2025,
        week: 2,
        team: 'Delta',
        opponent: 'Gamma',
        pointsFor: 105,
        pointsAgainst: 110,
        margin: -5,
        finished: true,
      },
      {
        leagueId: 'league-a',
        season: 2025,
        week: 3,
        team: 'Alpha',
        opponent: 'Gamma',
        pointsFor: 95,
        pointsAgainst: 100,
        margin: -5,
        finished: false,
      },
      {
        leagueId: 'league-a',
        season: 2025,
        week: 3,
        team: 'Gamma',
        opponent: 'Alpha',
        pointsFor: 100,
        pointsAgainst: 95,
        margin: 5,
        finished: false,
      },
    ];

    expect(getLatestCompletedWeek(base)).toBe(2);

    const completedWeek = base.map((matchup) =>
      matchup.week === 3 ? { ...matchup, finished: true } : matchup,
    );
    expect(getLatestCompletedWeek(completedWeek)).toBe(3);
  });
});
