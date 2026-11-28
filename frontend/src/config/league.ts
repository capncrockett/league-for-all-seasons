// Centralized league configuration used by frontend pages.
//
// If you ever want to support multiple leagues or environments, consider
// promoting these to environment variables and wiring them through Vite.

export const LEAGUE_ID = '1225292474453336064';

// Sleeper creates a new league and draft ID for each dynasty season. Keep this
// separate from LEAGUE_ID until the rest of the app is moved to the 2026 league.
export const DRAFT_LEAGUE_ID = '1378427936817815552';
export const CURRENT_DRAFT_ID = '1378427936830394368';

export const PLAYOFF_WEEKS = {
  round1: 15,
  round2: 16,
  finals: 17,
} as const;
