# Frontend TODO

## Draft history

- Discover and display every past Sleeper rookie draft by walking the league season chain and fetching each season's drafts/picks.
- Import the league's older FleaFlicker rookie drafts from before the move to Sleeper, with a normalized team/owner mapping across platforms.
- Add a season selector to the draftboard once both historical sources are available.

## Tailwind cleanup (optional)

- Remove unused Vite starter CSS in `frontend/src/App.css` (no imports) or migrate any needed styles to Tailwind classes.
- Replace `.bracket-team-name`/`.bracket-score` rules in `frontend/src/index.css` with Tailwind utilities applied in `frontend/src/components/bracket/BracketTile.tsx` (line-clamp + responsive text sizing).
- Swap inline size styles in `frontend/src/components/common/TeamAvatars.tsx` for Tailwind size class mappings (e.g., `w-6 h-6`, `w-8 h-8`, `w-10 h-10`).
- Consider moving the 3D flip inline styles in `frontend/src/components/bracket/BracketTile.tsx` to Tailwind arbitrary utilities for consistency.
