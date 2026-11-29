import { useNavigate } from 'react-router-dom';
import { ARCHIVED_DRAFTS } from '../../data/draftHistory';

const CURRENT = 'current';

/** Switches the Draftboard between the live current draft and archived seasons. */
export function DraftSeasonNav({ selected }: { selected: string | null }) {
  const navigate = useNavigate();
  if (ARCHIVED_DRAFTS.length === 0) return null;

  return (
    <label className="mb-4 flex items-center gap-2 text-sm">
      <span className="opacity-70">Season</span>
      <select
        className="select select-bordered select-sm"
        aria-label="Draft season"
        value={selected ?? CURRENT}
        onChange={(event) => {
          const id = event.target.value;
          void navigate(id === CURRENT ? '/draftboard' : `/draftboard/${id}`);
        }}
      >
        <option value={CURRENT}>Current season (live)</option>
        {ARCHIVED_DRAFTS.map((archived) => (
          <option key={archived.id} value={archived.id}>
            {archived.season} {archived.kind} draft
          </option>
        ))}
      </select>
    </label>
  );
}
