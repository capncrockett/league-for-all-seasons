// Replays the completed Sleeper seasons through the seeding and bracket rules
// and checks them against what the league actually played. Rosters are
// Sleeper roster ids; see the playoff-seeding investigation for the sources.

import { applyGameOutcomesToBracket, type BracketGameOutcome } from '../bracket/state';
import { assignSeedsToBracketSlots } from '../bracket/seedAssignment';
import type { BracketSlot, BracketSlotId } from '../bracket/types';
import type { Team } from '../models/fantasy';
import { LFAS_HISTORY } from '../test/fixtures/lfasHistory';
import { computeSeeds } from './sleeperTransforms';

type Season = keyof typeof LFAS_HISTORY;

const seededTeams = (season: Season): Team[] => {
  const history = LFAS_HISTORY[season];
  const teams: Team[] = history.map((team) => ({
    teamName: `Roster ${team.rosterId.toString()}`,
    ownerDisplayName: '',
    teamAvatarUrl: null,
    userAvatarUrl: null,
    sleeperRosterId: team.rosterId,
    sleeperUserId: team.rosterId.toString(),
    divisionId: team.divisionId,
    record: { wins: team.wins, losses: team.losses, ties: team.ties },
    pointsFor: team.pointsFor,
    pointsAgainst: 0,
    rank: 0,
  }));
  const weekly = new Map(history.map((team) => [team.rosterId, team.weeklyScores]));
  return computeSeeds(teams, weekly);
};

/** The bracket after Champ Round 1, played with each season's Week 15 scores. */
const afterChampRoundOne = (season: Season): BracketSlot[] => {
  const week15 = new Map(
    LFAS_HISTORY[season].map((team) => [team.rosterId, team.playoffScores[0]]),
  );
  const slots = assignSeedsToBracketSlots(seededTeams(season)).map((slot) => ({
    ...slot,
    positions: slot.positions.map((position) =>
      position?.teamId == null
        ? position
        : { ...position, currentPoints: week15.get(position.teamId) },
    ) as BracketSlot['positions'],
  }));
  const outcomes = (['champ_r1_g1', 'champ_r1_g2'] as const).map((slotId): BracketGameOutcome => {
    const [top, bottom] = slots.find((slot) => slot.id === slotId)?.positions ?? [];
    return {
      slotId,
      winnerIndex: (top?.currentPoints ?? 0) >= (bottom?.currentPoints ?? 0) ? 0 : 1,
    };
  });
  return applyGameOutcomesToBracket(slots, outcomes);
};

const rostersIn = (slots: BracketSlot[], slotId: BracketSlotId) =>
  slots.find((slot) => slot.id === slotId)?.positions.map((position) => position?.teamId);

describe('league rules against completed seasons', () => {
  it.each([
    // Seeds 1-8. Division winners take 1-3, everyone else goes by record.
    [2023, [1, 7, 6, 2, 10, 12, 5, 4]],
    [2024, [10, 2, 8, 5, 1, 9, 6, 7]],
    // In 2025 a points-for 6th seed would have taken roster 1 (7-7) over roster 2 (8-6).
    [2025, [10, 9, 6, 8, 5, 2, 1, 12]],
  ] as const)('seeds %i as the league did', (season, seeds) => {
    expect(
      seededTeams(season)
        .slice(0, 8)
        .map((team) => team.sleeperRosterId),
    ).toEqual(seeds);
  });

  it('seeds the 2025 Toilet Bowl as the commissioner bracket did', () => {
    expect(
      seededTeams(2025)
        .slice(8)
        .map((team) => team.sleeperRosterId),
    ).toEqual([3, 4, 11, 7]);
  });

  it.each([
    // Seed 1 plays the lowest seed left. Fixed routing gets 2023 and 2024 wrong.
    [2023, [1, 12], [7, 2]],
    [2024, [10, 9], [2, 1]],
    [2025, [10, 5], [9, 6]],
  ] as const)('reseeds the %i Champ semifinals', (season, semi1, semi2) => {
    const slots = afterChampRoundOne(season);
    expect(rostersIn(slots, 'champ_r2_g1')).toEqual(semi1);
    expect(rostersIn(slots, 'champ_r2_g2')).toEqual(semi2);
  });

  it.each([
    // The higher-scoring Champ Round 1 loser plays seed 8, the other seed 7.
    // 2023's next draft fits more than one pairing, so it is not checked here.
    [2024, [8, 7], [5, 6]],
    [2025, [8, 12], [2, 1]],
  ] as const)('pairs the %i Middling semifinals', (season, semi1, semi2) => {
    const slots = afterChampRoundOne(season);
    expect(rostersIn(slots, 'keeper_m1')).toEqual(semi1);
    expect(rostersIn(slots, 'keeper_m2')).toEqual(semi2);
  });
});
