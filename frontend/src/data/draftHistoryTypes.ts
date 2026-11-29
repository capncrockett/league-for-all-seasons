/** One pick in an archived draft, trimmed to what the Draftboard shows. */
export type ArchivedDraftPick = {
  pickNo: number;
  round: number;
  /** Draft slot (column) the pick belonged to. */
  slot: number;
  /** Roster that made the pick. Differs from the slot's roster when the pick was traded. */
  rosterId: number;
  /** A Sleeper player id when one matched, so the board can show a headshot. */
  playerId: string;
  firstName: string | null;
  lastName: string | null;
  position: string | null;
  nflTeam: string | null;
};

/** A franchise as it was named that season. */
export type ArchivedDraftTeam = {
  /** The Sleeper roster id; Fleaflicker franchises use the Sleeper roster that continued them. */
  rosterId: number;
  teamName: string;
  /** Empty when the source lists no manager for the team that season. */
  managerName: string;
  avatarUrl: string | null;
};

export type ArchivedDraftSeason = {
  /** URL key under /draftboard/: the season for a rookie draft, `<season>-startup` for a startup. */
  id: string;
  season: string;
  /** Sleeper from 2024 on; Fleaflicker through 2023, before the league moved. */
  source: 'sleeper' | 'fleaflicker';
  leagueId: string;
  draftId: string;
  kind: 'startup' | 'rookie';
  type: 'linear' | 'snake' | 'auction';
  rounds: number;
  teams: number;
  /**
   * The roster that owned each draft slot (column). Null when the source doesn't record
   * pick ownership and the order changed between rounds: the board then shows picks in
   * the order they were made, each labeled with the team that made it.
   */
  slotToRosterId: Record<string, number> | null;
  franchises: ArchivedDraftTeam[];
  picks: ArchivedDraftPick[];
};

export type DraftHistoryStore = {
  /** Completed seasons before the current league, newest first. */
  seasons: ArchivedDraftSeason[];
};
