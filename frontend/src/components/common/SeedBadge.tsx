// src/components/common/SeedBadge.tsx

import type { FC } from 'react';

interface SeedBadgeProps {
  seed: number;
  /**
   * For narrow cards. Below `md` it shows only the number, over the lower left
   * corner of the nearest positioned parent's 2rem avatar, so it takes no width.
   * Screen readers still hear "Seed".
   */
  compact?: boolean;
}

/** A team's playoff seed, which it keeps through every round. */
export const SeedBadge: FC<SeedBadgeProps> = ({ seed, compact = false }) => (
  <span
    className={`${compact ? 'absolute left-0 top-5 ring-1 ring-base-100 md:relative md:left-auto md:top-auto md:ring-0' : 'relative'} shrink-0 px-1 py-0.5 rounded bg-base-300 text-[0.6rem] md:text-[0.65rem] font-semibold text-base-content/80 leading-none whitespace-nowrap`}
    data-testid="seed-badge"
  >
    <span className={compact ? 'sr-only md:not-sr-only' : undefined}>Seed </span>
    {seed}
  </span>
);
