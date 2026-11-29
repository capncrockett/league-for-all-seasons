import { act, render, screen } from '@testing-library/react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import * as sleeperApi from '../api/sleeper';
import type { SleeperNFLState } from '../api/sleeper';
import { LandingRedirect } from './LandingRedirect';

// BrowserRouter uses jsdom's real history, so window.location shows every redirect.
const renderApp = () =>
  render(
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingRedirect />} />
        <Route path="/standings" element={<h1>Standings</h1>} />
        <Route path="/playoffs/live" element={<h1>Live playoffs</h1>} />
        <Route path="/playoffs/if-today" element={<h1>If today</h1>} />
      </Routes>
    </BrowserRouter>,
  );

const regularSeason = { season: '2026', season_type: 'regular', week: 13 } as SleeperNFLState;

function deferredState() {
  let resolve!: (state: SleeperNFLState) => void;
  const promise = new Promise<SleeperNFLState>((done) => {
    resolve = done;
  });
  jest.spyOn(sleeperApi, 'getNFLState').mockReturnValue(promise);
  return resolve;
}

describe('LandingRedirect', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends / to the page that fits the season', async () => {
    const resolve = deferredState();
    renderApp();
    expect(screen.getByLabelText('Loading')).toBeInTheDocument();

    await act(async () => {
      resolve(regularSeason);
      await Promise.resolve();
    });

    expect(await screen.findByRole('heading', { name: 'Standings' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/standings');
  });

  it('lets a nav click made while the season loads win', async () => {
    const resolve = deferredState();
    renderApp();

    // A nav link click changes the URL at once; React Router renders the new route later,
    // in a transition, so the landing page is still mounted when the season arrives.
    window.history.pushState(null, '', '/playoffs/if-today');
    await act(async () => {
      resolve(regularSeason);
      await Promise.resolve();
    });

    expect(window.location.pathname).toBe('/playoffs/if-today');
  });

  it('falls back to Standings when Sleeper fails', async () => {
    jest.spyOn(sleeperApi, 'getNFLState').mockRejectedValue(new Error('Sleeper unavailable'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    renderApp();

    expect(await screen.findByRole('heading', { name: 'Standings' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/standings');
  });
});
