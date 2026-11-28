# Backend agent entry point

Read the root [AGENTS.md](../AGENTS.md) first.

The backend is a set of Node 26 TypeScript scripts, run directly with Node's type stripping. It maintains the matchup history the frontend reads.

- [matchupHistoryStore.ts](matchupHistoryStore.ts): JSON (default) and SQLite stores. Every row is scoped by league and season.
- [scripts/updateMatchupHistory.ts](scripts/updateMatchupHistory.ts): the CLI behind `npm run fetch:matchups -w frontend -- --week=N`. It writes `frontend/src/data/matchupHistoryStore.json`, a committed file, so run it only when you mean to update history. Tests use injected fakes and temporary files instead.
- Tests: `npm run test -w backend` (`node --test`). Typecheck: `npm run typecheck -w backend`. Lint: `npm run lint -w backend`. `npm run verify` runs all three.
