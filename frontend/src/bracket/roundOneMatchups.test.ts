import type { SleeperMatchup } from '../api/sleeper';
import type { Team } from '../models/fantasy';
import { pairMatchups } from '../utils/sleeperTransforms';
import { leagueRoundOneRows, roundOneOffReason } from './roundOneMatchups';

// Roster ids are 100 + seed, so a test cannot pass by mixing the two up.
const teams = Array.from(
  { length: 12 },
  (_, index) => ({ sleeperRosterId: 101 + index, seed: index + 1 }) as Team,
);
const row = (seed: number, matchup_id: number | null): SleeperMatchup => ({
  roster_id: 100 + seed,
  matchup_id,
  points: seed,
  starters: [],
  players: [],
});
const gamesFrom = (rows: SleeperMatchup[]) =>
  pairMatchups(15, leagueRoundOneRows(rows, teams)).map((game) => [
    game.rosterIdA - 100,
    game.rosterIdB === null ? null : game.rosterIdB - 100,
  ]);

const off = [1, 2, 7, 8, 9, 10, 11, 12].map((seed) => [seed, null]);

describe('leagueRoundOneRows', () => {
  it("drops Sleeper's Week 15 consolation games for seeds 9-12", () => {
    // The shape Sleeper returned for Week 15 of 2026.
    const rows = [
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
    ].map(([seed, id]) => row(seed as number, id));

    expect(gamesFrom(rows)).toEqual([[3, 6], [4, 5], ...off]);
  });

  it('uses the league seeds when Sleeper pairs the Champ Bowl differently', () => {
    const rows = [[3, 1], [5, 1], [4, 2], [6, 2], ...off.map(([seed]) => [seed, null])].map(
      ([seed, id]) => row(seed as number, id),
    );

    expect(gamesFrom(rows)).toEqual([[3, 6], [4, 5], ...off]);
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
