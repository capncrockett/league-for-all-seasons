// frontend/src/utils/sleeperTransforms.ts

import {
  buildSleeperAvatarUrl,
  isScoreEdited,
  scoreFor,
  type SleeperRoster,
  type SleeperUser,
  type SleeperMatchup,
  type SleeperNFLState,
  type SleeperPlayer,
  type SleeperLeague,
} from '../api/sleeper';
import type { Team, PairedMatchup, LiveMatchData, SeasonState } from '../models/fantasy';
import { countFinishedPlayers } from './playerGameStatus';
import { breakTies, type TiebreakInputs, type WeeklyScores } from './tiebreakers';

// --- Merge rosters + users -> Team[] ---

export function mergeRostersAndUsersToTeams(
  rosters: SleeperRoster[],
  users: SleeperUser[],
  league?: SleeperLeague,
): Team[] {
  const usersById = new Map<string, SleeperUser>(users.map((u) => [u.user_id, u]));
  const divisionNameById = new Map<number, string>();
  const divisionAvatarById = new Map<number, string | null>();

  const resolveAvatarUrl = (avatarId?: string | null): string | null => {
    if (!avatarId) return null;
    return avatarId.startsWith('http') ? avatarId : buildSleeperAvatarUrl(avatarId);
  };

  if (league?.metadata) {
    for (const [key, value] of Object.entries(league.metadata)) {
      if (typeof value !== 'string') continue;
      const nameMatch = key.match(/^division_(\d+)$/);
      const avatarMatch =
        key.match(/^division_(\d+)_avatar$/) ?? key.match(/^division_avatar_(\d+)$/);

      if (nameMatch) {
        const id = Number(nameMatch[1]);
        if (!Number.isNaN(id)) {
          divisionNameById.set(id, value);
        }
        continue;
      }

      if (avatarMatch) {
        const id = Number(avatarMatch[1]);
        if (!Number.isNaN(id)) {
          const url = value.startsWith('http') ? value : buildSleeperAvatarUrl(value);
          divisionAvatarById.set(id, url);
        }
      }
    }
  }

  const teams: Team[] = rosters.map((roster) => {
    const user = usersById.get(roster.owner_id);
    const divisionIdRaw =
      roster.division_id ??
      roster.division ??
      roster.settings.division_id ??
      roster.settings.division ??
      null;
    const divisionId =
      typeof divisionIdRaw === 'number' && !Number.isNaN(divisionIdRaw) ? divisionIdRaw : null;

    const wins = roster.settings.wins ?? 0;
    const losses = roster.settings.losses ?? 0;
    const ties = roster.settings.ties ?? 0;

    const pointsForRaw = roster.settings.fpts ?? 0;
    const pointsForDecimal = (roster.settings.fpts_decimal ?? 0) / 100;
    const pointsAgainstRaw = roster.settings.fpts_against ?? 0;
    const pointsAgainstDecimal = (roster.settings.fpts_against_decimal ?? 0) / 100;

    const pointsFor = pointsForRaw + pointsForDecimal;
    const pointsAgainst = pointsAgainstRaw + pointsAgainstDecimal;

    const teamName =
      roster.metadata?.team_name ??
      user?.metadata?.team_name ??
      user?.display_name ??
      `Team ${roster.roster_id.toString()}`;

    const userAvatarUrl = buildSleeperAvatarUrl(user?.avatar ?? null);
    const teamAvatarUrl =
      resolveAvatarUrl(roster.metadata?.avatar ?? null) ??
      resolveAvatarUrl(roster.metadata?.team_avatar ?? null) ??
      resolveAvatarUrl(user?.metadata?.avatar ?? null) ??
      resolveAvatarUrl(user?.metadata?.team_avatar ?? null) ??
      userAvatarUrl ??
      null;

    return {
      teamName,
      ownerDisplayName: user?.display_name ?? 'Unknown Manager',
      teamAvatarUrl,
      userAvatarUrl,
      sleeperRosterId: roster.roster_id,
      sleeperUserId: roster.owner_id,
      divisionId,
      divisionName:
        divisionId != null
          ? (divisionNameById.get(divisionId) ?? `Division ${divisionId.toString()}`)
          : null,
      divisionAvatarUrl: divisionId != null ? (divisionAvatarById.get(divisionId) ?? null) : null,
      record: { wins, losses, ties },
      pointsFor,
      pointsAgainst,
      rank: 0, // filled in by computeStandings
    };
  });

  // compute ranks now (mutates cloned array, then returns new with ranks)
  const ranked = computeStandings(teams);
  return ranked;
}

