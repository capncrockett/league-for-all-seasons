import { useEffect, useMemo, useState } from 'react';
import {
  getLeagueRosters,
  getLeagueUsers,
  getNFLState,
  getLeagueMatchupsForWeek,
  getWinnersBracket,
  scoreFor,
} from '../api/sleeper';
import { mergeRostersAndUsersToTeams, computeSeeds } from '../utils/sleeperTransforms';
import { loadCompletedScores } from '../utils/leagueOdds';
import type { Team } from '../models/fantasy';
import type { BracketSlot } from '../bracket/types';
import { BRACKET_TEMPLATE } from '../bracket/template';
import { buildLiveBracket, currentPlayoffWeek, PLAYOFF_ROUNDS } from '../bracket/liveBracket';
import { Bracket } from '../components/bracket/Bracket';
import { TeamAvatars } from '../components/common/TeamAvatars';
import { BracketModeToggle } from '../components/common/BracketModeToggle';
import { TeamSelector } from '../components/common/TeamSelector';
import { PlayoffsNotLiveNotice } from '../components/common/PlayoffsNotLiveNotice';
import { regularSeasonFinal } from '../utils/playoffStart';
import { LEAGUE_ID, PLAYOFF_WEEKS } from '../config/league';

type BracketMode = 'score' | 'reward';

const formatRecord = (record: Team['record']): string => {
  const base = `${record.wins.toString()}-${record.losses.toString()}`;
  return record.ties ? `${base}-${record.ties.toString()}` : base;
};

