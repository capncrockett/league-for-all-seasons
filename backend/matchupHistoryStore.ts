import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type {
  MatchupHistory,
  MatchupHistoryScope,
  StoredMatchup,
} from '../frontend/src/data/matchupHistoryTypes.ts';

// Local copy to avoid importing frontend module that statically loads JSON.
const normalizeTeamName = (name: string): string => name.replace(/’/g, "'").toLowerCase();

export type MatchupHistoryStore = {
  kind: 'json' | 'sqlite';
  describe: () => string;
  read: () => Promise<MatchupHistory>;
  write: (matchups: MatchupHistory) => Promise<MatchupHistory>;
  /** Replaces one week of one league season; other seasons and weeks are untouched. */
  appendWeek: (
    scope: MatchupHistoryScope,
    week: number,
    entries: StoredMatchup[],
  ) => Promise<MatchupHistory>;
  close: () => void;
};

export type StoreConfig = {
  kind?: 'json' | 'sqlite';
  jsonPath?: string;
  sqlitePath?: string;
};

const STORE_FILE_URL = new URL('../frontend/src/data/matchupHistoryStore.json', import.meta.url);
export const MATCHUP_HISTORY_STORE_PATH = fileURLToPath(STORE_FILE_URL);
const DEFAULT_SQLITE_PATH = fileURLToPath(
  new URL('../frontend/src/data/matchupHistory.sqlite', import.meta.url),
);

// Unscoped (week, team) table from before league/season scoping. Its rows can't
// be attributed to a season, so migration preserves them under this name.
const LEGACY_SQLITE_TABLE = 'matchups_unscoped_legacy';

const isInScope = (matchup: StoredMatchup, scope: MatchupHistoryScope): boolean =>
  matchup.leagueId === scope.leagueId && matchup.season === scope.season;

const sortMatchups = (matchups: MatchupHistory): MatchupHistory =>
  [...matchups].sort((a, b) => {
    if (a.season !== b.season) return a.season - b.season;
    if (a.leagueId !== b.leagueId) return a.leagueId.localeCompare(b.leagueId);
    if (a.week !== b.week) return a.week - b.week;
    return a.team.localeCompare(b.team);
  });

const roundEntry = (entry: StoredMatchup): StoredMatchup => ({
  ...entry,
  margin: Number(entry.margin.toFixed(2)),
  pointsFor: Number(entry.pointsFor.toFixed(2)),
  pointsAgainst: Number(entry.pointsAgainst.toFixed(2)),
});

