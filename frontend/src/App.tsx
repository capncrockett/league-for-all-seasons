import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  Link,
  NavigationType,
  Route,
  Routes,
  useLocation,
  useNavigationType,
} from 'react-router-dom';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { ThemeSelector } from './components/ThemeSelector';
import { LandingRedirect, PlayoffsRedirect } from './components/LandingRedirect';
import { MatchupsPage } from './pages/MatchupsPage';
import PlayoffsIfTodayPage from './pages/PlayoffsIfTodayPage';
import PlayoffsLivePage from './pages/PlayoffsLivePage';
import { StandingsPage } from './pages/StandingsPage';

// The Draftboard matters a few weeks a year, so it loads on demand.
const DraftBoardRoute = lazy(() => import('./pages/DraftBoardRoute'));

function RouteFallback() {
  return (
    <div className="flex justify-center py-10">
      <span className="loading loading-spinner loading-lg" aria-label="Loading page" />
    </div>
  );
}

const onDemand = (page: ReactNode) => <Suspense fallback={<RouteFallback />}>{page}</Suspense>;

/**
 * Publishes the sticky site header's height as --site-header-height, so
 * anything else pinned to the top of the page can sit just below it.
 */
function useSiteHeaderHeight(headerRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const root = document.documentElement;
    const publish = () => {
      root.style.setProperty('--site-header-height', `${header.offsetHeight.toString()}px`);
    };
    publish();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(publish);
    observer?.observe(header);
    return () => {
      observer?.disconnect();
      root.style.removeProperty('--site-header-height');
    };
  }, [headerRef]);
}

/**
 * Opens each new page at the top. The site header stays pinned, so its links
 * can be clicked from deep in a page, and the next page would otherwise open
 * at that depth. Back and forward keep the browser's own scroll restoration.
 */
function useScrollToTopOnNavigate(): void {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  // Before paint, so the new page never shows at the old depth.
  useLayoutEffect(() => {
    if (navigationType === NavigationType.Pop) return;
    window.scrollTo(0, 0);
  }, [pathname, navigationType]);
}

type NavLinkProps = {
  to: string;
  /** The page this tab stands for, when `to` is an address that redirects. */
  activePath?: string;
  label: string;
  icon: React.ReactNode;
};

function NavLink({ to, activePath = to, label, icon }: NavLinkProps) {
  const location = useLocation();
  // Prefix match, so nested paths (e.g. /draftboard/2025) keep their tab active.
  const isActive =
    location.pathname === activePath || location.pathname.startsWith(`${activePath}/`);

  return (
    <Link
      to={to}
      aria-label={label}
      className={`btn btn-ghost btn-sm px-2 sm:px-3 ${isActive ? 'btn-active font-semibold' : 'opacity-80'}`}
    >
      <span className="flex items-center gap-1">
        {icon}
        <span className="hidden lg:inline">{label}</span>
      </span>
    </Link>
  );
}

type BuildInfo = typeof __BUILD_INFO__;

const fallbackBuildInfo: BuildInfo = {
  appVersion: null,
  gitRef: null,
  vercelEnv: null,
};

const buildInfo: BuildInfo =
  typeof __BUILD_INFO__ === 'undefined' ? fallbackBuildInfo : __BUILD_INFO__;
const buildRef = buildInfo.gitRef ?? 'local';
const releaseTag = buildRef.startsWith('release/') ? buildRef.slice('release/'.length) : null;
const envLabel = buildInfo.vercelEnv ?? 'development';
const REPO_URL = 'https://github.com/capncrockett/league-for-all-seasons';

export default function App() {
  const headerRef = useRef<HTMLElement>(null);
  useSiteHeaderHeight(headerRef);
  useScrollToTopOnNavigate();

  return (
    <div className="min-h-screen flex flex-col bg-base-200 text-base-content">
      <header ref={headerRef} className="navbar sticky top-0 z-40 bg-base-100 shadow-md">
        <div className="navbar-start">
          <span className="btn btn-ghost normal-case text-sm sm:text-xl font-bold">
            <span className="hidden xl:inline">League For All Seasons Playoffs</span>
            <span className="hidden sm:inline xl:hidden">LFAS Playoffs</span>
            <span className="sm:hidden">LFAS</span>
          </span>
        </div>
        <div className="navbar-center">
          <nav className="flex gap-0.5 sm:gap-2">
            {/* /playoffs picks Live or If Today; only Live counts as this tab. */}
            <NavLink
              to="/playoffs"
              activePath="/playoffs/live"
              label="Playoffs"
              icon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"
                  />
                </svg>
              }
            />
            <NavLink
              to="/playoffs/if-today"
              label="If Today"
              icon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                  />
                </svg>
              }
            />
            <NavLink
              to="/matchups"
              label="Matchups"
              icon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                  />
                </svg>
              }
            />
            <NavLink
              to="/draftboard"
              label="Draftboard"
              icon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 12h6m-6 4h6M9 8h6m2-5H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V5a2 2 0 00-2-2z"
                  />
                </svg>
              }
            />
            <NavLink
              to="/standings"
              label="Standings"
              icon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                  />
                </svg>
              }
            />
          </nav>
        </div>
        <div className="navbar-end">
          <ThemeSelector />
        </div>
      </header>

      <main className="flex-1">
        <Routes>
          <Route path="/" element={<LandingRedirect />} />
          <Route path="/playoffs" element={<PlayoffsRedirect />} />
          <Route path="/matchups" element={<MatchupsPage />} />
          <Route path="/playoffs/if-today" element={<PlayoffsIfTodayPage />} />
          <Route path="/playoffs/live" element={<PlayoffsLivePage />} />
          <Route path="/standings" element={<StandingsPage />} />
          <Route path="/draftboard" element={onDemand(<DraftBoardRoute />)} />
          <Route path="/draftboard/:season" element={onDemand(<DraftBoardRoute />)} />
        </Routes>
      </main>

      <footer className="mt-24 border-t border-base-300/50 bg-base-100/60 px-4 py-3 text-[0.7rem] text-base-content/55">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-5 gap-y-1">
          {buildInfo.appVersion && (
            <span>
              <span className="font-semibold text-base-content/70">Version:</span>{' '}
              {buildInfo.appVersion}
            </span>
          )}
          <span>
            <span className="font-semibold text-base-content/70">
              {releaseTag ? 'Release:' : 'Branch:'}
            </span>{' '}
            {releaseTag ?? buildRef}
          </span>
          <span>
            <span className="font-semibold text-base-content/70">Environment:</span> {envLabel}
          </span>
          <a
            className="link link-hover text-base-content/65"
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
          >
            Source on GitHub
          </a>
        </div>
      </footer>
      <SpeedInsights />
    </div>
  );
}
