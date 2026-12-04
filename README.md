# League For All Seasons Playoffs

Playoff visualization and bracket UI for a Sleeper dynasty league.

## Tech Stack

- React
- Vite
- TypeScript
- Tailwind CSS
- DaisyUI
- ESLint and Prettier (`npm run lint`, `npm run format`), with a pre-commit hook that formats staged files

## Testing

- Unit/integration: `cd frontend && npm test` (Jest + RTL, jsdom). See `TESTING.md` for roadmap.
- E2E smoke: `npm run test:e2e:local -w frontend` (Playwright) tests the checked-out code and starts Vite for you. Install browsers first with `npm run test:e2e:install -w frontend`. To test a deployment instead, run `npm run test:e2e -w frontend` with `E2E_BASE_URL` set (staging by default).

## Pages

| Route                | Page                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------ |
| `/`                  | Lands on Live Playoffs from Week 15 through the NFL postseason, and on Standings otherwise |
| `/playoffs/live`     | Live Playoffs: the real Champ, Middling, and Toilet brackets                               |
| `/playoffs/if-today` | If Today: the brackets as if the season ended now, with race panels                        |
| `/matchups`          | Weekly matchups with live scores                                                           |
| `/standings`         | Standings with seeds, best/worst ranges, and odds                                          |
| `/draftboard`        | The current season's rookie draft                                                          |

See [CONTEXT.md](./CONTEXT.md) for league terms.

## Getting Started

```bash
cd frontend
npm install
npm run dev
```

Local-only settings (the Playwright target, the Vercel bypass secret, and the backend store switches) go in a gitignored `.env`. Copy [`.env.example`](./.env.example) to start.

## Contributing workflow

Development happens on purpose-named branches such as `feature/draftboard`, with small conventional commits and pull-request review before merging to `main`. Agents and contributors must follow the authoritative Git and verification rules in [`AGENTS.md`](./AGENTS.md).

Releases use semantic versioning: the root `package.json` version is the release number, and work ships through `release/MAJOR.MINOR.PATCH` branches. See [`docs/versioning.md`](./docs/versioning.md) for how to choose the bump and cut a release.

## Playoff rules

The [owner-reviewed rules audit](docs/investigations/2026-12-01-playoff-seeding/README.md) records the agreed target and pending commissioner decisions. The rules below describe current behavior. Construction notices remain while the commissioners resolve [issue #67](https://github.com/capncrockett/league-for-all-seasons/issues/67). Owner-supplied league records are not published.

- LFAS has 14 regular-season weeks and playoffs in Weeks 15-17. The NFL's 18th regular-season week is outside this bracket.
- Current practice gives seeds 1-3 to division winners and seeds 4-12 to the remaining records. There is no PF-only sixth seed. Division priority remains in place while the commissioners review the older record-only rule.
- Tied records use a simulated season: compare the teams' scores each regular-season week, then total points if the comparison is level. In larger groups, compare the lowest-scoring pair first and each winner with the next-highest scorer; select the highest-ranked team and rerun on the rest. All 14 weeks count now.
- Tied playoff games advance the higher seed.

### Champ Bowl

Seeds 1-2 have Week 15 byes; 3 plays 6 and 4 plays 5. Reseed the Week 16 survivors so the highest original seed plays the lowest. Week 17 decides first/second and third/fourth. Original rookie picks are 1.12, 1.11, 1.10 and 1.09 in that finishing order.

### Middling Bowl

The two Champ Round 1 losers join original seeds 7-8. Their Round 1 scores determine fresh Middling seeds 1-2, with an equal score going to the better original seed. Original seeds 7 and 8 remain fresh 3 and 4; whether their Week 15 scores should reorder them is still with the commissioners. Week 16 is fresh 1 vs 4 and 2 vs 3. Week 17 winners play for fifth/sixth and losers for seventh/eighth. Winning earns the earlier original pick, from 1.05 through 1.08.

### Toilet Bowl

Original seeds 9-12 sit out Week 15. Week 16 is 9 vs 12 and 10 vs 11; Week 17 determines ninth/tenth and eleventh/twelfth. Current lottery entries remain 15/8/5/3 in finishing order. Winning improves lottery odds rather than guaranteeing 1.01. The commissioners are reviewing the older alternative weights, a proposed bonus entry and the earlier schedule; none replaces current practice until they decide.
