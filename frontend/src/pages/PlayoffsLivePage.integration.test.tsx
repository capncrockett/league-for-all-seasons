import { fireEvent, screen } from '@testing-library/react';
import PlayoffsLivePage from './PlayoffsLivePage';
import { renderWithRouter } from '../test/testUtils';
import { server } from '../test/server';
import { errorHandlers } from '../test/mocks/handlers';
import {
  mockNFLState,
  mockSleeperMatchupsWeek15,
  mockSleeperRosters,
  mockSleeperRostersAfter,
} from '../test/fixtures/sleeper';
import { http, HttpResponse } from 'msw';

/** Every team has its 14 regular-season games on record, so the seeds are set. */
const finishRegularSeason = () => {
  server.use(
    http.get('https://api.sleeper.app/v1/league/:leagueId/rosters', () =>
      HttpResponse.json(mockSleeperRostersAfter(14)),
    ),
  );
};

describe('PlayoffsLivePage', () => {
  it('renders the live bracket once the regular season is final and allows mode toggle', async () => {
    finishRegularSeason();
    renderWithRouter(<PlayoffsLivePage />);

    expect(await screen.findByRole('heading', { name: /live playoffs/i })).toBeInTheDocument();

    const [teamLabel] = await screen.findAllByText(/Big Ol' TDs/i);
    expect(teamLabel).toBeInTheDocument();
    expect(await screen.findByText('123.45')).toBeInTheDocument();
    expect(await screen.findByText('150.01')).toBeInTheDocument();

    const rewardButton = screen.getByRole('button', { name: /reward mode/i });
    fireEvent.click(rewardButton);
    expect(rewardButton).toHaveClass('btn-primary');
  });

  it('waits for the final regular-season week and points to If Today', async () => {
    // The default fixtures stand at 13 of 14 games. Playoff scores and the NFL
    // week are not needed yet, so a failure there must not hide the notice.
    const unused: string[] = [];
    const fail = ({ request }: { request: Request }) => {
      unused.push(request.url);
      return new HttpResponse(null, { status: 500 });
    };
    server.use(
      http.get('https://api.sleeper.app/v1/league/:leagueId/matchups/:week', fail),
      http.get('https://api.sleeper.app/v1/state/nfl', fail),
    );
    renderWithRouter(<PlayoffsLivePage />);

    expect(await screen.findByRole('status')).toHaveTextContent(
      'The playoffs go live once Week 14 is officially final on Sleeper. Until then, If Today shows the bracket as if the season ended today.',
    );
    expect(screen.getByRole('link', { name: 'If Today' })).toHaveAttribute(
      'href',
      '/playoffs/if-today',
    );
    expect(screen.queryByRole('heading', { name: 'Champ Bowl' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /reward mode/i })).not.toBeInTheDocument();
    expect(unused).toEqual([]);
  });

  describe('moving Round 1 teams into Week 16', () => {
    const roundOneTeam = { selector: ':not(option)' };

    /** Serves the given week with a Week 15 score for every roster. */
    const useWeek = (
      week: number,
      scoreFor: (rosterId: number) => number,
      seasonType: 'regular' | 'post' = 'regular',
    ) => {
      finishRegularSeason();
      server.use(
        http.get('https://api.sleeper.app/v1/state/nfl', () =>
          HttpResponse.json({
            ...mockNFLState,
            week,
            display_week: week,
            season_type: seasonType,
          }),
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
      renderWithRouter(<PlayoffsLivePage />);

      for (const name of ["There Goes Nabers' Hood", '5 Fingers 2 Ur Face']) {
        expect(await screen.findAllByText(name, roundOneTeam)).toHaveLength(1);
      }
    });

    it('moves the winner to a Champ semi and the loser to Middling in Week 16', async () => {
      useWeek(16, (rosterId) => 100 + rosterId);
      renderWithRouter(<PlayoffsLivePage />);

      for (const name of ["There Goes Nabers' Hood", '5 Fingers 2 Ur Face']) {
        expect(await screen.findAllByText(name, roundOneTeam)).toHaveLength(2);
      }
    });

    it('keeps the results after the NFL regular season, when Sleeper restarts its weeks', async () => {
      useWeek(1, (rosterId) => 100 + rosterId, 'post');
      renderWithRouter(<PlayoffsLivePage />);

      // Every round is over, so each Round 1 team also has its Week 17 game.
      for (const name of ["There Goes Nabers' Hood", '5 Fingers 2 Ur Face']) {
        expect((await screen.findAllByText(name, roundOneTeam)).length).toBeGreaterThanOrEqual(2);
      }
    });
  });

  it('shows error message when data fails to load', async () => {
    server.use(...errorHandlers);

    renderWithRouter(<PlayoffsLivePage />);

    expect(await screen.findByText(/Failed to load live playoffs/i)).toBeInTheDocument();
  });
});
