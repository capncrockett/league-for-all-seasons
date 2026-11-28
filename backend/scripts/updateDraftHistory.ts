import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import {
  buildSleeperAvatarThumbUrl,
  getDraft,
  getDraftPicks,
  getLeague,
  getLeagueRosters,
  getLeagueUsers,
  type SleeperDraft,
  type SleeperDraftPick,
  type SleeperRoster,
  type SleeperUser,
} from '../../frontend/src/api/sleeper.ts';
import type {
  ArchivedDraftSeason,
  ArchivedDraftTeam,
  DraftHistoryStore,
} from '../../frontend/src/data/draftHistoryTypes.ts';
import { LEAGUE_ID } from '../../frontend/src/config/league.ts';

const STORE_URL = new URL('../../frontend/src/data/draftHistoryStore.json', import.meta.url);
// Seasons have far fewer than this; it only stops a malformed previous_league_id loop.
const MAX_SEASONS = 32;
/** Rookie drafts run 4 rounds; anything past this is not a rookie draft. */
const MAX_ROOKIE_ROUNDS = 6;

/** The Sleeper calls the archiver makes. Tests inject fakes so they never hit the network. */
export type DraftHistoryDependencies = {
  getLeague: typeof getLeague;
  getLeagueUsers: typeof getLeagueUsers;
  getLeagueRosters: typeof getLeagueRosters;
  getDraft: typeof getDraft;
  getDraftPicks: typeof getDraftPicks;
};

const sleeperDependencies: DraftHistoryDependencies = {
  getLeague,
  getLeagueUsers,
  getLeagueRosters,
  getDraft,
  getDraftPicks,
};

/** Each roster's team name and manager as they were in that season's league. */
export function franchisesFor(users: SleeperUser[], rosters: SleeperRoster[]): ArchivedDraftTeam[] {
  const usersById = new Map(users.map((user) => [user.user_id, user]));
  return rosters
    .map((roster) => {
      const user = usersById.get(roster.owner_id);
      const managerName = user?.display_name || user?.username || 'Unknown manager';
      return {
        rosterId: roster.roster_id,
        teamName:
          user?.metadata?.team_name?.trim() ||
          managerName ||
          `Roster ${roster.roster_id.toString()}`,
        managerName,
        avatarUrl: user?.metadata?.avatar || buildSleeperAvatarThumbUrl(user?.avatar) || null,
      };
    })
    .sort((a, b) => a.rosterId - b.rosterId);
}

export function archiveDraftSeason(
  leagueId: string,
  draft: SleeperDraft,
  picks: SleeperDraftPick[],
  users: SleeperUser[],
  rosters: SleeperRoster[],
): ArchivedDraftSeason {
  return {
    id: draft.season,
    season: draft.season,
    source: 'sleeper',
    leagueId,
    draftId: draft.draft_id,
    // Every archived Sleeper draft is a rookie draft; the migration draft is skipped below.
    kind: 'rookie',
    type: draft.type,
    rounds: draft.settings.rounds,
    teams: draft.settings.teams,
    slotToRosterId: draft.slot_to_roster_id,
    franchises: franchisesFor(users, rosters),
    picks: [...picks]
      .sort((a, b) => a.pick_no - b.pick_no)
      .map((pick) => ({
        pickNo: pick.pick_no,
        round: pick.round,
        slot: pick.draft_slot,
        rosterId: pick.roster_id,
        playerId: pick.player_id,
        firstName: pick.metadata.first_name ?? null,
        lastName: pick.metadata.last_name ?? null,
        position: pick.metadata.position ?? null,
        nflTeam: pick.metadata.team ?? null,
      })),
  };
}

/**
 * Archives the main draft of every completed season before `currentLeagueId`,
 * following previous_league_id. The current season stays live on the page.
 */
export async function buildDraftHistory(
  currentLeagueId: string,
  deps: DraftHistoryDependencies = sleeperDependencies,
): Promise<DraftHistoryStore> {
  const current = await deps.getLeague(currentLeagueId);
  const chain: string[] = [];
  let previous = current.previous_league_id ?? undefined;
  while (previous && !chain.includes(previous) && chain.length < MAX_SEASONS) {
    chain.push(previous);
    previous = (await deps.getLeague(previous)).previous_league_id ?? undefined;
  }

  const seasons: ArchivedDraftSeason[] = [];
  for (const [index, leagueId] of chain.entries()) {
    const [league, users, rosters] = await Promise.all([
      deps.getLeague(leagueId),
      deps.getLeagueUsers(leagueId),
      deps.getLeagueRosters(leagueId),
    ]);
    const [draft, picks] = await Promise.all([
      deps.getDraft(league.draft_id),
      deps.getDraftPicks(league.draft_id),
    ]);
    if (draft.status !== 'complete') {
      console.warn(`Skipping ${draft.season} draft ${draft.draft_id}: status is ${draft.status}.`);
      continue;
    }
    // The league moved from Fleaflicker to Sleeper in 2023 and entered every carried-over
    // roster as one long draft. That draft means nothing on its own, so it is not archived;
    // the real 2023 rookie draft happened on Fleaflicker (#49).
    if (index === chain.length - 1 && draft.settings.rounds > MAX_ROOKIE_ROUNDS) {
      console.log(
        `Skipping ${draft.season} draft ${draft.draft_id}: the ${draft.settings.rounds.toString()}-round Fleaflicker roster migration.`,
      );
      continue;
    }
    seasons.push(archiveDraftSeason(leagueId, draft, picks, users, rosters));
  }
  return { seasons };
}

async function main() {
  const args = process.argv.slice(2);
  const leagueArg = args.find((arg) => arg.startsWith('--league='));
  const unknown = args.filter((arg) => arg !== leagueArg);
  if (unknown.length)
    throw new Error(`Unknown argument: ${unknown.join(' ')}. Usage: [--league=ID]`);
  const leagueId = leagueArg ? leagueArg.split('=')[1] : LEAGUE_ID;

  const store = await buildDraftHistory(leagueId);
  await writeFile(STORE_URL, `${JSON.stringify(store, null, 2)}\n`);
  console.log(
    `Wrote ${store.seasons.length.toString()} archived drafts (${store.seasons
      .map((season) => `${season.season}: ${season.picks.length.toString()} picks`)
      .join(', ')}) to frontend/src/data/draftHistoryStore.json`,
  );
}

const executedPath = process.argv[1];
if (executedPath && import.meta.url === pathToFileURL(executedPath).href) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
