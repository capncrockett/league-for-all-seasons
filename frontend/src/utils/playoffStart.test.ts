import { mockSleeperRosters, mockSleeperRostersAfter } from '../test/fixtures/sleeper';
import { regularSeasonFinal } from './playoffStart';

describe('regularSeasonFinal', () => {
  it('waits until every team has all 14 games on record', () => {
    // The default fixtures stand at 13 games.
    expect(regularSeasonFinal(mockSleeperRosters)).toBe(false);
    expect(regularSeasonFinal(mockSleeperRostersAfter(14))).toBe(true);

    const [late, ...done] = mockSleeperRostersAfter(14);
    expect(regularSeasonFinal([mockSleeperRosters[0], ...done])).toBe(false);
    expect(regularSeasonFinal([late, ...done])).toBe(true);
  });

  it('counts ties as games and treats an empty league as not started', () => {
    const tied = mockSleeperRostersAfter(13).map((roster) => ({
      ...roster,
      settings: { ...roster.settings, ties: 1 },
    }));
    expect(regularSeasonFinal(tied)).toBe(true);
    expect(regularSeasonFinal([])).toBe(false);
  });
});
