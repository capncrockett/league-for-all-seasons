// frontend/src/components/matchups/MatchupCard.tsx

import type { LiveMatchData, Team } from '../../models/fantasy';
import { TeamAvatars } from '../common/TeamAvatars';

/** Whether ESPN game status has loaded, so finished-starter counts are meaningful. */
export type CompletionStatus = 'pending' | 'available' | 'unavailable';

const COMPLETION_PLACEHOLDER: Record<Exclude<CompletionStatus, 'available'>, string> = {
  pending: 'Checking starter status...',
  unavailable: 'Starter status unavailable',
};

// Marks a score the commissioner set by hand (Sleeper's `custom_points`).
function EditedMark() {
  return (
    <span
      className="text-warning align-top ml-0.5"
      title="Manually set by the commissioner (e.g. vacant-team median)"
      aria-label="Manually set by the commissioner"
    >
      *
    </span>
  );
}

interface MatchupCardProps {
  live: LiveMatchData;
  teamA: Team | undefined;
  teamB: Team | undefined;
  completionStatus?: CompletionStatus;
  /** Why a team without an opponent has no game, when the league's rules say. */
  offReason?: string;
}

const formatRecord = (record: Team['record']): string => {
  const base = `${record.wins.toString()}-${record.losses.toString()}`;
  return record.ties ? `${base}-${record.ties.toString()}` : base;
};

const formatPoints = (points: number | null): string => (points === null ? '-' : points.toFixed(2));

const starterStatus = (
  points: number | null,
  finished: number,
  starters: number,
  completionStatus: CompletionStatus,
): string => {
  if (points === null) return 'Score unavailable';
  if (completionStatus !== 'available') return COMPLETION_PLACEHOLDER[completionStatus];
  return `${finished.toString()}/${starters.toString()} finished`;
};

export function MatchupCard({
  live,
  teamA,
  teamB,
  completionStatus = 'available',
  offReason = 'No matchup listed',
}: MatchupCardProps) {
  return (
    <div className="card bg-base-200 shadow-md" data-testid="matchup-card">
      <div className="card-body p-4 gap-3">
        {/* Header: week / matchup label */}
        <div className="flex justify-between items-center text-xs text-base-content/60">
          <span>Week {live.week}</span>
          <span>
            {live.teamIdB === null
              ? offReason
              : `Matchup #${live.teamIdA.toString()}-${live.teamIdB.toString()}`}
          </span>
        </div>

        {/* Teams */}
        <div className="grid grid-cols-2 gap-3">
          {/* Team A */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              {teamA && (
                <TeamAvatars
                  teamName={teamA.teamName}
                  teamAvatarUrl={teamA.teamAvatarUrl}
                  userAvatarUrl={teamA.userAvatarUrl}
                  userDisplayName={teamA.ownerDisplayName}
                  showUserAvatar={false}
                  size="md"
                />
              )}
              <div className="flex flex-col min-w-0 flex-1">
                <span className="font-semibold truncate">{teamA?.teamName ?? 'Unknown'}</span>
                <span className="text-xs text-base-content/60">
                  {teamA ? formatRecord(teamA.record) : '-'}
                </span>
              </div>
            </div>

            <div className="mt-1">
              <div className="text-2xl font-bold">
                {formatPoints(live.pointsA)}
                {live.pointsAEdited && <EditedMark />}
              </div>
              <div className="text-xs text-base-content/60">
                {starterStatus(
                  live.pointsA,
                  live.playersFinishedA,
                  live.startersA,
                  completionStatus,
                )}
              </div>
            </div>
          </div>

          {/* Team B */}
          <div className="flex flex-col gap-1 items-end text-right">
            <div className="flex items-center gap-2 flex-row-reverse w-full">
              {teamB && (
                <TeamAvatars
                  teamName={teamB.teamName}
                  teamAvatarUrl={teamB.teamAvatarUrl}
                  userAvatarUrl={teamB.userAvatarUrl}
                  userDisplayName={teamB.ownerDisplayName}
                  showUserAvatar={false}
                  size="md"
                />
              )}
              <div className="flex flex-col min-w-0 flex-1">
                <span className="font-semibold truncate">
                  {teamB?.teamName ?? (live.teamIdB === null ? 'No opponent' : 'Unknown')}
                </span>
                <span className="text-xs text-base-content/60">
                  {teamB ? formatRecord(teamB.record) : '-'}
                </span>
              </div>
            </div>

            <div className="mt-1">
              <div className="text-2xl font-bold">
                {teamB ? formatPoints(live.pointsB) : '-'}
                {teamB && live.pointsBEdited && <EditedMark />}
              </div>
              {teamB && (
                <div className="text-xs text-base-content/60">
                  {starterStatus(
                    live.pointsB,
                    live.playersFinishedB,
                    live.startersB,
                    completionStatus,
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {(live.pointsAEdited || live.pointsBEdited) && (
          <div className="text-xs text-base-content/60">
            <span className="text-warning">*</span> Score manually set by the commissioner
          </div>
        )}
      </div>
    </div>
  );
}
