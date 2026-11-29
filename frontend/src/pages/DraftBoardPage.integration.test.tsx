import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import type { SleeperDraft, SleeperDraftPick } from '../api/sleeper';
import { mockSleeperLeague } from '../test/fixtures/sleeper';
import { server } from '../test/server';
import { renderWithRouter } from '../test/testUtils';
import { DraftBoardPage } from './DraftBoardPage';
import DraftBoardRoute from './DraftBoardRoute';

const SLEEPER_BASE = 'https://api.sleeper.app/v1';
const draft: SleeperDraft = {
  draft_id: 'refresh-draft',
  league_id: 'refresh-league',
  season: '2026',
  status: 'complete',
  type: 'linear',
  settings: { rounds: 1, teams: 12 },
  slot_to_roster_id: Object.fromEntries(
    Array.from({ length: 12 }, (_, index) => [String(index + 1), index + 1]),
  ),
};
const originalPick: SleeperDraftPick = {
  draft_id: draft.draft_id,
  draft_slot: 1,
  pick_no: 1,
  round: 1,
  picked_by: 'user1',
  player_id: 'rookie-one',
  roster_id: 1,
  metadata: { first_name: 'Alpha', last_name: 'Rookie', position: 'RB', team: 'SEA' },
};

function serveDraft(status: SleeperDraft['status'] = 'complete') {
  const state = {
    status,
    picks: [originalPick],
    fail: false,
    picksGate: Promise.resolve(),
  };
  server.use(
    http.get(SLEEPER_BASE + '/league/:leagueId', () =>
      HttpResponse.json({ ...mockSleeperLeague, draft_id: draft.draft_id }),
    ),
    http.get(SLEEPER_BASE + '/league/:leagueId/traded_picks', () => HttpResponse.json([])),
    http.get(SLEEPER_BASE + '/draft/:draftId', () =>
      HttpResponse.json({ ...draft, status: state.status }),
    ),
    http.get(SLEEPER_BASE + '/draft/:draftId/picks', async () => {
      await state.picksGate;
      return state.fail
        ? new HttpResponse(null, { status: 500, statusText: 'Draft unavailable' })
        : HttpResponse.json(state.picks);
    }),
  );
  return state;
}

const requests: string[] = [];
const recordRequest = ({ request }: { request: Request }) => {
  if (request.url.startsWith(SLEEPER_BASE)) {
    requests.push(new URL(request.url).pathname);
  }
};

const advance = async (milliseconds: number) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(milliseconds);
  });
};

async function ready() {
  expect(await screen.findByTitle('Alpha Rookie')).toBeInTheDocument();
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled();
  });
}

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  jest.setSystemTime(new Date('2026-11-29T18:00:00Z'));
  requests.length = 0;
  server.events.on('request:start', recordRequest);
});

afterEach(() => {
  cleanup();
  server.events.removeListener('request:start', recordRequest);
  jest.useRealTimers();
});

