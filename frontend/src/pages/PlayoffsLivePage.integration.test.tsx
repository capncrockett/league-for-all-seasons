import { fireEvent, render, screen } from '@testing-library/react';
import PlayoffsLivePage from './PlayoffsLivePage';
import { server } from '../test/server';
import { errorHandlers } from '../test/mocks/handlers';
import {
  mockNFLState,
  mockSleeperMatchupsWeek15,
  mockSleeperRosters,
} from '../test/fixtures/sleeper';
import { http, HttpResponse } from 'msw';

describe('PlayoffsLivePage', () => {
  it('renders live bracket and allows mode toggle', async () => {
    render(<PlayoffsLivePage />);

    expect(await screen.findByRole('heading', { name: /live playoffs/i })).toBeInTheDocument();

    const [teamLabel] = await screen.findAllByText(/Big Ol' TDs/i);
    expect(teamLabel).toBeInTheDocument();
    expect(await screen.findByText('123.45')).toBeInTheDocument();
    expect(await screen.findByText('150.01')).toBeInTheDocument();

    const rewardButton = screen.getByRole('button', { name: /reward mode/i });
    fireEvent.click(rewardButton);
    expect(rewardButton).toHaveClass('btn-primary');
  });

  it('explains that playoffs have not started before Week 15', async () => {
    // mockNFLState is regular-season Week 13.
    render(<PlayoffsLivePage />);

    expect(await screen.findByRole('status')).toHaveTextContent(/playoffs start in week 15/i);
  });

  it('hides the not-started notice once playoff weeks begin', async () => {
    server.use(
      http.get('https://api.sleeper.app/v1/state/nfl', () =>
        HttpResponse.json({ ...mockNFLState, week: 15, display_week: 15 }),
      ),
    );

    render(<PlayoffsLivePage />);

    expect(await screen.findByText('123.45')).toBeInTheDocument();
    expect(screen.queryByText(/playoffs start in week 15/i)).not.toBeInTheDocument();
  });

  describe('moving Round 1 teams into Week 16', () => {
    const roundOneTeam = { selector: ':not(option)' };

    /** Serves the given week with a Week 15 score for every roster. */
    const useWeek = (week: number, scoreFor: (rosterId: number) => number) => {
      server.use(
        http.get('https://api.sleeper.app/v1/state/nfl', () =>
          HttpResponse.json({ ...mockNFLState, week, display_week: week }),
        ),
        http.get('https://api.sleeper.app/v1/league/:leagueId/matchups/15', () =>
          HttpResponse.json(
            mockSleeperRosters.map(({ roster_id }) => ({
              ...mockSleeperMatchupsWeek15[0],
              roster_id,
              points: scoreFor(roster_id),
            })),
          ),
        ),
      );
    };

    it('waits while Week 15 is being played, even at 0-0', async () => {
      useWeek(15, () => 0);
      render(<PlayoffsLivePage />);

      for (const name of ["There Goes Nabers' Hood", '5 Fingers 2 Ur Face']) {
        expect(await screen.findAllByText(name, roundOneTeam)).toHaveLength(1);
      }
    });

    it('moves the winner to a Champ semi and the loser to Middling in Week 16', async () => {
      useWeek(16, (rosterId) => 100 + rosterId);
      render(<PlayoffsLivePage />);

      for (const name of ["There Goes Nabers' Hood", '5 Fingers 2 Ur Face']) {
        expect(await screen.findAllByText(name, roundOneTeam)).toHaveLength(2);
      }
    });
  });

  it('shows error message when data fails to load', async () => {
    server.use(...errorHandlers);

    render(<PlayoffsLivePage />);

    expect(await screen.findByText(/Failed to load live playoffs/i)).toBeInTheDocument();
  });
});
