import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import type {
  SleeperLeague,
  SleeperMatchup,
  SleeperRoster,
  SleeperUser,
} from "../../frontend/src/api/sleeper.ts";
import { getMatchupStore } from "../matchupHistoryStore.ts";
import {
  buildMatchups,
  parseArgs,
  updateMatchupHistory,
  type UpdateDependencies,
} from "./updateMatchupHistory.ts";

describe("parseArgs", () => {
  it("collects --week, --weeks, and --range into sorted unique weeks", () => {
    const options = parseArgs(
      ["--week=9", "--weeks=3, 1", "--range=2-4"],
      "default-league",
    );
    assert.deepEqual(options.weeks, [1, 2, 3, 4, 9]);
    assert.equal(options.leagueId, "default-league");
    assert.equal(options.markFinished, true);
    assert.equal(options.allSeasons, false);
  });

  it("reads --league, --unfinished, --all-seasons, and the season modes", () => {
    const options = parseArgs([
      "--league=abc",
      "--unfinished",
      "--all-seasons",
    ]);
    assert.equal(options.leagueId, "abc");
    assert.equal(options.markFinished, false);
    assert.equal(options.allSeasons, true);
    assert.equal(parseArgs(["--playoffs-only"]).mode, "playoffs");
    assert.equal(parseArgs(["--regular-season-only"]).mode, "regular");
  });

  it("rejects unknown arguments instead of ignoring them", () => {
    assert.throws(
      () => parseArgs(["--weeks", "3"]),
      /Unknown argument: --weeks/,
    );
    assert.throws(
      () => parseArgs(["--week=1", "--dry-run"]),
      /Unknown argument: --dry-run/,
    );
  });

  it("requires target weeks unless a season mode or --all-seasons is given", () => {
    assert.throws(() => parseArgs([]), /Pass target weeks/);
  });
});

const league = (
  leagueId: string,
  season: string,
  previous?: string,
): SleeperLeague => ({
  total_rosters: 2,
  status: "in_season",
  sport: "nfl",
  settings: { playoff_week_start: 15 },
  season_type: "regular",
  season,
  scoring_settings: {},
  roster_positions: [],
  name: `League ${season}`,
  league_id: leagueId,
  draft_id: `draft-${season}`,
  previous_league_id: previous,
});

const users: SleeperUser[] = [
  {
    user_id: "user-a",
    username: "alpha",
    display_name: "Alpha Manager",
    metadata: { team_name: "Alpha" },
  },
  { user_id: "user-b", username: "beta", display_name: "Beta Manager" },
] as SleeperUser[];

const rosters = (leagueId: string): SleeperRoster[] =>
  [
    {
      roster_id: 1,
      owner_id: "user-a",
      league_id: leagueId,
      starters: [],
      players: [],
      reserve: [],
      settings: {},
    },
    {
      roster_id: 2,
      owner_id: "user-b",
      league_id: leagueId,
      starters: [],
      players: [],
      reserve: [],
      settings: {},
    },
  ] as unknown as SleeperRoster[];

const matchup = (
  rosterId: number,
  matchupId: number | null,
  points: number,
  customPoints?: number,
) =>
  ({
    roster_id: rosterId,
    matchup_id: matchupId,
    points,
    custom_points: customPoints,
    starters: [],
    players: [],
  }) as unknown as SleeperMatchup;

describe("buildMatchups", () => {
  it("writes both sides of a game, honors commissioner overrides, and skips byes", () => {
    const names = new Map([
      [1, "Alpha"],
      [2, "Beta"],
    ]);
    const rows = buildMatchups(
      5,
      [matchup(1, 7, 100.004), matchup(2, 7, 90, 120.5), matchup(3, null, 80)],
      names,
      true,
      "league-x",
      2026,
    );

    assert.equal(rows.length, 2);
    const alpha = rows.find((row) => row.team === "Alpha");
    assert.deepEqual(alpha, {
      leagueId: "league-x",
      season: 2026,
      week: 5,
      team: "Alpha",
      opponent: "Beta",
      pointsFor: 100,
      pointsAgainst: 120.5,
      margin: -20.5,
      finished: true,
    });
  });
});

describe("updateMatchupHistory", () => {
  let dir: string;
  before(async () => {
    dir = await mkdtemp(join(tmpdir(), "matchup-cli-"));
  });
  after(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const leagues = new Map([
    ["league-2026", league("league-2026", "2026", "league-2025")],
    ["league-2025", league("league-2025", "2025")],
  ]);
  const requests: string[] = [];
  const fakeSleeper: UpdateDependencies = {
    getLeague: (id) => {
      requests.push(`league:${id}`);
      const found = leagues.get(id);
      return found
        ? Promise.resolve(found)
        : Promise.reject(new Error(`no league ${id}`));
    },
    getLeagueUsers: () => Promise.resolve(users),
    getLeagueRosters: (id) => Promise.resolve(rosters(id)),
    getLeagueMatchupsForWeek: (id, week) => {
      requests.push(`matchups:${id}:${week.toString()}`);
      return Promise.resolve([matchup(1, 1, 100 + week), matchup(2, 1, 90)]);
    },
  };

  it("stamps every row with the league and season Sleeper reports", async () => {
    const store = await getMatchupStore({
      kind: "json",
      jsonPath: join(dir, "single.json"),
    });
    try {
      const result = await updateMatchupHistory(
        store,
        parseArgs(["--weeks=1,2", "--league=league-2026"]),
        fakeSleeper,
      );
      assert.deepEqual(result, { written: 4, leagueIds: ["league-2026"] });

      const rows = await store.read();
      assert.equal(rows.length, 4);
      assert.ok(
        rows.every(
          (row) => row.leagueId === "league-2026" && row.season === 2026,
        ),
      );
      assert.deepEqual(
        [...new Set(rows.map((row) => row.week))].sort(),
        [1, 2],
      );
    } finally {
      store.close();
    }
  });

  it("follows previous_league_id with --all-seasons and keeps each season separate", async () => {
    const store = await getMatchupStore({
      kind: "json",
      jsonPath: join(dir, "chain.json"),
    });
    try {
      const result = await updateMatchupHistory(
        store,
        parseArgs(["--week=3", "--league=league-2026", "--all-seasons"]),
        fakeSleeper,
      );
      assert.deepEqual(result.leagueIds, ["league-2026", "league-2025"]);

      const rows = await store.read();
      const seasons = rows.map(
        (row) =>
          `${row.leagueId}/${row.season.toString()}/${row.week.toString()}`,
      );
      assert.deepEqual([...new Set(seasons)].sort(), [
        "league-2025/2025/3",
        "league-2026/2026/3",
      ]);
    } finally {
      store.close();
    }
  });

  it("refuses to write rows when Sleeper reports an unusable season", async () => {
    const store = await getMatchupStore({
      kind: "json",
      jsonPath: join(dir, "bad.json"),
    });
    leagues.set("league-bad", league("league-bad", "not-a-year"));
    try {
      await assert.rejects(
        updateMatchupHistory(
          store,
          parseArgs(["--week=1", "--league=league-bad"]),
          fakeSleeper,
        ),
        /unusable season/,
      );
      assert.deepEqual(await store.read(), []);
    } finally {
      store.close();
    }
  });
});
