import type { SleeperNFLState } from '../api/sleeper';
import { PLAYOFF_WEEKS } from '../config/league';

/**
 * Where "/" should land for the current stage of the NFL season: the live
 * bracket once the fantasy playoffs start, Standings the rest of the year.
 */
export function landingPathFor(
  state: Pick<SleeperNFLState, 'week' | 'season_type'> | null,
): string {
  if (!state) return '/standings';
  if (state.season_type === 'post') return '/playoffs/live';
  if (state.season_type === 'regular' && state.week >= PLAYOFF_WEEKS.round1) {
    return '/playoffs/live';
  }
  return '/standings';
}
