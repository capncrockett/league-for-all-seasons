import { act, fireEvent, render, screen } from '@testing-library/react';
import PlayoffsIfTodayPage from './PlayoffsIfTodayPage';
import { errorHandlers } from '../test/mocks/handlers';
import { server } from '../test/server';
import * as sleeperApi from '../api/sleeper';
import type { SleeperMatchup } from '../api/sleeper';
import { LEAGUE_ID } from '../config/league';

describe('PlayoffsIfTodayPage', () => {
  it('renders the projection while the race schedule is still loading', async () => {
    let resolveSchedule!: (value: SleeperMatchup[]) => void;
    const schedule = new Promise<SleeperMatchup[]>((resolve) => {
      resolveSchedule = resolve;
    });
    const matchupsSpy = jest
      .spyOn(sleeperApi, 'getLeagueMatchupsForWeek')
      .mockReturnValue(schedule);
    const view = render(<PlayoffsIfTodayPage />);

    try {
      expect(await screen.findByRole('heading', { name: 'Champ Bowl' })).toBeInTheDocument();
      // The fixture rosters have played 13 games, so only Week 14 remains.
      expect(matchupsSpy).toHaveBeenCalledWith(LEAGUE_ID, 14);
      expect(screen.getByText('Bubble Watch')).toBeInTheDocument();
    } finally {
      view.unmount();
      await act(async () => {
        resolveSchedule([]);
        await schedule;
      });
      matchupsSpy.mockRestore();
    }
  });

  it('renders bracket preview and toggles modes', async () => {
    render(<PlayoffsIfTodayPage />);

    expect(
      await screen.findByRole('heading', { name: /if the season ended today/i }),
    ).toBeInTheDocument();
    expect(await screen.findByText(/Bubble Watch/i)).toBeInTheDocument();
    expect(await screen.findByText(/Bye Chase/i)).toBeInTheDocument();
    expect(await screen.findByText(/Division Races/i)).toBeInTheDocument();

    const scoreButton = screen.getByRole('button', { name: /score mode/i });
    const rewardButton = screen.getByRole('button', { name: /reward mode/i });

    expect(scoreButton).toHaveClass('btn-primary');
    fireEvent.click(rewardButton);
    expect(rewardButton).toHaveClass('btn-primary');
  });

  it('shows head-to-head info when selecting a team', async () => {
    render(<PlayoffsIfTodayPage />);

    await screen.findByText(/Bubble Watch/i);
    const teamSelect = await screen.findByRole('combobox');
    fireEvent.change(teamSelect, { target: { value: '1' } });

    expect(await screen.findByText(/Head-to-head/i)).toBeInTheDocument();
  });

  it('surfaces API errors', async () => {
    server.use(...errorHandlers);

    render(<PlayoffsIfTodayPage />);

    expect(
      await screen.findByText(/Failed to load playoff preview/i),
    ).toBeInTheDocument();
  });
});
