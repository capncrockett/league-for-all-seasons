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

## Playoff seeding

- Playoffs begin Week 15 and conclude in Week 17.
- Six-team championship bracket; seeds 1 and 2 earn first-round byes.
- Seeds 1-3: Division winners, ordered by record (wins/losses/ties) > Points For.
- Seeds 4-5: Next two best records regardless of division > Points For.
- Seed 6: Highest Points For among teams not already seeded (ignores record/division).

## Bracket rules (routing)

- Champ Bowl
  - Seeds 1 and 2 get byes into Round 2.
  - Round 1: 4 vs 5 (top), and 3 vs 6 (bottom). Winners stay in Champ; losers drop into the Middling Bowl semifinals.
  - Round 2: 1 plays winner of 4/5; 2 plays winner of 3/6.
  - Finals: Round 2 winners play for 1st/2nd; Round 2 losers play to determine 3rd/4th. Champ finishers draft in reverse order (1.12–1.09).

- Middling Bowl
  - Round 2: two semifinals.
    - Semi 1: Champ R1 loser (3 vs 6) vs Seed 7.
    - Semi 2: Champ R1 loser (4 vs 5) vs Seed 8.
  - Round 3:
    - Winners play for 5th/6th (picks 1.05 and 1.06).
    - Losers play for 7th/8th (picks 1.07 and 1.08).

- Toilet Bowl (lottery bracket)
  - Seeds 9–12 form a four-team bracket.
  - Round 2: semifinals.
    - Semi 1: 9 vs 12.
    - Semi 2: 10 vs 11.
  - Round 3:
    - Winners play for 9th/10th and earn 15 and 8 lottery tickets respectively for the 1.01–1.04 draft picks.
    - Losers play for 11th/12th and earn 5 and 3 lottery tickets respectively.
