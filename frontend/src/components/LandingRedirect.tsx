import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { getNFLState } from '../api/sleeper';
import { landingPathFor } from '../utils/landingPath';

export function LandingRedirect() {
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getNFLState()
      .then((state) => {
        if (!cancelled) setTarget(landingPathFor(state));
      })
      .catch((err: unknown) => {
        console.error(err);
        // Standings works at every stage of the season.
        if (!cancelled) setTarget(landingPathFor(null));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!target) {
    return (
      <div className="flex justify-center py-10">
        <span className="loading loading-spinner loading-lg" aria-label="Loading" />
      </div>
    );
  }
  return <Navigate to={target} replace />;
}
