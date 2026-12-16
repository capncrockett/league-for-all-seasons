import type { SleeperNFLState } from '../api/sleeper';
import { PLAYOFF_WEEKS } from '../config/league';

/**
 * Where "/" should land for the current stage of the NFL season: Playoffs once
 * the fantasy playoffs start, Standings the rest of the year. `/playoffs` then
 * opens the live bracket, or If Today while the final week is still unofficial.
 */
export function landingPathFor(
  state: Pick<SleeperNFLState, 'week' | 'season_type'> | null,
): string {
  if (!state) return '/standings';
  if (state.season_type === 'post') return '/playoffs';
  if (state.season_type === 'regular' && state.week >= PLAYOFF_WEEKS.round1) {
    return '/playoffs';
  }
  return '/standings';
}
