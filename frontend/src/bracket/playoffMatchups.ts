// src/bracket/playoffMatchups.ts
import type { SleeperMatchup } from '../api/sleeper';
import { PLAYOFF_WEEKS } from '../config/league';
import { PLAYOFF_ROUNDS, type PlayoffRound } from './liveBracket';
import type { BracketSlot } from './types';

/** The playoff round played in a week, or null for any other week. */
export function playoffRoundFor(week: number): PlayoffRound | null {
  const rounds = Object.keys(PLAYOFF_WEEKS) as PlayoffRound[];
  return rounds.find((round) => PLAYOFF_WEEKS[round] === week) ?? null;
}

/** A round's games whose teams are both known, in bracket order. */
export const knownGames = (slots: BracketSlot[], round: PlayoffRound): BracketSlot[] =>
  slots.filter(
    (slot) =>
      PLAYOFF_ROUNDS[round].includes(slot.round) &&
      slot.positions.every((position) => position?.teamId != null),
  );

/**
 * A playoff week's rows, paired by the given bracket games instead of Sleeper's
 * matchup ids. A team without a game gets a null id and goes last, by seed.
 */
export function rowsForGames(
  rows: SleeperMatchup[],
  games: BracketSlot[],
  seedByRoster: Map<number, number | undefined>,
): SleeperMatchup[] {
  const gameByRoster = new Map(
    games.flatMap((game, index) =>
      game.positions.map((position) => [position?.teamId, index + 1] as const),
    ),
  );
  const order = (row: SleeperMatchup) => [
    row.matchup_id ?? games.length + 1,
    seedByRoster.get(row.roster_id) ?? Number.MAX_SAFE_INTEGER,
  ];

  return rows
    .map((row) => ({ ...row, matchup_id: gameByRoster.get(row.roster_id) ?? null }))
    .sort((a, b) => {
      const [gameA, seedA] = order(a);
      const [gameB, seedB] = order(b);
      return gameA - gameB || seedA - seedB;
    });
}

/** Why a team has no Week 15 game; nothing for seeds 3-6, who always play. */
export function roundOneOffReason(seed: number): string | undefined {
  if (seed <= 2) return 'Bye to the Champ Semis';
  if (seed <= 6) return undefined;
  const bowl = seed <= 8 ? 'Middling' : 'Toilet';
  return `${bowl} Bowl starts Week ${PLAYOFF_WEEKS.round2.toString()}`;
}
