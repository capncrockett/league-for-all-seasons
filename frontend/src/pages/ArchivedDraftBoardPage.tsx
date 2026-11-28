import { useMemo } from 'react';
import { DraftBoardGrid } from '../components/draft/DraftBoardGrid';
import { DraftSeasonNav } from '../components/draft/DraftSeasonNav';
import { archivedBoardData } from '../data/draftHistory';
import type { ArchivedDraftSeason } from '../data/draftHistoryTypes';
import { buildDraftBoardSlots } from './draftBoardUtils';

/** A completed season's draft, rendered from the saved archive. It never refreshes. */
export function ArchivedDraftBoardPage({ archived }: { archived: ArchivedDraftSeason }) {
  const { draft, picks, teamByRosterId } = useMemo(() => archivedBoardData(archived), [archived]);
  // Completed picks carry the roster that made them, so trades need no extra data.
  const board = useMemo(() => buildDraftBoardSlots(draft, picks, []), [draft, picks]);
  const tradedCount = board.filter((slot) => slot.isTraded).length;
  const isMigration = archived.kind === 'migration';
  const kindLabel = isMigration ? 'Roster migration from Fleaflicker' : 'Dynasty rookie draft';

  return (
    <section className="mx-auto max-w-[1600px] px-3 py-8 sm:px-6">
      <div className="mb-6 text-left">
        <div className="mb-2 flex items-center gap-2">
          <span className="badge badge-neutral">Archived</span>
          <span className="text-sm opacity-60">{kindLabel}</span>
        </div>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
          {archived.season} Draftboard
        </h1>
        <p className="mt-1 text-sm opacity-70">
          {archived.rounds} rounds · {archived.teams} teams ·{' '}
          {archived.type === 'snake' ? 'Snake draft ↔' : 'Linear draft →'} · {picks.length} picks
          {tradedCount > 0 ? ` · ${tradedCount.toString()} traded` : ''}
        </p>
        {isMigration && (
          <p className="mt-1 max-w-3xl text-sm opacity-70">
            When the league moved from Fleaflicker to Sleeper, each team's roster was entered
            as draft picks. This board shows those carried-over rosters, not a real draft order.
          </p>
        )}
        <p className="mt-1 text-xs opacity-60">
          Teams and managers are shown as they were in {archived.season}.
        </p>
      </div>

      <DraftSeasonNav selected={archived.season} />

      <DraftBoardGrid
        draft={draft}
        board={board}
        teamByRosterId={teamByRosterId}
        currentPick={picks.length}
        completed
      />
    </section>
  );
}
