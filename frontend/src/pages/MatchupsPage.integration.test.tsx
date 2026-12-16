import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse, delay } from 'msw';
import { MatchupsPage } from './MatchupsPage';
import { server } from '../test/server';
import { errorHandlers } from '../test/mocks/handlers';
import {
  mockNFLState,
  mockSleeperMatchupsWeek13,
  mockSleeperRosters,
  mockSleeperRostersAfter,
} from '../test/fixtures/sleeper';
import { mockESPNScoreboard } from '../test/fixtures/espn';
import type { SleeperRoster } from '../api/sleeper';

const SLEEPER_BASE = 'https://api.sleeper.app/v1';
const ESPN_BASE = 'https://site.api.espn.com';

describe('MatchupsPage', () => {
  it('renders matchup cards from fixtures', async () => {
    render(<MatchupsPage />);

    expect(await screen.findByText(/Big Ol' TDs/i)).toBeInTheDocument();
    expect(screen.getByText(/Glaurung & Foes/i)).toBeInTheDocument();
    expect(screen.getByText(/11-2/)).toBeInTheDocument();
  });

  it('shows loading spinner while fetching', async () => {
    server.use(
      http.get(`${SLEEPER_BASE}/league/:leagueId/matchups/:week`, async () => {
        await delay(100);
        return HttpResponse.json(mockSleeperMatchupsWeek13);
      }),
    );

    const { container } = render(<MatchupsPage />);

    await waitFor(() => {
      expect(container.querySelector('.loading-spinner')).toBeTruthy();
    });
  });

  it('surfaces API errors', async () => {
    server.use(...errorHandlers);

    render(<MatchupsPage />);

    expect(await screen.findByText(/Sleeper API error/i)).toBeInTheDocument();
  });

  it('shows Sleeper scores without waiting for ESPN game status', async () => {
    let releaseEspn: () => void = () => undefined;
    const espnGate = new Promise<void>((resolve) => {
      releaseEspn = resolve;
    });
    server.use(
      http.get(`${ESPN_BASE}/apis/site/v2/sports/football/nfl/scoreboard`, async () => {
        await espnGate;
        return HttpResponse.json(mockESPNScoreboard);
      }),
    );

    render(<MatchupsPage />);

    // Scores render and loading ends while ESPN is still pending.
    expect(await screen.findByText('82.15')).toBeInTheDocument(); // week 13 fixture score
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getAllByText('Checking starter status...').length).toBeGreaterThan(0);
    expect(screen.queryByText(/\d+\/\d+ finished/)).not.toBeInTheDocument();

    releaseEspn();

    expect((await screen.findAllByText(/\d+\/\d+ finished/)).length).toBeGreaterThan(0);
    expect(screen.queryByText('Checking starter status...')).not.toBeInTheDocument();
  });

  it('keeps Sleeper scores and warns when ESPN game status fails', async () => {
    server.use(
      http.get(`${ESPN_BASE}/apis/site/v2/sports/football/nfl/scoreboard`, () => {
        return new HttpResponse(null, { status: 500, statusText: 'Internal Server Error' });
      }),
    );

    render(<MatchupsPage />);

    expect(await screen.findByRole('status')).toHaveTextContent(
      /starter completion is unavailable.*ESPN API error/i,
    );
    expect(await screen.findAllByTestId('matchup-card')).not.toHaveLength(0);
    expect(screen.getAllByText('Starter status unavailable').length).toBeGreaterThan(0);
    expect(screen.queryByText(/\d+\/\d+ finished/)).not.toBeInTheDocument();
  });

  it.each([
    ['there are no rows', []],
    [
      'the pairings are not posted yet',
      mockSleeperMatchupsWeek13.map((row) => ({ ...row, matchup_id: null })),
    ],
  ])('shows the empty state, without loading players or ESPN, when %s', async (_label, rows) => {
    const unused: string[] = [];
    const record = ({ request }: { request: Request }) => {
      unused.push(request.url);
      return HttpResponse.json({});
    };
    server.use(
      http.get(`${SLEEPER_BASE}/league/:leagueId/matchups/:week`, () => HttpResponse.json(rows)),
      http.get(`${SLEEPER_BASE}/players/nfl`, record),
      http.get(`${ESPN_BASE}/apis/site/v2/sports/football/nfl/scoreboard`, record),
    );

    render(<MatchupsPage />);

    expect(
      await screen.findByText('Sleeper has no matchups listed for this week.'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('matchup-card')).not.toBeInTheDocument();
    expect(unused).toEqual([]);
  });

  describe('Week 15, which the league pairs by seed', () => {
    const openWeek15 = (rosters: SleeperRoster[], rosterIds: number[]) => {
      server.use(
        http.get(`${SLEEPER_BASE}/state/nfl`, () =>
          HttpResponse.json({ ...mockNFLState, week: 15, display_week: 15 }),
        ),
        http.get(`${SLEEPER_BASE}/league/:leagueId/rosters`, () => HttpResponse.json(rosters)),
        http.get(`${SLEEPER_BASE}/league/:leagueId/matchups/:week`, () =>
          HttpResponse.json(
            rosterIds.map((rosterId) => ({
              roster_id: rosterId,
              matchup_id: Math.ceil(rosterId / 2),
              points: 0,
              starters: [],
              players: [],
            })),
          ),
        ),
      );
      render(<MatchupsPage />);
    };
    const everyone = mockSleeperRosters.map((roster) => roster.roster_id);

    it('waits until every team has its final regular-season result', async () => {
      const [first, ...rest] = mockSleeperRostersAfter(14);
      expect(first.roster_id).toBe(mockSleeperRosters[0].roster_id);
      openWeek15([mockSleeperRosters[0], ...rest], everyone);

      expect(
        await screen.findByText(
          "This week's games are set once every team's Week 14 result is in.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByTestId('matchup-card')).not.toBeInTheDocument();
    });

    it('does not say a Champ team is off when its opponent has no score row', async () => {
      openWeek15(mockSleeperRostersAfter(14), everyone);
      await waitFor(() => {
        expect(screen.getAllByText(/Matchup #/)).toHaveLength(2);
      });
      const [game] = screen.getAllByText(/Matchup #/);
      const [, missing] = /#\d+-(\d+)/.exec(game.textContent) ?? [];
      cleanup();

      openWeek15(
        mockSleeperRostersAfter(14),
        everyone.filter((rosterId) => rosterId !== Number(missing)),
      );
      expect(await screen.findByText('No matchup listed')).toBeInTheDocument();
      expect(screen.getAllByText(/Matchup #/)).toHaveLength(1);
      expect(screen.getAllByText('Middling Bowl starts Week 16')).toHaveLength(2);
    });
  });

  it('falls back when roster data is missing', async () => {
    server.use(http.get(`${SLEEPER_BASE}/league/:leagueId/rosters`, () => HttpResponse.json([])));

    render(<MatchupsPage />);

    expect(await screen.findAllByText(/Unknown/i)).not.toHaveLength(0);
  });

  it('steps between weeks with the arrow buttons', async () => {
    const requestedWeeks: string[] = [];
    server.use(
      http.get(`${SLEEPER_BASE}/league/:leagueId/matchups/:week`, ({ params }) => {
        requestedWeeks.push(String(params.week));
        return HttpResponse.json(mockSleeperMatchupsWeek13);
      }),
    );

    render(<MatchupsPage />);

    const weekSelect = await screen.findByRole('combobox', { name: 'Week' });
    await waitFor(() => {
      expect(weekSelect).toHaveValue('13');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    await waitFor(() => {
      expect(weekSelect).toHaveValue('14');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    await waitFor(() => {
      expect(weekSelect).toHaveValue('12');
    });
    await waitFor(() => {
      expect(requestedWeeks).toEqual(expect.arrayContaining(['13', '14', '12']));
    });
  });

  it('disables the arrows at the first and last weeks', async () => {
    render(<MatchupsPage />);

    const weekSelect = await screen.findByRole('combobox', { name: 'Week' });
    await waitFor(() => {
      expect(weekSelect).toHaveValue('13');
    });

    fireEvent.change(weekSelect, { target: { value: '1' } });
    expect(screen.getByRole('button', { name: 'Previous week' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next week' })).toBeEnabled();

    fireEvent.change(weekSelect, { target: { value: '18' } });
    expect(screen.getByRole('button', { name: 'Next week' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous week' })).toBeEnabled();
  });

  it('lays matchup cards out in a grid that goes to two columns on desktop', async () => {
    render(<MatchupsPage />);

    const [firstCard] = await screen.findAllByTestId('matchup-card');
    expect(firstCard.parentElement).toHaveClass('grid', 'grid-cols-1', 'lg:grid-cols-2');
  });

  it('shows a preseason empty state and skips players and ESPN before the schedule exists', async () => {
    let playersRequested = false;
    let espnRequested = false;
    const requestedWeeks: string[] = [];
    server.use(
      http.get(`${SLEEPER_BASE}/state/nfl`, () =>
        HttpResponse.json({
          ...mockNFLState,
          season: '2027',
          season_type: 'pre',
          week: 3,
          display_week: 3,
        }),
      ),
      http.get(`${SLEEPER_BASE}/league/:leagueId/matchups/:week`, ({ params }) => {
        requestedWeeks.push(String(params.week));
        return HttpResponse.json([]);
      }),
      http.get(`${SLEEPER_BASE}/players/nfl`, () => {
        playersRequested = true;
        return HttpResponse.json({});
      }),
      http.get(`${ESPN_BASE}/apis/site/v2/sports/football/nfl/scoreboard`, () => {
        espnRequested = true;
        return HttpResponse.json({ events: [] });
      }),
    );

    render(<MatchupsPage />);

    expect(await screen.findByText(/Fantasy matchups are not available yet/i)).toBeInTheDocument();
    expect(screen.getByText(/2027 • Preseason • Fantasy Week 1/)).toBeInTheDocument();
    // NFL preseason week 3 is not fantasy week 3.
    expect(requestedWeeks).toEqual(['1']);
    expect(playersRequested).toBe(false);
    expect(espnRequested).toBe(false);
  });
});
