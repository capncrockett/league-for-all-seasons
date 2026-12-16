import type { SleeperMatchup } from '../api/sleeper';
import type { Team } from '../models/fantasy';
import { buildLiveBracket, currentPlayoffWeek } from './liveBracket';

// Roster ids are 100 + seed, so a test cannot pass by mixing the two up.
const teams = Array.from(
  { length: 12 },
  (_, index) => ({ sleeperRosterId: 101 + index, seed: index + 1 }) as Team,
);
const week15 = (points: Record<number, number>): SleeperMatchup[] =>
  Object.entries(points).map(([seed, score]) => ({
    roster_id: 100 + Number(seed),
    matchup_id: null,
    points: score,
    starters: [],
    players: [],
  }));
const seedsIn = (round1: SleeperMatchup[], slotId: string) =>
  buildLiveBracket(teams, { round1, round2: [], finals: [] }, 16)
    .find((slot) => slot.id === slotId)
    ?.positions.map((position) => position?.seed);

describe('buildLiveBracket', () => {
  it('leaves a game undecided while one of its scores is missing', () => {
    // Seed 6 has no score, so nobody moves on from 3 v 6.
    const round1 = week15({ 3: 90, 4: 80, 5: 70 });

    expect(seedsIn(round1, 'champ_r2_g1')).toEqual([1, 4]);
    expect(seedsIn(round1, 'champ_r2_g2')).toEqual([2, undefined]);
    expect(seedsIn(round1, 'keeper_m2')).toEqual([undefined, 7]);
  });

  it('gives a tied game to the better seed', () => {
    const round1 = week15({ 3: 90, 6: 90, 4: 80, 5: 80 });

    expect(seedsIn(round1, 'champ_r2_g1')).toEqual([1, 4]);
    expect(seedsIn(round1, 'champ_r2_g2')).toEqual([2, 3]);
    expect(seedsIn(round1, 'keeper_m1')).toEqual([5, 8]);
    expect(seedsIn(round1, 'keeper_m2')).toEqual([6, 7]);
  });
});

describe('currentPlayoffWeek', () => {
  it('treats every playoff week as over once the NFL regular season ends', () => {
    expect(currentPlayoffWeek('regular', 16)).toBe(16);
    expect(currentPlayoffWeek('post', 1)).toBe(18);
    expect(currentPlayoffWeek('off', 0)).toBe(18);
  });
});
