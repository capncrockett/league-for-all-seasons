import type { SleeperDraft, SleeperDraftPick } from '../api/sleeper';
import type { DraftBoardTeam } from '../components/draft/DraftBoardGrid';
import type { ArchivedDraftSeason, DraftHistoryStore } from './draftHistoryTypes';
import store from './draftHistoryStore.json';

/** Completed drafts before the current season, newest first. */
export const ARCHIVED_DRAFTS: ArchivedDraftSeason[] = (store as DraftHistoryStore).seasons;

export const findArchivedDraft = (season: string): ArchivedDraftSeason | undefined =>
  ARCHIVED_DRAFTS.find((archived) => archived.season === season);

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
      slot_to_roster_id: archived.slotToRosterId,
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
