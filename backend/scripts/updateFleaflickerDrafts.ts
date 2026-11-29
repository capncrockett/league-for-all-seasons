import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import type {
  ArchivedDraftPick,
  ArchivedDraftSeason,
  ArchivedDraftTeam,
  DraftHistoryStore,
} from '../../frontend/src/data/draftHistoryTypes.ts';

// The league ran on Fleaflicker from 2018 until it moved to Sleeper in 2023. This
// one-off importer archives the Fleaflicker drafts next to the Sleeper ones (#49).

const STORE_URL = new URL('../../frontend/src/data/fleaflickerDraftStore.json', import.meta.url);
const API_BASE = 'https://www.fleaflicker.com/api';
export const FLEAFLICKER_LEAGUE_ID = 207066;
const TEAMS = 12;

type FleaflickerDraftSpec = {
  season: number;
  /** Fleaflicker's 1-based draft number within the season. */
  draftNumber: number;
  kind: ArchivedDraftSeason['kind'];
  type: 'linear' | 'snake';
  /** The rounds the league really drafted, when Fleaflicker's board runs longer. */
  rounds?: number;
};

/**
 * The drafts worth keeping, picked by hand after reading every draft Fleaflicker has
 * for the league:
 * - 2018 draft 1 is the 28-round startup draft, a snake draft. A few last-round picks of
 *   long-retired players were joke picks.
 * - 2018 draft 2 is the 2018 rookie draft. It was meant to be 4 rounds, like every later
 *   rookie draft, but was set up with 12 and the commissioner couldn't end it early. The
 *   league filled rounds 5-12 with joke picks of long-retired players, so only rounds 1-4
 *   are kept.
 * - 2021 draft 1 stopped after 13 picks and was redone as draft 2.
 * - The 2023 Fleaflicker season auto-played after the move to Sleeper; only its rookie
 *   draft is real.
 */
export const FLEAFLICKER_DRAFTS: readonly FleaflickerDraftSpec[] = [
  { season: 2023, draftNumber: 1, kind: 'rookie', type: 'linear' },
  { season: 2022, draftNumber: 1, kind: 'rookie', type: 'linear' },
  { season: 2021, draftNumber: 2, kind: 'rookie', type: 'linear' },
  { season: 2020, draftNumber: 1, kind: 'rookie', type: 'linear' },
  { season: 2019, draftNumber: 1, kind: 'rookie', type: 'linear' },
  { season: 2018, draftNumber: 2, kind: 'rookie', type: 'linear', rounds: 4 },
  { season: 2018, draftNumber: 1, kind: 'startup', type: 'snake' },
];

/**
 * Each Fleaflicker franchise (team id, stable 2018-2023) mapped to the Sleeper roster
 * that continued it from 2023 on. Managers changed over the years, but every orphaned
 * team was taken over. Confirmed by rosters: each team's 2023 Fleaflicker roster shares
 * 20-28 players with exactly one roster in Sleeper's 2023 migration draft, and none with
 * any other.
 */
export const FLEAFLICKER_TEAM_TO_ROSTER: Readonly<Record<number, number>> = {
  1376052: 1, // Hogan's Heroes / SaQuon-Do
  1376551: 2, // Passless Chaps
  1376990: 3, // Too Many Cooks in the Mixon
  1375935: 4, // Guess Who's Mack / CeeDee's TDs
  1375910: 5, // Volk Smash
  1375804: 6, // 8-Pete
  1375810: 7, // Cascadia
  1375764: 8, // Duck Norris
  1376015: 9, // Tig Ol Bitties
  1375851: 10, // Schlong long
  1375735: 11, // El Fuego de Chaz
  1375775: 12, // Bend it Like Beckham / The Bruise Cruise
};

// Only the fields the importer reads from Fleaflicker's responses.
type FleaflickerTeam = {
  id: number;
  name: string;
  logoUrl?: string;
  owners?: { displayName?: string }[];
};
export type FleaflickerStandings = {
  divisions?: { teams?: FleaflickerTeam[] }[];
};
type FleaflickerProPlayer = {
  id: number;
  nameFull?: string;
  nameFirst?: string;
  nameLast?: string;
  position?: string;
};
type FleaflickerSelection = {
  team: { id: number; name: string };
  player?: { proPlayer?: FleaflickerProPlayer };
  slot: { round: number; slot: number; overall?: number };
};
export type FleaflickerDraftBoard = {
  orderedSelections?: FleaflickerSelection[];
};

/** The subset of Sleeper's player database used to find headshots. */
export type SleeperPlayerLite = {
  full_name?: string;
  first_name?: string;
  last_name?: string;
  position?: string;
  years_exp?: number;
};

