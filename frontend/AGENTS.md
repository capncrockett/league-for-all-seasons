# Frontend agent entry point

Read the root [AGENTS.md](../AGENTS.md) first. [WARP.md](WARP.md) is the detailed frontend index, and the [task map](../docs/agent-workflow.md#task-map) pairs each feature with its files and tests.

## Where things live

- Pages and their data loading: `src/pages/`. Routes and navigation: [src/App.tsx](src/App.tsx).
- Sleeper and ESPN clients and response types: [src/api/sleeper.ts](src/api/sleeper.ts) and [src/api/espn.ts](src/api/espn.ts).
- Pure transforms and calculations, such as seeding, seed ranges, odds, and pairing: `src/utils/`. Keep them out of React components so they can be unit tested.
- The custom Champ, Middling, and Toilet bracket engine: `src/bracket/`. The `keeper_*` slot IDs are intentional.
- Anything pinned to the top of the page sits at `top-(--site-header-height)`, below the sticky site header; [src/App.tsx](src/App.tsx) sets that height, and `tests/e2e/pinned-header.spec.ts` covers it.
- The season's league ID and playoff weeks: [src/config/league.ts](src/config/league.ts). It changes every season; see [docs/deployment.md](../docs/deployment.md).

## Testing

- Use the MSW handlers in [src/test/mocks/handlers.ts](src/test/mocks/handlers.ts) and the fixtures in [src/test/fixtures/sleeper.ts](src/test/fixtures/sleeper.ts) for deterministic page tests. Use `renderWithRouter` from [src/test/testUtils.tsx](src/test/testUtils.tsx) when a component needs the router.
- Keep score, zero, empty, and error states working when you change data loading. A failing secondary request (ESPN, the remaining schedule) should hide only what depends on it.
- Focused tests: `npm test -w frontend -- <path>`. Before committing: `npm run verify`. For visible UI or routing changes: `npm run verify -- --e2e`, and check desktop and phone widths in a browser.