function createJsonStore(path = MATCHUP_HISTORY_STORE_PATH): MatchupHistoryStore {
  const describe = () => `JSON store at ${path}`;

  const read = async (): Promise<MatchupHistory> => {
    try {
      const raw = await readFile(path, 'utf8');
      const parsed = JSON.parse(raw) as MatchupHistory;
      return sortMatchups(parsed);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
  };

  const write = async (matchups: MatchupHistory): Promise<MatchupHistory> => {
    const sorted = sortMatchups(matchups);
    const payload = `${JSON.stringify(sorted, null, 2)}\n`;
    await writeFile(path, payload, 'utf8');
    return sorted;
  };

  const appendWeek = async (
    scope: MatchupHistoryScope,
    week: number,
    entries: StoredMatchup[],
  ): Promise<MatchupHistory> => {
    const existing = await read();
    const kept = existing.filter((m) => !isInScope(m, scope) || m.week !== week);
    const normalized: MatchupHistory = entries.map(roundEntry).map((entry) => ({
      ...entry,
      ...scope,
      week,
    }));
    return write([...kept, ...normalized]);
  };

  return { kind: 'json', describe, read, write, appendWeek, close: () => undefined };
}

function ensureSqliteSchema(db: BetterSqliteDatabase): void {
  const columns = db.prepare('PRAGMA table_info(matchups)').all() as { name: string }[];
  const isScoped =
    columns.some((column) => column.name === 'league_id') &&
    columns.some((column) => column.name === 'season');

  if (columns.length > 0 && !isScoped) {
    const legacyExists =
      db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
        .all(LEGACY_SQLITE_TABLE).length > 0;
    if (legacyExists) {
      throw new Error(
        `Both an unscoped matchups table and ${LEGACY_SQLITE_TABLE} exist; inspect the database before migrating.`,
      );
    }
    db.exec(`ALTER TABLE matchups RENAME TO ${LEGACY_SQLITE_TABLE}; DROP INDEX IF EXISTS idx_matchups_week;`);
    console.warn(
      `Moved unscoped SQLite matchups to ${LEGACY_SQLITE_TABLE}; their seasons are unknown. Re-run with --all-seasons to rebuild scoped history.`,
    );
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS matchups (
      league_id TEXT NOT NULL,
      season INTEGER NOT NULL,
      week INTEGER NOT NULL,
      team TEXT NOT NULL,
      opponent TEXT NOT NULL,
      points_for REAL NOT NULL,
      points_against REAL NOT NULL,
      margin REAL NOT NULL,
      finished INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (league_id, season, week, team)
    );
    CREATE INDEX IF NOT EXISTS idx_matchups_scope_week ON matchups(league_id, season, week);
  `);
}

const toSqliteRow = (entry: StoredMatchup) => ({
  ...roundEntry(entry),
  finished: entry.finished ? 1 : 0,
});

type BetterSqliteStatement = {
  run: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => unknown[];
};

type BetterSqliteDatabase = {
  close: () => void;
  exec: (sql: string) => unknown;
  prepare: (sql: string) => BetterSqliteStatement;
  transaction: <Args extends unknown[], Result>(
    fn: (...args: Args) => Result,
  ) => (...args: Args) => Result;
};

type BetterSqliteCtor = new (path: string) => BetterSqliteDatabase;

async function loadBetterSqlite(): Promise<BetterSqliteCtor> {
  try {
    const mod = (await import('better-sqlite3')) as {
      default?: BetterSqliteCtor;
    };
    const ctor = mod.default ?? (mod as unknown as BetterSqliteCtor);
    return ctor;
  } catch {
    throw new Error(
      'better-sqlite3 is not installed. Install it to use the SQLite/Turso adapter.',
    );
  }
}

async function createSqliteStore(sqlitePath = DEFAULT_SQLITE_PATH): Promise<MatchupHistoryStore> {
  const BetterSqlite = await loadBetterSqlite();
  const db = new BetterSqlite(sqlitePath);
  ensureSqliteSchema(db);

  const describe = () => `SQLite store at ${sqlitePath}`;

  const read = (): Promise<MatchupHistory> => {
    const rows = db
      .prepare(
        'SELECT league_id AS leagueId, season, week, team, opponent, points_for AS pointsFor, points_against AS pointsAgainst, margin, finished FROM matchups ORDER BY season ASC, league_id ASC, week ASC, team ASC',
      )
      .all() as {
      leagueId: string;
      season: number;
      week: number;
      team: string;
      opponent: string;
      pointsFor: number;
      pointsAgainst: number;
      margin: number;
      finished: number | boolean;
    }[];
    const normalized = rows.map((row) => ({
      ...row,
      finished: row.finished === 1 || row.finished === true,
      margin: row.margin,
      pointsFor: row.pointsFor,
      pointsAgainst: row.pointsAgainst,
    }));
    return Promise.resolve(normalized);
  };

  const insertSql =
    'INSERT OR REPLACE INTO matchups (league_id, season, week, team, opponent, points_for, points_against, margin, finished) VALUES (@leagueId, @season, @week, @team, @opponent, @pointsFor, @pointsAgainst, @margin, @finished)';

  const write = async (matchups: MatchupHistory): Promise<MatchupHistory> => {
    const insert = db.prepare(insertSql);
    const tx = db.transaction((entries: StoredMatchup[]) => {
      db.exec('DELETE FROM matchups');
      entries.forEach((entry) => insert.run(toSqliteRow(entry)));
    });
    tx(matchups);
    return read();
  };

  const appendWeek = async (
    scope: MatchupHistoryScope,
    week: number,
    entries: StoredMatchup[],
  ): Promise<MatchupHistory> => {
    const insert = db.prepare(insertSql);
    const tx = db.transaction((rows: StoredMatchup[]) => {
      db.prepare('DELETE FROM matchups WHERE league_id = ? AND season = ? AND week = ?').run(
        scope.leagueId,
        scope.season,
        week,
      );
      rows.forEach((row) => insert.run(toSqliteRow({ ...row, ...scope, week })));
    });
    tx(entries);
    return read();
  };

  return { kind: 'sqlite', describe, read, write, appendWeek, close: () => db.close() };
}

export async function getMatchupStore(config: StoreConfig = {}): Promise<MatchupHistoryStore> {
  const envKind = process.env.MATCHUP_STORE?.toLowerCase();
  const envKindParsed: 'sqlite' | 'json' | null =
    envKind === 'sqlite' || envKind === 'json' ? envKind : null;
  const kind = config.kind ?? envKindParsed ?? 'json';

  if (kind === 'sqlite') {
    // A blank MATCHUP_SQLITE_PATH must not reach better-sqlite3, which treats ''
    // as a temporary database; fall back to the persistent default instead.
    return createSqliteStore(config.sqlitePath ?? (process.env.MATCHUP_SQLITE_PATH || undefined));
  }

  return createJsonStore(config.jsonPath);
}

async function withStore<T>(use: (store: MatchupHistoryStore) => Promise<T>): Promise<T> {
  const store = await getMatchupStore();
  try {
    return await use(store);
  } finally {
    store.close();
  }
}

export async function readMatchupHistoryFromDisk(): Promise<MatchupHistory> {
  return withStore((store) => store.read());
}

export async function writeMatchupHistoryToDisk(
  matchups: MatchupHistory,
): Promise<MatchupHistory> {
  return withStore((store) => store.write(matchups));
}

export async function appendWeekMatchups(
  scope: MatchupHistoryScope,
  week: number,
  entries: StoredMatchup[],
): Promise<MatchupHistory> {
  return withStore((store) => store.appendWeek(scope, week, entries));
}

export function getMarginsForWeekFromEntries(
  scope: MatchupHistoryScope,
  week: number,
  entries: MatchupHistory,
): Map<string, number> {
  const margins = new Map<string, number>();
  entries
    .filter((m) => isInScope(m, scope) && m.week === week)
    .forEach((m) => {
      margins.set(m.team, m.margin);
      margins.set(normalizeTeamName(m.team), m.margin);
    });
  return margins;
}
