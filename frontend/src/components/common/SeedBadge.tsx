// src/components/common/SeedBadge.tsx

import type { FC } from 'react';

interface SeedBadgeProps {
  seed: number;
  /** Shows only the number below `md`, for narrow cards. Screen readers still hear "Seed". */
  compact?: boolean;
}

/** A team's playoff seed, which it keeps through every round. */
export const SeedBadge: FC<SeedBadgeProps> = ({ seed, compact = false }) => (
  <span
    className="relative shrink-0 px-1 py-0.5 rounded bg-base-300 text-[0.6rem] md:text-[0.65rem] font-semibold text-base-content/80 leading-none whitespace-nowrap"
    data-testid="seed-badge"
  >
    <span className={compact ? 'sr-only md:not-sr-only' : undefined}>Seed </span>
    {seed}
  </span>
);
