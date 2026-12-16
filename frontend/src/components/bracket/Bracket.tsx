// src/components/bracket/Bracket.tsx

import type { FC, ReactNode } from 'react';
import type { BracketSlot } from '../../bracket/types';
import type { Team } from '../../models/fantasy';
import { ChampBracket } from './ChampBracket';
import { KeeperBracket } from './KeeperBracket';
import { ToiletBracket } from './ToiletBracket';

interface BracketProps {
  slots: BracketSlot[];
  teams: Team[];
  highlightTeamId?: number | null;
  mode: 'score' | 'reward';
  byeWeekPointsByTeamId?: Map<number, number> | null;
  /**
   * Shown on the Champ Bowl heading's line, then pinned over the boards as they
   * scroll, so it never needs a scroll back up.
   */
  controls?: ReactNode;
}

export const Bracket: FC<BracketProps> = ({
  slots,
  teams,
  highlightTeamId,
  mode,
  byeWeekPointsByTeamId,
  controls,
}) => {
  const teamsById = new Map<number, Team>();
  teams.forEach((t) => teamsById.set(t.sleeperRosterId, t));

  const champSlots = slots.filter((s) => s.bracketId === 'champ');
  const keeperSlots = slots.filter((s) => s.bracketId === 'keeper');
  const toiletSlots = slots.filter((s) => s.bracketId === 'toilet');

  return (
    <div>
      {controls && (
        // No height of its own, so the boards lay out as if it were absent;
        // its row matches the heading's line height to sit level with it.
        <div className="sticky top-[calc(var(--site-header-height,0px)+0.5rem)] z-30 h-0">
          <div className="flex h-5 md:h-7 items-center justify-end">
            <div className="rounded-field bg-base-100 shadow-md">{controls}</div>
          </div>
        </div>
      )}
      <div className="space-y-6 md:space-y-12">
        {/* Champ Bowl bracket */}
        <div>
          <h2 className="text-sm md:text-lg font-bold mb-3 md:mb-4 text-base-content">
            Champ Bowl
          </h2>
          <ChampBracket
            slots={champSlots}
            teamsById={teamsById}
            byeWeekPointsByTeamId={byeWeekPointsByTeamId ?? undefined}
            highlightTeamId={highlightTeamId}
            mode={mode}
          />
        </div>

        {/* Middling Bowl bracket (middle tier) */}
        <div className="mt-20">
          <h2 className="text-sm md:text-lg font-bold mb-3 md:mb-4 text-base-content">
            Middling Bowl
          </h2>
          <KeeperBracket
            slots={keeperSlots}
            teamsById={teamsById}
            byeWeekPointsByTeamId={byeWeekPointsByTeamId ?? undefined}
            highlightTeamId={highlightTeamId}
            mode={mode}
          />
        </div>

        {/* Toilet Bowl bracket */}
        <div className="mt-20">
          <h2 className="text-sm md:text-lg font-bold text-base-content">Toilet Bowl</h2>
          <p className="mb-3 md:mb-4 text-xs md:text-sm text-base-content/70">
            Lottery bonus: +1 ticket for each Toilet Bowl team that outscores the league champion in
            Week 17.
          </p>
          <ToiletBracket
            slots={toiletSlots}
            teamsById={teamsById}
            byeWeekPointsByTeamId={byeWeekPointsByTeamId ?? undefined}
            highlightTeamId={highlightTeamId}
            mode={mode}
          />
        </div>
      </div>
    </div>
  );
};
