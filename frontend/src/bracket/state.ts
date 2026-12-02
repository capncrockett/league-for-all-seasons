// src/bracket/state.ts

import type { BracketSlotId, BracketSlot } from './types';
import { ROUTING_RULES } from './routingRules';
import type { BracketRoutingRule } from './types';

export interface BracketGameOutcome {
  /** Slot where the game was played. */
  slotId: BracketSlotId;
  /** Index of the winner in that slot's positions: 0 = top/left, 1 = bottom/right. */
  winnerIndex: 0 | 1;
}

/**
 * Apply a set of game outcomes to a bracket using the routing rules, then
 * reseed the Champ and Middling semis once Champ Round 1 is decided.
 *
 * This does NOT decide who wins — you tell it who won each from-slot,
 * and it will:
 *  - find the routing rule for that slot
 *  - copy the winner into the target winner slot/index
 *  - copy the loser into the target loser slot/index (if configured)
 *
 * It returns a NEW array of BracketSlot, leaving the input untouched.
 */
export function applyGameOutcomesToBracket(
  slots: BracketSlot[],
  outcomes: BracketGameOutcome[],
  rules: BracketRoutingRule[] = ROUTING_RULES,
): BracketSlot[] {
  // Make a mutable clone of slots, including a shallow copy of positions
  const nextSlots = slots.map((slot) => ({
    ...slot,
    positions: [...slot.positions] as typeof slot.positions,
  }));

  const slotById = new Map<BracketSlotId, BracketSlot>();
  nextSlots.forEach((slot) => {
    slotById.set(slot.id, slot);
  });

  const ruleByFromId = new Map<BracketSlotId, BracketRoutingRule>();
  rules.forEach((rule) => {
    ruleByFromId.set(rule.fromSlotId, rule);
  });

  for (const outcome of outcomes) {
    const fromSlot = slotById.get(outcome.slotId);
    if (!fromSlot) continue;

    const routingRule = ruleByFromId.get(outcome.slotId);
    if (!routingRule) continue;

    const winnerRef = fromSlot.positions[outcome.winnerIndex];
    const loserIndex: 0 | 1 = outcome.winnerIndex === 0 ? 1 : 0;
    const loserRef = fromSlot.positions[loserIndex];

    // Route winner
    if (winnerRef && routingRule.winnerGoesTo) {
      const target = slotById.get(routingRule.winnerGoesTo.slotId);
      if (target) {
        const idx = routingRule.winnerGoesTo.positionIndex;
        const newPositions = [...target.positions] as typeof target.positions;

        newPositions[idx] = {
          // keep any existing metadata on the target position (if needed)
          ...(newPositions[idx] ?? {}),
          ...winnerRef,
        };

        target.positions = newPositions;
      }
    }

    // Route loser
    if (loserRef && routingRule.loserGoesTo) {
      const target = slotById.get(routingRule.loserGoesTo.slotId);
      if (target) {
        const idx = routingRule.loserGoesTo.positionIndex;
        const newPositions = [...target.positions] as typeof target.positions;

        newPositions[idx] = {
          ...(newPositions[idx] ?? {}),
          ...loserRef,
        };

        target.positions = newPositions;
      }
    }

    if (CHAMP_ROUND_ONE.includes(outcome.slotId)) reseedAfterChampRoundOne(slotById);
  }

  return nextSlots;
}

const CHAMP_ROUND_ONE: BracketSlotId[] = ['champ_r1_g1', 'champ_r1_g2'];

/**
 * Champ Round 1 can't feed the next round through fixed routing alone. The
 * routing rules place each Round 1 team first; once both games are decided,
 * this swaps them into their real games:
 * - Champ semis are reseeded: seed 1 plays the lowest seed left, seed 2 the
 *   other winner.
 * - Middling semis: the two Round 1 losers are ranked by their Round 1
 *   scores, ties to the better seed. The higher scorer plays seed 8 and the
 *   other plays seed 7. Seed 7 stays ahead of seed 8 for now; whether their
 *   own scores that week should swap them is with the commissioners (#65).
 */
function reseedAfterChampRoundOne(slotById: Map<BracketSlotId, BracketSlot>): void {
  const semi1 = slotById.get('champ_r2_g1');
  const semi2 = slotById.get('champ_r2_g2');
  const winnerA = semi1?.positions[1];
  const winnerB = semi2?.positions[1];
  if (semi1 && semi2 && winnerA?.seed != null && winnerB?.seed != null) {
    // Seed 1's opponent must be the lower (higher-numbered) seed.
    if (winnerA.seed < winnerB.seed) swapPositions(semi1, semi2, 1);
  }

  const middling1 = slotById.get('keeper_m1');
  const middling2 = slotById.get('keeper_m2');
  const loserA = middling1?.positions[0];
  const loserB = middling2?.positions[0];
  if (!middling1 || !middling2 || loserA?.teamId == null || loserB?.teamId == null) return;
  const scoreA = roundOneScore(slotById, loserA.teamId);
  const scoreB = roundOneScore(slotById, loserB.teamId);
  if (scoreA == null || scoreB == null) return;
  const bRanksHigher =
    scoreB > scoreA ||
    (scoreB === scoreA && loserA.seed != null && loserB.seed != null && loserB.seed < loserA.seed);
  if (bRanksHigher) swapPositions(middling1, middling2, 0);
}

/** A team's score in its Champ Round 1 game, live or projected. */
function roundOneScore(
  slotById: Map<BracketSlotId, BracketSlot>,
  teamId: number,
): number | undefined {
  for (const slotId of CHAMP_ROUND_ONE) {
    const position = slotById
      .get(slotId)
      ?.positions.find((candidate) => candidate?.teamId === teamId);
    if (position) return position.currentPoints ?? position.projectedPoints;
  }
  return undefined;
}

function swapPositions(a: BracketSlot, b: BracketSlot, index: 0 | 1): void {
  const nextA = [...a.positions] as BracketSlot['positions'];
  const nextB = [...b.positions] as BracketSlot['positions'];
  nextA[index] = b.positions[index];
  nextB[index] = a.positions[index];
  a.positions = nextA;
  b.positions = nextB;
}
