import { LFAS_HISTORY } from '../test/fixtures/lfasHistory';
import { breakTies, simulatedHeadToHead } from './tiebreakers';

type Entry = { id: number; scores?: number[]; points: number };
const inputs = {
  scoresOf: (entry: Entry) => entry.scores,
  pointsOf: (entry: Entry) => entry.points,
};
const ids = (entries: Entry[]) => entries.map((entry) => entry.id);

describe('simulatedHeadToHead', () => {
  it('counts the weeks each team outscored the other', () => {
    expect(simulatedHeadToHead([100, 90, 80], [95, 95, 80])).toBe(0);
    expect(simulatedHeadToHead([100, 90, 81], [95, 95, 80])).toBe(1);
    expect(simulatedHeadToHead([90], [95, 120])).toBe(-1);
  });
});

describe('breakTies', () => {
  it('ranks two teams by the weekly head-to-head before points', () => {
    const a = { id: 1, scores: [100, 100, 100], points: 300 };
    const b = { id: 2, scores: [101, 101, 50], points: 252 };
    expect(ids(breakTies([a, b], inputs))).toEqual([2, 1]);
  });

  it('falls back to points, then input order', () => {
    const a = { id: 1, scores: [100, 90], points: 190 };
    const b = { id: 2, scores: [90, 101], points: 191 };
    expect(ids(breakTies([a, b], inputs))).toEqual([2, 1]);
    expect(
      ids(
        breakTies(
          [
            { id: 3, points: 10 },
            { id: 4, points: 10 },
          ],
          inputs,
        ),
      ),
    ).toEqual([3, 4]);
  });

  it('decides three-way ties with the lowest scorers meeting first', () => {
    // On the weekly head-to-head B beats A, C beats B and A beats C. The two
    // lowest scorers, C and B, meet first: C wins, then loses to A, the
    // highest scorer. C then beats B for second.
    const a = { id: 1, scores: [100, 110, 125], points: 335 };
    const b = { id: 2, scores: [110, 120, 100], points: 330 };
    const c = { id: 3, scores: [120, 100, 105], points: 325 };
    expect(ids(breakTies([a, b, c], inputs))).toEqual([1, 3, 2]);
  });

  it('reproduces the 2023 playoff cut, which needs all 14 weeks', () => {
    // Shlong long (10), grantalex123 (12) and Volk Smash (5) finished 7-7.
    // Shlong long and grantalex123 made the playoffs as seeds 5 and 6.
    const season = LFAS_HISTORY[2023];
    const tied = [10, 12, 5].map((id) => {
      const team = season.find((entry) => entry.rosterId === id);
      if (!team) throw new Error(`missing roster ${id.toString()}`);
      return { id, scores: team.weeklyScores, points: team.pointsFor };
    });
    expect(ids(breakTies(tied, inputs))).toEqual([10, 12, 5]);

    // The constitution was written for 13 weeks. Counting only those would
    // have put Volk Smash in the playoffs, which is not what happened.
    const thirteenWeeks = tied.map((entry) => ({ ...entry, scores: entry.scores.slice(0, 13) }));
    expect(ids(breakTies(thirteenWeeks, inputs))[0]).toBe(5);
  });
});
