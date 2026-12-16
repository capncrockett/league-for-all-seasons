import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getNFLState } from '../api/sleeper';
import { landingPathFor } from '../utils/landingPath';
import { resolvePlayoffsPath } from '../utils/playoffStart';

interface SeasonRedirectProps {
  /** The address this redirect answers; it acts only while the browser is still there. */
  from: string;
  /** Must be a stable function, since a new one restarts the lookup. */
  resolveTarget: () => Promise<string>;
  /** Used when Sleeper fails. */
  fallback: string;
}

/**
 * Sends `from` to the page that fits the season once Sleeper reports it. If the visitor
 * clicks a nav link first, that click wins: React Router changes the URL at once but renders
 * the new route in a transition, so this component can still be mounted when the answer
 * arrives. It only redirects while the browser is still on `from`.
 */
function SeasonRedirect({ from, resolveTarget, fallback }: SeasonRedirectProps) {
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    const land = (target: string) => {
      if (cancelled || window.location.pathname.replace(/(.)\/$/, '$1') !== from) return;
      void navigate(target, { replace: true });
    };
    resolveTarget()
      .then(land)
      .catch((err: unknown) => {
        console.error(err);
        land(fallback);
      });
    return () => {
      cancelled = true;
    };
  }, [navigate, from, resolveTarget, fallback]);

  return (
    <div className="flex justify-center py-10">
      <span className="loading loading-spinner loading-lg" aria-label="Loading" />
    </div>
  );
}

const resolveLanding = async () => landingPathFor(await getNFLState());

/** `/`: Standings works at every stage of the season, so it is the fallback. */
export function LandingRedirect() {
  return <SeasonRedirect from="/" resolveTarget={resolveLanding} fallback={landingPathFor(null)} />;
}

/** `/playoffs`: If Today until the regular season is final, then the live bracket. */
export function PlayoffsRedirect() {
  return (
    <SeasonRedirect
      from="/playoffs"
      resolveTarget={resolvePlayoffsPath}
      fallback="/playoffs/live"
    />
  );
}
