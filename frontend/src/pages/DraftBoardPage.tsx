import { useEffect, useMemo, useState } from 'react';
import {
  buildSleeperAvatarThumbUrl,
  getDraft,
  getDraftPicks,
  getLeague,
  getLeagueRosters,
  getLeagueUsers,
  getTradedPicks,
  type SleeperDraft,
  type SleeperDraftPick,
  type SleeperRoster,
  type SleeperTradedPick,
  type SleeperUser,
} from '../api/sleeper';
import { LEAGUE_ID } from '../config/league';
import { buildDraftBoardSlots } from './draftBoardUtils';

const REFRESH_INTERVAL_MS = 30_000;

const positionClasses: Record<string, string> = {
  QB: 'border-warning bg-warning text-warning-content',
  RB: 'border-success bg-success text-success-content',
  WR: 'border-info bg-info text-info-content',
  TE: 'border-secondary bg-secondary text-secondary-content',
};

const playerImageUrl = (playerId: string): string =>
  `https://sleepercdn.com/content/nfl/players/${playerId}.jpg`;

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

  // Bumped by the Refresh and Try again buttons to re-run the load effect.
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function fetchDraft() {
      try {
        const [league, nextUsers, nextRosters, nextTradedPicks] = await Promise.all([
          getLeague(LEAGUE_ID),
          getLeagueUsers(LEAGUE_ID),
          getLeagueRosters(LEAGUE_ID),
          getTradedPicks(LEAGUE_ID),
        ]);
        // Each season's league record points at that season's rookie draft.
        const [nextDraft, nextPicks] = await Promise.all([
          getDraft(league.draft_id),
          getDraftPicks(league.draft_id),
        ]);
        if (cancelled) return;
        setDraft(nextDraft);
        setPicks(nextPicks);
        setUsers(nextUsers);
        setRosters(nextRosters);
        setTradedPicks(nextTradedPicks);
        setLastUpdated(new Date());
        setError(null);
      } catch (loadError) {
        if (cancelled) return;
        setError(loadError instanceof Error ? loadError.message : 'Unable to load the draft.');
      } finally {
        if (!cancelled) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    }

    void fetchDraft();
    const interval = window.setInterval(() => {
      setIsRefreshing(true);
      void fetchDraft();
    }, REFRESH_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [reloadCount]);

  const reload = (background: boolean) => {
    if (background) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setReloadCount((count) => count + 1);
  };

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
            avatar: user?.metadata?.avatar || buildSleeperAvatarThumbUrl(user?.avatar) || null,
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
  const draftDirection =
    draft?.type === 'snake'
      ? 'Snake draft ↔'
      : draft?.type === 'linear'
        ? 'Linear draft →'
        : 'Auction draft';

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
        <button
          className="btn btn-primary mt-4"
          onClick={() => {
            reload(false);
          }}
        >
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
            {draft.settings.rounds} rounds · {draft.settings.teams} teams · {draftDirection} ·{' '}
            {picks.length} of {draft.settings.rounds * draft.settings.teams} picks made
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
            onClick={() => {
              reload(true);
            }}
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
                {originalTeam && (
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
                          {round}.{slot.slot.toString().padStart(2, '0')}
                        </span>
                      </div>
                      <div className="row-start-2 flex min-w-0 items-end gap-1">
                        <div className="min-w-0 flex-1 truncate text-[9px] font-bold leading-tight opacity-75">
                          {isOnClock
                            ? 'On the Clock'
                            : slot.pick
                              ? `${position || '—'} · ${slot.pick.metadata.team || 'TBD'}`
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
    </section>
  );
}