// --- Pair matchups by matchup_id ---

/**
 * Head-to-head pairings for one week, by Sleeper roster id. Rows without a
 * matchup id or without exactly one opponent (byes, incomplete data) are
 * skipped.
 */
export function scheduledGamesFromMatchups(
  matchups: SleeperMatchup[],
): { teamA: number; teamB: number }[] {
  const rosterIdsByMatchup = new Map<number, number[]>();
  for (const row of matchups) {
    if (typeof row.matchup_id !== 'number') continue;
    const rosterIds = rosterIdsByMatchup.get(row.matchup_id) ?? [];
    rosterIds.push(row.roster_id);
    rosterIdsByMatchup.set(row.matchup_id, rosterIds);
  }
  return [...rosterIdsByMatchup.values()]
    .filter((rosterIds) => rosterIds.length === 2)
    .map(([teamA, teamB]) => ({ teamA, teamB }));
}

/**
 * One entry per game, then one per team Sleeper lists no opponent for. Those
 * teams all share a null matchup id, so they must not be paired up. They may be
 * idle (Week 15) or in a game Sleeper does not track (the Middling Bowl finals).
 */
export function pairMatchups(
  week: number,
  matchups: SleeperMatchup[],
  playersById?: Record<string, SleeperPlayer | undefined>,
  teamGameStatus?: Map<string, boolean>,
): PairedMatchup[] {
  const rowsByMatchup = new Map<number, SleeperMatchup[]>();
  const unlistedRows: SleeperMatchup[] = [];

  for (const m of matchups) {
    if (m.matchup_id == null) {
      unlistedRows.push(m);
      continue;
    }
    const existing = rowsByMatchup.get(m.matchup_id);
    if (existing) {
      existing.push(m);
    } else {
      rowsByMatchup.set(m.matchup_id, [m]);
    }
  }

  const paired: PairedMatchup[] = [];

  for (const entries of [...rowsByMatchup.values(), ...unlistedRows.map((row) => [row])]) {
    const [a, b] = entries;
    const matchupId = a.matchup_id;

    // Count finished players if data is available
    const finishedA =
      playersById && teamGameStatus
        ? countFinishedPlayers(a.starters, playersById, teamGameStatus)
        : { total: a.starters.length, finished: a.starters.length };

    if (entries.length < 2) {
      // No opponent listed, or incomplete data: there is no second side.
      paired.push({
        matchupId,
        week,
        rosterIdA: a.roster_id,
        rosterIdB: null,
        pointsA: scoreFor(a),
        pointsB: 0,
        pointsAEdited: isScoreEdited(a),
        pointsBEdited: false,
        startersA: finishedA.total,
        startersB: 0,
        playersFinishedA: finishedA.finished,
        playersFinishedB: 0,
      });
      continue;
    }

    const finishedB =
      playersById && teamGameStatus
        ? countFinishedPlayers(b.starters, playersById, teamGameStatus)
        : { total: b.starters.length, finished: b.starters.length };

    paired.push({
      matchupId,
      week,
      rosterIdA: a.roster_id,
      rosterIdB: b.roster_id,
      pointsA: scoreFor(a),
      pointsB: scoreFor(b),
      pointsAEdited: isScoreEdited(a),
      pointsBEdited: isScoreEdited(b),
      startersA: finishedA.total,
      startersB: finishedB.total,
      playersFinishedA: finishedA.finished,
      playersFinishedB: finishedB.finished,
    });
  }

  return paired;
}

