import type { SleeperMatchup, SleeperPlayoffMatchup } from '../api/sleeper';
import type { Team } from '../models/fantasy';
import { buildLiveBracket, currentPlayoffWeek } from './liveBracket';

// Roster ids are 100 + seed, so a test cannot pass by mixing the two up.
const teams = Array.from(
  { length: 12 },
  (_, index) => ({ sleeperRosterId: 101 + index, seed: index + 1 }) as Team,
);
const scores = (points: Record<number, number>): SleeperMatchup[] =>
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
const WEEK_15 = scores({ 3: 90, 6: 100, 4: 80, 5: 70 });
const POSTED_SEMIS: SleeperPlayoffMatchup[] = [
  { r: 2, m: 4, t1: 106, t2: 102 },
  { r: 2, m: 5, t1: 103, t2: 105, p: 5 },
  { r: 2, m: 3, t1: 101, t2: 104 },
];

describe('buildLiveBracket', () => {
  it('moves nobody on from Champ Round 1 until both games are scored', () => {
    // 3 v 6 can still change where the winner and loser of 4 v 5 go.
    const round1 = scores({ 3: 90, 4: 80, 5: 70 });

    expect(seedsIn(round1, 'champ_r2_g1')).toEqual([1, undefined]);
    expect(seedsIn(round1, 'champ_r2_g2')).toEqual([2, undefined]);
    expect(seedsIn(round1, 'keeper_m1')).toEqual([undefined, 8]);
    expect(seedsIn(round1, 'keeper_m2')).toEqual([undefined, 7]);
    expect(seedsIn(WEEK_15, 'champ_r2_g1')).toEqual([1, 6]);
    expect(seedsIn(WEEK_15, 'keeper_m1')).toEqual([3, 8]);
  });

  it("never uses an earlier round's score in a later round", () => {
    // Seed 6 has no Week 16 score, and its Week 15 score would have won.
    const slots = buildLiveBracket(
      teams,
      { round1: WEEK_15, round2: scores({ 1: 65, 2: 85, 4: 70 }), finals: [] },
      17,
    );
    const positions = (id: string) => slots.find((slot) => slot.id === id)?.positions;

    expect(positions('champ_r2_g1')?.map((p) => [p?.seed, p?.currentPoints])).toEqual([
      [1, 65],
      [6, undefined],
    ]);
    // Only 2 v 4 is decided. Its teams have no finals scores yet.
    expect(positions('champ_finals')?.filter(Boolean)).toMatchObject([{ seed: 2 }]);
    expect(positions('champ_3rd')?.filter(Boolean)).toMatchObject([{ seed: 4 }]);
    expect(positions('champ_finals')?.map((p) => p?.currentPoints)).toEqual([undefined, undefined]);
  });

  it('uses both posted Champ semifinals even when Week 15 scores are missing', () => {
    const rows = { round1: [], round2: scores({ 1: 65, 2: 85, 4: 70, 6: 80 }), finals: [] };
    const seedsInSlot = (id: string, week: number) =>
      buildLiveBracket(teams, rows, week, POSTED_SEMIS)
        .find((slot) => slot.id === id)
        ?.positions.map((position) => position?.seed);

    expect(seedsInSlot('champ_r2_g1', 15)).toEqual([1, undefined]);
    expect(seedsInSlot('champ_r2_g1', 16)).toEqual([1, 4]);
    expect(seedsInSlot('champ_r2_g2', 16)).toEqual([2, 6]);
    expect(seedsInSlot('keeper_m1', 16)).toEqual([3, 8]);
    expect(seedsInSlot('keeper_m2', 16)).toEqual([5, 7]);
    expect(seedsInSlot('toilet_r2_g1', 16)).toEqual([9, 12]);
    expect(seedsInSlot('toilet_r2_g2', 16)).toEqual([10, 11]);
    expect(seedsInSlot('champ_finals', 17)).toEqual([4, 2]);
    expect(seedsInSlot('champ_3rd', 17)).toEqual([1, 6]);
  });

  it('keeps the calculated pairings if the two posted opponents came from one game', () => {
    const inconsistent = [
      { r: 2, m: 3, t1: 101, t2: 103 },
      { r: 2, m: 4, t1: 102, t2: 106 },
    ];
    const slots = buildLiveBracket(
      teams,
      { round1: WEEK_15, round2: [], finals: [] },
      16,
      inconsistent,
    );
    expect(slots.find((slot) => slot.id === 'champ_r2_g1')?.positions.map((p) => p?.seed)).toEqual([
      1, 6,
    ]);
  });

  it('gives a tied game to the better seed', () => {
    const round1 = scores({ 3: 90, 6: 90, 4: 80, 5: 80 });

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
