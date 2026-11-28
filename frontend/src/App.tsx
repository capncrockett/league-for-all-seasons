import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { ThemeSelector } from './components/ThemeSelector';
import { MatchupsPage } from './pages/MatchupsPage';
import PlayoffsIfTodayPage from './pages/PlayoffsIfTodayPage';
import PlayoffsLivePage from './pages/PlayoffsLivePage';
import { StandingsPage } from './pages/StandingsPage';
import { DraftBoardPage } from './pages/DraftBoardPage';

type NavLinkProps = {
  to: string;
  label: string;
  icon: React.ReactNode;
};

function NavLink({ to, label, icon }: NavLinkProps) {
  const location = useLocation();
  const isActive = location.pathname === to;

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
  buildAt: 'local',
  gitSha: null,
  gitRef: null,
  gitRepo: null,
  gitOwner: null,
  gitCommitMessage: null,
  gitCommitAuthor: null,
  gitPullRequestId: null,
  gitPullRequestTitle: null,
  vercelEnv: null,
  vercelRegion: null,
  vercelUrl: null,
  deploymentId: null,
  projectId: null,
};

const buildInfo: BuildInfo = typeof __BUILD_INFO__ === 'undefined' ? fallbackBuildInfo : __BUILD_INFO__;
const buildRef = buildInfo.gitRef ?? 'local';
const shortSha = buildInfo.gitSha ? buildInfo.gitSha.slice(0, 7) : 'local';
const envLabel = buildInfo.vercelEnv ?? 'development';
const releaseTag = buildRef.startsWith('release/') ? buildRef.slice('release/'.length) : null;
const repoLabel =
  buildInfo.gitOwner && buildInfo.gitRepo
    ? `${buildInfo.gitOwner}/${buildInfo.gitRepo}`
    : buildInfo.gitRepo;
const commitMessage = buildInfo.gitCommitMessage
  ? buildInfo.gitCommitMessage.length > 60
    ? `${buildInfo.gitCommitMessage.slice(0, 57)}...`
    : buildInfo.gitCommitMessage
  : null;
const prTitle = buildInfo.gitPullRequestTitle
  ? buildInfo.gitPullRequestTitle.length > 50
    ? `${buildInfo.gitPullRequestTitle.slice(0, 47)}...`
    : buildInfo.gitPullRequestTitle
  : null;
const prLabel = buildInfo.gitPullRequestId
  ? `#${buildInfo.gitPullRequestId}${prTitle ? ` ${prTitle}` : ''}`
  : null;
const deploymentLabel = buildInfo.deploymentId ? buildInfo.deploymentId.slice(0, 8) : null;
const projectLabel = buildInfo.projectId ? buildInfo.projectId.slice(0, 8) : null;
const buildMetaItems = [
  { label: 'App', value: 'League For All Seasons Playoffs' },
  { label: 'Version', value: buildInfo.appVersion },
  { label: 'Env', value: envLabel },
  { label: releaseTag ? 'Release' : 'Branch', value: releaseTag ?? buildRef },
  { label: 'SHA', value: shortSha },
  { label: 'Built', value: buildInfo.buildAt },
  { label: 'Region', value: buildInfo.vercelRegion },
  { label: 'URL', value: buildInfo.vercelUrl },
  { label: 'Repo', value: repoLabel },
  { label: 'Author', value: buildInfo.gitCommitAuthor },
  { label: 'Message', value: commitMessage },
  { label: 'PR', value: prLabel },
  { label: 'Deploy', value: deploymentLabel },
  { label: 'Project', value: projectLabel },
].filter((item): item is { label: string; value: string } => Boolean(item.value));

export default function App() {
  return (
    <div className="min-h-screen flex flex-col bg-base-200 text-base-content">
      <header className="navbar bg-base-100 shadow-md">
        <div className="navbar-start">
          <span className="btn btn-ghost normal-case text-sm sm:text-xl font-bold">
            <span className="hidden xl:inline">League For All Seasons Playoffs</span>
            <span className="hidden sm:inline xl:hidden">LFAS Playoffs</span>
            <span className="sm:hidden">LFAS</span>
          </span>
        </div>
        <div className="navbar-center">
          <nav className="flex gap-0.5 sm:gap-2">
            <NavLink
              to="/playoffs/live"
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
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6M9 8h6m2-5H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V5a2 2 0 00-2-2z" />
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
          <Route path="/" element={<Navigate to="/playoffs/live" replace />} />
          <Route path="/playoffs" element={<Navigate to="/playoffs/live" replace />} />
          <Route path="/matchups" element={<MatchupsPage />} />
          <Route path="/playoffs/if-today" element={<PlayoffsIfTodayPage />} />
          <Route path="/playoffs/live" element={<PlayoffsLivePage />} />
          <Route path="/standings" element={<StandingsPage />} />
          <Route path="/draftboard" element={<DraftBoardPage />} />
        </Routes>
      </main>

      <footer className="p-4 mt-24 bg-base-100 text-xs opacity-70">
        <div className="w-full grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-4 gap-y-1">
          {buildMetaItems.map((item) => (
            <span key={`${item.label}:${item.value}`}>
              {item.label}: {item.value}
            </span>
          ))}
        </div>
      </footer>
      <SpeedInsights />
    </div>
  );
}