// --- Build LiveMatchData from a paired matchup ---

export function buildLiveMatchData(paired: PairedMatchup): LiveMatchData {
  return {
    teamIdA: paired.rosterIdA,
    teamIdB: paired.rosterIdB,
    pointsA: paired.pointsA,
    pointsB: paired.pointsB,
    pointsAEdited: paired.pointsAEdited,
    pointsBEdited: paired.pointsBEdited,
    startersA: paired.startersA,
    startersB: paired.startersB,
    playersFinishedA: paired.playersFinishedA,
    playersFinishedB: paired.playersFinishedB,
    week: paired.week,
  };
}

// --- Season state derivation ---

export function mapNFLStateToSeasonState(nfl: SleeperNFLState): SeasonState {
  return {
    week: nfl.week,
    displayWeek: nfl.display_week,
    season: nfl.season,
    seasonType: nfl.season_type,
    leagueSeason: nfl.league_season,
  };
}

// --- Standings + seeding ---

/** Best record first: more wins, then fewer losses, then fewer ties. 0 means the same record. */
const compareRecords = (a: Team, b: Team): number =>
  b.record.wins - a.record.wins ||
  a.record.losses - b.record.losses ||
  a.record.ties - b.record.ties;

/**
 * Orders teams by record and settles each group of equal records with the
 * league tiebreaker (see tiebreakers.ts). Without `weeklyScores` the
 * head-to-head comparison is unavailable, so total points decide ties.
 */
function orderByRecord(teams: readonly Team[], weeklyScores?: WeeklyScores): Team[] {
  const sorted = [...teams].sort(compareRecords);
  const inputs: TiebreakInputs<Team> = {
    scoresOf: (team) => weeklyScores?.get(team.sleeperRosterId),
    pointsOf: (team) => team.pointsFor,
  };
  const ordered: Team[] = [];
  let start = 0;
  while (start < sorted.length) {
    let end = start + 1;
    while (end < sorted.length && compareRecords(sorted[start], sorted[end]) === 0) end += 1;
    ordered.push(...breakTies(sorted.slice(start, end), inputs));
    start = end;
  }
  return ordered;
}

/** League-wide standings: record, then the league tiebreaker. */
export function computeStandings(teams: Team[], weeklyScores?: WeeklyScores): Team[] {
  return orderByRecord(teams, weeklyScores).map((team, index) => ({
    ...team,
    rank: index + 1,
  }));
}

/**
 * League seeding:
 * - Seeds 1-3: the division winners, ordered by record.
 * - Seeds 4-12: everyone else, ordered by record.
 *
 * Equal records go to the league tiebreaker (see tiebreakers.ts), applied
 * within the group competing for the same thing: a division title, the
 * division winners' order, or the remaining seeds. Pass `weeklyScores` for
 * the head-to-head comparison; without them total points decide.
 */
export function computeSeeds(teams: Team[], weeklyScores?: WeeklyScores): Team[] {
  const standings = computeStandings(teams, weeklyScores);
  const divisionIds = [
    ...new Set(standings.map((team) => team.divisionId).filter((id): id is number => id !== null)),
  ];
  const divisionWinners = divisionIds.map(
    (divisionId) =>
      orderByRecord(
        standings.filter((team) => team.divisionId === divisionId),
        weeklyScores,
      )[0],
  );
  const winnerIds = new Set(divisionWinners.map((team) => team.sleeperRosterId));
  const seeded = [
    ...orderByRecord(divisionWinners, weeklyScores),
    ...orderByRecord(
      standings.filter((team) => !winnerIds.has(team.sleeperRosterId)),
      weeklyScores,
    ),
  ];

  return seeded.map((team, index) => ({
    ...team,
    seed: index + 1,
  }));
}
