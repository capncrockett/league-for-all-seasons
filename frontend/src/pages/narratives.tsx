import { type ReactNode } from 'react';
import type { Team } from '../models/fantasy';
import type { SeedBounds } from '../utils/seedRanges';
import { BYE_SEEDS, PLAYOFF_TEAMS } from '../utils/leagueOdds';
import { formatOdds, type TeamOutlook } from '../utils/seasonSimulation';
import { simulatedHeadToHead, type WeeklyScores } from '../utils/tiebreakers';
import { computePlayoffRaceInsights, gamesBack } from './playoffRaceInsights';

/** Simulated odds for the teams a race names, already formatted for display. */
export type NarrativeOdds = {
  label: string;
  entries: { team: Team; value: string }[];
};

type NarrativeSection = {
  id?: string;
  heading: string;
  summary: ReactNode;
  scenarios: ReactNode[];
  note?: ReactNode;
  odds?: NarrativeOdds;
};

type Outlooks = Map<number, TeamOutlook>;

export type PlayoffNarratives = {
  bubble: NarrativeSection | null;
  bye: NarrativeSection | null;
  divisions: NarrativeSection[];
};

export type GlossaryEntry = {
  code: string;
  description: string;
  example?: string;
};

export const STANDINGS_GLOSSARY: GlossaryEntry[] = [
  { code: 'x', description: 'Clinched Playoffs' },
  { code: 'y', description: 'Clinched Division' },
  { code: 'z', description: 'Clinched First-Round Bye' },
  { code: '*', description: 'Clinched No. 1 Overall Seed' },
  { code: 'e', description: 'Eliminated From Playoff Contention' },
  {
    code: 'bw',
    description:
      'Best/Worst range showing the highest and lowest possible seed (e.g., 3-8, 1-4, 1-1)',
  },
  {
    code: 'sc',
    description:
      'Locked barring a small stat correction (scores would need an unusual swing to change the result)',
  },
];

const seedToken = (team: Team): ReactNode => {
  const seed = team.seed ?? team.rank;
  return (
    <>
      ({seed}) <strong>{team.teamName}</strong>
    </>
  );
};

const boldName = (team: Team): ReactNode => <strong>{team.teamName}</strong>;

// Best/worst seeds from the real remaining schedule; see utils/leagueSeedRanges.ts.
type BestWorst = SeedBounds;

// 100%/0% only once the best/worst range has settled the cut, as on Standings.
const raceOdds = (
  label: string,
  raceTeams: Team[],
  ranges: Map<number, BestWorst>,
  outlooks: Outlooks | undefined,
  cut: number,
  pick: (outlook: TeamOutlook) => number,
): NarrativeOdds | undefined => {
  if (!outlooks) return undefined;
  const entries = raceTeams.flatMap((team) => {
    const outlook = outlooks.get(team.sleeperRosterId);
    const range = ranges.get(team.sleeperRosterId);
    if (!outlook || !range) return [];
    const value = formatOdds(pick(outlook), {
      clinched: range.worst <= cut,
      eliminated: range.best > cut,
    });
    return [{ team, value }];
  });
  return entries.length ? { label, entries } : undefined;
};

const isSeasonComplete = (teams: Team[], regularSeasonWeeks = 14): boolean => {
  const gamesPlayed = teams.map((team) => team.record.wins + team.record.losses + team.record.ties);
  const maxGames = Math.max(...gamesPlayed);
  const minGames = Math.min(...gamesPlayed);
  return minGames === maxGames && maxGames >= regularSeasonWeeks;
};

/** How the league breaks equal records; see utils/tiebreakers.ts. */
const TIEBREAK_RULE =
  'the tiebreaker decides: whoever outscored the other in more weeks, then points for';

/**
 * Why `holder` ranks ahead of `other` with the same record: the weekly
 * head-to-head so far, or points for when that is level. Null until the
 * weekly scores load.
 */
const tiebreakReason = (holder: Team, other: Team, weeklyScores?: WeeklyScores): ReactNode => {
  const holderScores = weeklyScores?.get(holder.sleeperRosterId);
  const otherScores = weeklyScores?.get(other.sleeperRosterId);
  if (!holderScores || !otherScores) return null;
  const weeks = Math.min(holderScores.length, otherScores.length);
  const margin = simulatedHeadToHead(holderScores, otherScores);
  if (margin === 0) {
    return (
      <>
        they have outscored each other in the same number of weeks, so points for decide, where{' '}
        {boldName(holder)} leads by {Math.abs(holder.pointsFor - other.pointsFor).toFixed(1)}
      </>
    );
  }
  const [ahead, behind] = margin > 0 ? [holder, other] : [other, holder];
  const aheadScores = margin > 0 ? holderScores : otherScores;
  const behindScores = margin > 0 ? otherScores : holderScores;
  let aheadWeeks = 0;
  for (let week = 0; week < weeks; week += 1) {
    if (aheadScores[week] > behindScores[week]) aheadWeeks += 1;
  }
  return (
    <>
      {boldName(ahead)} has outscored {boldName(behind)} in {aheadWeeks} of {weeks} weeks
    </>
  );
};

