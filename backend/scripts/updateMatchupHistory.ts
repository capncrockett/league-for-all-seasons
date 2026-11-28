import { pathToFileURL } from "node:url";
import {
  getLeague,
  getLeagueMatchupsForWeek,
  getLeagueRosters,
  getLeagueUsers,
  scoreFor,
  type SleeperMatchup,
  type SleeperRoster,
  type SleeperUser,
} from "../../frontend/src/api/sleeper.ts";
import {
  getMatchupStore,
  type MatchupHistoryStore,
  type StoreConfig,
} from "../matchupHistoryStore.ts";
import type { StoredMatchup } from "../../frontend/src/data/matchupHistoryTypes";
import { LEAGUE_ID as DEFAULT_LEAGUE_ID } from "../../frontend/src/config/league.ts";

type CliMode = "explicit" | "regular" | "playoffs";

export type CliOptions = {
  weeks: number[];
  leagueId: string;
  markFinished: boolean;
  mode: CliMode;
  allSeasons: boolean;
};

/** The Sleeper calls the updater makes. Tests inject fakes so they never hit the network. */
export type UpdateDependencies = {
  getLeague: typeof getLeague;
  getLeagueUsers: typeof getLeagueUsers;
  getLeagueRosters: typeof getLeagueRosters;
  getLeagueMatchupsForWeek: typeof getLeagueMatchupsForWeek;
};

const sleeperDependencies: UpdateDependencies = {
  getLeague,
  getLeagueUsers,
  getLeagueRosters,
  getLeagueMatchupsForWeek,
};

export type UpdateResult = { written: number; leagueIds: string[] };

const round = (value: number): number => Number(value.toFixed(2));

const USAGE =
  "Usage: --week=N | --weeks=1,2,3 | --range=start-end | --regular-season-only | --playoffs-only, plus optional --league=ID, --all-seasons, --unfinished";

export function parseArgs(
  args: string[],
  defaultLeagueId: string = DEFAULT_LEAGUE_ID,
): CliOptions {
  let weeks: number[] = [];
  let leagueId = defaultLeagueId;
  let markFinished = true;
  let mode: CliMode = "explicit";
  let allSeasons = false;

  args.forEach((arg) => {
    if (arg.startsWith("--week=")) {
      weeks.push(Number(arg.split("=")[1]));
    } else if (arg.startsWith("--weeks=")) {
      weeks = weeks.concat(
        arg
          .split("=")[1]
          .split(",")
          .map((value) => Number(value.trim()))
          .filter((value) => !Number.isNaN(value)),
      );
    } else if (arg.startsWith("--range=")) {
      const [start, end] = arg
        .split("=")[1]
        .split("-")
        .map((value) => Number(value.trim()));
      if (
        !Number.isNaN(start) &&
        !Number.isNaN(end) &&
        start > 0 &&
        end >= start
      ) {
        for (let week = start; week <= end; week += 1) {
          weeks.push(week);
        }
      }
    } else if (arg === "--finished=false" || arg === "--unfinished") {
      markFinished = false;
    } else if (arg.startsWith("--league=")) {
      leagueId = arg.split("=")[1];
    } else if (arg === "--playoffs-only") {
      mode = "playoffs";
    } else if (arg === "--regular-season-only" || arg === "--regular-only") {
      mode = "regular";
    } else if (arg === "--all-seasons") {
      allSeasons = true;
    } else {
      // A typo such as --weeks 3 (no "=") must not silently update the wrong weeks.
      throw new Error(`Unknown argument: ${arg}\n${USAGE}`);
    }
  });

  const uniqueWeeks = Array.from(new Set(weeks)).filter((week) => week > 0);
  uniqueWeeks.sort((a, b) => a - b);

  if (mode === "explicit" && !allSeasons) {
    if (
      uniqueWeeks.length === 0 ||
      uniqueWeeks.some((week) => Number.isNaN(week))
    ) {
      throw new Error(
        "Pass target weeks with --week={number}, --weeks=1,2,3, --range=start-end, or use --playoffs-only/--regular-season-only",
      );
    }
  }

  return { weeks: uniqueWeeks, leagueId, markFinished, mode, allSeasons };
}