export type FleaflickerDependencies = {
  fetchStandings: (season: number) => Promise<FleaflickerStandings>;
  fetchDraftBoard: (season: number, draftNumber: number) => Promise<FleaflickerDraftBoard>;
  fetchSleeperPlayers: () => Promise<Record<string, SleeperPlayerLite>>;
  /** The current NFL season, to turn Sleeper's years_exp into a rookie year. */
  currentSeason: number;
};

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} returned ${response.status.toString()} ${response.statusText}`);
  }
  return (await response.json()) as T;
}

const liveDependencies: FleaflickerDependencies = {
  fetchStandings: (season) =>
    getJson(
      `${API_BASE}/FetchLeagueStandings?sport=NFL&league_id=${FLEAFLICKER_LEAGUE_ID.toString()}&season=${season.toString()}`,
    ),
  fetchDraftBoard: (season, draftNumber) =>
    getJson(
      `${API_BASE}/FetchLeagueDraftBoard?sport=NFL&league_id=${FLEAFLICKER_LEAGUE_ID.toString()}&season=${season.toString()}&draft_number=${draftNumber.toString()}`,
    ),
  fetchSleeperPlayers: () => getJson('https://api.sleeper.app/v1/players/nfl'),
  currentSeason: new Date().getFullYear(),
};

/** Lowercase letters only, without suffixes, so "D.J. Moore Jr." matches "DJ Moore". */
export const normalizeName = (name: string): string =>
  name
    .toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, '')
    .replace(/[^a-z]/g, '');

// Players Fleaflicker lists under a nickname Sleeper doesn't use.
const NAME_ALIASES: Readonly<Record<string, string>> = {
  hollywoodbrown: 'marquisebrown',
};

/**
 * Finds the Sleeper player id for a drafted player, so the board can show a headshot.
 * Matches on name and position, then on name alone when only one player has it. For a
 * rookie draft, a name shared by several players resolves to the one who was a rookie
 * that season. Returns null when nothing matches unambiguously.
 */
export type SleeperPlayerMatch = { id: string; position: string | null };

export function createSleeperPlayerMatcher(
  players: Record<string, SleeperPlayerLite>,
  currentSeason: number,
) {
  const byName = new Map<string, { id: string; player: SleeperPlayerLite }[]>();
  for (const [id, player] of Object.entries(players)) {
    const name = player.full_name ?? `${player.first_name ?? ''} ${player.last_name ?? ''}`.trim();
    if (!name) continue;
    const key = normalizeName(name);
    byName.set(key, [...(byName.get(key) ?? []), { id, player }]);
  }

  return (
    name: string,
    position: string | null,
    rookieSeason: number | null,
  ): SleeperPlayerMatch | null => {
    const key = normalizeName(name);
    const candidates = byName.get(NAME_ALIASES[key] ?? key) ?? [];
    const narrow = (list: typeof candidates) => {
      if (list.length <= 1 || rookieSeason === null) return list;
      const rookies = list.filter(
        ({ player }) =>
          player.years_exp !== undefined && currentSeason - player.years_exp === rookieSeason,
      );
      return rookies.length ? rookies : list;
    };
    const toMatch = ({ id, player }: (typeof candidates)[number]) => ({
      id,
      position: player.position ?? null,
    });
    const samePosition = narrow(candidates.filter(({ player }) => player.position === position));
    if (samePosition.length === 1) return toMatch(samePosition[0]);
    const anyPosition = narrow(candidates);
    return anyPosition.length === 1 ? toMatch(anyPosition[0]) : null;
  };
}

/** Each team as it was named that season, under the Sleeper roster that continued it. */
export function franchisesFromStandings(standings: FleaflickerStandings): ArchivedDraftTeam[] {
  return (standings.divisions ?? [])
    .flatMap((division) => division.teams ?? [])
    .map((team) => {
      const owners = (team.owners ?? [])
        .map((owner) => owner.displayName?.trim())
        .filter((name): name is string => Boolean(name));
      return {
        rosterId: rosterIdFor(team.id),
        teamName: team.name.trim(),
        // Empty when Fleaflicker lists no manager; the board then shows the team name.
        managerName: owners.join(' & '),
        avatarUrl: team.logoUrl ?? null,
      };
    })
    .sort((a, b) => a.rosterId - b.rosterId);
}

function rosterIdFor(teamId: number): number {
  const rosterId = FLEAFLICKER_TEAM_TO_ROSTER[teamId];
  if (rosterId === undefined) {
    throw new Error(`Fleaflicker team ${teamId.toString()} has no Sleeper roster mapping.`);
  }
  return rosterId;
}

/**
 * Turns one Fleaflicker draft into the archive's shape.
 *
 * Fleaflicker's `slot` is the pick's place within its round. In a snake draft that maps
 * to the team column directly in odd rounds and in reverse in even rounds, and round 1
 * gives each column's owner. The rookie drafts changed order between rounds and
 * Fleaflicker doesn't record who originally owned a pick, so they keep pick order and
 * leave `slotToRosterId` null.
 */
export function archiveFleaflickerDraft(
  spec: FleaflickerDraftSpec,
  board: FleaflickerDraftBoard,
  franchises: ArchivedDraftTeam[],
  matchPlayer: ReturnType<typeof createSleeperPlayerMatcher>,
): ArchivedDraftSeason {
  const selections = (board.orderedSelections ?? []).filter(
    (selection) => spec.rounds === undefined || selection.slot.round <= spec.rounds,
  );
  const rounds = Math.max(0, ...selections.map((selection) => selection.slot.round));
  const column = (round: number, slot: number) =>
    spec.type === 'snake' && round % 2 === 0 ? TEAMS + 1 - slot : slot;

  const picks: ArchivedDraftPick[] = selections
    .filter((selection) => selection.player?.proPlayer)
    .map((selection) => {
      const { round, slot } = selection.slot;
      const player = selection.player?.proPlayer as FleaflickerProPlayer;
      const fullName = player.nameFull ?? `${player.nameFirst ?? ''} ${player.nameLast ?? ''}`;
      const match = matchPlayer(
        fullName,
        player.position ?? null,
        spec.kind === 'rookie' ? spec.season : null,
      );
      return {
        pickNo: (round - 1) * TEAMS + slot,
        round,
        slot: column(round, slot),
        rosterId: rosterIdFor(selection.team.id),
        playerId: match?.id ?? `fleaflicker-${player.id.toString()}`,
        firstName: player.nameFirst ?? null,
        lastName: player.nameLast ?? player.nameFull ?? null,
        // Fleaflicker leaves team defenses without a position; Sleeper calls them DEF.
        position: player.position ?? match?.position ?? null,
        // Fleaflicker reports each player's current NFL team, not the one at draft time.
        nflTeam: null,
      };
    })
    .sort((a, b) => a.pickNo - b.pickNo);

  const slotToRosterId =
    spec.type === 'snake'
      ? Object.fromEntries(
          picks
            .filter((pick) => pick.round === 1)
            .map((pick) => [String(pick.slot), pick.rosterId]),
        )
      : null;

  const season = spec.season.toString();
  return {
    id: spec.kind === 'startup' ? `${season}-startup` : season,
    season,
    source: 'fleaflicker',
    leagueId: FLEAFLICKER_LEAGUE_ID.toString(),
    draftId: `fleaflicker-${season}-${spec.draftNumber.toString()}`,
    kind: spec.kind,
    type: spec.type,
    rounds,
    teams: TEAMS,
    slotToRosterId,
    franchises,
    picks,
  };
}

export async function buildFleaflickerDraftHistory(
  deps: FleaflickerDependencies = liveDependencies,
): Promise<DraftHistoryStore> {
  const matchPlayer = createSleeperPlayerMatcher(
    await deps.fetchSleeperPlayers(),
    deps.currentSeason,
  );
  const seasons: ArchivedDraftSeason[] = [];
  for (const spec of FLEAFLICKER_DRAFTS) {
    const [standings, board] = await Promise.all([
      deps.fetchStandings(spec.season),
      deps.fetchDraftBoard(spec.season, spec.draftNumber),
    ]);
    seasons.push(
      archiveFleaflickerDraft(spec, board, franchisesFromStandings(standings), matchPlayer),
    );
  }
  return { seasons };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length) throw new Error(`Unknown argument: ${args.join(' ')}. Takes no arguments.`);

  const store = await buildFleaflickerDraftHistory();
  await writeFile(STORE_URL, `${JSON.stringify(store, null, 2)}\n`);
  const unmatched = store.seasons.flatMap((season) =>
    season.picks
      .filter((pick) => pick.playerId.startsWith('fleaflicker-'))
      .map((pick) => `${season.id} ${pick.firstName ?? ''} ${pick.lastName ?? ''}`.trim()),
  );
  console.log(
    `Wrote ${store.seasons.length.toString()} Fleaflicker drafts (${store.seasons
      .map((season) => `${season.id}: ${season.picks.length.toString()} picks`)
      .join(', ')}) to frontend/src/data/fleaflickerDraftStore.json`,
  );
  if (unmatched.length) {
    console.log(
      `No Sleeper headshot for ${unmatched.length.toString()} picks: ${unmatched.join('; ')}`,
    );
  }
}

const executedPath = process.argv[1];
if (executedPath && import.meta.url === pathToFileURL(executedPath).href) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
