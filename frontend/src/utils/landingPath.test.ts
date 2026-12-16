import { landingPathFor } from './landingPath';

describe('landingPathFor', () => {
  it('lands on Standings before and during the regular season', () => {
    expect(landingPathFor({ season_type: 'pre', week: 1 })).toBe('/standings');
    expect(landingPathFor({ season_type: 'regular', week: 14 })).toBe('/standings');
  });

  it('lands on Playoffs from the first playoff week through the NFL postseason', () => {
    expect(landingPathFor({ season_type: 'regular', week: 15 })).toBe('/playoffs');
    expect(landingPathFor({ season_type: 'regular', week: 17 })).toBe('/playoffs');
    expect(landingPathFor({ season_type: 'post', week: 1 })).toBe('/playoffs');
  });

  it('falls back to Standings without an NFL state', () => {
    expect(landingPathFor(null)).toBe('/standings');
  });
});
