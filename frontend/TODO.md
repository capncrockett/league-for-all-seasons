# Frontend TODO

## Draft history

- [x] Discover and display every past Sleeper draft by walking the league season chain (`npm run fetch:drafts -w frontend` writes `src/data/draftHistoryStore.json`).
- [x] Import the league's older Fleaflicker drafts from before the move to Sleeper, with a team mapping across platforms (#49). Standings, champions and matchups from those seasons are still to come.
- [x] Add a season selector to the draftboard (`/draftboard/:season`). FleaFlicker seasons can join it once imported.

## Tailwind cleanup (optional)

- Remove unused Vite starter CSS in `frontend/src/App.css` (no imports) or migrate any needed styles to Tailwind classes.
- Replace `.bracket-team-name`/`.bracket-score` rules in `frontend/src/index.css` with Tailwind utilities applied in `frontend/src/components/bracket/BracketTile.tsx` (line-clamp + responsive text sizing).
- Swap inline size styles in `frontend/src/components/common/TeamAvatars.tsx` for Tailwind size class mappings (e.g., `w-6 h-6`, `w-8 h-8`, `w-10 h-10`).
- Consider moving the 3D flip inline styles in `frontend/src/components/bracket/BracketTile.tsx` to Tailwind arbitrary utilities for consistency.
