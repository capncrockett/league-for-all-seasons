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
import { buildLiveBracket, currentPlayoffWeek } from '../bracket/liveBracket';
import {
  knownGames,
  playoffRoundFor,
  roundOneOffReason,
  rowsForGames,
} from '../bracket/playoffMatchups';
import { loadCompletedScores } from '../utils/leagueOdds';
import { regularSeasonFinal } from '../utils/playoffStart';
import { LEAGUE_ID, PLAYOFF_WEEKS, REGULAR_SEASON_WEEKS } from '../config/league';

const MIN_WEEK = 1;
const MAX_WEEK = 18;

interface WeekData {
  teams: Team[];
  /** Empty until the week's games are known. */
  rows: SleeperMatchup[];
  /** What some or all of the week's games are waiting for. */
  pendingNote?: string;
}

/**
 * Regular-season games come from Sleeper. Playoff games come from the league's
 * own bracket, because Sleeper's playoff pairings don't follow league rules.
 */
async function fetchWeek(week: number, season: SeasonState): Promise<WeekData> {
  const [users, rosters, matchups] = await Promise.all([
    getLeagueUsers(LEAGUE_ID),
    getLeagueRosters(LEAGUE_ID),
    getLeagueMatchupsForWeek(LEAGUE_ID, week),
  ]);
  const teams = mergeRostersAndUsersToTeams(rosters, users);

  const round = playoffRoundFor(week);
  if (round === null) {
    // Until Sleeper posts a week's pairings, every row has a null matchup id.
    const posted = matchups.some((m) => m.matchup_id !== null);
    return { teams, rows: posted ? matchups : [] };
  }
  if (!regularSeasonFinal(rosters)) {
    return {
      teams,
      rows: [],
      pendingNote: `This week's games are set once every team's Week ${REGULAR_SEASON_WEEKS.toString()} result is in.`,
    };
  }

  // Earlier rounds' scores decide who plays in this one.
  const [weeklyScores, round1, round2] = await Promise.all([
    loadCompletedScores(LEAGUE_ID, teams),
    week > PLAYOFF_WEEKS.round1 ? getLeagueMatchupsForWeek(LEAGUE_ID, PLAYOFF_WEEKS.round1) : [],
    week > PLAYOFF_WEEKS.round2 ? getLeagueMatchupsForWeek(LEAGUE_ID, PLAYOFF_WEEKS.round2) : [],
  ]);
  const seeded = computeSeeds(teams, weeklyScores ?? undefined);
  const slots = buildLiveBracket(
    seeded,
    { round1, round2, finals: [] },
    currentPlayoffWeek(season.seasonType, season.displayWeek),
  );
  const games = knownGames(slots, round);
  const rows = rowsForGames(
    matchups,
    games,
    new Map(seeded.map((team) => [team.sleeperRosterId, team.seed])),
  );
  // In Week 15 the teams without a game really are off.
  if (round === 'round1') return { teams: seeded, rows };

  const allSet = games.length === seeded.length / 2;
  return {
    teams: seeded,
    rows: rows.filter((row) => row.matchup_id !== null),
    pendingNote: allSet
      ? undefined
      : `${games.length > 0 ? 'The other' : "This week's"} games are set once Week ${(week - 1).toString()} is final.`,
  };
}

export function MatchupsPage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [liveMatchups, setLiveMatchups] = useState<LiveMatchData[]>([]);
  const [pendingNote, setPendingNote] = useState<string | null>(null);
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

    async function loadSleeperWeek(
      week: number,
      season: SeasonState,
    ): Promise<SleeperMatchup[] | null> {
      try {
        setIsLoading(true);
        setError(null);
        setStatusWarning(null);
        setCompletionStatus('pending');

        const weekData = await fetchWeek(week, season);
        if (cancelled) return null;

        const listed = weekData.rows;
        setTeams(weekData.teams);
        setPendingNote(weekData.pendingNote ?? null);
        // Show Sleeper scores right away; ESPN game status only enriches them.
        setLiveMatchups(pairMatchups(week, listed).map((p) => buildLiveMatchData(p)));
        // No games yet: skip the players list and ESPN entirely.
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

    async function loadWeekData(week: number, season: SeasonState) {
      const matchups = await loadSleeperWeek(week, season);
      if (matchups) await addStarterCompletion(week, matchups);
    }

    void loadWeekData(selectedWeek, seasonState);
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
            : (pendingNote ?? 'Sleeper has no matchups listed for this week.')}
        </p>
      )}

      {!isLoading && !error && liveMatchups.length > 0 && pendingNote && (
        <p className="mb-4 text-sm text-base-content/60">{pendingNote}</p>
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
