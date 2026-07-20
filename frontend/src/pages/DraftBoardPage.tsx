import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getDraft,
  getDraftPicks,
  getLeagueRosters,
  getLeagueUsers,
  getTradedPicks,
  type SleeperDraft,
  type SleeperDraftPick,
  type SleeperRoster,
  type SleeperTradedPick,
  type SleeperUser,
} from '../api/sleeper';
import { CURRENT_DRAFT_ID, DRAFT_LEAGUE_ID } from '../config/league';
import { buildDraftBoardSlots } from './draftBoardUtils';

const REFRESH_INTERVAL_MS = 30_000;

const positionClasses: Record<string, string> = {
  QB: 'badge-warning',
  RB: 'badge-success',
  WR: 'badge-info',
  TE: 'badge-secondary',
};

export function DraftBoardPage() {
  const [draft, setDraft] = useState<SleeperDraft | null>(null);
  const [picks, setPicks] = useState<SleeperDraftPick[]>([]);
  const [users, setUsers] = useState<SleeperUser[]>([]);
  const [rosters, setRosters] = useState<SleeperRoster[]>([]);
  const [tradedPicks, setTradedPicks] = useState<SleeperTradedPick[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadDraft = useCallback(async (background = false) => {
    if (background) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    try {
      const [nextDraft, nextPicks, nextUsers, nextRosters, nextTradedPicks] = await Promise.all([
        getDraft(CURRENT_DRAFT_ID),
        getDraftPicks(CURRENT_DRAFT_ID),
        getLeagueUsers(DRAFT_LEAGUE_ID),
        getLeagueRosters(DRAFT_LEAGUE_ID),
        getTradedPicks(DRAFT_LEAGUE_ID),
      ]);
      setDraft(nextDraft);
      setPicks(nextPicks);
      setUsers(nextUsers);
      setRosters(nextRosters);
      setTradedPicks(nextTradedPicks);
      setLastUpdated(new Date());
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load the draft.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDraft();
    const interval = window.setInterval(() => {
      void loadDraft(true);
    }, REFRESH_INTERVAL_MS);
    return () => {
      window.clearInterval(interval);
    };
  }, [loadDraft]);

  const usersById = useMemo(() => new Map(users.map((user) => [user.user_id, user])), [users]);
  const teamByRosterId = useMemo(() => {
    return new Map(
      rosters.map((roster) => {
        const user = usersById.get(roster.owner_id);
        return [
          roster.roster_id,
          {
            name:
              user?.metadata?.team_name?.trim() ||
              user?.display_name ||
              `Roster ${roster.roster_id.toString()}`,
            owner: user?.display_name || 'Unknown owner',
          },
        ];
      }),
    );
  }, [rosters, usersById]);

  const board = useMemo(
    () => (draft ? buildDraftBoardSlots(draft, picks, tradedPicks) : []),
    [draft, picks, tradedPicks],
  );
  const currentPick = draft
    ? Math.min(picks.length + 1, draft.settings.rounds * draft.settings.teams)
    : 1;
  const completed = draft?.status === 'complete';

  if (isLoading && !draft) {
    return (
      <div className="flex min-h-96 items-center justify-center">
        <span className="loading loading-spinner loading-lg" aria-label="Loading draft" />
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="mx-auto max-w-xl p-6 text-center">
        <div className="alert alert-error">
          <span>{error ?? 'Unable to load the 2026 draft.'}</span>
        </div>
        <button className="btn btn-primary mt-4" onClick={() => void loadDraft()}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <section className="mx-auto max-w-[1600px] px-3 py-8 sm:px-6">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="text-left">
          <div className="mb-2 flex items-center gap-2">
            <span className={`badge ${completed ? 'badge-neutral' : 'badge-success'} gap-1`}>
              {!completed && (
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-current" />
              )}
              {completed ? 'Complete' : 'Live'}
            </span>
            <span className="text-sm opacity-60">Dynasty rookie draft</span>
          </div>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
            {draft.season} Draftboard
          </h1>
          <p className="mt-1 text-sm opacity-70">
            {draft.settings.rounds} rounds · {draft.settings.teams} teams · {picks.length} of{' '}
            {draft.settings.rounds * draft.settings.teams} picks made
          </p>
        </div>
        <div className="flex items-center gap-3 text-left sm:text-right">
          <div className="text-xs opacity-60">
            <div>Auto-refreshes every 30 seconds</div>
            {lastUpdated && (
              <div>
                Updated{' '}
                {lastUpdated.toLocaleTimeString([], {
                  hour: 'numeric',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </div>
            )}
          </div>
          <button
            className="btn btn-sm btn-outline"
            disabled={isRefreshing}
            onClick={() => void loadDraft(true)}
          >
            {isRefreshing ? <span className="loading loading-spinner loading-xs" /> : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-warning mb-4 text-left">
          <span>Refresh failed: {error}. Showing the latest board.</span>
        </div>
      )}

      <div className="overflow-x-auto pb-3">
        <div className="grid min-w-[1120px] grid-cols-12 gap-1.5 text-left">
          {Array.from({ length: draft.settings.teams }, (_, index) => index + 1).map((slot) => {
            const originalRosterId = draft.slot_to_roster_id[String(slot)];
            const originalTeam = teamByRosterId.get(originalRosterId);
            return (
              <div
                key={slot}
                className="min-w-0 rounded-md bg-neutral px-2 py-2 text-center text-neutral-content shadow-sm"
              >
                <div
                  className="truncate text-[11px] font-extrabold leading-tight"
                  title={originalTeam?.name}
                >
                  {originalTeam?.name ?? `Roster ${originalRosterId.toString()}`}
                </div>
                {originalTeam && (
                  <div
                    className="mt-0.5 truncate text-[9px] leading-tight opacity-55"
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
                return (
                  <article
                    key={slot.pickNumber}
                    className={`card min-h-28 min-w-0 border bg-base-100 shadow-sm transition ${isOnClock ? 'border-primary ring-2 ring-primary/30' : 'border-base-300'}`}
                  >
                    <div className="card-body min-w-0 gap-1 p-2.5">
                      <div className="flex min-h-4 items-center justify-between gap-1 text-[10px] font-bold opacity-60">
                        <span>
                          {round}.{slot.slot.toString().padStart(2, '0')}
                        </span>
                        {isOnClock ? (
                          <span className="text-[8px] font-black uppercase tracking-tight text-primary">
                            On clock
                          </span>
                        ) : slot.isTraded ? (
                          <span className="text-[8px] font-black uppercase tracking-tight">
                            Traded
                          </span>
                        ) : null}
                      </div>
                      {slot.pick ? (
                        <>
                          <div className="flex min-w-0 items-start justify-between gap-1">
                            <h2 className="min-w-0 text-xs font-extrabold leading-tight">
                              {slot.pick.metadata.first_name} {slot.pick.metadata.last_name}
                            </h2>
                            {position && (
                              <span
                                className={`badge badge-xs shrink-0 text-[8px] ${positionClasses[position] ?? 'badge-ghost'}`}
                              >
                                {position}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-semibold leading-tight opacity-65">
                            {slot.pick.metadata.team || 'NFL team TBD'}
                          </div>
                        </>
                      ) : (
                        <div className="flex flex-1 items-center text-[10px] font-semibold italic opacity-40">
                          Awaiting selection
                        </div>
                      )}
                      <div
                        className="mt-auto min-w-0 truncate border-t border-base-300 pt-1.5 text-[9px] leading-tight"
                        title={team?.name}
                      >
                        <span className="font-bold leading-tight">
                          {team?.name ?? `Roster ${slot.ownerRosterId.toString()}`}
                        </span>
                        {slot.isTraded ? (
                          <div
                            className="mt-0.5 truncate text-[8px] opacity-50"
                            title={originalTeam?.name}
                          >
                            via {originalTeam?.name ?? `Roster ${slot.originalRosterId.toString()}`}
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
    </section>
  );
}
