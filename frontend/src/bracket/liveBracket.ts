// src/bracket/liveBracket.ts
//
// Live Playoffs and Matchups share this bracket. The posted Sleeper Champ
// semifinals take priority. LFAS pairs the Middling and Toilet bowls.

import type { SleeperMatchup, SleeperPlayoffMatchup } from '../api/sleeper';
import { PLAYOFF_WEEKS } from '../config/league';
import type { Team } from '../models/fantasy';
import { applyMatchupScoresToBracket } from '../utils/applyMatchupScores';
import { assignSeedsToBracketSlots } from './seedAssignment';
import { applyGameOutcomesToBracket, CHAMP_ROUND_ONE, type BracketGameOutcome } from './state';
import type { BracketRound, BracketSlot, BracketTeamRef } from './types';

export type PlayoffRound = keyof typeof PLAYOFF_WEEKS;

/** The bracket rounds played in each playoff week. */
export const PLAYOFF_ROUNDS: Record<PlayoffRound, BracketRound[]> = {
  round1: ['champ_round_1', 'toilet_round_1'],
  round2: ['champ_round_2', 'toilet_round_2', 'keeper_main'],
  finals: ['champ_finals', 'champ_misc', 'toilet_finals', 'toilet_misc', 'keeper_misc'],
};

/**
 * The week to resolve the bracket by. Outside the NFL regular season Sleeper's
 * week no longer lines up with the playoff weeks, which are all over by then.
 */
export const currentPlayoffWeek = (seasonType: string, displayWeek: number): number =>
  seasonType === 'regular' ? displayWeek : PLAYOFF_WEEKS.finals + 1;

/**
 * Seeds the bracket, adds each week's scores, and moves teams on. A round's
 * winners move on once the next week begins, when its scores are final.
 * Resolving it sooner would advance teams on a 0-0 tie.
 */
export function buildLiveBracket(
  seededTeams: Team[],
  rows: Record<PlayoffRound, SleeperMatchup[]>,
  currentWeek: number,
  winnersBracket: SleeperPlayoffMatchup[] = [],
): BracketSlot[] {
  const seedByRoster = new Map(seededTeams.map((team) => [team.sleeperRosterId, team.seed]));
  const withScores = (slots: BracketSlot[], round: PlayoffRound) =>
    applyMatchupScoresToBracket(slots, rows[round], { rounds: PLAYOFF_ROUNDS[round] });

  let slots = withScores(assignSeedsToBracketSlots(seededTeams), 'round1');
  if (currentWeek >= PLAYOFF_WEEKS.round2) {
    slots =
      applyPostedChampSemifinals(slots, winnersBracket) ??
      resolveRound(slots, 'round1', seedByRoster);
  }
  slots = withScores(slots, 'round2');
  if (currentWeek >= PLAYOFF_WEEKS.finals) {
    slots = resolveRound(slots, 'round2', seedByRoster);
  }
  return withScores(slots, 'finals');
}

/**
 * Apply the two posted Champ games together. A valid round has both bye teams
 * and one winner from each opening game. That also identifies the two incoming
 * Middling teams when a Week 15 score is missing.
 */
function applyPostedChampSemifinals(
  slots: BracketSlot[],
  winnersBracket: SleeperPlayoffMatchup[],
): BracketSlot[] | undefined {
  const posted = winnersBracket.filter(({ r, p }) => r === 2 && p == null);
  if (posted.length !== 2) return;

  const opponentByTeamId = new Map<number, number>();
  for (const { t1, t2 } of posted) {
    if (typeof t1 !== 'number' || typeof t2 !== 'number') return;
    opponentByTeamId.set(t1, t2);
    opponentByTeamId.set(t2, t1);
  }
  if (opponentByTeamId.size !== 4) return;

  const openingGames = slots.filter((slot) => CHAMP_ROUND_ONE.includes(slot.id));
  const openingTeams = openingGames.flatMap(({ positions }) => positions);
  const postedOpponents = new Map<BracketSlot['id'], BracketTeamRef>();
  for (const slot of slots.filter(({ round }) => round === 'champ_round_2')) {
    const byeId = slot.positions[0]?.teamId;
    const opponentId = byeId == null ? undefined : opponentByTeamId.get(byeId);
    if (opponentId == null) return;
    const opponent = openingTeams.find((team) => team?.teamId === opponentId);
    if (!opponent) return;
    postedOpponents.set(slot.id, opponent);
  }

  const outcomes: BracketGameOutcome[] = [];
  for (const {
    id,
    positions: [a, b],
  } of openingGames) {
    const aAdvances = a?.teamId != null && opponentByTeamId.has(a.teamId);
    const bAdvances = b?.teamId != null && opponentByTeamId.has(b.teamId);
    if (aAdvances === bAdvances) return;
    outcomes.push({ slotId: id, winnerIndex: aAdvances ? 0 : 1 });
  }

  return applyGameOutcomesToBracket(slots, outcomes).map((slot) => {
    const opponent = postedOpponents.get(slot.id);
    return opponent ? { ...slot, positions: [slot.positions[0], opponent] } : slot;
  });
}

/**
 * Moves on both teams of every scored game in a round. A tie goes to the better
 * seed. Champ Round 1 moves on only as a whole: the semis are reseeded, so its
 * second result can change where the first one's teams go.
 */
function resolveRound(
  slots: BracketSlot[],
  round: PlayoffRound,
  seedByRoster: Map<number, number | undefined>,
): BracketSlot[] {
  const outcomes = slots
    .filter((slot) => PLAYOFF_ROUNDS[round].includes(slot.round))
    .flatMap((slot): BracketGameOutcome[] => {
      const [a, b] = slot.positions;
      if (a?.teamId == null || b?.teamId == null) return [];
      if (a.currentPoints == null || b.currentPoints == null) return [];
      if (a.currentPoints !== b.currentPoints) {
        return [{ slotId: slot.id, winnerIndex: a.currentPoints > b.currentPoints ? 0 : 1 }];
      }
      const seedA = a.seed ?? seedByRoster.get(a.teamId) ?? Infinity;
      const seedB = b.seed ?? seedByRoster.get(b.teamId) ?? Infinity;
      return [{ slotId: slot.id, winnerIndex: seedA <= seedB ? 0 : 1 }];
    });

  const decided = new Set(outcomes.map((outcome) => outcome.slotId));
  if (round === 'round1' && !CHAMP_ROUND_ONE.every((id) => decided.has(id))) return slots;
  return applyGameOutcomesToBracket(slots, outcomes);
}
