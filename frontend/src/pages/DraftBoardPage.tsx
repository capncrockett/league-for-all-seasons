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
import { DraftBoardGrid } from '../components/draft/DraftBoardGrid';
import { DraftSeasonNav } from '../components/draft/DraftSeasonNav';

const REFRESH_INTERVAL_MS = 30_000;

export function DraftBoardPage({ requestedSeason }: { requestedSeason?: string } = {}) {
  const [draft, setDraft] = useState<SleeperDraft | null>(null);
  const [picks, setPicks] = useState<SleeperDraftPick[]>([]);
  const [users, setUsers] = useState<SleeperUser[]>([]);
  const [rosters, setRosters] = useState<SleeperRoster[]>([]);
  const [tradedPicks, setTradedPicks] = useState<SleeperTradedPick[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Polling and the Refresh/Try again buttons each request a fresh load.
  const [reloadCount, setReloadCount] = useState(0);
  const completed = draft?.status === 'complete';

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
    return () => {
      cancelled = true;
    };
  }, [reloadCount]);

  useEffect(() => {
    // Wait for the current load to settle so slow requests cannot overlap.
    // A completed draft still reloads on entry or through the Refresh button.
    if (isLoading || isRefreshing || completed) return;
    const interval = window.setInterval(() => {
      setIsRefreshing(true);
      setReloadCount((count) => count + 1);
    }, REFRESH_INTERVAL_MS);
    return () => {
      window.clearInterval(interval);
    };
  }, [completed, isLoading, isRefreshing]);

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
            <div>
              {completed ? 'Refreshes on page load or manually' : 'Auto-refreshes every 30 seconds'}
            </div>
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

      {requestedSeason && requestedSeason !== draft.season && (
        <div role="status" className="alert alert-info mb-4 text-left">
          <span>
            No archived draft for {requestedSeason}. Showing the current {draft.season} draft.
          </span>
        </div>
      )}

      <DraftSeasonNav selected={null} />

      <DraftBoardGrid
        draft={draft}
        board={board}
        teamByRosterId={teamByRosterId}
        currentPick={currentPick}
        completed={completed}
      />
    </section>
  );
}
