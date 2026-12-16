// Centralized league configuration used by frontend pages and backend scripts.
//
// Sleeper creates a new league, with its own rookie draft, for every dynasty
// season. At each annual rollover, set LEAGUE_ID to the new season's league
// (see docs/deployment.md). Earlier seasons stay reachable through each
// league's previous_league_id, and the current rookie draft comes from the
// league's draft_id.

/** 2026 season. */
export const LEAGUE_ID = '1378427936817815552';

export const PLAYOFF_WEEKS = {
  round1: 15,
  round2: 16,
  finals: 17,
} as const;

/** The playoffs start the week after the regular season ends. */
export const REGULAR_SEASON_WEEKS = PLAYOFF_WEEKS.round1 - 1;
