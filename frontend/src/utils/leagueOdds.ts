// frontend/src/utils/leagueOdds.ts
//
// Playoff and bye odds for Standings. The season simulation
// (seasonSimulation.ts) plays out the real Sleeper schedule, with every team
// scoring around its own completed weeks, and seeds each simulated finish
// under the league rules in computeSeeds.

import { getLeagueMatchupsForWeek, scoreFor } from '../api/sleeper';
import type { Team } from '../models/fantasy';
import { gamesPlayed } from './leagueSeedRanges';
import {
  playOutSeason,
  withheldSimulation,
  type SeasonSimulation,
  type SeedOrder,
  type SimulationOptions,
  type TeamOutlook,
} from './seasonSimulation';
import { scheduleCoversRemaining, type ScheduledGame, type SeedBounds } from './seedRanges';
import { breakTies, type TiebreakInputs } from './tiebreakers';

/** Six teams make the Champ Bowl. */
export const PLAYOFF_TEAMS = 6;
/** Seeds 1-2 receive first-round byes. */
export const BYE_SEEDS = 2;

export type LeagueSimulation = SeasonSimulation;

/** A run of final regular-season seeds, inclusive. */
export type SeedBand = { first: number; last: number };

/** Seeds 1-6 make the Champ Bowl. */
export const PLAYOFF_BAND: SeedBand = { first: 1, last: PLAYOFF_TEAMS };
/** Seeds 1-2 get a Champ Bowl bye. */
export const BYE_BAND: SeedBand = { first: 1, last: BYE_SEEDS };
/** Seeds 3-6 make the Champ Bowl but play Round 1 instead of resting on a bye. */
export const CHAMP_ROUND_ONE_BAND: SeedBand = { first: BYE_SEEDS + 1, last: PLAYOFF_TEAMS };
/**
 * Seeds 7-8 go straight to the Middling Bowl semifinals. Champ Round 1 losers
 * (seeds 3-6) also drop into the Middling Bowl, but that is decided in the
 * playoffs, not by the regular-season seed, so it is not counted here.
 */
export const MIDDLING_BAND: SeedBand = { first: 7, last: 8 };
/** Seeds 9-12 play the Toilet Bowl for draft lottery tickets. */
export const TOILET_BAND: SeedBand = { first: 9, last: 12 };

/** Share of simulated finishes that land inside `band`. */
export const seedBandOdds = (outlook: TeamOutlook, band: SeedBand): number =>
  outlook.seedOdds.slice(band.first - 1, band.last).reduce((sum, odds) => sum + odds, 0);

/**
 * Whether a team's best/worst seed range already settles `band`: clinched
 * when every possible seed is inside it, eliminated when none is.
 */
export const seedBandSettled = (
  bounds: SeedBounds,
  band: SeedBand,
): { clinched: boolean; eliminated: boolean } => ({
  clinched: bounds.best >= band.first && bounds.worst <= band.last,
  eliminated: bounds.worst < band.first || bounds.best > band.last,
});

/**
 * Each roster's score in every week already reflected in the records, keyed
 * by Sleeper roster id, Week 1 first. Commissioner score overrides count.
 * Returns null when Sleeper cannot supply them, or when any team is missing a
 * week: the tiebreaker compares the same week across teams, so a gap would
 * line up the wrong weeks. Odds and the weekly tiebreaker are then withheld.
 */
export async function loadCompletedScores(
  leagueId: string,
  teams: Team[],
): Promise<Map<number, number[]> | null> {
  const completedWeeks = Math.max(0, ...teams.map(gamesPlayed));
  const weeks = Array.from({ length: completedWeeks }, (_, index) => index + 1);
  try {
    const byWeek = await Promise.all(weeks.map((week) => getLeagueMatchupsForWeek(leagueId, week)));
    const scores = new Map<number, number[]>(
      teams.map((team) => [team.sleeperRosterId, Array<number>(completedWeeks).fill(NaN)]),
    );
    byWeek.forEach((rows, weekIndex) => {
      rows.forEach((row) => {
        if (typeof row.matchup_id !== 'number') return;
        const weekly = scores.get(row.roster_id);
        if (weekly) weekly[weekIndex] = scoreFor(row);
      });
    });
    const complete = [...scores.values()].every((weekly) => weekly.every(Number.isFinite));
    return complete ? scores : null;
  } catch (err) {
    console.error(err);
    return null;
  }
}

