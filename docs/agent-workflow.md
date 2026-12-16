# Agent development workflow

LFAS is a companion site for one dynasty league. Favor correct league data, small fixes, and maintainable code within the requested scope. The root [AGENTS.md](../AGENTS.md) owns the git and verification rules. [frontend/AGENTS.md](../frontend/AGENTS.md) and [backend/AGENTS.md](../backend/AGENTS.md) are the directory entry points, and [CONTEXT.md](../CONTEXT.md) defines league terms.

## Start a session

```bash
git status --short --branch
npm run doctor
```

`doctor` is read-only. It checks Node against `engines`, the toolchain, SQLite, git hooks, and Playwright browsers. Use Node 26 and `npm ci` from the root on a fresh checkout. The app needs no secrets; don't read `.env` values to check setup.

## Verification commands

| Command                    | Runs                                                                        |
| -------------------------- | --------------------------------------------------------------------------- |
| `npm run verify:quick`     | Repo and docs checks, formatting, lint, typecheck, tooling tests            |
| `npm run verify`           | The quick checks plus frontend and backend tests and the production build   |
| `npm run verify -- --e2e`  | Everything, with Playwright (desktop and iPhone 12) instead of a bare build |
| `npm run verify -- --list` | Prints the plan without running it                                          |
| `npm run repo:check`       | `package.json` and `package-lock.json` agree, including workspaces          |
| `npm run docs:check`       | Internal Markdown links and stale branding                                  |

Checks run in order and stop at the first failure. Only one `verify` or Playwright run can hold a checkout at a time. A second one exits immediately and names the running command and its PID. Wait for it rather than deleting `.verification-lock`.

## Task map

Each feature's main files and tests. Paths are relative to `frontend/src/` unless they start with `backend/`. Some features land in open 1.2.0 PRs; see #4.

| Feature                                             | Implementation                                                                              | Tests                                                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Season-aware landing, routes, footer                | `App.tsx`, `components/LandingRedirect.tsx`, `utils/landingPath.ts`                         | `App.test.tsx`, `utils/landingPath.test.ts`                                                                |
| Standings table, insight chips, preseason divisions | `pages/StandingsPage.tsx`, `pages/standingsInsights.ts`                                     | `pages/StandingsPage.integration.test.tsx`, `pages/standingsInsights.test.ts`                              |
| Seeding rules                                       | `utils/sleeperTransforms.ts` (`computeSeeds`)                                               | `utils/sleeperTransforms.test.ts`                                                                          |
| Best/worst seed ranges                              | `utils/seedRanges.ts`, `utils/leagueSeedRanges.ts`                                          | `utils/seedRanges.test.ts`                                                                                 |
| Playoff, bye, Middling, and Toilet odds             | `utils/seasonSimulation.ts`, `utils/leagueOdds.ts`                                          | `utils/leagueOdds.test.ts`                                                                                 |
| If Today bracket and race panels                    | `pages/PlayoffsIfTodayPage.tsx`, `pages/narratives.tsx`, `components/PlayoffRacePanels.tsx` | `pages/narratives.test.ts`, `pages/PlayoffsIfTodayPage.integration.test.tsx`, `tests/e2e/if-today.spec.ts` |
| Live Playoffs / If Today switch                     | `components/PlayoffsLayout.tsx`, `components/LandingRedirect.tsx`, `utils/playoffStart.ts`  | `App.test.tsx`, `tests/e2e/playoffs.spec.ts`                                                               |
| Live Playoffs                                       | `pages/PlayoffsLivePage.tsx`, `bracket/`                                                    | `pages/PlayoffsLivePage*.test.tsx`                                                                         |
| Bracket cards                                       | `components/bracket/BracketTile.tsx`, `components/common/TeamAvatars.tsx`                   | `components/common/TeamAvatars.test.tsx`, `tests/e2e/bracket-cards.spec.ts`                                |
| Matchups                                            | `pages/MatchupsPage.tsx`, `components/matchups/MatchupCard.tsx`, `api/espn.ts`              | `pages/MatchupsPage.integration.test.tsx`, `components/matchups/MatchupCard.test.tsx`                      |
| Commissioner-edited scores                          | `api/sleeper.ts` (`scoreFor`), `utils/applyMatchupScores.ts`                                | `utils/sleeperTransforms.test.ts`, `utils/applyMatchupScores.test.ts`                                      |
| Draftboard                                          | `pages/DraftBoardPage.tsx`, `pages/draftBoardUtils.ts`                                      | `pages/DraftBoardPage*.test.tsx`, `pages/draftBoardUtils.test.ts`                                          |
| Matchup history (frontend)                          | `data/matchupHistory.ts`, `data/matchupHistoryStore.json`                                   | `data/matchupHistory.test.ts`                                                                              |
| Matchup history store and CLI                       | `backend/matchupHistoryStore.ts`, `backend/scripts/updateMatchupHistory.ts`                 | `backend/*.test.ts`, `backend/scripts/*.test.ts`                                                           |
| Verification tooling                                | `scripts/*.mjs` (repo root)                                                                 | `scripts/*.test.mjs`                                                                                       |

## Season rollover

Each new season needs `LEAGUE_ID` in `config/league.ts` updated to the new Sleeper league. See the checklist in [deployment.md](deployment.md).
