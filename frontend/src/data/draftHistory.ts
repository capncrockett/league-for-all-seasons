import type { SleeperDraft, SleeperDraftPick } from '../api/sleeper';
import type { DraftBoardTeam } from '../components/draft/DraftBoardGrid';
import type { ArchivedDraftSeason, DraftHistoryStore } from './draftHistoryTypes';
import sleeperStore from './draftHistoryStore.json';
import fleaflickerStore from './fleaflickerDraftStore.json';

// Within a season the rookie draft is listed before (newer than) the startup draft.
const KIND_ORDER: Record<ArchivedDraftSeason['kind'], number> = { rookie: 0, startup: 1 };

/** Completed drafts before the current season from Sleeper and Fleaflicker, newest first. */
export const ARCHIVED_DRAFTS: ArchivedDraftSeason[] = [
  ...(sleeperStore as DraftHistoryStore).seasons,
  ...(fleaflickerStore as DraftHistoryStore).seasons,
].sort((a, b) => Number(b.season) - Number(a.season) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);

/** Finds an archived draft by its /draftboard/ key, such as "2025" or "2018-startup". */
export const findArchivedDraft = (id: string): ArchivedDraftSeason | undefined =>
  ARCHIVED_DRAFTS.find((archived) => archived.id === id);

/** Converts an archived season into the shapes the live board already renders. */
export function archivedBoardData(archived: ArchivedDraftSeason): {
  draft: SleeperDraft;
  picks: SleeperDraftPick[];
  teamByRosterId: Map<number, DraftBoardTeam>;
} {
  return {
    draft: {
      draft_id: archived.draftId,
      league_id: archived.leagueId,
      season: archived.season,
      status: 'complete',
      type: archived.type,
      settings: { rounds: archived.rounds, teams: archived.teams },
      slot_to_roster_id: archived.slotToRosterId ?? {},
    },
    picks: archived.picks.map((pick) => ({
      draft_id: archived.draftId,
      draft_slot: pick.slot,
      pick_no: pick.pickNo,
      round: pick.round,
      picked_by: '',
      player_id: pick.playerId,
      roster_id: pick.rosterId,
      metadata: {
        first_name: pick.firstName ?? undefined,
        last_name: pick.lastName ?? undefined,
        position: pick.position ?? undefined,
        team: pick.nflTeam ?? undefined,
      },
    })),
    teamByRosterId: new Map(
      archived.franchises.map((team) => [
        team.rosterId,
        { name: team.teamName, owner: team.managerName, avatar: team.avatarUrl },
      ]),
    ),
  };
}
