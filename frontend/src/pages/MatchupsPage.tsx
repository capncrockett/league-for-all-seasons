// src/pages/MatchupsPage.tsx

import { useEffect, useMemo, useRef, useState } from 'react';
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
  computeSeeds,
} from '../utils/sleeperTransforms';
import type { Team, LiveMatchData, SeasonState } from '../models/fantasy';
import { MatchupCard, type CompletionStatus } from '../components/matchups/MatchupCard';
import { leagueRoundOneRows, roundOneOffReason } from '../bracket/roundOneMatchups';
import { loadCompletedScores } from '../utils/leagueOdds';
import { regularSeasonFinal } from '../utils/playoffStart';
import { LEAGUE_ID, PLAYOFF_WEEKS, REGULAR_SEASON_WEEKS } from '../config/league';

const MIN_WEEK = 1;
const MAX_WEEK = 18;

interface WeekData {
  teams: Team[];
  /** Empty until the week's pairings are known. */
  rows: SleeperMatchup[];
  /** The week's games go by seed, and some regular-season results are missing. */
  seedsPending?: boolean;
}

async function fetchWeek(week: number): Promise<WeekData> {
  const [users, rosters, matchups] = await Promise.all([
    getLeagueUsers(LEAGUE_ID),
    getLeagueRosters(LEAGUE_ID),
    getLeagueMatchupsForWeek(LEAGUE_ID, week),
  ]);
  const teams = mergeRostersAndUsersToTeams(rosters, users);
  if (week === PLAYOFF_WEEKS.round1 && !regularSeasonFinal(rosters)) {
    return { teams, rows: [], seedsPending: true };
  }
  // Until Sleeper posts a week's pairings, every row has a null matchup id.
  if (matchups.every((m) => m.matchup_id === null)) return { teams, rows: [] };
  if (week !== PLAYOFF_WEEKS.round1) return { teams, rows: matchups };

  // The league sets Week 15's games by seed, so seed the teams as Live does.
  const weeklyScores = await loadCompletedScores(LEAGUE_ID, teams);
  const seeded = computeSeeds(teams, weeklyScores ?? undefined);
  return { teams: seeded, rows: leagueRoundOneRows(matchups, seeded) };
}

export function MatchupsPage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [liveMatchups, setLiveMatchups] = useState<LiveMatchData[]>([]);
  const [seedsPending, setSeedsPending] = useState<boolean>(false);
  const [selectedWeek, setSelectedWeek] = useState<number | null>(null);
  const [seasonState, setSeasonState] = useState<SeasonState | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [statusWarning, setStatusWarning] = useState<string | null>(null);
  const [completionStatus, setCompletionStatus] = useState<CompletionStatus>('pending');
  // The players list is several megabytes, so it loads once, and only after
  // a week with matchups needs starter status.
  const playersRequest = useRef<Promise<Record<string, SleeperPlayer>> | null>(null);

  // 1) Load the NFL calendar once. NFL preseason weeks are not fantasy weeks.
  useEffect(() => {
    async function loadSeasonState() {
      try {
        const nextSeasonState = mapNFLStateToSeasonState(await getNFLState());
        setSeasonState(nextSeasonState);
        setSelectedWeek(
          nextSeasonState.seasonType === 'pre'
            ? MIN_WEEK
            : Math.min(Math.max(nextSeasonState.displayWeek, MIN_WEEK), MAX_WEEK),
        );
      } catch (err) {
        console.error(err);
        setError(err instanceof Error ? err.message : 'Failed to load NFL state');
        setIsLoading(false);
      }
    }

    void loadSeasonState();
  }, []);

  // 2) Whenever selectedWeek changes, fetch league data for that week
  useEffect(() => {
    if (selectedWeek == null || !seasonState) return;
    // A newer week selection supersedes this load, including its ESPN request.
    let cancelled = false;

    async function loadSleeperWeek(week: number): Promise<SleeperMatchup[] | null> {
      try {
        setIsLoading(true);
        setError(null);
        setStatusWarning(null);
        setCompletionStatus('pending');

        const { teams: weekTeams, rows: listed, seedsPending: pending } = await fetchWeek(week);
        if (cancelled) return null;

        setTeams(weekTeams);
        setSeedsPending(pending ?? false);
        // Show Sleeper scores right away; ESPN game status only enriches them.
        setLiveMatchups(pairMatchups(week, listed).map((p) => buildLiveMatchData(p)));
        // No pairings yet: skip the players list and ESPN entirely.
        return listed.length > 0 ? listed : null;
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
        playersRequest.current ??= getAllPlayers();
        const [playersById, scoreboard] = await Promise.all([
          playersRequest.current,
          getESPNScoreboard(week),
        ]);
        if (cancelled) return;
        const teamGameStatus = buildTeamGameStatusMap(scoreboard);
        const paired = pairMatchups(week, matchups, playersById, teamGameStatus);
        setLiveMatchups(paired.map((p) => buildLiveMatchData(p)));
        setCompletionStatus('available');
      } catch (err) {
        // Let a later week retry the players list if that is what failed.
        playersRequest.current = null;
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
      const matchups = await loadSleeperWeek(week);
      if (matchups) await addStarterCompletion(week, matchups);
    }

    void loadWeekData(selectedWeek);
    return () => {
      cancelled = true;
    };
  }, [selectedWeek, seasonState]);

  const isPreseason = seasonState?.seasonType === 'pre';
  const seasonLabel = seasonState
    ? isPreseason
      ? `${seasonState.season} • Preseason • Fantasy Week ${String(selectedWeek ?? MIN_WEEK)}`
      : `${seasonState.season} • Week ${String(selectedWeek ?? seasonState.displayWeek)}`
    : '';

  const goToWeek = (week: number) => {
    if (week < MIN_WEEK || week > MAX_WEEK) return;
    setSelectedWeek(week);
  };

  const teamsByRosterId = useMemo(
    () => new Map<number, Team>(teams.map((t) => [t.sleeperRosterId, t])),
    [teams],
  );

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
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
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="btn btn-sm btn-square"
              aria-label="Previous week"
              onClick={() => {
                if (selectedWeek != null) goToWeek(selectedWeek - 1);
              }}
              disabled={selectedWeek == null || selectedWeek <= MIN_WEEK}
            >
              ‹
            </button>
            <select
              className="select select-bordered select-sm"
              value={selectedWeek ?? ''}
              onChange={(e) => {
                goToWeek(Number(e.target.value));
              }}
              aria-label="Week"
              disabled={selectedWeek == null}
            >
              <option disabled value="">
                Select week
              </option>
              {Array.from({ length: MAX_WEEK }).map((_, idx) => {
                const w = idx + 1;
                return (
                  <option key={w} value={w}>
                    Week {w}
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              className="btn btn-sm btn-square"
              aria-label="Next week"
              onClick={() => {
                if (selectedWeek != null) goToWeek(selectedWeek + 1);
              }}
              disabled={selectedWeek == null || selectedWeek >= MAX_WEEK}
            >
              ›
            </button>
          </div>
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
        <p className="text-sm text-base-content/60">
          {isPreseason
            ? 'Fantasy matchups are not available yet. Sleeper publishes them once the league schedule is set.'
            : seedsPending
              ? `This week's games are set once every team's Week ${REGULAR_SEASON_WEEKS.toString()} result is in.`
              : 'Sleeper has no matchups listed for this week.'}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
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
              offReason={
                live.week === PLAYOFF_WEEKS.round1 && teamA?.seed != null
                  ? roundOneOffReason(teamA.seed)
                  : undefined
              }
            />
          );
        })}
      </div>
    </div>
  );
}
