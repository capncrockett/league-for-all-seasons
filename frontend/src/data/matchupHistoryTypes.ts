/**
 * Identifies one season of one Sleeper league. Sleeper creates a new league for
 * every dynasty season, so week numbers only mean something within a scope.
 */
export type MatchupHistoryScope = {
  /** Sleeper league id for the season. */
  leagueId: string;
  /** Season year as reported by Sleeper (e.g. 2025). */
  season: number;
};

export type StoredMatchup = MatchupHistoryScope & {
  week: number;
  team: string;
  opponent: string;
  pointsFor: number;
  pointsAgainst: number;
  margin: number;
  finished: boolean;
};

export type MatchupHistory = StoredMatchup[];
