import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildPlayoffNarratives, STANDINGS_GLOSSARY } from './narratives.tsx';
import { computeSeeds, mergeRostersAndUsersToTeams } from '../utils/sleeperTransforms';
import { computeLeagueSeedRanges } from '../utils/leagueSeedRanges';
import { simulateLeagueSeason } from '../utils/leagueOdds';
import { formatOdds } from '../utils/seasonSimulation';
import type { Team } from '../models/fantasy';
import { mockSleeperLeague, mockSleeperRosters, mockSleeperUsers } from '../test/fixtures/sleeper';

const buildTeams = () =>
  computeSeeds(
    mergeRostersAndUsersToTeams(mockSleeperRosters, mockSleeperUsers, mockSleeperLeague),
  );

// The fixture has one regular-season week left and no schedule here, so these
// use the schedule-free bound.
const rangesFor = (teams: Team[]) => computeLeagueSeedRanges(teams, null, 14);

const toText = (node: React.ReactNode | undefined) =>
  node == null ? '' : renderToStaticMarkup(createElement(Fragment, null, node));

describe('buildPlayoffNarratives', () => {
  it('returns null with no teams', () => {
    expect(buildPlayoffNarratives([], new Map())).toBeNull();
  });

  it('builds bubble, bye, and division narratives with clarity text', () => {
    const teams = buildTeams();
    const narratives = buildPlayoffNarratives(teams, rangesFor(teams));

    expect(narratives).not.toBeNull();
    if (!narratives) return;

    expect(toText(narratives.bubble?.summary)).toContain('holds No. 6 by 1.0 games');
    expect(toText(narratives.bubble?.note)).not.toHaveLength(0);

    expect(toText(narratives.bye?.summary)).toMatch(/Round 1 bye/i);
    expect(toText(narratives.bye?.scenarios[0])).toMatch(/claims the bye|can claim the bye/i);

    expect(narratives.divisions.length).toBeGreaterThan(0);
    expect(toText(narratives.divisions[0].summary)).toMatch(/leads .* by 1\.0 games/);
    expect(toText(narratives.divisions[0].scenarios[1])).toMatch(
      /tiebreaker decides: whoever outscored the other in more weeks, then points for/,
    );
  });

  it('says who holds the tiebreaker when the bubble teams share a record', () => {
    // Teams 5 and 7 finish 7-6 for seeds 6 and 7. Team 5 has more points, but
    // Team 7 outscored it in 8 of the 13 weeks, so Team 7 holds No. 6.
    const rosters = mockSleeperRosters.map((roster) => {
      if (roster.roster_id === 6) {
        return { ...roster, settings: { ...roster.settings, wins: 8, losses: 5 } };
      }
      if (roster.roster_id === 7) {
        return { ...roster, settings: { ...roster.settings, wins: 7, losses: 6 } };
      }
      return roster;
    });
    const weekly = new Map(
      rosters.map((roster) => [roster.roster_id, Array<number>(13).fill(100)]),
    );
    weekly.set(7, [...Array<number>(8).fill(110), ...Array<number>(5).fill(90)]);
    const teams = computeSeeds(
      mergeRostersAndUsersToTeams(rosters, mockSleeperUsers, mockSleeperLeague),
      weekly,
    );

    const bubble = buildPlayoffNarratives(teams, rangesFor(teams), undefined, weekly)?.bubble;

    const summary = toText(bubble?.summary);
    expect(summary).toContain('(6) <strong>Inappropriate touchdowns</strong>');
    expect(summary).toContain('holds No. 6 on the tiebreaker');
    expect(summary).toContain(
      '<strong>Inappropriate touchdowns</strong> has outscored <strong>5 Fingers 2 Ur Face</strong> in 8 of 13 weeks',
    );
  });

  it('hides Bye Chase when the remaining schedule rules the challenger out', () => {
    // Three divisions, one week left. Alpha's two 9-4 teams play each other,
    // so Alpha's winner reaches 10 wins. Gamma's 8-5 leader (the 3 seed) can
    // reach only 9, so it cannot pass Alpha's winner or Beta's 11-2 leader.
    const divisionByRoster: Record<number, number> = {
      1: 1,
      2: 1,
      7: 1,
      11: 1,
      4: 2,
      6: 2,
      8: 2,
      12: 2,
      3: 3,
      5: 3,
      9: 3,
      10: 3,
    };
    const winsByRoster: Record<number, number> = {
      1: 9,
      2: 9,
      3: 8,
      4: 6,
      5: 6,
      6: 11,
      7: 5,
      8: 5,
      9: 4,
      10: 3,
      11: 2,
      12: 1,
    };
    const teams = computeSeeds(
      mergeRostersAndUsersToTeams(
        mockSleeperRosters.map((roster) => ({
          ...roster,
          division_id: divisionByRoster[roster.roster_id],
          settings: {
            ...roster.settings,
            wins: winsByRoster[roster.roster_id],
            losses: 13 - winsByRoster[roster.roster_id],
            ties: 0,
          },
        })),
        mockSleeperUsers,
        mockSleeperLeague,
      ),
    );
    const finalWeek = [
      [1, 2],
      [3, 9],
      [6, 12],
      [4, 5],
      [7, 8],
      [10, 11],
    ].map(([teamA, teamB]) => ({ teamA, teamB }));

    const withoutSchedule = buildPlayoffNarratives(teams, computeLeagueSeedRanges(teams, null, 14));
    const withSchedule = buildPlayoffNarratives(
      teams,
      computeLeagueSeedRanges(teams, finalWeek, 14),
    );

    expect(withoutSchedule?.bye).not.toBeNull();
    expect(withSchedule?.bye).toBeNull();
    expect(withSchedule?.bubble).not.toBeNull();
  });

  it('only shows a division race while the chaser can still win the division', () => {
    const teams = buildTeams();
    const open = buildPlayoffNarratives(teams, rangesFor(teams));
    expect(open?.divisions.length).toBeGreaterThan(0);

    // Lock every team to its current seed: no chaser can catch its leader.
    const locked = new Map(
      teams.map((team) => {
        const seed = team.seed ?? team.rank;
        return [team.sleeperRosterId, { best: seed, worst: seed }];
      }),
    );
    expect(buildPlayoffNarratives(teams, locked)?.divisions ?? []).toHaveLength(0);
  });

  describe('simulated odds', () => {
    const teams = buildTeams();
    const finalWeek = [
      [1, 2],
      [3, 4],
      [5, 6],
      [7, 8],
      [9, 10],
      [11, 12],
    ].map(([teamA, teamB]) => ({ teamA, teamB }));
    const ranges = computeLeagueSeedRanges(teams, finalWeek, 14);
    const scores = new Map(
      teams.map((team) => [team.sleeperRosterId, Array<number>(13).fill(team.pointsFor / 13)]),
    );
    const simulation = simulateLeagueSeason(teams, finalWeek, scores, 14, { runs: 2000 });

    it('adds playoff odds to Bubble Watch and bye odds to Bye Chase for the teams they name', () => {
      const narratives = buildPlayoffNarratives(teams, ranges, simulation.outlooks);
      const bubble = narratives?.bubble;
      const bye = narratives?.bye;
      if (!bubble?.odds || !bye?.odds) throw new Error('Expected both races with odds');

      expect(bubble.odds.label).toBe('Playoff odds');
      expect(bubble.odds.entries.slice(0, 2).map(({ team }) => team.seed)).toEqual([6, 7]);
      bubble.odds.entries.forEach(({ team, value }) => {
        const range = ranges.get(team.sleeperRosterId);
        expect(value).toBe(
          formatOdds(simulation.outlooks.get(team.sleeperRosterId)?.playoffOdds ?? -1, {
            clinched: (range?.worst ?? 99) <= 6,
            eliminated: (range?.best ?? 0) > 6,
          }),
        );
      });

      expect(bye.odds.label).toBe('Bye odds');
      expect(bye.odds.entries[0].team.seed).toBe(2);
      const byeText = toText(createElement(Fragment, null, bye.summary, bye.note ?? null))
        .replace(/&amp;/g, '&')
        .replace(/&#x27;/g, "'");
      bye.odds.entries.forEach(({ team, value }) => {
        expect(value).toMatch(/^(100%|0%|>99%|<1%|\d+%)$/);
        expect(byeText).toContain(team.teamName);
      });
    });

    it('drops a third bye contender once the schedule rules out a bye for it', () => {
      const open = buildPlayoffNarratives(teams, ranges, simulation.outlooks)?.bye;
      const third = open?.odds?.entries[2]?.team;
      if (!open?.note || !third) throw new Error('Expected Bye Chase to name a third team');

      // Same standings, but the third team can no longer finish above seed 4.
      const ruledOut = new Map(ranges);
      ruledOut.set(third.sleeperRosterId, { best: 4, worst: 7 });
      const bye = buildPlayoffNarratives(teams, ruledOut, simulation.outlooks)?.bye;

      expect(bye).not.toBeNull();
      expect(bye?.note).toBeUndefined();
      expect(bye?.odds?.entries.map(({ team }) => team.sleeperRosterId)).not.toContain(
        third.sleeperRosterId,
      );
    });

    it('omits odds when no complete simulation is supplied', () => {
      const narratives = buildPlayoffNarratives(teams, ranges);
      expect(narratives?.bubble).not.toBeNull();
      expect(narratives?.bubble?.odds).toBeUndefined();
      expect(narratives?.bye?.odds).toBeUndefined();
    });
  });

  it('exposes glossary entries for standings UI', () => {
    // There is no points-for seed, so there is no badge for it.
    expect(STANDINGS_GLOSSARY.find((entry) => entry.code === '6')).toBeUndefined();
    expect(STANDINGS_GLOSSARY.find((entry) => entry.code === 'bw')?.description).toMatch(
      /Best\/Worst/i,
    );
  });
});