/**
 * League seeding (see computeSeeds) over simulated final records: division
 * winners, then everyone else, each by record. Equal records go to the league
 * tiebreaker over the completed and simulated weekly scores, then points for;
 * the current standings rank settles anything still level.
 */
export function leagueSeedOrder(teams: Team[]): SeedOrder {
  const divisionIds = [
    ...new Set(teams.map((team) => team.divisionId).filter((id): id is number => id !== null)),
  ];
  const slotOf = teams.map((team) =>
    team.divisionId === null ? -1 : divisionIds.indexOf(team.divisionId),
  );
  const byCurrentRank = teams
    .map((_, index) => index)
    .sort((a, b) => teams[a].rank - teams[b].rank);
  // Simulated games never tie, and every team finishes the same number of
  // games. So among equal wins, more ties means fewer losses: the better
  // record, as computeSeeds ranks it.
  const ties = teams.map((team) => team.record.ties);

  return (order, wins, points, weeklyScores) => {
    const inputs: TiebreakInputs<number> = {
      scoresOf: (index) => weeklyScores[index],
      pointsOf: (index) => points[index],
    };
    const compareRecords = (a: number, b: number) => wins[b] - wins[a] || ties[b] - ties[a];
    const byRecord = (indexes: number[]): number[] => {
      const sorted = [...indexes].sort(compareRecords);
      const ordered: number[] = [];
      let start = 0;
      while (start < sorted.length) {
        let end = start + 1;
        while (end < sorted.length && compareRecords(sorted[start], sorted[end]) === 0) end += 1;
        ordered.push(
          ...(end - start > 1 ? breakTies(sorted.slice(start, end), inputs) : [sorted[start]]),
        );
        start = end;
      }
      return ordered;
    };

    const winners = divisionIds.map(
      (_, slot) => byRecord(byCurrentRank.filter((index) => slotOf[index] === slot))[0],
    );
    const seeded = [
      ...byRecord(winners),
      ...byRecord(byCurrentRank.filter((index) => !winners.includes(index))),
    ];
    seeded.forEach((index, position) => {
      order[position] = index;
    });
  };
}

/**
 * Playoff and bye odds per Sleeper roster id. Withheld unless the schedule
 * covers every remaining game and every team has a score for each game it
 * has played. Simulated games end in a win or a loss; ties already played
 * still count, as in computeSeeds.
 */
export function simulateLeagueSeason(
  teams: Team[],
  remainingGames: ScheduledGame[] | null,
  completedScores: Map<number, number[]> | null,
  regularSeasonWeeks: number,
  options: SimulationOptions = {},
): LeagueSimulation {
  const teamIds = teams.map((team) => team.sleeperRosterId);
  const games = (remainingGames ?? []).map(({ teamA, teamB }) => ({
    homeTeamId: teamA,
    awayTeamId: teamB,
  }));
  const remainingByTeam = new Map(
    teams.map((team) => [
      team.sleeperRosterId,
      Math.max(regularSeasonWeeks - gamesPlayed(team), 0),
    ]),
  );
  const scoresComplete =
    completedScores !== null &&
    teams.every((team) => completedScores.get(team.sleeperRosterId)?.length === gamesPlayed(team));
  if (
    !remainingGames ||
    !scoresComplete ||
    !scheduleCoversRemaining(remainingGames, remainingByTeam)
  ) {
    return withheldSimulation(teamIds, games);
  }

  return playOutSeason({
    teams: teams.map((team) => ({
      id: team.sleeperRosterId,
      winPoints: team.record.wins,
      pointsFor: team.pointsFor,
      scores: completedScores.get(team.sleeperRosterId) ?? [],
    })),
    remainingGames: games,
    seedOrder: leagueSeedOrder(teams),
    playoffTeamCount: PLAYOFF_TEAMS,
    playoffByeCount: BYE_SEEDS,
    ...options,
  });
}
