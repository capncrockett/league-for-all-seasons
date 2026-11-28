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

  it('shows the 2023 rookie draft from Fleaflicker in pick order, naming who made each pick', () => {
    renderAt('/draftboard/2023');

    expect(screen.getByRole('heading', { name: '2023 Draftboard' })).toBeInTheDocument();
    expect(screen.getByText('Fleaflicker')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '2023 rookie draft' })).toBeInTheDocument();
    expect(screen.getByText(/doesn't record who originally owned each pick/)).toBeInTheDocument();
    expect(screen.getByText('Pick 1')).toBeInTheDocument();
    expect(screen.getAllByTitle(/^Picked by /)).toHaveLength(48);
  });

  it('shows the 2018 startup draft under its own key', () => {
    renderAt('/draftboard/2018-startup');

    expect(screen.getByRole('heading', { name: '2018 Startup Draftboard' })).toBeInTheDocument();
    expect(screen.getByText('Dynasty startup draft')).toBeInTheDocument();
    expect(screen.getByText(/28 rounds · 12 teams · Snake draft/)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Draft season' })).toHaveValue('2018-startup');
    // Round 2 runs right to left, so its first column holds the round's last pick.
    const tiles = screen.getAllByRole('article');
    expect(tiles[12]).toHaveTextContent('2.12');
    expect(tiles[23]).toHaveTextContent('2.01');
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
    renderAt('/draftboard/2017');
    expect(screen.getByText('Live board for 2017')).toBeInTheDocument();
  });

  it('shows the receiving manager on traded picks', () => {
    renderAt('/draftboard/2025');

    const tradedTags = screen.getAllByTitle(/^Owned by .+; originally .+$/);
    expect(tradedTags.length).toBeGreaterThan(0);
    expect(within(tradedTags[0]).getByText(/\S/)).toBeInTheDocument();
  });
});
