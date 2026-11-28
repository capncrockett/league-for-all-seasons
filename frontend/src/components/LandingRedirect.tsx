import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getNFLState } from '../api/sleeper';
import { landingPathFor } from '../utils/landingPath';

/**
 * `/` picks the page that fits the season once Sleeper reports it. If the visitor clicks a
 * nav link first, that click wins: React Router changes the URL at once but renders the new
 * route in a transition, so this component can still be mounted when the season arrives.
 * It only redirects while the browser is still on `/`.
 */
export function LandingRedirect() {
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    const land = (target: string) => {
      if (cancelled || window.location.pathname !== '/') return;
      void navigate(target, { replace: true });
    };
    getNFLState()
      .then((state) => {
        land(landingPathFor(state));
      })
      .catch((err: unknown) => {
        console.error(err);
        // Standings works at every stage of the season.
        land(landingPathFor(null));
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return (
    <div className="flex justify-center py-10">
      <span className="loading loading-spinner loading-lg" aria-label="Loading" />
    </div>
  );
}
