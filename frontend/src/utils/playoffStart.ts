import { getLeagueRosters, type SleeperRoster } from '../api/sleeper';
import { LEAGUE_ID, REGULAR_SEASON_WEEKS } from '../config/league';

/**
 * True once Sleeper has recorded every regular-season game for every team,
 * which is when the playoff seeds are set. Records change only after Sleeper
 * processes a finished week, so a final week still being played does not count.
 */
export const regularSeasonFinal = (rosters: SleeperRoster[]): boolean =>
  rosters.length > 0 &&
  rosters.every(
    ({ settings }) =>
      (settings.wins ?? 0) + (settings.losses ?? 0) + (settings.ties ?? 0) >= REGULAR_SEASON_WEEKS,
  );

/** Where `/playoffs` opens: the live bracket once its seeds are set, If Today before that. */
export async function resolvePlayoffsPath(): Promise<string> {
  return regularSeasonFinal(await getLeagueRosters(LEAGUE_ID))
    ? '/playoffs/live'
    : '/playoffs/if-today';
}