const onTiebreaker = (reason: ReactNode): ReactNode =>
  reason ? <> on the tiebreaker: {reason}</> : <> on the tiebreaker</>;

const findBubbleThirdTeam = (
  teams: Team[],
  ranges: Map<number, BestWorst>,
  challenger: Team,
): Team | null =>
  teams
    .filter(
      (team) =>
        (team.seed ?? 99) > 7 &&
        (ranges.get(team.sleeperRosterId)?.best ?? 99) <= PLAYOFF_TEAMS &&
        Math.abs(gamesBack(challenger, team)) <= 1,
    )
    .sort((a, b) => (a.seed ?? 99) - (b.seed ?? 99))[0] ?? null;

const buildBubbleNarrative = (
  teams: Team[],
  ranges: Map<number, BestWorst>,
  outlooks?: Outlooks,
  weeklyScores?: WeeklyScores,
): NarrativeSection | null => {
  const race = computePlayoffRaceInsights(teams)?.bubbleRace;
  if (!race) return null;

  const { cutoff, challenger } = race;
  const seasonComplete = isSeasonComplete(teams);

  const cutoffRange = ranges.get(cutoff.sleeperRosterId);
  const challengerRange = ranges.get(challenger.sleeperRosterId);
  if (!cutoffRange || !challengerRange) return null;
  // If both teams are already locked into their seeds, skip the bubble narrative.
  if (
    seasonComplete ||
    (cutoffRange.best === cutoffRange.worst && challengerRange.best === challengerRange.worst)
  ) {
    return null;
  }
  if (challengerRange.best > 6) return null; // challenger cannot reach Seed 6
  const tiedOnRecord = race.gamesBack === 0;
  const thirdTeam = findBubbleThirdTeam(teams, ranges, challenger);

  const summary = tiedOnRecord ? (
    <>
      {seedToken(cutoff)} vs {seedToken(challenger)}. They have the same record, and{' '}
      {boldName(cutoff)} holds No. 6{onTiebreaker(tiebreakReason(cutoff, challenger, weeklyScores))}
      .
    </>
  ) : (
    <>
      {seedToken(cutoff)} vs {seedToken(challenger)}. {boldName(cutoff)} holds No. 6 by{' '}
      {race.gamesBack.toFixed(1)} games.
    </>
  );

  const scenarios = [
    <>
      {boldName(challenger)} takes No. 6 by finishing with a better record than {boldName(cutoff)}.
    </>,
    tiedOnRecord ? (
      <>{boldName(cutoff)} keeps No. 6 with a better record, or by holding the tiebreaker.</>
    ) : (
      <>
        {boldName(cutoff)} keeps No. 6 by matching {boldName(challenger)}'s results.
      </>
    ),
    <>If they finish with the same record, {TIEBREAK_RULE}.</>,
  ];

  const note = thirdTeam ? (
    <>
      A third team ({seedToken(thirdTeam)}) is within a game of {boldName(challenger)} and can still
      reach No. 6.
    </>
  ) : (
    'No other team is within a game of the race for No. 6.'
  );

  return {
    heading: 'Bubble Watch',
    summary,
    scenarios,
    note,
    odds: raceOdds(
      'Playoff odds',
      thirdTeam ? [cutoff, challenger, thirdTeam] : [cutoff, challenger],
      ranges,
      outlooks,
      PLAYOFF_TEAMS,
      (outlook) => outlook.playoffOdds,
    ),
  };
};

const findByeThirdTeam = (
  teams: Team[],
  ranges: Map<number, BestWorst>,
  holder: Team,
  challenger: Team,
): Team | null =>
  // Only teams that can still reach a bye seed count, so the note and the
  // odds header never name a team the schedule has already ruled out.
  teams
    .filter(
      (team) =>
        (team.seed ?? 99) > 3 &&
        team.sleeperRosterId !== holder.sleeperRosterId &&
        team.sleeperRosterId !== challenger.sleeperRosterId &&
        (ranges.get(team.sleeperRosterId)?.best ?? 99) <= BYE_SEEDS &&
        Math.abs(gamesBack(holder, team)) <= 1,
    )
    .sort((a, b) => (a.seed ?? 99) - (b.seed ?? 99))[0] ?? null;

