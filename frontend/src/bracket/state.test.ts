import type { Team } from '../models/fantasy';
import { assignSeedsToBracketSlots } from './seedAssignment';
import { applyGameOutcomesToBracket, type BracketGameOutcome } from './state';
import type { BracketSlot, BracketSlotId } from './types';

// Roster id = seed, so the expectations read as seeds.
const teams: Team[] = Array.from({ length: 12 }, (_, index) => ({
  teamName: `Seed ${(index + 1).toString()}`,
  ownerDisplayName: '',
  teamAvatarUrl: null,
  userAvatarUrl: null,
  sleeperRosterId: index + 1,
  sleeperUserId: (index + 1).toString(),
  divisionId: null,
  record: { wins: 12 - index, losses: index + 1, ties: 0 },
  pointsFor: 0,
  pointsAgainst: 0,
  rank: index + 1,
  seed: index + 1,
}));

/** Seeded bracket with Champ Round 1 scores by seed. */
const withRoundOneScores = (scores: Record<number, number>): BracketSlot[] =>
  assignSeedsToBracketSlots(teams).map((slot) => ({
    ...slot,
    positions: slot.positions.map((position) =>
      position?.teamId == null || !(position.teamId in scores)
        ? position
        : { ...position, currentPoints: scores[position.teamId] },
    ) as BracketSlot['positions'],
  }));

const seedsIn = (slots: BracketSlot[], slotId: BracketSlotId) =>
  slots.find((slot) => slot.id === slotId)?.positions.map((position) => position?.teamId);

// Champ R1 G1 is 4 v 5 and G2 is 3 v 6; winnerIndex 1 is the 5 or 6 seed.
const upsets: BracketGameOutcome[] = [
  { slotId: 'champ_r1_g1', winnerIndex: 1 },
  { slotId: 'champ_r1_g2', winnerIndex: 1 },
];

describe('applyGameOutcomesToBracket after Champ Round 1', () => {
  it('gives seed 1 the lowest seed left, whether the games arrive together or apart', () => {
    const slots = withRoundOneScores({ 3: 90, 4: 100, 5: 110, 6: 120 });
    const together = applyGameOutcomesToBracket(slots, upsets);
    const apart = upsets.reduce(
      (current, outcome) => applyGameOutcomesToBracket(current, [outcome]),
      slots,
    );

    for (const result of [together, apart]) {
      expect(seedsIn(result, 'champ_r2_g1')).toEqual([1, 6]);
      expect(seedsIn(result, 'champ_r2_g2')).toEqual([2, 5]);
      // Seed 3 plays seed 8 even though seed 4 outscored it, 100 to 90.
      expect(seedsIn(result, 'keeper_m1')).toEqual([3, 8]);
      expect(seedsIn(result, 'keeper_m2')).toEqual([4, 7]);
    }
  });

  it.each([
    // [winner of 4 v 5, winner of 3 v 6], then seed 8's and seed 7's opponents.
    [4, 3, 5, 6],
    [4, 6, 3, 5],
    [5, 3, 4, 6],
    [5, 6, 3, 4],
  ])('when %i and %i win, seed 8 plays %i and seed 7 plays %i', (g1, g2, vsEight, vsSeven) => {
    const result = applyGameOutcomesToBracket(assignSeedsToBracketSlots(teams), [
      { slotId: 'champ_r1_g1', winnerIndex: g1 === 4 ? 0 : 1 },
      { slotId: 'champ_r1_g2', winnerIndex: g2 === 3 ? 0 : 1 },
    ]);
    expect(seedsIn(result, 'keeper_m1')).toEqual([vsEight, 8]);
    expect(seedsIn(result, 'keeper_m2')).toEqual([vsSeven, 7]);
  });
});
