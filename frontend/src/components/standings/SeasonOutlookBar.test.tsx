import { fireEvent, render, screen } from '@testing-library/react';
import type { TeamOutlook } from '../../utils/seasonSimulation';
import { SeasonOutlookBar } from './SeasonOutlookBar';

// seedOdds[i] is the share of simulations finishing at seed i + 1.
const outlookWith = (seedOdds: number[]): TeamOutlook => ({
  teamId: 1,
  playoffOdds: seedOdds.slice(0, 6).reduce((sum, odds) => sum + odds, 0),
  byeOdds: seedOdds.slice(0, 2).reduce((sum, odds) => sum + odds, 0),
  seedOdds,
  mostLikelySeed: 1,
  projectedWins: 8,
});

// Each segment's flex-grow is its share, rounded here to dodge float noise.
const segmentsOf = (bar: HTMLElement) =>
  [...bar.querySelectorAll<HTMLElement>('[data-segment]')].map((segment) => ({
    key: segment.dataset.segment,
    share: Math.round(parseFloat(segment.style.flexGrow) * 100) / 100,
    text: segment.textContent,
  }));

describe('SeasonOutlookBar', () => {
  it('splits the bar best to worst, sized by share, labeling only wide segments', () => {
    // Bye 30%, Champ R1 50%, Middling 15%, Toilet 5%.
    const outlook = outlookWith([0.2, 0.1, 0.2, 0.1, 0.1, 0.1, 0.1, 0.05, 0.05, 0, 0, 0]);
    render(<SeasonOutlookBar teamName="Alpha" outlook={outlook} bounds={{ best: 1, worst: 9 }} />);

    const bar = screen.getByRole('button', {
      name: 'Alpha outlook: Bye 30%, Champ R1 50%, Middling 15%, Toilet 5%. Playoffs 80%.',
    });
    expect(segmentsOf(bar)).toEqual([
      { key: 'bye', share: 0.3, text: '30%' },
      { key: 'champ', share: 0.5, text: '50%' },
      { key: 'middling', share: 0.15, text: '' },
      { key: 'toilet', share: 0.05, text: '' },
    ]);
  });

  it('shows settled outcomes as exactly 100% and 0%', () => {
    // Locked into seeds 3-6: Champ R1 is clinched, everything else is out.
    const outlook = outlookWith([0, 0, 0.4, 0.3, 0.2, 0.1, 0, 0, 0, 0, 0, 0]);
    render(<SeasonOutlookBar teamName="Beta" outlook={outlook} bounds={{ best: 3, worst: 6 }} />);

    expect(
      screen.getByRole('button', {
        name: 'Beta outlook: Bye 0%, Champ R1 100%, Middling 0%, Toilet 0%. Playoffs 100%.',
      }),
    ).toBeInTheDocument();
  });

  it('toggles the exact numbers on tap', () => {
    const outlook = outlookWith([0, 0, 0, 0, 0, 0, 0.6, 0.4, 0, 0, 0, 0]);
    render(<SeasonOutlookBar teamName="Gamma" outlook={outlook} bounds={{ best: 6, worst: 10 }} />);

    const bar = screen.getByRole('button', { name: /^Gamma outlook:/ });
    expect(screen.queryByText('Middling >99%')).not.toBeInTheDocument();

    fireEvent.click(bar);
    expect(bar).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Middling >99%')).toBeVisible();
    expect(screen.getByText('Playoffs <1%')).toBeVisible();

    fireEvent.click(bar);
    expect(screen.queryByText('Middling >99%')).not.toBeInTheDocument();
  });
});