export default function PlayoffsLivePage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [slots, setSlots] = useState<BracketSlot[]>(BRACKET_TEMPLATE);
  const [byeWeekPointsByTeamId, setByeWeekPointsByTeamId] = useState<Map<number, number> | null>(
    null,
  );
  const [currentWeek, setCurrentWeek] = useState<number | null>(null);
  // Null until the records load; then whether the playoff seeds are set.
  const [live, setLive] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [mode, setMode] = useState<BracketMode>('score');

  useEffect(() => {
    async function load() {
      try {
        setIsLoading(true);
        setError(null);
        setByeWeekPointsByTeamId(null);

        const [users, rosters] = await Promise.all([
          getLeagueUsers(LEAGUE_ID),
          getLeagueRosters(LEAGUE_ID),
        ]);

        // The current week and playoff scores matter only once the bracket is
        // live, so until then their requests are not made and cannot fail.
        if (!regularSeasonFinal(rosters)) {
          setLive(false);
          return;
        }

        const [nflState, round1Matchups, round2Matchups, finalsMatchups, winnersBracket] =
          await Promise.all([
            getNFLState(),
            getLeagueMatchupsForWeek(LEAGUE_ID, PLAYOFF_WEEKS.round1),
            getLeagueMatchupsForWeek(LEAGUE_ID, PLAYOFF_WEEKS.round2),
            getLeagueMatchupsForWeek(LEAGUE_ID, PLAYOFF_WEEKS.finals),
            getWinnersBracket(LEAGUE_ID).catch(() => []),
          ]);

        // Build team data with seeds. Equal records go to the weekly
        // head-to-head, so load the regular-season scores; without them,
        // points for decide.
        const merged = mergeRostersAndUsersToTeams(rosters, users);
        const weeklyScores = await loadCompletedScores(LEAGUE_ID, merged);
        const withSeeds = computeSeeds(merged, weeklyScores ?? undefined);
        setTeams(withSeeds);

        const byeWeekPoints = new Map<number, number>();
        round1Matchups.forEach((matchup) => {
          byeWeekPoints.set(matchup.roster_id, scoreFor(matchup));
        });
        setByeWeekPointsByTeamId(byeWeekPoints);

        const week = currentPlayoffWeek(nflState.season_type, nflState.display_week);
        setCurrentWeek(week);
        setSlots(
          buildLiveBracket(
            withSeeds,
            { round1: round1Matchups, round2: round2Matchups, finals: finalsMatchups },
            week,
            winnersBracket,
          ),
        );
        setLive(true);
      } catch (err) {
        console.error(err);
        setError(err instanceof Error ? err.message : 'Unknown error');
      } finally {
        setIsLoading(false);
      }
    }

    void load();
  }, []);

  const teamsById = useMemo(() => {
    const map = new Map<number, Team>();
    teams.forEach((t) => map.set(t.sleeperRosterId, t));
    return map;
  }, [teams]);

  const pvpInfo = useMemo(() => {
    if (!selectedTeamId) return null;

    const selected = teamsById.get(selectedTeamId);
    if (!selected) return null;

    const roundFilter =
      currentWeek && currentWeek >= PLAYOFF_WEEKS.finals
        ? PLAYOFF_ROUNDS.finals
        : currentWeek && currentWeek >= PLAYOFF_WEEKS.round2
          ? PLAYOFF_ROUNDS.round2
          : PLAYOFF_ROUNDS.round1;

    const slot =
      slots.find(
        (s) =>
          roundFilter.includes(s.round) && s.positions.some((p) => p?.teamId === selectedTeamId),
      ) ?? slots.find((s) => s.positions.some((p) => p?.teamId === selectedTeamId));
    if (!slot) {
      return { selected, opponent: null, slot: null };
    }

    const otherPos = slot.positions.find((p) => p && p.teamId !== selectedTeamId);
    const opponent =
      otherPos && otherPos.teamId != null ? (teamsById.get(otherPos.teamId) ?? null) : null;

    return { selected, opponent, slot };
  }, [selectedTeamId, teamsById, slots, currentWeek]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Live Playoffs</h1>
          <p className="text-sm text-base-content/60">
            Real-time playoff bracket with live results from Sleeper.
          </p>
        </div>

        {/* controls */}
        {live && (
          <div className="flex flex-wrap items-center gap-3">
            {/* team selector */}
            <TeamSelector
              teams={teams}
              selectedTeamId={selectedTeamId}
              onSelectedTeamChange={setSelectedTeamId}
            />
          </div>
        )}
      </div>

      {pvpInfo && (
        <div className="card bg-base-200 shadow-md sm:max-w-[50%] sm:mx-auto">
          <div className="card-body gap-3">
            <div className="text-xs font-semibold uppercase text-base-content/60">Head-to-head</div>
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
              {/* left: selected team */}
              <div className="flex items-center gap-2">
                <TeamAvatars
                  teamName={pvpInfo.selected.teamName}
                  teamAvatarUrl={pvpInfo.selected.teamAvatarUrl}
                  userAvatarUrl={pvpInfo.selected.userAvatarUrl}
                  userDisplayName={pvpInfo.selected.ownerDisplayName}
                  showUserAvatar={false}
                  size="md"
                />
                <div>
                  <div className="text-sm font-semibold">
                    {pvpInfo.selected.seed}. {pvpInfo.selected.teamName}
                  </div>
                  <div className="text-[0.7rem] text-base-content/60">
                    ({formatRecord(pvpInfo.selected.record)})
                  </div>
                </div>
              </div>

              <span className="text-xs font-semibold uppercase text-base-content/60">vs</span>

              {/* right: opponent */}
              {pvpInfo.opponent ? (
                <div className="flex items-center gap-2">
                  <TeamAvatars
                    teamName={pvpInfo.opponent.teamName}
                    teamAvatarUrl={pvpInfo.opponent.teamAvatarUrl}
                    userAvatarUrl={pvpInfo.opponent.userAvatarUrl}
                    userDisplayName={pvpInfo.opponent.ownerDisplayName}
                    showUserAvatar={false}
                    size="md"
                  />
                  <div className="text-right">
                    <div className="text-sm font-semibold">
                      {pvpInfo.opponent.seed}. {pvpInfo.opponent.teamName}
                    </div>
                    <div className="text-[0.7rem] text-base-content/60">
                      ({formatRecord(pvpInfo.opponent.record)})
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="rounded-full invisible md:scale-125 shrink-0"
                    style={{ width: 32, height: 32 }}
                    aria-hidden
                  />
                  <div className="text-right text-[0.7rem] italic text-base-content/60 whitespace-nowrap">
                    Opponent TBD
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {isLoading && (
        <div className="flex justify-center py-10">
          <span className="loading loading-spinner loading-lg" />
        </div>
      )}

      {error && !isLoading && (
        <div className="alert alert-error mb-4">
          <span>Failed to load live playoffs: {error}</span>
        </div>
      )}

      {!isLoading && !error && live === false && <PlayoffsNotLiveNotice />}

      {!isLoading && !error && live && (
        <Bracket
          slots={slots}
          teams={teams}
          highlightTeamId={selectedTeamId}
          mode={mode}
          byeWeekPointsByTeamId={byeWeekPointsByTeamId}
          controls={<BracketModeToggle mode={mode} onModeChange={setMode} />}
        />
      )}
    </div>
  );
}