function rosterIdToTeamName(
  users: SleeperUser[],
  rosters: SleeperRoster[],
): Map<number, string> {
  const userNameById = new Map<string, string>();
  users.forEach((user) => {
    const teamName =
      user.metadata?.team_name || user.display_name || user.username;
    if (teamName) userNameById.set(user.user_id, teamName);
  });

  const map = new Map<number, string>();
  rosters.forEach((roster) => {
    const name =
      userNameById.get(roster.owner_id) ??
      `Roster ${roster.roster_id.toString()}`;
    map.set(roster.roster_id, name);
  });
  return map;
}

const roundedScoreFor = (matchup: SleeperMatchup): number =>
  round(scoreFor(matchup));

const resolveTeamName = (
  nameMap: Map<number, string>,
  rosterId: number,
): string => {
  const found = nameMap.get(rosterId);
  return found !== undefined ? found : `Roster ${rosterId.toString()}`;
};

export function buildMatchups(
  week: number,
  matchups: SleeperMatchup[],
  nameMap: Map<number, string>,
  finished: boolean,
  leagueId: string,
  season: number,
): StoredMatchup[] {
  const groups = new Map<number, SleeperMatchup[]>();
  matchups.forEach((matchup) => {
    const current = groups.get(matchup.matchup_id) ?? [];
    current.push(matchup);
    groups.set(matchup.matchup_id, current);
  });

  const entries: StoredMatchup[] = [];

  for (const [matchupId, games] of groups.entries()) {
    if (games.length !== 2) {
      const idLabel = matchupId != null ? String(matchupId) : "unknown";
      console.warn(
        `Skipping matchup ${idLabel} (expected 2 rosters, found ${String(games.length)})`,
      );
      continue;
    }

    const [a, b] = games;
    const pointsA = roundedScoreFor(a);
    const pointsB = roundedScoreFor(b);
    const teamA = resolveTeamName(nameMap, a.roster_id);
    const teamB = resolveTeamName(nameMap, b.roster_id);

    entries.push({
      leagueId,
      season,
      week,
      team: teamA,
      opponent: teamB,
      pointsFor: pointsA,
      pointsAgainst: pointsB,
      margin: round(pointsA - pointsB),
      finished,
    });
    entries.push({
      leagueId,
      season,
      week,
      team: teamB,
      opponent: teamA,
      pointsFor: pointsB,
      pointsAgainst: pointsA,
      margin: round(pointsB - pointsA),
      finished,
    });
  }

  return entries;
}

