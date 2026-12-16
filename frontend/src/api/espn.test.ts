import { buildTeamGameStatusMap } from './espn';

const game = (teams: string[], completed: boolean) => ({
  competitions: [
    {
      competitors: teams.map((abbreviation) => ({
        team: { abbreviation, displayName: abbreviation },
      })),
      status: { type: { name: '', state: '', completed } },
    },
  ],
});

describe('buildTeamGameStatusMap', () => {
  it("lists each team's game status under Sleeper's abbreviation", () => {
    const status = buildTeamGameStatusMap({
      events: [game(['KC', 'WSH'], true), game(['BUF', 'NYJ'], false)],
    });

    expect(Object.fromEntries(status)).toEqual({ KC: true, WAS: true, BUF: false, NYJ: false });
  });
});
