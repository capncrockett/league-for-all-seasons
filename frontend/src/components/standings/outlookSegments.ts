import {
  BYE_BAND,
  CHAMP_ROUND_ONE_BAND,
  MIDDLING_BAND,
  TOILET_BAND,
  type SeedBand,
} from '../../utils/leagueOdds';

export type OutlookSegment = {
  key: string;
  label: string;
  seeds: string;
  band: SeedBand;
  color: string;
};

/**
 * The four places a regular season can end, best to worst. Together they cover
 * every seed, so each team's shares add up to 100%. The colors are a
 * colorblind-checked categorical set; dark labels read on all four.
 */
export const OUTLOOK_SEGMENTS: readonly OutlookSegment[] = [
  { key: 'bye', label: 'Bye', seeds: '1-2', band: BYE_BAND, color: '#338ced' },
  { key: 'champ', label: 'Champ R1', seeds: '3-6', band: CHAMP_ROUND_ONE_BAND, color: '#e76624' },
  { key: 'middling', label: 'Middling', seeds: '7-8', band: MIDDLING_BAND, color: '#00a888' },
  { key: 'toilet', label: 'Toilet', seeds: '9-12', band: TOILET_BAND, color: '#d28e05' },
];
