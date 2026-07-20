import { screen, waitFor } from '@testing-library/react';
import App from './App';
import { renderWithRouter } from './test/testUtils';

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
  it('redirects "/" to "/playoffs/live" and highlights nav', async () => {
    renderWithRouter(<App />, { route: '/' });

    expect(await screen.findByText('Live Playoffs Page')).toBeInTheDocument();

    const playoffsLink = screen.getByRole('link', { name: /playoffs/i });
    await waitFor(() => {
      expect(playoffsLink).toHaveClass('btn-active');
    });
  });

  it('renders requested route and nav state', () => {
    renderWithRouter(<App />, { route: '/playoffs/if-today' });

    expect(screen.getByText('If Today Page')).toBeInTheDocument();

    const ifTodayLink = screen.getByRole('link', { name: /if today/i });
    const matchupsLink = screen.getByRole('link', { name: /matchups/i });

    expect(ifTodayLink).toHaveClass('btn-active');
    expect(matchupsLink).not.toHaveClass('btn-active');
  });

  it('renders the draftboard route and highlights its nav item', () => {
    renderWithRouter(<App />, { route: '/draftboard' });

    expect(screen.getByText('Draftboard Page')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /draftboard/i })).toHaveClass('btn-active');
  });
});
