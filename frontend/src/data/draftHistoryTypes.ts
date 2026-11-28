/** One pick in an archived draft, trimmed to what the Draftboard shows. */
export type ArchivedDraftPick = {
  pickNo: number;
  round: number;
  /** Draft slot (column) the pick belonged to. */
  slot: number;
  /** Roster that made the pick. Differs from the slot's roster when the pick was traded. */
  rosterId: number;
  playerId: string;
  firstName: string | null;
  lastName: string | null;
  position: string | null;
  nflTeam: string | null;
};

/** A franchise as it was named that season. */
export type ArchivedDraftTeam = {
  rosterId: number;
  teamName: string;
  managerName: string;
  avatarUrl: string | null;
};

export type ArchivedDraftSeason = {
  season: string;
  leagueId: string;
  draftId: string;
  /**
   * The league moved from Fleaflicker to Sleeper in 2023 and entered every carried-over
   * roster as one long draft, so the first Sleeper season is a roster migration, not a
   * real draft. Later seasons are rookie drafts.
   */
  kind: 'migration' | 'rookie';
  type: 'linear' | 'snake' | 'auction';
  rounds: number;
  teams: number;
  slotToRosterId: Record<string, number>;
  franchises: ArchivedDraftTeam[];
  picks: ArchivedDraftPick[];
};

export type DraftHistoryStore = {
  /** Completed seasons before the current league, newest first. */
  seasons: ArchivedDraftSeason[];
};
