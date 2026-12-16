import { Link } from 'react-router-dom';
import { REGULAR_SEASON_WEEKS } from '../../config/league';

/**
 * Shown in place of the live bracket until Sleeper has recorded the final
 * regular-season week. Before then the bracket would only repeat the current
 * standings, which If Today already previews.
 */
export function PlayoffsNotLiveNotice() {
  return (
    <div role="status" className="alert" data-testid="playoffs-not-live">
      <span>
        The playoffs go live once Week {REGULAR_SEASON_WEEKS} is officially final on Sleeper. Until
        then,{' '}
        <Link to="/playoffs/if-today" className="link font-semibold">
          If Today
        </Link>{' '}
        shows the bracket as if the season ended today.
      </span>
    </div>
  );
}
