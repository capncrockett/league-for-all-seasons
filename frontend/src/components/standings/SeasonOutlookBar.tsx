import { useState } from 'react';
import { PLAYOFF_BAND, seedBandOdds, seedBandSettled } from '../../utils/leagueOdds';
import { formatOdds, type TeamOutlook } from '../../utils/seasonSimulation';
import type { SeedBounds } from '../../utils/seedRanges';
import { OUTLOOK_SEGMENTS } from './outlookSegments';

const SEGMENT_TEXT_COLOR = '#14171c';
/** Segments narrower than this share are drawn without a number inside. */
const LABEL_MIN_SHARE = 0.2;
/** Shares that round to 0% get no sliver in the bar. */
const DRAW_MIN_SHARE = 0.005;

export function OutlookSwatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
      style={{ backgroundColor: color }}
    />
  );
}

type SeasonOutlookBarProps = {
  teamName: string;
  outlook: TeamOutlook;
  /** Best and worst reachable seeds, so settled outcomes show exactly 100% or 0%. */
  bounds: SeedBounds;
};

/**
 * One bar per team, split by where its simulated finishes land. Tapping the
 * bar shows the exact numbers beneath it.
 */
export function SeasonOutlookBar({ teamName, outlook, bounds }: SeasonOutlookBarProps) {
  const [showNumbers, setShowNumbers] = useState(false);
  const segments = OUTLOOK_SEGMENTS.map((segment) => {
    const share = seedBandOdds(outlook, segment.band);
    return { ...segment, share, text: formatOdds(share, seedBandSettled(bounds, segment.band)) };
  });
  const playoffs = formatOdds(
    seedBandOdds(outlook, PLAYOFF_BAND),
    seedBandSettled(bounds, PLAYOFF_BAND),
  );
  const summary = segments.map((segment) => `${segment.label} ${segment.text}`).join(', ');

  return (
    <div className="flex min-w-[7rem] flex-col gap-1 sm:min-w-[9rem]">
      <button
        type="button"
        className="flex h-4 w-full cursor-pointer gap-0.5 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-base-content"
        aria-label={`${teamName} outlook: ${summary}. Playoffs ${playoffs}.`}
        aria-expanded={showNumbers}
        onClick={() => {
          setShowNumbers((shown) => !shown);
        }}
      >
        {segments
          .filter((segment) => segment.share >= DRAW_MIN_SHARE)
          .map((segment) => (
            <span
              key={segment.key}
              data-segment={segment.key}
              className="flex h-full min-w-0 items-center justify-center overflow-hidden text-[0.625rem] font-semibold leading-none tabular-nums first:rounded-l last:rounded-r"
              style={{
                flex: `${segment.share.toString()} 1 0`,
                backgroundColor: segment.color,
                color: SEGMENT_TEXT_COLOR,
              }}
              title={`${segment.label} (seeds ${segment.seeds}): ${segment.text}`}
            >
              {segment.share >= LABEL_MIN_SHARE ? segment.text : null}
            </span>
          ))}
      </button>
      {showNumbers && (
        <p className="flex flex-wrap gap-x-2 gap-y-0.5 text-[0.7rem] leading-snug text-base-content/80">
          {segments.map((segment) => (
            <span key={segment.key} className="inline-flex items-center gap-1 whitespace-nowrap">
              <OutlookSwatch color={segment.color} />
              {segment.label} {segment.text}
            </span>
          ))}
          <span className="whitespace-nowrap font-semibold">Playoffs {playoffs}</span>
        </p>
      )}
    </div>
  );
}
