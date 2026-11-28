import { useMemo } from 'react';
import { DraftBoardGrid } from '../components/draft/DraftBoardGrid';
import { DraftSeasonNav } from '../components/draft/DraftSeasonNav';
import { archivedBoardData } from '../data/draftHistory';
import type { ArchivedDraftSeason } from '../data/draftHistoryTypes';
import { buildDraftBoardSlots } from './draftBoardUtils';

const KIND_LABELS: Record<ArchivedDraftSeason['kind'], string> = {
  startup: 'Dynasty startup draft',
  rookie: 'Dynasty rookie draft',
};

/** A completed season's draft, rendered from the saved archive. It never refreshes. */
export function ArchivedDraftBoardPage({ archived }: { archived: ArchivedDraftSeason }) {
  const { draft, picks, teamByRosterId } = useMemo(() => archivedBoardData(archived), [archived]);
  // Without slot owners the columns are picks within a round, not teams, so no pick
  // counts as traded: each one simply belongs to the team that made it.
  const pickOrder = archived.slotToRosterId === null;
  // Completed picks carry the roster that made them, so trades need no extra data.
  const board = useMemo(() => {
    const slots = buildDraftBoardSlots(draft, picks, []);
    return pickOrder
      ? slots.map((slot) => ({ ...slot, originalRosterId: slot.ownerRosterId, isTraded: false }))
      : slots;
  }, [draft, picks, pickOrder]);
  const tradedCount = board.filter((slot) => slot.isTraded).length;
  const fromFleaflicker = archived.source === 'fleaflicker';

  return (
    <section className="mx-auto max-w-[1600px] px-3 py-8 sm:px-6">
      <div className="mb-6 text-left">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="badge badge-neutral">Archived</span>
          {fromFleaflicker && <span className="badge badge-outline">Fleaflicker</span>}
          <span className="text-sm opacity-60">{KIND_LABELS[archived.kind]}</span>
        </div>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
          {archived.season} {archived.kind === 'startup' ? 'Startup ' : ''}Draftboard
        </h1>
        <p className="mt-1 text-sm opacity-70">
          {archived.rounds} rounds · {archived.teams} teams ·{' '}
          {archived.type === 'snake' ? 'Snake draft ↔' : 'Linear draft →'} · {picks.length} picks
          {tradedCount > 0 ? ` · ${tradedCount.toString()} traded` : ''}
        </p>
        <p className="mt-1 max-w-3xl text-xs opacity-60">
          Teams and managers are shown as they were in {archived.season}.
          {fromFleaflicker &&
            ' The league played on Fleaflicker until it moved to Sleeper in 2023; this draft comes from there.'}
          {pickOrder &&
            " Fleaflicker doesn't record who originally owned each pick, and the order changed between rounds, so columns are the picks of each round in order, and every pick names the manager who made it."}
        </p>
      </div>

      <DraftSeasonNav selected={archived.id} />

      <DraftBoardGrid
        draft={draft}
        board={board}
        teamByRosterId={teamByRosterId}
        currentPick={picks.length}
        completed
        pickOrder={pickOrder}
      />
    </section>
  );
}