const buildByeNarrative = (
  teams: Team[],
  ranges: Map<number, BestWorst>,
  outlooks?: Outlooks,
  weeklyScores?: WeeklyScores,
): NarrativeSection | null => {
  const race = computePlayoffRaceInsights(teams)?.byeRace;
  if (!race) return null;

  const { holder, challenger } = race;
  const holderRange = ranges.get(holder.sleeperRosterId);
  const challengerRange = ranges.get(challenger.sleeperRosterId);
  if (!holderRange || !challengerRange) return null;
  // If holder is locked into a bye or challenger cannot reach it, skip
  if (holderRange.worst <= 2) return null;
  if (challengerRange.best > 2) return null;
  const tiedOnRecord = race.gamesBack === 0;
  const thirdTeam = findByeThirdTeam(teams, ranges, holder, challenger);

  const summary = (
    <>
      {seedToken(holder)} currently holds the Round 1 bye.{' '}
      {tiedOnRecord ? (
        <>
          {seedToken(challenger)} has the same record but trails
          {onTiebreaker(tiebreakReason(holder, challenger, weeklyScores))}.
        </>
      ) : (
        <>
          {seedToken(challenger)} is {race.gamesBack.toFixed(1)} games back.
        </>
      )}
    </>
  );

  const scenarios = [
    <>
      {boldName(challenger)} claims the bye by finishing with a better record than{' '}
      {boldName(holder)}.
    </>,
    <>If they finish with the same record, {TIEBREAK_RULE}.</>,
  ];

  const note = thirdTeam ? (
    <>
      A third team ({seedToken(thirdTeam)}) is within a game of {boldName(holder)} and can still
      reach a bye if both teams ahead of it stumble.
    </>
  ) : undefined;

  return {
    heading: 'Bye Chase',
    summary,
    scenarios,
    note,
    odds: raceOdds(
      'Bye odds',
      thirdTeam ? [holder, challenger, thirdTeam] : [holder, challenger],
      ranges,
      outlooks,
      BYE_SEEDS,
      (outlook) => outlook.byeOdds,
    ),
  };
};

const buildDivisionNarratives = (
  teams: Team[],
  ranges: Map<number, BestWorst>,
  weeklyScores?: WeeklyScores,
): NarrativeSection[] => {
  const insights = computePlayoffRaceInsights(teams);
  if (!insights) return [];
  if (isSeasonComplete(teams)) return [];

  const sections: NarrativeSection[] = [];
  // Division winners take seeds 1 through the number of divisions.
  const divisionCount = new Set(teams.map((team) => team.divisionId).filter((id) => id !== null))
    .size;

  insights.divisionRaces.forEach((race) => {
    const leaderRange = ranges.get(race.leader.sleeperRosterId);
    const chaserRange = ranges.get(race.chaser.sleeperRosterId);
    if (!leaderRange || !chaserRange) return;
    // Skip unless the chaser can still win the division.
    if (chaserRange.best > divisionCount) return;

    const tiedOnRecord = race.gamesBack === 0;
    const divisionLabel = race.divisionName ?? 'Division';

    const summary = tiedOnRecord ? (
      <>
        {divisionLabel}: {seedToken(race.leader)} and {seedToken(race.chaser)} share the same
        record. {boldName(race.leader)} leads
        {onTiebreaker(tiebreakReason(race.leader, race.chaser, weeklyScores))}.
      </>
    ) : (
      <>
        {divisionLabel}: {seedToken(race.leader)} leads {seedToken(race.chaser)} by{' '}
        {race.gamesBack.toFixed(1)} games.
      </>
    );

    const scenarios = [
      tiedOnRecord ? (
        <>
          {boldName(race.chaser)} takes the division by finishing with a better record than{' '}
          {boldName(race.leader)}.
        </>
      ) : (
        <>
          {boldName(race.chaser)} must make up {race.gamesBack.toFixed(1)} games on{' '}
          {boldName(race.leader)} to pull even.
        </>
      ),
      <>If they finish with the same record, {TIEBREAK_RULE}.</>,
    ];

    sections.push({
      heading: 'Division Race',
      id: divisionLabel,
      summary,
      scenarios,
    });
  });

  return sections;
};

/**
 * `ranges` are best/worst seeds per Sleeper roster id from
 * computeLeagueSeedRanges, so races only appear when the remaining schedule
 * still allows them. `outlooks`, from a complete simulateLeagueSeason run,
 * adds playoff odds to Bubble Watch and bye odds to Bye Chase. `weeklyScores`
 * lets a race between equal records say who holds the tiebreaker and why.
 */
export function buildPlayoffNarratives(
  teams: Team[],
  ranges: Map<number, BestWorst>,
  outlooks?: Outlooks,
  weeklyScores?: WeeklyScores,
): PlayoffNarratives | null {
  if (!teams.length) return null;

  const bubble = buildBubbleNarrative(teams, ranges, outlooks, weeklyScores);
  const bye = buildByeNarrative(teams, ranges, outlooks, weeklyScores);
  const divisions = buildDivisionNarratives(teams, ranges, weeklyScores);

  if (!bubble && !bye && divisions.length === 0) {
    return null;
  }

  return { bubble, bye, divisions };
}
