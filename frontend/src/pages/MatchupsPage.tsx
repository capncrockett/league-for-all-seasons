// src/pages/MatchupsPage.tsx

import { useEffect, useMemo, useState } from 'react';
import {
  getLeagueUsers,
  getLeagueRosters,
  getLeagueMatchupsForWeek,
  getNFLState,
  getAllPlayers,
  type SleeperMatchup,
  type SleeperPlayer,
} from '../api/sleeper';
import { getESPNScoreboard, buildTeamGameStatusMap } from '../api/espn';
import {
  mergeRostersAndUsersToTeams,
  pairMatchups,
  buildLiveMatchData,
  mapNFLStateToSeasonState,
} from '../utils/sleeperTransforms';
import type { Team, LiveMatchData } from '../models/fantasy';
import { MatchupCard, type CompletionStatus } from '../components/matchups/MatchupCard';
import { LEAGUE_ID } from '../config/league';

export function MatchupsPage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [liveMatchups, setLiveMatchups] = useState<LiveMatchData[]>([]);
  const [selectedWeek, setSelectedWeek] = useState<number | null>(null);
  const [seasonLabel, setSeasonLabel] = useState<string>('');
  const [season, setSeason] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusWarning, setStatusWarning] = useState<string | null>(null);
  const [completionStatus, setCompletionStatus] = useState<CompletionStatus>('pending');
  const [playersById, setPlayersById] = useState<Record<string, SleeperPlayer> | null>(null);

  // 1) Load NFL state and player data once
  useEffect(() => {
    async function loadSeasonState() {
      try {
        const [nflState, players] = await Promise.all([
          getNFLState(),
          getAllPlayers(),
        ]);
        
        const seasonState = mapNFLStateToSeasonState(nflState);
        setPlayersById(players);
        setSelectedWeek(seasonState.displayWeek);
        setSeason(seasonState.season);
        setSeasonLabel(`${seasonState.season} • Week ${seasonState.displayWeek.toString()}`);
      } catch (err) {
        console.error(err);
        setError(err instanceof Error ? err.message : 'Failed to load NFL state');
      }
    }

    void loadSeasonState();
  }, []);

  // 2) Whenever selectedWeek changes, fetch league data for that week
  useEffect(() => {
    if (selectedWeek == null || !playersById) return;
    // A newer week selection supersedes this load, including its ESPN request.
    let cancelled = false;

    async function loadSleeperWeek(week: number): Promise<SleeperMatchup[] | null> {
      try {
        setIsLoading(true);
        setError(null);
        setStatusWarning(null);
        setCompletionStatus('pending');

        const [users, rosters, matchups] = await Promise.all([
          getLeagueUsers(LEAGUE_ID),
          getLeagueRosters(LEAGUE_ID),
          getLeagueMatchupsForWeek(LEAGUE_ID, week),
        ]);
        if (cancelled) return null;

        setTeams(mergeRostersAndUsersToTeams(rosters, users));
        // Show Sleeper scores right away; ESPN game status only enriches them.
        setLiveMatchups(pairMatchups(week, matchups).map((p) => buildLiveMatchData(p)));
        return matchups;
      } catch (err) {
        if (cancelled) return null;
        console.error(err);
        setError(err instanceof Error ? err.message : 'Failed to load matchups');
        setLiveMatchups([]);
        setTeams([]);
        return null;
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    // Starter completion comes from ESPN game status. It is optional: a slow or
    // failed ESPN request never delays or hides the Sleeper scores.
    async function addStarterCompletion(week: number, matchups: SleeperMatchup[]) {
      try {
        const teamGameStatus = buildTeamGameStatusMap(await getESPNScoreboard(week));
        if (cancelled) return;
        const paired = pairMatchups(week, matchups, playersById ?? undefined, teamGameStatus);
        setLiveMatchups(paired.map((p) => buildLiveMatchData(p)));
        setCompletionStatus('available');
      } catch (err) {
        if (cancelled) return;
        console.error(err);
        const reason = err instanceof Error ? err.message : 'Game status request failed';
        setCompletionStatus('unavailable');
        setStatusWarning(
          `Starter completion is unavailable. Sleeper scores are still shown. ${reason}`,
        );
      }
    }

    async function loadWeekData(week: number) {
      if (season) {
        setSeasonLabel(`${season} • Week ${week.toString()}`);
      }
      const matchups = await loadSleeperWeek(week);
      if (matchups) await addStarterCompletion(week, matchups);
    }

    void loadWeekData(selectedWeek);
    return () => {
      cancelled = true;
    };
  }, [selectedWeek, playersById, season]);

  const teamsByRosterId = useMemo(
    () => new Map<number, Team>(teams.map((t) => [t.sleeperRosterId, t])),
    [teams],
  );

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-4 gap-4">
        <div>
          <h1 className="text-2xl font-bold">Matchups</h1>
          <p className="text-sm text-base-content/60">
            {seasonLabel || 'Loading current Sleeper week...'}
          </p>
        </div>

        {/* Week selector */}
        <div className="form-control">
          <label className="label">
            <span className="label-text text-xs">Week</span>
          </label>
          <select
            className="select select-bordered select-sm"
            value={selectedWeek ?? ''}
            onChange={(e) => {
              setSelectedWeek(Number(e.target.value));
            }}
            aria-label="Week"
            disabled={selectedWeek == null}
          >
            <option disabled value="">
              Select week
            </option>
            {Array.from({ length: 18 }).map((_, idx) => {
              const w = idx + 1;
              return (
                <option key={w} value={w}>
                  Week {w}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {isLoading && (
        <div className="flex justify-center py-10">
          <span className="loading loading-spinner loading-lg" />
        </div>
      )}

      {error && !isLoading && (
        <div className="alert alert-error mb-4">
          <span>{error}</span>
        </div>
      )}

      {statusWarning && !isLoading && (
        <div role="status" className="alert alert-warning mb-4">
          <span>{statusWarning}</span>
        </div>
      )}

      {!isLoading && !error && liveMatchups.length === 0 && (
        <p className="text-sm text-base-content/60">No matchups found for this week.</p>
      )}

      <div>
        {liveMatchups.map((live) => {
          const teamA = teamsByRosterId.get(live.teamIdA);
          const teamB = live.teamIdB !== null ? teamsByRosterId.get(live.teamIdB) : undefined;
          const matchupKey = [
            live.week.toString(),
            live.teamIdA.toString(),
            live.teamIdB?.toString() ?? 'bye',
          ].join('-');

          return (
            <MatchupCard
              key={matchupKey}
              live={live}
              teamA={teamA}
              teamB={teamB}
              completionStatus={completionStatus}
            />
          );
        })}
      </div>
    </div>
  );
}
