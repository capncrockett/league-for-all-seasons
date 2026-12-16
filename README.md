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

| Route                | Page                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------- |
| `/`                  | Opens Playoffs from Week 15 through the NFL postseason, and on Standings otherwise                  |
| `/playoffs`          | Opens Live Playoffs once every team's final regular-season game is on record; before that, If Today |
| `/playoffs/live`     | Live Playoffs: the real Champ, Middling, and Toilet brackets                                        |
| `/playoffs/if-today` | If Today: the brackets as if the season ended now, with race panels                                 |
| `/matchups`          | Weekly matchups with live scores                                                                    |
| `/standings`         | Standings with seeds, best/worst ranges, and odds                                                   |
| `/draftboard`        | The current season's rookie draft                                                                   |

The header has one Playoffs item. A switch on the page moves between Live Playoffs and If Today.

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

The [owner-reviewed rules audit](docs/investigations/2026-12-01-playoff-seeding/README.md) records the agreed rules and the evidence for them. The commissioners' December 16, 2026 decisions are tracked in [issue #67](https://github.com/capncrockett/league-for-all-seasons/issues/67). Owner-supplied league records are not published.

- LFAS has 14 regular-season weeks and playoffs in Weeks 15-17. The NFL's 18th regular-season week is outside this bracket.
- Seeds 1-3 go to division winners and seeds 4-12 to the remaining records. There is no PF-only sixth seed.
- Tied records use a simulated season: compare the teams' scores each regular-season week, then total points if the comparison is level. In larger groups, compare the lowest-scoring pair first and each winner with the next-highest scorer; select the highest-ranked team and rerun on the rest. All 14 weeks count now.
- Tied playoff games advance the higher seed.
- Live Playoffs and Matchups pair the playoff games from these rules, through `frontend/src/bracket/liveBracket.ts`. Sleeper supplies the records, rosters and scores. Its own playoff pairings are ignored, because they don't follow league rules unless a commissioner edits them.

### Champ Bowl

Seeds 1-2 have Week 15 byes; 3 plays 6 and 4 plays 5. Reseed the Week 16 survivors so the highest original seed plays the lowest. Week 17 decides first/second and third/fourth. Original rookie picks are 1.12, 1.11, 1.10 and 1.09 in that finishing order.

### Middling Bowl

The two Champ Round 1 losers join original seeds 7-8. Original seeds set the Week 16 games: the better-seeded loser plays seed 8 and the other plays seed 7. Week 15 scores don't change the pairings. Week 17 winners play for fifth/sixth and losers for seventh/eighth. Winning earns the earlier original pick, from 1.05 through 1.08.

### Toilet Bowl

Original seeds 9-12 sit out Week 15. Week 16 is 9 vs 12 and 10 vs 11; Week 17 determines ninth/tenth and eleventh/twelfth. Lottery entries are 15/8/5/3 in finishing order, plus one bonus entry for each Toilet Bowl team that outscores the league champion in Week 17. Winning improves lottery odds rather than guaranteeing 1.01.
