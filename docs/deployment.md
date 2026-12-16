# Deployment Strategy (Phase 7)

This is a short, actionable plan to ship the current frontend-only SPA and leave room for a later proxy/cache backend.

## What We’re Shipping Now

- React + Vite SPA in `frontend`, no server-side rendering.
- Direct, unauthenticated calls to Sleeper public APIs (CORS-friendly) and ESPN API (for game status).
- Client-side routing via `BrowserRouter` (needs SPA rewrite on host).
- Responsive mobile-first design with DaisyUI themes.

## ✅ Chosen Platform: Vercel

Why Vercel

- Zero configuration — auto-detects Vite projects
- Free tier: 100GB bandwidth/month (plenty for a league site)
- Automatic HTTPS and custom domains
- SPA routing works out of the box
- Instant preview deployments for PRs
- Deploys on every push to main

Current Deployment

- Repository: Connected to GitHub (`capncrockett/league-for-all-seasons`)
- Branch: `main` auto-deploys
- Build command: Auto-detected (runs from `frontend` directory)
- Output directory: `frontend/dist`
- Node version: 26.x. The root `package.json` declares `engines.node: "26.x"`, which Vercel uses over the dashboard default. Also set **Project Settings > Build and Deployment > Node.js Version** to 26.x so the dashboard matches (an owner-only setting).

Vercel-Specific Notes

- Vercel automatically handles SPA routing (no config needed)
- Build cache speeds up subsequent deployments
- Preview URLs generated for every PR
- Production URL: `[your-app].vercel.app` (add a custom domain in Vercel dashboard if desired)

## Config / Secrets

- League targeting: `LEAGUE_ID` in `frontend/src/config/league.ts` is the single source for every page and for the backend history CLI's default league.
- Annual rollover: Sleeper creates a new league, with a new league ID and rookie draft, for each dynasty season.
  1. When Sleeper creates the next season's league, set `LEAGUE_ID` to its ID. Find it in the Sleeper league URL, or confirm with `https://api.sleeper.app/v1/league/<id>`: its `previous_league_id` should be the current ID.
  2. The Draftboard reads the new rookie draft from the league's `draft_id`, so no draft ID needs changing.
  3. Check `PLAYOFF_WEEKS` against the new league's `playoff_week_start`.
  4. Release the change through a `release/x.y.z` branch.
- No private API keys are required for Sleeper/ESPN right now.
- Optional envs to add later:
  - `VITE_SENTRY_DSN` — error tracking
  - `VITE_FEATURE_FLAGS` — remote toggles
  - `VITE_ANALYTICS_ID` — analytics provider ID

## CI/CD Flow

Current Setup (Vercel)

1. Push to main: Vercel automatically builds and deploys to production.
2. Pull Requests: Vercel creates a preview deployment with a unique URL.
3. Build checks: Vercel runs `npm run build` — build must succeed. Its GitHub check means the build deployed, not that anything tested it.
4. Release branches: once Vercel deploys one, the `preview-e2e` check runs the Playwright suite against that deployment. Wait for it to pass before merging the release.

Optional GitHub Actions (future)

1. PRs: run `npm ci`, `npm run lint`, `npm run build` in `frontend`.
2. Add tests when a framework is configured.
3. Track bundle size changes.
4. Gate merges on passing checks.

## Release Readiness Checklist

- [x] Connect GitHub repo to Vercel
- [x] Confirm SPA routing works (Vercel handles automatically)
- [x] Fix case-sensitivity issues (macOS vs Linux)
- [x] Verify `npm run build` passes in Vercel
- [x] Mobile responsive design tested
- [ ] Add env-backed league ID (`VITE_LEAGUE_ID`) for easier league swaps
- [ ] Test all routes on production URL
- [ ] Verify ESPN API calls work from deployed environment
- [ ] Share production URL with league members
- [ ] Optional: Add custom domain for the league site (e.g., `lfas.example.com`)
- [ ] Optional: Create GitHub Action for additional CI checks

## Common Issues

Case-Sensitivity Errors

- macOS filesystem is case-insensitive, but Linux (Vercel) is case-sensitive.
- Always match import statements exactly to filename casing.
- Test with `npm run build` locally before pushing.

Build Timeouts

- Vercel free tier has a ~45s build timeout (rarely an issue for this project).

API Rate Limits

- Sleeper API: generous; this app’s call volume is low.
- ESPN API: generally permissive; also low volume per user.

## Later: Backend Proxy (optional)

- Add a small Node service in `backend` to cache Sleeper responses, hide any future API keys, and rate-limit.
- Host as a Vercel Serverless Function, Render Web Service, or Cloudflare Worker.
- Front it with the same static site.
- Until then, the static deploy is sufficient for league usage.