async function fetchSeasonForLeague(
  store: MatchupHistoryStore,
  baseOptions: CliOptions,
  leagueId: string,
  deps: UpdateDependencies,
): Promise<{
  written: number;
  weeks: number[];
  previousLeagueId: string | undefined;
}> {
  const [league, users, rosters] = await Promise.all([
    deps.getLeague(leagueId),
    deps.getLeagueUsers(leagueId),
    deps.getLeagueRosters(leagueId),
  ]);

  // Rows are keyed by league and season; never write rows we can't attribute.
  const seasonNumber = Number.parseInt(String(league.season), 10);
  if (!Number.isFinite(seasonNumber)) {
    throw new Error(
      `League ${leagueId} reported an unusable season (${String(league.season)}); refusing to write unscoped matchup rows.`,
    );
  }

  const nameMap = rosterIdToTeamName(users, rosters);

  // Determine target weeks. If none were passed explicitly, derive them from the league
  // settings based on the requested mode.
  let targetWeeks = baseOptions.weeks;
  if (targetWeeks.length === 0) {
    const playoffStartRaw = (
      league.settings as { playoff_week_start?: unknown }
    ).playoff_week_start;
    const playoffStart =
      typeof playoffStartRaw === "number" && playoffStartRaw > 0
        ? playoffStartRaw
        : 15;

    if (baseOptions.mode === "regular") {
      const end = Math.max(1, playoffStart - 1);
      targetWeeks = Array.from({ length: end }, (_v, idx) => idx + 1);
    } else if (baseOptions.mode === "playoffs") {
      const candidates = [playoffStart, playoffStart + 1, playoffStart + 2];
      targetWeeks = candidates.filter(
        (w) => Number.isFinite(w) && w > 0 && w <= 18,
      );
    } else {
      // Fallback: all NFL weeks 1–18
      targetWeeks = Array.from({ length: 18 }, (_v, idx) => idx + 1);
    }
  }

  console.log(
    `Fetching Sleeper matchups for league ${leagueId} (season ${seasonNumber.toString()}) week(s): ${targetWeeks.join(", ")}...`,
  );

  let totalWritten = 0;
  const touchedWeeks = new Set<number>();

  for (const week of targetWeeks) {
    const matchups = await deps.getLeagueMatchupsForWeek(leagueId, week);
    const entries = buildMatchups(
      week,
      matchups,
      nameMap,
      baseOptions.markFinished,
      leagueId,
      seasonNumber,
    );
    if (entries.length === 0) {
      console.warn(
        `No matchup entries created for week ${week.toString()}; skipping write.`,
      );
      continue;
    }

    const updated = await store.appendWeek(
      { leagueId, season: seasonNumber },
      week,
      entries,
    );
    touchedWeeks.add(week);
    totalWritten += entries.length;
    const weeks = Array.from(
      new Set(
        updated
          .filter((m) => m.leagueId === leagueId && m.season === seasonNumber)
          .map((m) => m.week),
      ),
    ).sort((a, b) => a - b);
    console.log(
      `Wrote ${entries.length.toString()} rows for week ${week.toString()} to ${store.describe()}`,
    );
    console.log(
      `Store now covers ${seasonNumber.toString()} weeks: ${weeks.join(", ")}`,
    );
  }

  const touchedWeekList = Array.from(touchedWeeks).sort((a, b) => a - b);
  if (touchedWeekList.length > 0) {
    console.log(
      `Completed update for league ${leagueId} (season ${seasonNumber.toString()}) weeks [${touchedWeekList.join(", ")}]; total rows written: ${totalWritten.toString()}`,
    );
  }

  return {
    written: totalWritten,
    weeks: touchedWeekList,
    previousLeagueId: league.previous_league_id ?? undefined,
  };
}

async function main(storeConfig: StoreConfig = {}) {
  const options = parseArgs(process.argv.slice(2));

  const store: MatchupHistoryStore = await getMatchupStore(storeConfig);
  console.log(`Using matchup store: ${store.describe()}`);
  try {
    await updateMatchupHistory(store, options);
  } finally {
    store.close();
  }
}

/**
 * Fetches the requested weeks and writes them to `store`, scoped to each
 * league's own season. With `allSeasons`, it follows `previous_league_id`
 * back through earlier seasons.
 */
export async function updateMatchupHistory(
  store: MatchupHistoryStore,
  options: CliOptions,
  deps: UpdateDependencies = sleeperDependencies,
): Promise<UpdateResult> {
  if (!options.allSeasons) {
    const { written } = await fetchSeasonForLeague(
      store,
      options,
      options.leagueId,
      deps,
    );
    return { written, leagueIds: [options.leagueId] };
  }

  // Walk the previous_league_id chain backward to fetch all historical seasons.
  const visitedLeagueIds: string[] = [];
  let currentLeagueId: string | undefined = options.leagueId;
  let grandTotal = 0;

  while (
    currentLeagueId &&
    !visitedLeagueIds.includes(currentLeagueId) &&
    visitedLeagueIds.length < 32
  ) {
    visitedLeagueIds.push(currentLeagueId);
    const { written, previousLeagueId } = await fetchSeasonForLeague(
      store,
      options,
      currentLeagueId,
      deps,
    );
    grandTotal += written;
    if (!previousLeagueId) break;
    console.log(
      `Discovered previous league id ${previousLeagueId}; continuing traversal...`,
    );
    currentLeagueId = previousLeagueId;
  }

  console.log(
    `All-seasons update complete. Visited ${visitedLeagueIds.length.toString()} league ids; total rows written: ${grandTotal.toString()}`,
  );
  return { written: grandTotal, leagueIds: visitedLeagueIds };
}

// Run only when executed as a script, so tests can import the helpers.
const executedPath = process.argv[1];
if (executedPath && import.meta.url === pathToFileURL(executedPath).href) {
  main().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(message);
    process.exit(1);
  });
}
