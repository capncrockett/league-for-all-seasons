import { Link, Outlet, useLocation } from 'react-router-dom';

const VIEWS = [
  { to: '/playoffs/live', label: 'Live Playoffs' },
  { to: '/playoffs/if-today', label: 'If Today' },
];

/**
 * The Playoffs section: a switch between its two views, above whichever is open.
 * The views are links, so each keeps its own address and Back moves between them.
 */
export function PlayoffsLayout() {
  const { pathname } = useLocation();

  return (
    <>
      <nav aria-label="Playoff view" className="mx-auto max-w-6xl px-4 pt-6">
        <div className="join">
          {VIEWS.map(({ to, label }) => {
            const isOpen = pathname === to;
            return (
              <Link
                key={to}
                to={to}
                aria-current={isOpen ? 'page' : undefined}
                className={`btn btn-sm sm:btn-md join-item ${isOpen ? 'btn-primary' : ''}`}
              >
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
      <Outlet />
    </>
  );
}
