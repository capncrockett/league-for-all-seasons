// src/bracket/playoffMatchups.ts
import type { SleeperMatchup } from '../api/sleeper';
import { PLAYOFF_WEEKS } from '../config/league';
import type { Team, WeekRow } from '../models/fantasy';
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
 * matchup ids. Every seeded team gets a row, so a game still shows when Sleeper
 * has no scores for it. Teams without a game get a null id and go last, by seed.
 */
export function rowsForGames(
  rows: SleeperMatchup[],
  games: BracketSlot[],
  seededTeams: Team[],
): WeekRow[] {
  const rowByRoster = new Map(rows.map((row) => [row.roster_id, row]));
  const teamIds = [...seededTeams]
    .sort((a, b) => (a.seed ?? Infinity) - (b.seed ?? Infinity))
    .map((team) => team.sleeperRosterId);
  const rowFor = (teamId: number, matchupId: number | null): WeekRow => ({
    ...(rowByRoster.get(teamId) ?? { roster_id: teamId, points: null, starters: [], players: [] }),
    matchup_id: matchupId,
  });

  const gameRows = games.flatMap((game, index) =>
    teamIds
      .filter((teamId) => game.positions.some((position) => position?.teamId === teamId))
      .map((teamId) => rowFor(teamId, index + 1)),
  );
  const playing = new Set(gameRows.map((row) => row.roster_id));
  const offRows = teamIds.filter((teamId) => !playing.has(teamId)).map((id) => rowFor(id, null));
  return [...gameRows, ...offRows];
}

/** Why a team has no Week 15 game; nothing for seeds 3-6, who always play. */
export function roundOneOffReason(seed: number): string | undefined {
  if (seed <= 2) return 'Bye to the Champ Semis';
  if (seed <= 6) return undefined;
  const bowl = seed <= 8 ? 'Middling' : 'Toilet';
  return `${bowl} Bowl starts Week ${PLAYOFF_WEEKS.round2.toString()}`;
}
