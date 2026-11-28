import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import type {
  MatchupHistoryScope,
  StoredMatchup,
} from '../frontend/src/data/matchupHistoryTypes.ts';
import { getMarginsForWeekFromEntries, getMatchupStore } from './matchupHistoryStore.ts';

const SEASON_2025: MatchupHistoryScope = { leagueId: 'league-2025', season: 2025 };
const SEASON_2026: MatchupHistoryScope = { leagueId: 'league-2026', season: 2026 };

const row = (
  scope: MatchupHistoryScope,
  week: number,
  team: string,
  margin: number,
): StoredMatchup => ({
  ...scope,
  week,
  team,
  opponent: `${team} Opponent`,
  pointsFor: 100 + margin,
  pointsAgainst: 100,
  margin,
  finished: true,
});

// Week 3 exists in both seasons; refreshing one must never touch the other.
const seeded: StoredMatchup[] = [
  row(SEASON_2025, 3, 'Alpha', 25),
  row(SEASON_2025, 4, 'Alpha', 4),
  row(SEASON_2026, 3, 'Alpha', 26),
];

const scopeKey = (m: StoredMatchup) => `${m.leagueId}/${m.season.toString()}/${m.week.toString()}`;

let dir: string;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'matchup-history-'));
});
after(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('JSON matchup store', () => {
  it('replaces only the matching league season and week', async () => {
    const jsonPath = join(dir, 'history.json');
    await writeFile(jsonPath, JSON.stringify(seeded));
    const store = await getMatchupStore({ kind: 'json', jsonPath });

    const updated = await store.appendWeek(SEASON_2026, 3, [row(SEASON_2026, 3, 'Alpha', -7)]);

    assert.deepEqual(
      updated.map((m) => [scopeKey(m), m.margin]),
      [
        ['league-2025/2025/3', 25],
        ['league-2025/2025/4', 4],
        ['league-2026/2026/3', -7],
      ],
    );
    const onDisk = JSON.parse(await readFile(jsonPath, 'utf8')) as StoredMatchup[];
    assert.equal(onDisk.length, 3);
    store.close();
  });

  it('stamps written rows with the scope it was given', async () => {
    const jsonPath = join(dir, 'stamp.json');
    const store = await getMatchupStore({ kind: 'json', jsonPath });

    const [written] = await store.appendWeek(SEASON_2025, 1, [
      { ...row(SEASON_2026, 9, 'Beta', 1) },
    ]);

    assert.equal(scopeKey(written), 'league-2025/2025/1');
  });
});

describe('scoped margin lookup', () => {
  it('reads one week of one season only', () => {
    const margins = getMarginsForWeekFromEntries(SEASON_2025, 3, seeded);

    assert.equal(margins.get('Alpha'), 25);
    assert.equal(margins.size, 2); // exact and normalized names
  });
});

// better-sqlite3 is a native module that must be built for the running Node
// version; the SQLite adapter is optional, so these tests skip when it can't load.
const sqliteUnavailable = (() => {
  try {
    const require = createRequire(import.meta.url);
    const Database = require('better-sqlite3') as new (path: string) => { close: () => void };
    new Database(':memory:').close();
    return false;
  } catch (error) {
    return `better-sqlite3 unavailable: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`;
  }
})();

describe('SQLite matchup store', { skip: sqliteUnavailable }, () => {
  it('replaces only the matching league season and week', async () => {
    const sqlitePath = join(dir, 'scoped.sqlite');
    const store = await getMatchupStore({ kind: 'sqlite', sqlitePath });
    await store.write(seeded);

    const updated = await store.appendWeek(SEASON_2025, 3, [row(SEASON_2025, 3, 'Alpha', -3)]);
    store.close();

    assert.deepEqual(
      updated.map((m) => [scopeKey(m), m.margin]),
      [
        ['league-2025/2025/3', -3],
        ['league-2025/2025/4', 4],
        ['league-2026/2026/3', 26],
      ],
    );
  });

  it('preserves an unscoped legacy table instead of guessing its season', async () => {
    const sqlitePath = join(dir, 'legacy.sqlite');
    const require = createRequire(import.meta.url);
    const Database = require('better-sqlite3') as new (path: string) => {
      exec: (sql: string) => void;
      prepare: (sql: string) => { all: () => unknown[] };
      close: () => void;
    };
    const legacy = new Database(sqlitePath);
    legacy.exec(`
      CREATE TABLE matchups (week INTEGER NOT NULL, team TEXT NOT NULL, opponent TEXT NOT NULL,
        points_for REAL NOT NULL, points_against REAL NOT NULL, margin REAL NOT NULL,
        finished INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (week, team));
      INSERT INTO matchups VALUES (3, 'Alpha', 'Beta', 110, 100, 10, 1);
    `);
    legacy.close();

    const store = await getMatchupStore({ kind: 'sqlite', sqlitePath });
    assert.deepEqual(await store.read(), []);
    store.close();

    const check = new Database(sqlitePath);
    assert.equal(check.prepare('SELECT * FROM matchups_unscoped_legacy').all().length, 1);
    check.close();
  });
});
