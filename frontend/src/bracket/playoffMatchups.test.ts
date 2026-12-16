import type { SleeperMatchup } from '../api/sleeper';
import type { Team } from '../models/fantasy';
import { pairMatchups } from '../utils/sleeperTransforms';
import { buildLiveBracket } from './liveBracket';
import { knownGames, playoffRoundFor, roundOneOffReason, rowsForGames } from './playoffMatchups';

// Roster ids are 100 + seed, so a test cannot pass by mixing the two up.
const teams = Array.from(
  { length: 12 },
  (_, index) => ({ sleeperRosterId: 101 + index, seed: index + 1 }) as Team,
);
const slots = buildLiveBracket(teams, { round1: [], round2: [], finals: [] }, 15);
const rowsFrom = (ids: [seed: number, matchupId: number | null][]): SleeperMatchup[] =>
  ids.map(([seed, matchup_id]) => ({
    roster_id: 100 + seed,
    matchup_id,
    points: seed,
    starters: [],
    players: [],
  }));
const week15Games = (rows: SleeperMatchup[]) =>
  pairMatchups(15, rowsForGames(rows, knownGames(slots, 'round1'), teams)).map((game) => [
    game.rosterIdA - 100,
    game.rosterIdB === null ? null : game.rosterIdB - 100,
  ]);

const off = [1, 2, 7, 8, 9, 10, 11, 12];
const expected = [[4, 5], [3, 6], ...off.map((seed) => [seed, null])];

describe('rowsForGames', () => {
  it("drops Sleeper's Week 15 consolation games for seeds 9-12", () => {
    // The shape Sleeper returned for Week 15 of 2026.
    const rows = rowsFrom([
      [8, null],
      [1, null],
      [4, 1],
      [3, 2],
      [10, 4],
      [5, 1],
      [11, 4],
      [6, 2],
      [2, null],
      [7, null],
      [9, 5],
      [12, 5],
    ]);

    expect(week15Games(rows)).toEqual(expected);
  });

  it('uses the league bracket when Sleeper pairs teams differently', () => {
    const rows = rowsFrom([
      [3, 1],
      [5, 1],
      [4, 2],
      [6, 2],
      ...off.map((seed): [number, null] => [seed, null]),
    ]);

    expect(week15Games(rows)).toEqual(expected);
  });
});

describe('rowsForGames without Sleeper scores', () => {
  const week16 = (rows: SleeperMatchup[]) =>
    pairMatchups(16, rowsForGames(rows, knownGames(slots, 'round2'), teams))
      .filter((game) => game.rosterIdB !== null)
      .map((game) => [
        game.rosterIdA - 100,
        game.pointsA,
        (game.rosterIdB ?? 0) - 100,
        game.pointsB,
      ]);

  it('still lists every known game when the week has no rows', () => {
    expect(week16([])).toEqual([
      [9, null, 12, null],
      [10, null, 11, null],
    ]);
  });

  it('keeps a game whole when one of its teams has no row', () => {
    expect(week16(rowsFrom([9, 10, 11].map((seed): [number, null] => [seed, null])))).toEqual([
      [9, 9, 12, null],
      [10, 10, 11, 11],
    ]);
  });
});

describe('playoffRoundFor', () => {
  it('covers Weeks 15-17 only', () => {
    expect([14, 15, 16, 17, 18].map(playoffRoundFor)).toEqual([
      null,
      'round1',
      'round2',
      'finals',
      null,
    ]);
  });
});

describe('roundOneOffReason', () => {
  it.each([
    [1, 'Bye to the Champ Semis'],
    [2, 'Bye to the Champ Semis'],
    [3, undefined],
    [6, undefined],
    [7, 'Middling Bowl starts Week 16'],
    [8, 'Middling Bowl starts Week 16'],
    [9, 'Toilet Bowl starts Week 16'],
    [12, 'Toilet Bowl starts Week 16'],
  ])('explains why seed %i is off, if it is', (seed, reason) => {
    expect(roundOneOffReason(seed)).toBe(reason);
  });
});