describe('DraftBoardPage refresh lifecycle', () => {
  it('loads a completed draft once, without periodic requests or timestamp changes', async () => {
    serveDraft();
    renderWithRouter(<DraftBoardPage />);
    await ready();
    const updated = screen.getByText(/^Updated /).textContent;
    expect(requests).toHaveLength(6);
    expect(screen.getByText('Refreshes on page load or manually')).toBeInTheDocument();
    expect(screen.queryByText(/Auto-refreshes/)).not.toBeInTheDocument();

    await advance(120_000);

    expect(requests).toHaveLength(6);
    expect(screen.getByText(/^Updated /)).toHaveTextContent(updated);
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled();
  });

  it.each(['pre_draft', 'drafting', 'paused'] as const)(
    'continues refreshing a %s draft every 30 seconds',
    async (status) => {
      serveDraft(status);
      renderWithRouter(<DraftBoardPage />);
      await ready();
      expect(screen.getByText('Auto-refreshes every 30 seconds')).toBeInTheDocument();

      await advance(29_000);
      expect(requests).toHaveLength(6);
      await advance(1_000);
      await waitFor(() => {
        expect(requests).toHaveLength(12);
      });
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled();
      });
      await advance(30_000);
      await waitFor(() => {
        expect(requests).toHaveLength(18);
      });
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled();
      });
    },
  );

  it('stops subsequent polling when a refresh reports completion', async () => {
    const state = serveDraft('drafting');
    renderWithRouter(<DraftBoardPage />);
    await ready();
    state.status = 'complete';

    await advance(30_000);
    expect(await screen.findByText('Complete')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled();
    });
    expect(requests).toHaveLength(12);
    expect(screen.queryByText(/Auto-refreshes/)).not.toBeInTheDocument();
    await advance(120_000);
    expect(requests).toHaveLength(12);
  });

  it('manually retrieves a changed completed draft without restarting polling', async () => {
    const state = serveDraft();
    renderWithRouter(<DraftBoardPage />);
    await ready();
    const updated = screen.getByText(/^Updated /).textContent;
    await advance(60_000);
    state.picks = [
      { ...originalPick, metadata: { ...originalPick.metadata, last_name: 'Corrected' } },
    ];

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByTitle('Alpha Corrected')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled();
    });
    expect(screen.queryByTitle('Alpha Rookie')).not.toBeInTheDocument();
    expect(screen.getByText(/^Updated /).textContent).not.toBe(updated);
    expect(requests).toHaveLength(12);

    await advance(120_000);
    expect(requests).toHaveLength(12);
  });

  it('preserves the completed board and timestamp after an error, with manual recovery', async () => {
    const state = serveDraft();
    renderWithRouter(<DraftBoardPage />);
    await ready();
    const updated = screen.getByText(/^Updated /).textContent;
    state.fail = true;
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(
      await screen.findByText(/Refresh failed:.*Showing the latest board/),
    ).toBeInTheDocument();
    expect(screen.getByTitle('Alpha Rookie')).toBeInTheDocument();
    expect(screen.getByText(/^Updated /)).toHaveTextContent(updated);
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled();
    await advance(120_000);
    expect(requests).toHaveLength(12);

    state.fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => {
      expect(screen.queryByText(/Refresh failed:/)).not.toBeInTheDocument();
    });
    expect(requests).toHaveLength(18);
    await advance(60_000);
    expect(requests).toHaveLength(18);
  });

  it('keeps automatic retry after an initial load fails', async () => {
    const state = serveDraft();
    state.fail = true;
    renderWithRouter(<DraftBoardPage />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(requests).toHaveLength(6);
    state.fail = false;

    await advance(30_000);
    await ready();
    expect(requests).toHaveLength(12);
    await advance(60_000);
    expect(requests).toHaveLength(12);
  });

  it('keeps the Try again button working after an initial load fails', async () => {
    const state = serveDraft();
    state.fail = true;
    renderWithRouter(<DraftBoardPage />);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    state.fail = false;

    fireEvent.click(retry);
    await ready();
    expect(requests).toHaveLength(12);
    await advance(60_000);
    expect(requests).toHaveLength(12);
  });

  it('avoids overlapping slow refreshes and stops when the pending response completes', async () => {
    const state = serveDraft('drafting');
    renderWithRouter(<DraftBoardPage />);
    await ready();
    let release!: () => void;
    state.picksGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    state.status = 'complete';
    const refresh = screen.getByRole('button', { name: 'Refresh' });

    try {
      await advance(30_000);
      await waitFor(() => {
        expect(requests).toHaveLength(12);
      });
      expect(refresh).toBeDisabled();
      await advance(90_000);
      expect(requests).toHaveLength(12);
    } finally {
      await act(async () => {
        release();
        await state.picksGate;
      });
    }
    expect(await screen.findByText('Complete')).toBeInTheDocument();
    await advance(90_000);
    expect(requests).toHaveLength(12);
  });

  it('cleans up polling on unmount and fetches fresh data on re-entry', async () => {
    const state = serveDraft('drafting');
    const first = renderWithRouter(<DraftBoardPage />);
    await ready();
    first.unmount();
    await advance(90_000);
    expect(requests).toHaveLength(6);

    state.status = 'complete';
    state.picks = [
      { ...originalPick, metadata: { ...originalPick.metadata, last_name: 'Reopened' } },
    ];
    renderWithRouter(<DraftBoardPage />);
    expect(await screen.findByTitle('Alpha Reopened')).toBeInTheDocument();
    expect(requests).toHaveLength(12);
    await advance(90_000);
    expect(requests).toHaveLength(12);
  });

  it('makes no provider requests in an archive and fetches fresh data on return', async () => {
    const state = serveDraft('drafting');
    renderWithRouter(
      <Routes>
        <Route path="/draftboard" element={<DraftBoardRoute />} />
        <Route path="/draftboard/:season" element={<DraftBoardRoute />} />
      </Routes>,
      { route: '/draftboard' },
    );
    await ready();

    fireEvent.change(screen.getByRole('combobox', { name: 'Draft season' }), {
      target: { value: '2025' },
    });
    expect(await screen.findByText('Archived')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Refresh' })).not.toBeInTheDocument();
    await advance(90_000);
    expect(requests).toHaveLength(6);

    state.status = 'complete';
    fireEvent.change(screen.getByRole('combobox', { name: 'Draft season' }), {
      target: { value: 'current' },
    });
    await ready();
    expect(screen.getByText('Complete')).toBeInTheDocument();
    expect(requests).toHaveLength(12);
    await advance(90_000);
    expect(requests).toHaveLength(12);
  });
});
