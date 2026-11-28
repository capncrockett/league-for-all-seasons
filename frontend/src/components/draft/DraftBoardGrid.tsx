import type { SleeperDraft } from '../../api/sleeper';
import type { DraftBoardSlot } from '../../pages/draftBoardUtils';

/** How a roster is labeled on the board: as it was named in that draft's season. */
export type DraftBoardTeam = {
  name: string;
  owner: string;
  avatar: string | null;
};

const positionClasses: Record<string, string> = {
  QB: 'border-warning bg-warning text-warning-content',
  RB: 'border-success bg-success text-success-content',
  WR: 'border-info bg-info text-info-content',
  TE: 'border-secondary bg-secondary text-secondary-content',
};

const playerImageUrl = (playerId: string): string =>
  `https://sleepercdn.com/content/nfl/players/${playerId}.jpg`;

type DraftBoardGridProps = {
  draft: SleeperDraft;
  board: DraftBoardSlot[];
  teamByRosterId: Map<number, DraftBoardTeam>;
  currentPick: number;
  completed: boolean;
  /**
   * Columns are the picks of each round in order rather than teams, for archived drafts
   * whose source doesn't record slot owners. Every pick then names the manager who made it.
   */
  pickOrder?: boolean;
};

/** The Sleeper-style board: one header per draft slot, then every pick in order. */
export function DraftBoardGrid({
  draft,
  board,
  teamByRosterId,
  currentPick,
  completed,
  pickOrder = false,
}: DraftBoardGridProps) {
  return (
    <>
      <div className="overflow-x-auto pb-3">
        <div className="grid min-w-[1120px] grid-cols-12 gap-1.5 text-left">
          {Array.from({ length: draft.settings.teams }, (_, index) => index + 1).map((slot) => {
            if (pickOrder) {
              return (
                <div
                  key={slot}
                  className="flex min-w-0 items-center justify-center rounded-md bg-neutral px-1.5 py-2 text-center text-[10px] font-extrabold text-neutral-content shadow-sm"
                >
                  Pick {slot}
                </div>
              );
            }
            const originalRosterId = draft.slot_to_roster_id[String(slot)];
            const originalTeam = teamByRosterId.get(originalRosterId);
            return (
              <div
                key={slot}
                className="flex min-w-0 flex-col items-center rounded-md bg-neutral px-1.5 py-2 text-center text-neutral-content shadow-sm"
              >
                {originalTeam?.avatar ? (
                  <img
                    src={originalTeam.avatar}
                    alt=""
                    className="mb-1 h-9 w-9 rounded-full bg-base-300 object-cover ring-1 ring-neutral-content/20"
                  />
                ) : (
                  <div className="mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-base-300 text-xs font-black text-base-content">
                    {originalTeam?.name.charAt(0).toUpperCase() ?? '?'}
                  </div>
                )}
                <div
                  className="w-full truncate text-[10px] font-extrabold leading-tight"
                  title={originalTeam?.name}
                >
                  {originalTeam?.name ?? `Roster ${originalRosterId.toString()}`}
                </div>
                {originalTeam?.owner && (
                  <div
                    className="mt-0.5 w-full truncate text-[8px] leading-tight opacity-55"
                    title={originalTeam.owner}
                  >
                    {originalTeam.owner}
                  </div>
                )}
              </div>
            );
          })}

          {Array.from({ length: draft.settings.rounds }, (_, index) => index + 1).flatMap((round) =>
            board
              .filter((slot) => slot.round === round)
              .map((slot) => {
                const team = teamByRosterId.get(slot.ownerRosterId);
                const originalTeam = teamByRosterId.get(slot.originalRosterId);
                const position = slot.pick?.metadata.position ?? '';
                const isOnClock = !completed && slot.pickNumber === currentPick;
                const tileColors = isOnClock
                  ? 'border-primary bg-primary text-primary-content'
                  : slot.pick
                    ? (positionClasses[position] ?? 'border-base-300 bg-base-100 text-base-content')
                    : 'border-base-300 bg-base-300/60 text-base-content';
                const firstName = slot.pick?.metadata.first_name?.trim();
                const compactPlayerName = slot.pick
                  ? `${firstName ? `${firstName.charAt(0)}. ` : ''}${slot.pick.metadata.last_name ?? 'Unknown'}`
                  : null;
                const fullPlayerName = slot.pick
                  ? `${firstName ?? ''} ${slot.pick.metadata.last_name ?? ''}`.trim()
                  : '';
                return (
                  <article
                    key={slot.pickNumber}
                    className={`card draft-tile-flow-right min-h-12 min-w-0 overflow-hidden rounded-none border shadow-sm transition ${tileColors} ${isOnClock ? 'ring-2 ring-primary/40' : ''}`}
                  >
                    <div className="card-body grid min-w-0 grid-rows-[auto_1fr] gap-y-0.5 p-1 pr-2">
                      <div className="row-start-1 flex min-w-0 items-start gap-1">
                        {slot.pick && !isOnClock && (
                          <h2
                            className="min-w-0 flex-1 truncate text-xs font-black leading-tight"
                            title={fullPlayerName}
                          >
                            {compactPlayerName}
                          </h2>
                        )}
                        <span className="ml-auto shrink-0 text-[10px] font-bold opacity-60">
                          {/* The pick's place in its round, which differs from the column in a snake draft's even rounds. */}
                          {round}.
                          {(((slot.pickNumber - 1) % draft.settings.teams) + 1)
                            .toString()
                            .padStart(2, '0')}
                        </span>
                      </div>
                      <div className="row-start-2 flex min-w-0 items-end gap-1">
                        <div
                          className="min-w-0 flex-1 truncate text-[9px] font-bold leading-tight opacity-75"
                          title={
                            pickOrder && slot.pick && team
                              ? `Picked by ${team.name}${team.owner ? ` (${team.owner})` : ''}`
                              : undefined
                          }
                        >
                          {isOnClock
                            ? 'On the Clock'
                            : slot.pick
                              ? [
                                  position || '—',
                                  pickOrder
                                    ? team?.owner || team?.name
                                    : // Archives may not know a player's NFL team at draft time.
                                      slot.pick.metadata.team || (completed ? null : 'TBD'),
                                ]
                                  .filter(Boolean)
                                  .join(' · ')
                              : ''}
                        </div>
                        {slot.isTraded && team ? (
                          <span
                            className="max-w-[65%] shrink truncate rounded-sm bg-neutral/75 px-1 py-0.5 text-[8px] font-bold leading-none text-neutral-content backdrop-blur-sm"
                            title={`Owned by ${team.name} (${team.owner}); originally ${originalTeam?.name ?? `Roster ${slot.originalRosterId.toString()}`}`}
                          >
                            {team.owner}
                          </span>
                        ) : slot.pick && !isOnClock ? (
                          <div className="flex h-6 w-7 shrink-0 items-end justify-end">
                            <img
                              src={playerImageUrl(slot.pick.player_id)}
                              alt=""
                              className="pointer-events-none max-h-full max-w-full object-contain object-bottom opacity-90"
                              onError={(event) => {
                                event.currentTarget.style.display = 'none';
                              }}
                            />
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              }),
          )}
        </div>
      </div>
      <p className="mt-2 text-left text-xs opacity-50 lg:hidden">
        Scroll sideways to see all 12 draft slots.
      </p>
    </>
  );
}
