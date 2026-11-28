import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import DraftBoardRoute from './DraftBoardRoute';

// The live board talks to Sleeper; its own behavior is covered elsewhere.
jest.mock('./DraftBoardPage', () => ({
  DraftBoardPage: ({ requestedSeason }: { requestedSeason?: string }) => (
    <div>Live board{requestedSeason ? ` for ${requestedSeason}` : ''}</div>
  ),
}));

function LocationProbe() {
  return <div data-testid="location">{useLocation().pathname}</div>;
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/draftboard" element={<DraftBoardRoute />} />
        <Route path="/draftboard/:season" element={<DraftBoardRoute />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );

describe('DraftBoardRoute', () => {
  it('shows the live board at /draftboard', () => {
    renderAt('/draftboard');
    expect(screen.getByText('Live board')).toBeInTheDocument();
  });

  it('renders an archived season from the saved archive, without refreshing', () => {
    renderAt('/draftboard/2025');

    expect(screen.getByRole('heading', { name: '2025 Draftboard' })).toBeInTheDocument();
    expect(screen.getByText('Archived')).toBeInTheDocument();
    expect(screen.getByText('Dynasty rookie draft')).toBeInTheDocument();
    expect(screen.queryByText(/Auto-refreshes/i)).not.toBeInTheDocument();
    expect(screen.getByText(/48 picks · \d+ traded/)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Draft season' })).toHaveValue('2025');
  });

  it('labels the first Sleeper season as the Fleaflicker roster migration', () => {
    renderAt('/draftboard/2023');

    expect(screen.getByText('Roster migration from Fleaflicker')).toBeInTheDocument();
    expect(screen.getByText(/not a real draft order/)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '2023 roster migration' })).toBeInTheDocument();
    expect(screen.getByText(/28 rounds · 12 teams/)).toBeInTheDocument();
  });

  it('switches seasons through the URL', () => {
    renderAt('/draftboard/2025');

    const select = screen.getByRole('combobox', { name: 'Draft season' });
    fireEvent.change(select, { target: { value: '2024' } });
    expect(screen.getByTestId('location')).toHaveTextContent('/draftboard/2024');
    expect(screen.getByRole('heading', { name: '2024 Draftboard' })).toBeInTheDocument();

    fireEvent.change(screen.getByRole('combobox', { name: 'Draft season' }), {
      target: { value: 'current' },
    });
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/draftboard$/);
    expect(screen.getByText('Live board')).toBeInTheDocument();
  });

  it('falls back to the live board for a season with no archive', () => {
    renderAt('/draftboard/2019');
    expect(screen.getByText('Live board for 2019')).toBeInTheDocument();
  });

  it('shows the receiving manager on traded picks', () => {
    renderAt('/draftboard/2025');

    const tradedTags = screen.getAllByTitle(/^Owned by .+; originally .+$/);
    expect(tradedTags.length).toBeGreaterThan(0);
    expect(within(tradedTags[0]).getByText(/\S/)).toBeInTheDocument();
  });
});
