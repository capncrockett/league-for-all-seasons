import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StandingsPage } from './StandingsPage';
import { mockSleeperLeague, mockSleeperRosters, mockSleeperUsers } from '../test/fixtures/sleeper';
import * as sleeperApi from '../api/sleeper';
import * as matchupHistory from '../data/matchupHistory';
import type { StoredMatchup } from '../data/matchupHistoryTypes';
import { LEAGUE_ID } from '../config/league';
import { MIN_GAMES_FOR_INSIGHTS } from './standingsInsights';

describe('StandingsPage', () => {
  let leagueSpy: jest.SpyInstance;
  let usersSpy: jest.SpyInstance;
  let rostersSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    leagueSpy = jest.spyOn(sleeperApi, 'getLeague').mockResolvedValue(mockSleeperLeague);
    usersSpy = jest.spyOn(sleeperApi, 'getLeagueUsers').mockResolvedValue(mockSleeperUsers);
    rostersSpy = jest.spyOn(sleeperApi, 'getLeagueRosters').mockResolvedValue(mockSleeperRosters);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders standings table with seeds', async () => {
    render(<StandingsPage />);

    expect(await screen.findByRole('heading', { name: /standings/i })).toBeInTheDocument();
    const rows = await screen.findAllByRole('row');
    const row = rows.find((candidate) => within(candidate).queryByText(/Big Ol' TDs/i));
    expect(row).toBeInTheDocument();
    expect(row).toHaveTextContent(/\b1\b/);
  });

  it('renders insight chips with fixture data', async () => {
    render(<StandingsPage />);

    const notes = await screen.findByRole('list', { name: 'Standings notes' });
    const toughestChip = within(notes).getByText('Team Twelve').closest('[title]');
    expect(toughestChip).toHaveAttribute(
      'title',
      expect.stringMatching(/Team Twelve is eating 130\.8 PA per week \(league avg 118\.4\)/i),
    );

    const easiestChip = within(notes).getByText("Big Ol' TDs").closest('[title]');
    expect(easiestChip).toHaveAttribute(
      'title',
      expect.stringMatching(/Big Ol' TDs sees only 107\.7 PA per week/i),
    );
  });

  it('flags stat-correction risk when a small margin flip changes seeding', async () => {
    const closeMatchups: StoredMatchup[] = [
      {
        leagueId: LEAGUE_ID,
        season: 2025,
        week: 1,
        team: "Big Ol' TDs",
        opponent: 'Kitchen Chubbards',
        pointsFor: 110,
        pointsAgainst: 107,
        margin: 3,
        finished: true,
      },
      {
        leagueId: LEAGUE_ID,
        season: 2025,
        week: 1,
        team: 'Kitchen Chubbards',
        opponent: "Big Ol' TDs",
        pointsFor: 107,
        pointsAgainst: 110,
        margin: -3,
        finished: true,
      },
    ];

    const storedMatchupsSpy = jest
      .spyOn(matchupHistory, 'getStoredMatchups')
      .mockReturnValue(closeMatchups);

    const tightRosters = [
      {
        ...mockSleeperRosters[0],
        settings: {
          ...mockSleeperRosters[0].settings,
          wins: 8,
          losses: 5,
          ties: 0,
          fpts: 1400,
          fpts_decimal: 0,
          fpts_against: 1200,
          fpts_against_decimal: 0,
        },
        division_id: 1,
      },
      {
        ...mockSleeperRosters[5],
        settings: {
          ...mockSleeperRosters[5].settings,
          wins: 7,
          losses: 6,
          ties: 0,
          fpts: 1390,
          fpts_decimal: 0,
          fpts_against: 1210,
          fpts_against_decimal: 0,
        },
        division_id: 1,
      },
      {
        ...mockSleeperRosters[1],
        settings: {
          ...mockSleeperRosters[1].settings,
          wins: 6,
          losses: 7,
          ties: 0,
          fpts: 1300,
          fpts_decimal: 0,
          fpts_against: 1250,
          fpts_against_decimal: 0,
        },
        division_id: 1,
      },
      {
        ...mockSleeperRosters[2],
        settings: {
          ...mockSleeperRosters[2].settings,
          wins: 5,
          losses: 8,
          ties: 0,
          fpts: 1290,
          fpts_decimal: 0,
          fpts_against: 1260,
          fpts_against_decimal: 0,
        },
        division_id: 1,
      },
    ];
    rostersSpy.mockResolvedValueOnce(tightRosters);

    render(<StandingsPage />);

    const tables = await screen.findAllByRole('table');
    const standingsTable = tables.find((table) =>
      within(table).queryByRole('columnheader', { name: /^Seed$/i }),
    );
    expect(standingsTable).toBeDefined();
    if (!standingsTable) return;

    const rows = within(standingsTable).getAllByRole('row');
    const row = rows.find((candidate) => within(candidate).queryByText(/Big Ol' TDs/i));
    expect(row).toBeDefined();
    if (row instanceof HTMLElement) {
      expect(within(row).getAllByText(/sc/).length).toBeGreaterThan(0);
    }

    const other = rows.find((candidate) => within(candidate).queryByText(/Glaurung & Foes/i));
    if (other instanceof HTMLElement) {
      expect(within(other).queryByText(/sc/)).toBeNull();
    }

    // History is read only for the active league season reported by Sleeper.
    expect(storedMatchupsSpy).toHaveBeenCalledWith({ leagueId: LEAGUE_ID, season: 2025 });
  });

  it('shows empty state when no teams', async () => {
    rostersSpy.mockResolvedValueOnce([]);
    usersSpy.mockResolvedValueOnce([]);

    render(<StandingsPage />);

    expect(await screen.findByText(/No teams found/i)).toBeInTheDocument();
  });

  it('surfaces API errors', async () => {
    leagueSpy.mockRejectedValueOnce(new Error('boom'));

    render(<StandingsPage />);

    expect(await screen.findByText(/Failed to load standings/i)).toBeInTheDocument();
  });

  it('shows preseason divisions before any games are played', async () => {
    const zeroed = mockSleeperRosters.map((roster, index) => ({
      ...roster,
      division_id: undefined,
      settings: {
        ...roster.settings,
        division: (index % 3) + 1,
        wins: 0,
        losses: 0,
        ties: 0,
        fpts: 0,
        fpts_decimal: 0,
        fpts_against: 0,
        fpts_against_decimal: 0,
      },
    }));
    leagueSpy.mockResolvedValueOnce({
      ...mockSleeperLeague,
      status: 'pre_draft',
      season: '2027',
      season_type: 'pre',
      metadata: {
        division_1: 'D1',
        division_2: 'D2',
        division_3: 'D3',
      },
    });
    rostersSpy.mockResolvedValueOnce(zeroed);

    render(<StandingsPage />);

    const preseason = await screen.findByTestId('division-preseason');
    expect(preseason).toHaveTextContent(/2027 Preseason Divisions/i);
    expect(preseason).toHaveTextContent(/Division assignments are live/i);
    expect(screen.queryByText(/Toughest Schedule/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Waiting until week/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/did not return division assignments/i)).not.toBeInTheDocument();
    for (const name of ['D1', 'D2', 'D3']) {
      const heading = within(preseason).getByRole('heading', { name });
      const card = heading.closest('.card');
      expect(card).not.toBeNull();
      if (card instanceof HTMLElement) {
        expect(within(card).getAllByRole('listitem')).toHaveLength(4);
      }
    }
    expect(screen.queryByRole('columnheader', { name: /^Seed$/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Standings Glossary/i)).not.toBeInTheDocument();
  });

  it('warns in preseason only when no roster has a division', async () => {
    const zeroedWithoutDivisions = mockSleeperRosters.map((roster) => ({
      ...roster,
      division_id: undefined,
      division: undefined,
      settings: { ...roster.settings, division_id: undefined, wins: 0, losses: 0, ties: 0 },
    }));
    rostersSpy.mockResolvedValueOnce(zeroedWithoutDivisions);

    render(<StandingsPage />);

    const preseason = await screen.findByTestId('division-preseason');
    expect(within(preseason).getByText(/did not return division assignments/i)).toBeInTheDocument();
    expect(within(preseason).getByRole('heading', { name: 'Unassigned' })).toBeInTheDocument();
  });

  it('shows one waiting message instead of a division warning during early weeks', async () => {
    const earlyWeek = mockSleeperRosters.map((roster) => ({
      ...roster,
      settings: {
        ...roster.settings,
        wins: MIN_GAMES_FOR_INSIGHTS - 1,
        losses: 0,
        ties: 0,
      },
    }));
    rostersSpy.mockResolvedValueOnce(earlyWeek);

    render(<StandingsPage />);

    expect(
      await screen.findAllByText(
        new RegExp(`Waiting until week ${MIN_GAMES_FOR_INSIGHTS.toString()} to generate insights`),
      ),
    ).toHaveLength(1);
    expect(screen.queryByText(/did not return division assignments/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Toughest schedule/i)).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /^Seed$/i })).toBeInTheDocument();
  });

  it('treats an unconfigured playoff_week_start of 0 as a 14-week season', async () => {
    leagueSpy.mockResolvedValueOnce({
      ...mockSleeperLeague,
      settings: { playoff_week_start: 0 },
    });
    const earlyWeek = mockSleeperRosters.map((roster) => ({
      ...roster,
      settings: { ...roster.settings, wins: 2, losses: 0, ties: 0 },
    }));
    rostersSpy.mockResolvedValueOnce(earlyWeek);

    render(<StandingsPage />);

    const tables = await screen.findAllByRole('table');
    const standingsTable = tables.find((table) =>
      within(table).queryByRole('columnheader', { name: /^Seed$/i }),
    );
    expect(standingsTable).toBeDefined();
    if (!standingsTable) return;
    const dataRows = within(standingsTable)
      .getAllByRole('row')
      .filter((row) => within(row).queryAllByRole('cell').length > 0);
    expect(dataRows).toHaveLength(mockSleeperRosters.length);
    // Every team is 2-0 with 12 games left, so every best/worst range spans 1-12.
    // Reading 0 literally would leave no games and pin each team to its seed.
    dataRows.forEach((row) => {
      expect(row).toHaveTextContent('1-12');
    });
  });

  describe('best/worst ranges from the remaining schedule', () => {
    // One week left. "5 Fingers 2 Ur Face" (Alpha, 8-5) trails three teams;
    // the two 7-6 Beta teams play each other, so only one of them can catch it.
    const winsByRoster: Record<number, number> = {
      1: 11,
      2: 9,
      3: 10,
      4: 7,
      5: 8,
      6: 7,
      7: 4,
      8: 5,
      9: 3,
      10: 3,
      11: 2,
      12: 1,
    };
    const finalWeekPairs = [
      [4, 6],
      [1, 2],
      [5, 7],
      [3, 8],
      [9, 10],
      [11, 12],
    ];
    const finalWeekMatchups = finalWeekPairs.flatMap(([a, b], index) =>
      [a, b].map((rosterId) => ({
        roster_id: rosterId,
        matchup_id: index + 1,
        points: 0,
        starters: [],
        players: [],
      })),
    );

    // Finds a team's cell by column name, since the Outlook column appears only
    // while regular-season games remain.
    const findCell = async (teamName: string, column: string) => {
      const header = await screen.findByRole('columnheader', { name: column });
      const columnIndex = within(header.closest('tr') as HTMLElement)
        .getAllByRole('columnheader')
        .indexOf(header);
      const rows = await screen.findAllByRole('row');
      const row = rows.find((candidate) => within(candidate).queryByText(teamName));
      if (!(row instanceof HTMLElement)) throw new Error(`No row for ${teamName}`);
      return { row, cell: within(row).getAllByRole('cell')[columnIndex] };
    };
    const findBestWorstCell = (teamName: string) => findCell(teamName, 'B/W');

    beforeEach(() => {
      rostersSpy.mockResolvedValue(
        mockSleeperRosters.map((roster) => ({
          ...roster,
          settings: {
            ...roster.settings,
            wins: winsByRoster[roster.roster_id],
            losses: 13 - winsByRoster[roster.roster_id],
            ties: 0,
          },
        })),
      );
    });

    it('rules out results the schedule makes impossible', async () => {
      const matchupsSpy = jest
        .spyOn(sleeperApi, 'getLeagueMatchupsForWeek')
        .mockResolvedValue(finalWeekMatchups);

      render(<StandingsPage />);

      const { row, cell } = await findBestWorstCell('5 Fingers 2 Ur Face');
      expect(matchupsSpy).toHaveBeenCalledWith(LEAGUE_ID, 14);
      // Even with a loss, at most one of the two 7-6 teams catches it: no worse than 5th.
      await waitFor(() => {
        expect(cell).toHaveTextContent('3-5');
      });
      expect(within(row).getByTitle('Clinched Playoffs')).toBeInTheDocument();
    });

    it('renders conservative bounds before the schedule responds, then refines them', async () => {
      let resolveSchedule!: (value: typeof finalWeekMatchups) => void;
      const schedule = new Promise<typeof finalWeekMatchups>((resolve) => {
        resolveSchedule = resolve;
      });
      const matchupsSpy = jest
        .spyOn(sleeperApi, 'getLeagueMatchupsForWeek')
        .mockReturnValue(schedule);
      const view = render(<StandingsPage />);

      try {
        const { row, cell } = await findBestWorstCell('5 Fingers 2 Ur Face');
        expect(matchupsSpy).toHaveBeenCalledWith(LEAGUE_ID, 14);
        // Without pairings both 7-6 teams could pass it, but 6th still makes the playoffs.
        expect(cell).toHaveTextContent('3-6');
        expect(within(row).getByTitle('Clinched Playoffs')).toBeInTheDocument();

        await act(async () => {
          resolveSchedule(finalWeekMatchups);
          await schedule;
        });

        expect(cell).toHaveTextContent('3-5');
        expect(within(row).getByTitle('Clinched Playoffs')).toBeInTheDocument();
      } finally {
        view.unmount();
        await act(async () => {
          resolveSchedule(finalWeekMatchups);
          await schedule;
        });
      }
    });

    // Weeks 1-13 are complete; each roster scores a steady weekly total.
    const completedWeekMatchups = finalWeekPairs.flatMap(([a, b], index) =>
      [a, b].map((rosterId) => ({
        roster_id: rosterId,
        matchup_id: index + 1,
        points: 95 + rosterId * 2,
        starters: [],
        players: [],
      })),
    );
    const outlookCell = async (teamName: string) => (await findCell(teamName, 'Outlook')).cell;
    // The bar's accessible name lists every outcome, e.g. "Team outlook: Bye 0%, ...".
    const outlookOf = async (teamName: string) =>
      within(await outlookCell(teamName))
        .getByRole('button', { name: /outlook:/ })
        .getAttribute('aria-label') ?? '';

    it('shows simulated playoff and bye odds once scores and the schedule load', async () => {
      const matchupsSpy = jest
        .spyOn(sleeperApi, 'getLeagueMatchupsForWeek')
        .mockImplementation((_, week) =>
          Promise.resolve(week === 14 ? finalWeekMatchups : completedWeekMatchups),
        );

      render(<StandingsPage />);

      expect(await screen.findByRole('columnheader', { name: /^Outlook$/i })).toBeInTheDocument();
      expect(await screen.findByText(/simulated finishes to the regular season/i)).toBeVisible();
      expect(screen.queryByText(/Simulating playoff and bye odds/i)).not.toBeInTheDocument();
      expect(matchupsSpy).toHaveBeenCalledWith(LEAGUE_ID, 1);
      expect(matchupsSpy).toHaveBeenCalledWith(LEAGUE_ID, 13);

      // Clinched a playoff spot (B-W 3-5) but can no longer reach a bye seed.
      expect(await outlookOf('5 Fingers 2 Ur Face')).toBe(
        '5 Fingers 2 Ur Face outlook: Bye 0%, Champ R1 100%, Middling 0%, Toilet 0%. Playoffs 100%.',
      );

      // Clinched its division, one of the two bye seeds in this fixture.
      expect(await outlookOf("Big Ol' TDs")).toContain('Bye 100%');

      expect(await outlookOf('Team Twelve')).toMatch(/Playoffs (<1%|\d+%)\.$/);
    });

    it('draws each outlook as one bar and shows its numbers on tap', async () => {
      jest
        .spyOn(sleeperApi, 'getLeagueMatchupsForWeek')
        .mockImplementation((_, week) =>
          Promise.resolve(week === 14 ? finalWeekMatchups : completedWeekMatchups),
        );

      render(<StandingsPage />);

      expect(await screen.findByText(/simulated finishes to the regular season/i)).toBeVisible();
      expect(screen.getByText(/regular-season seeding odds, not draft positions/i)).toBeVisible();
      const key = screen.getByRole('list', { name: 'Outlook key' });
      expect(
        within(key)
          .getAllByRole('listitem')
          .map((item) => item.textContent),
      ).toEqual([
        'Outlook',
        'Bye seeds 1-2',
        'Champ R1 seeds 3-6',
        'Middling seeds 7-8',
        'Toilet seeds 9-12',
      ]);

      // 1-12 with a week left: it can finish no better than 11th, so its
      // B-W range settles the Toilet Bowl and the odds show 100% and 0%.
      const lastPlace = within(await outlookCell('Team Twelve')).getByRole('button');
      expect(lastPlace).toHaveAccessibleName(/Middling 0%, Toilet 100%\. Playoffs 0%\./);
      // Only the Toilet share is drawn; the rest round to 0%.
      expect(
        [...lastPlace.querySelectorAll('[data-segment]')].map((segment) =>
          segment.getAttribute('data-segment'),
        ),
      ).toEqual(['toilet']);
      expect(lastPlace).toHaveTextContent('100%');

      expect(lastPlace).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(lastPlace);
      expect(lastPlace).toHaveAttribute('aria-expanded', 'true');
      const numbers = within(await outlookCell('Team Twelve'));
      expect(numbers.getByText('Toilet 100%')).toBeVisible();
      expect(numbers.getByText('Playoffs 0%')).toBeVisible();
    });

    it('says odds are loading until scores and the schedule arrive', async () => {
      let resolveAll!: () => void;
      const gate = new Promise<void>((resolve) => {
        resolveAll = resolve;
      });
      jest.spyOn(sleeperApi, 'getLeagueMatchupsForWeek').mockImplementation(async (_, week) => {
        await gate;
        return week === 14 ? finalWeekMatchups : completedWeekMatchups;
      });
      const view = render(<StandingsPage />);

      try {
        expect(await screen.findByText(/Simulating playoff and bye odds/i)).toBeInTheDocument();
        expect(await outlookCell('5 Fingers 2 Ur Face')).toHaveTextContent(/^-$/);

        await act(async () => {
          resolveAll();
          await gate;
        });

        expect(await screen.findByText(/simulated finishes to the regular season/i)).toBeVisible();
        expect(screen.queryByText(/Simulating playoff and bye odds/i)).not.toBeInTheDocument();
      } finally {
        view.unmount();
        resolveAll();
      }
    });

    it('withholds odds but keeps refined ranges when completed scores fail', async () => {
      jest
        .spyOn(sleeperApi, 'getLeagueMatchupsForWeek')
        .mockImplementation((_, week) =>
          week === 14
            ? Promise.resolve(finalWeekMatchups)
            : Promise.reject(new Error('Sleeper unavailable')),
        );

      render(<StandingsPage />);

      expect(await screen.findByText(/odds are unavailable/i)).toBeInTheDocument();
      const { cell } = await findBestWorstCell('5 Fingers 2 Ur Face');
      expect(cell).toHaveTextContent('3-5');
      expect(await outlookCell('5 Fingers 2 Ur Face')).toHaveTextContent(/^-$/);
      expect(screen.queryByText(/simulated finishes/i)).not.toBeInTheDocument();
    });

    it('falls back to the schedule-free bound when the schedule is unavailable', async () => {
      jest
        .spyOn(sleeperApi, 'getLeagueMatchupsForWeek')
        .mockRejectedValue(new Error('Sleeper unavailable'));

      render(<StandingsPage />);

      const { row, cell } = await findBestWorstCell('5 Fingers 2 Ur Face');
      // Without pairings, both 7-6 teams could pass it, but 6th still makes the playoffs.
      expect(cell).toHaveTextContent('3-6');
      expect(within(row).getByTitle('Clinched Playoffs')).toBeInTheDocument();
    });
  });

  it("shows each team's division in the standings table", async () => {
    render(<StandingsPage />);

    const tables = await screen.findAllByRole('table');
    const standingsTable = tables.find((table) =>
      within(table).queryByRole('columnheader', { name: /^Seed$/i }),
    );
    expect(standingsTable).toBeDefined();
    if (!standingsTable) return;
    expect(
      within(standingsTable).getByRole('columnheader', { name: /^Division$/i }),
    ).toBeInTheDocument();
    const row = within(standingsTable)
      .getAllByRole('row')
      .find((candidate) => within(candidate).queryByText(/Big Ol' TDs/i));
    expect(row).toHaveTextContent(/Alpha/);
  });
});
