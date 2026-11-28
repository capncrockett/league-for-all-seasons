import { screen, waitFor } from '@testing-library/react';
import App from './App';
import { renderWithRouter } from './test/testUtils';
import * as sleeperApi from './api/sleeper';
import { mockNFLState } from './test/fixtures/sleeper';

// Mock pages to avoid real data fetching
jest.mock('./pages/PlayoffsIfTodayPage', () => ({
  __esModule: true,
  default: () => <div>If Today Page</div>,
}));

jest.mock('./pages/PlayoffsLivePage', () => ({
  __esModule: true,
  default: () => <div>Live Playoffs Page</div>,
}));

jest.mock('./pages/StandingsPage', () => ({
  StandingsPage: () => <div>Standings Page</div>,
}));

jest.mock('./pages/DraftBoardPage', () => ({
  DraftBoardPage: () => <div>Draftboard Page</div>,
}));

// Theme selector manipulates DOM/localStorage; keep it simple for tests
jest.mock('./components/ThemeSelector', () => ({
  ThemeSelector: () => <div>Theme Picker</div>,
}));

describe('App routing + nav', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('lands "/" on Standings during the regular season', async () => {
    jest.spyOn(sleeperApi, 'getNFLState').mockResolvedValue({ ...mockNFLState, week: 13 });
    renderWithRouter(<App />, { route: '/' });

    expect(await screen.findByText('Standings Page')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /standings/i })).toHaveClass('btn-active');
    });
  });

  it('lands "/" on the live bracket once the playoffs start', async () => {
    jest.spyOn(sleeperApi, 'getNFLState').mockResolvedValue({ ...mockNFLState, week: 15 });
    renderWithRouter(<App />, { route: '/' });

    expect(await screen.findByText('Live Playoffs Page')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /^playoffs$/i })).toHaveClass('btn-active');
    });
  });

  it('lands "/" on Standings when the NFL state cannot load', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(sleeperApi, 'getNFLState').mockRejectedValue(new Error('offline'));
    renderWithRouter(<App />, { route: '/' });

    expect(await screen.findByText('Standings Page')).toBeInTheDocument();
  });

  it('renders requested route and nav state', () => {
    renderWithRouter(<App />, { route: '/playoffs/if-today' });

    expect(screen.getByText('If Today Page')).toBeInTheDocument();

    const ifTodayLink = screen.getByRole('link', { name: /if today/i });
    const matchupsLink = screen.getByRole('link', { name: /matchups/i });

    expect(ifTodayLink).toHaveClass('btn-active');
    expect(matchupsLink).not.toHaveClass('btn-active');
  });

  it('loads the draftboard route on demand and highlights its nav item', async () => {
    renderWithRouter(<App />, { route: '/draftboard' });

    expect(await screen.findByText('Draftboard Page')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /draftboard/i })).toHaveClass('btn-active');
  });

  it('keeps a tab active on nested paths', () => {
    // No route matches this path yet; React Router warns about it.
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    renderWithRouter(<App />, { route: '/standings/glossary' });

    expect(screen.getByRole('link', { name: /standings/i })).toHaveClass('btn-active');
    expect(screen.getByRole('link', { name: /matchups/i })).not.toHaveClass('btn-active');
  });

  it('gives every nav link an accessible name', () => {
    renderWithRouter(<App />, { route: '/standings' });

    for (const name of ['Playoffs', 'If Today', 'Matchups', 'Draftboard', 'Standings']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
  });

  it('keeps commit metadata out of the footer', () => {
    renderWithRouter(<App />, { route: '/standings' });

    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent(/Branch:\s*local/);
    expect(footer).toHaveTextContent(/Environment:\s*development/);
    expect(screen.getByRole('link', { name: /source on github/i })).toHaveAttribute(
      'href',
      'https://github.com/capncrockett/league-for-all-seasons',
    );
    expect(footer).not.toHaveTextContent(/SHA|Author|Message|Deploy|Project|Built/);
  });
});
