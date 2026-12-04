import * as sleeperApi from '../api/sleeper';
import type { SleeperMatchup } from '../api/sleeper';
import type { Team } from '../models/fantasy';
import {
  BYE_BAND,
  BYE_SEEDS,
  MIDDLING_BAND,
  PLAYOFF_BAND,
  PLAYOFF_TEAMS,
  TOILET_BAND,
  leagueSeedOrder,
  loadCompletedScores,
  seedBandOdds,
  seedBandSettled,
  simulateLeagueSeason,
} from './leagueOdds';
import { computeLeagueSeedRanges } from './leagueSeedRanges';
import type { ScheduledGame } from './seedRanges';
import { computeSeeds } from './sleeperTransforms';

// Small LCG so the generated leagues are the same on every run.
const createRandom = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
};

const makeTeam = (
  id: number,
  wins: number,
  losses: number,
  pointsFor: number,
  divisionId: number | null,
): Team => ({
  teamName: `Team ${id.toString()}`,
  ownerDisplayName: `Owner ${id.toString()}`,
  teamAvatarUrl: null,
  userAvatarUrl: null,
  sleeperRosterId: id,
  sleeperUserId: `user${id.toString()}`,
  divisionId,
  record: { wins, losses, ties: 0 },
  pointsFor,
  pointsAgainst: 0,
  rank: 0,
});

// Twelve teams in three divisions, this league's shape.
const randomLeague = (random: () => number, played: number): Team[] =>
  computeSeeds(
    Array.from({ length: 12 }, (_, index) => {
      const wins = Math.floor(random() * (played + 1));
      return makeTeam(
        index + 1,
        wins,
        played - wins,
        Math.round(played * (90 + random() * 50) * 100) / 100,
        (index % 3) + 1,
      );
    }),
  );

const pairsFor = (pairs: [number, number][]): ScheduledGame[] =>
  pairs.map(([teamA, teamB]) => ({ teamA, teamB }));

// Each team's weekly scores average its season points-for per game.
const scoresFor = (teams: Team[], weeks: number, random: () => number) =>
  new Map(
    teams.map((team) => {
      const average = team.pointsFor / Math.max(weeks, 1);
      return [
        team.sleeperRosterId,
        Array.from({ length: weeks }, () => average + (random() - 0.5) * 40),
      ];
    }),
  );

describe('leagueSeedOrder', () => {
  const orderFor = (teams: Team[], weekly: Map<number, number[]>) => {
    const order = teams.map((_, index) => index);
    leagueSeedOrder(teams)(
      order,
      teams.map((team) => team.record.wins),
      teams.map((team) => team.pointsFor),
      teams.map((team) => weekly.get(team.sleeperRosterId) ?? []),
    );
    return order.map((index) => teams[index].sleeperRosterId);
  };

  it('matches computeSeeds on finished records', () => {
    const random = createRandom(7);
    for (let league = 0; league < 200; league += 1) {
      const unseeded = randomLeague(random, 14);
      const weekly = scoresFor(unseeded, 14, random);
      const teams = computeSeeds(unseeded, weekly);
      expect(orderFor(teams, weekly)).toEqual(teams.map((team) => team.sleeperRosterId));
    }
  });

  it('seeds everyone after the division winners by record, with no points-for seed', () => {
    const teams = computeSeeds([
      makeTeam(1, 10, 4, 1500, 1),
      makeTeam(2, 9, 5, 1450, 2),
      makeTeam(3, 8, 6, 1400, 3),
      makeTeam(4, 11, 3, 1550, 1),
      makeTeam(5, 10, 4, 1490, 2),
      makeTeam(6, 7, 7, 1300, 3),
      makeTeam(7, 5, 9, 1600, 1),
    ]);
    // Division winners 4, 5, 3, then records: 1, 2, 6 (7-7), 7 (5-9).
    expect(orderFor(teams, new Map())).toEqual([4, 5, 3, 1, 2, 6, 7]);
  });

  it('breaks equal records on the weekly head-to-head before points', () => {
    // Teams 2 and 3 are both 9-5. Team 3 has more points, but Team 2
    // outscored it in 8 of 14 weeks, so Team 2 gets the higher seed.
    const teams = computeSeeds([
      makeTeam(1, 12, 2, 1700, 1),
      makeTeam(2, 9, 5, 1400, 1),
      makeTeam(3, 9, 5, 1500, 1),
    ]);
    const weekly = new Map([
      [1, Array<number>(14).fill(120)],
      [2, [...Array<number>(8).fill(101), ...Array<number>(6).fill(99.5)]],
      [3, [...Array<number>(8).fill(100), ...Array<number>(6).fill(150)]],
    ]);
    expect(orderFor(teams, weekly)).toEqual([1, 2, 3]);
    expect(computeSeeds(teams, weekly).map((team) => team.sleeperRosterId)).toEqual([1, 2, 3]);
    expect(computeSeeds(teams).map((team) => team.sleeperRosterId)).toEqual([1, 3, 2]);
  });
});

describe('simulateLeagueSeason', () => {
  // Two weeks left in a 14-week season.
  const random = createRandom(11);
  const teams = randomLeague(random, 12);
  const remaining = pairsFor([
    [1, 2],
    [3, 4],
    [5, 6],
    [7, 8],
    [9, 10],
    [11, 12],
    [1, 3],
    [2, 4],
    [5, 7],
    [6, 8],
    [9, 11],
    [10, 12],
  ]);
  const scores = scoresFor(teams, 12, random);
  const sim = simulateLeagueSeason(teams, remaining, scores, 14, { runs: 3000 });

  it('is deterministic for the same inputs', () => {
    const again = simulateLeagueSeason(teams, remaining, scores, 14, { runs: 3000 });
    expect([...again.outlooks.values()]).toEqual([...sim.outlooks.values()]);
  });

  it('fills six playoff spots and two byes in every simulation', () => {
    expect(sim.scheduleComplete).toBe(true);
    const outlooks = [...sim.outlooks.values()];
    outlooks.forEach((outlook) => {
      expect(outlook.seedOdds.reduce((sum, odds) => sum + odds, 0)).toBeCloseTo(1);
    });
    expect(outlooks.reduce((sum, outlook) => sum + outlook.playoffOdds, 0)).toBeCloseTo(
      PLAYOFF_TEAMS,
    );
    expect(outlooks.reduce((sum, outlook) => sum + outlook.byeOdds, 0)).toBeCloseTo(BYE_SEEDS);
  });

  it('keeps every simulated seed inside the schedule-aware best/worst range', () => {
    const ranges = computeLeagueSeedRanges(teams, remaining, 14);
    sim.teamIds.forEach((teamId, teamIndex) => {
      const range = ranges.get(teamId);
      if (!range) throw new Error(`No range for ${teamId.toString()}`);
      for (let run = 0; run < sim.runs; run += 1) {
        const seed = sim.finalSeeds[run * sim.teamIds.length + teamIndex];
        expect(seed).toBeGreaterThanOrEqual(range.best);
        expect(seed).toBeLessThanOrEqual(range.worst);
      }
    });
  });

  it('splits every finish across the Champ, Middling, and Toilet seed bands', () => {
    teams.forEach((team) => {
      const outlook = sim.outlooks.get(team.sleeperRosterId);
      if (!outlook) throw new Error('missing outlook');
      expect(seedBandOdds(outlook, PLAYOFF_BAND)).toBeCloseTo(outlook.playoffOdds, 10);
      expect(seedBandOdds(outlook, BYE_BAND)).toBeCloseTo(outlook.byeOdds, 10);
      const total =
        seedBandOdds(outlook, PLAYOFF_BAND) +
        seedBandOdds(outlook, MIDDLING_BAND) +
        seedBandOdds(outlook, TOILET_BAND);
      expect(total).toBeCloseTo(1, 10);
    });
  });

  it('only settles a seed band when the best/worst range allows nothing else', () => {
    const ranges = computeLeagueSeedRanges(teams, remaining, 14);
    teams.forEach((team) => {
      const outlook = sim.outlooks.get(team.sleeperRosterId);
      const bounds = ranges.get(team.sleeperRosterId);
      if (!outlook || !bounds) throw new Error('missing data');
      for (const band of [PLAYOFF_BAND, BYE_BAND, MIDDLING_BAND, TOILET_BAND]) {
        const { clinched, eliminated } = seedBandSettled(bounds, band);
        if (clinched) expect(seedBandOdds(outlook, band)).toBeCloseTo(1, 10);
        if (eliminated) expect(seedBandOdds(outlook, band)).toBe(0);
      }
    });
  });

  it('favors the stronger scorer between two teams with the same record', () => {
    // Teams 5 and 6 are 7-6 with one game left, holding seeds 5 and 6.
    // Team 7 is a game back but outscores Team 6 every week, so if it beats
    // Team 6 it takes the last spot on the tiebreaker. Team 5 averages far
    // more points and draws the weaker opponent.
    const bubble = computeSeeds([
      makeTeam(1, 12, 1, 1690, 1),
      makeTeam(2, 11, 2, 1600, 2),
      makeTeam(3, 10, 3, 1580, 3),
      makeTeam(4, 9, 4, 1560, 1),
      makeTeam(5, 7, 6, 1560, 2),
      makeTeam(6, 7, 6, 1300, 3),
      makeTeam(7, 6, 7, 1750, 1),
      makeTeam(8, 0, 13, 1000, 2),
    ]);
    const weekly = new Map(
      bubble.map((team) => [team.sleeperRosterId, Array<number>(13).fill(team.pointsFor / 13)]),
    );
    const bubbleSim = simulateLeagueSeason(
      bubble,
      pairsFor([
        [1, 2],
        [3, 4],
        [5, 8],
        [6, 7],
      ]),
      weekly,
      14,
      { runs: 2000 },
    );
    const odds = (id: number) => bubbleSim.outlooks.get(id)?.playoffOdds ?? -1;
    expect(odds(5)).toBeGreaterThan(0.9);
    expect(odds(6)).toBeLessThan(0.5);
    expect(odds(1)).toBe(1);
  });

  it('keeps the current seeds once the season is over', () => {
    const unseeded = randomLeague(createRandom(3), 14);
    const weekly = scoresFor(unseeded, 14, random);
    const finished = computeSeeds(unseeded, weekly);
    const done = simulateLeagueSeason(finished, [], weekly, 14, {
      runs: 10,
    });
    finished.forEach((team) => {
      const outlook = done.outlooks.get(team.sleeperRosterId);
      expect(outlook?.mostLikelySeed).toBe(team.seed);
      expect(outlook?.playoffOdds).toBe((team.seed ?? 99) <= PLAYOFF_TEAMS ? 1 : 0);
    });
  });

  it('ranks a tied game above a loss, as computeSeeds does', () => {
    // Same division, season over. Team 1 is 7-6-1 and Team 2 is 7-7, even
    // though Team 2 outscored Team 1 every week.
    const weekly = new Map([
      [1, Array<number>(14).fill(100)],
      [2, Array<number>(14).fill(110)],
    ]);
    const finished = computeSeeds(
      [
        { ...makeTeam(1, 7, 6, 1400, 1), record: { wins: 7, losses: 6, ties: 1 } },
        makeTeam(2, 7, 7, 1540, 1),
      ],
      weekly,
    );
    expect(finished.map((team) => team.sleeperRosterId)).toEqual([1, 2]);

    const done = simulateLeagueSeason(finished, [], weekly, 14, { runs: 1 });
    expect(done.outlooks.get(1)?.mostLikelySeed).toBe(1);
    expect(done.outlooks.get(2)?.mostLikelySeed).toBe(2);
  });

  it.each([
    ['the schedule is unavailable', null, scores],
    ['a remaining game is missing', remaining.slice(1), scores],
    ['completed scores are unavailable', remaining, null],
    [
      'a team is missing a completed score',
      remaining,
      new Map([...scores].map(([id, weekly]) => [id, id === 4 ? weekly.slice(1) : weekly])),
    ],
  ])('withholds odds when %s', (_, games, weekly) => {
    const withheld = simulateLeagueSeason(teams, games, weekly, 14, { runs: 100 });
    expect(withheld).toMatchObject({ scheduleComplete: false, runs: 0 });
    expect(withheld.outlooks.size).toBe(0);
  });
});

describe('seedBandSettled', () => {
  it('reads clinched and eliminated from the best/worst seed range', () => {
    expect(seedBandSettled({ best: 7, worst: 8 }, MIDDLING_BAND)).toEqual({
      clinched: true,
      eliminated: false,
    });
    expect(seedBandSettled({ best: 6, worst: 8 }, MIDDLING_BAND)).toEqual({
      clinched: false,
      eliminated: false,
    });
    expect(seedBandSettled({ best: 1, worst: 6 }, MIDDLING_BAND)).toEqual({
      clinched: false,
      eliminated: true,
    });
    expect(seedBandSettled({ best: 9, worst: 12 }, TOILET_BAND)).toEqual({
      clinched: true,
      eliminated: false,
    });
    expect(seedBandSettled({ best: 3, worst: 8 }, TOILET_BAND)).toEqual({
      clinched: false,
      eliminated: true,
    });
  });
});

describe('loadCompletedScores', () => {
  const row = (
    rosterId: number,
    matchupId: number | null,
    points: number,
    customPoints?: number,
  ): SleeperMatchup =>
    ({
      roster_id: rosterId,
      matchup_id: matchupId,
      points,
      custom_points: customPoints,
      starters: [],
      players: [],
    }) as unknown as SleeperMatchup;

  const teams = [makeTeam(1, 1, 1, 200, 1), makeTeam(2, 1, 1, 210, 2)];

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('collects every completed week, honoring commissioner overrides', async () => {
    const spy = jest
      .spyOn(sleeperApi, 'getLeagueMatchupsForWeek')
      .mockImplementation((_, week) =>
        Promise.resolve(
          week === 1
            ? [row(1, 1, 100), row(2, 1, 90, 115.5), row(3, null, 0)]
            : [row(1, 1, 95), row(2, 1, 105)],
        ),
      );

    const scores = await loadCompletedScores('league', teams);

    expect(spy.mock.calls.map(([, week]) => week)).toEqual([1, 2]);
    expect(scores?.get(1)).toEqual([100, 95]);
    expect(scores?.get(2)).toEqual([115.5, 105]);
  });

  it('returns null when a team is missing a week, rather than shifting its later weeks', async () => {
    // Both 2-1. With every week, Team 1 outscored Team 2 in two of three.
    // Without Team 2's Week 2 row, its Week 3 score would line up against
    // Team 1's Week 2 and flip the tiebreaker.
    jest
      .spyOn(sleeperApi, 'getLeagueMatchupsForWeek')
      .mockImplementation((_, week) =>
        Promise.resolve(
          [[row(1, 1, 1), row(2, 1, 2)], [row(1, 1, 20)], [row(1, 1, 1000), row(2, 1, 900)]][
            week - 1
          ],
        ),
      );
    const tied = [makeTeam(1, 2, 1, 1021, 1), makeTeam(2, 2, 1, 912, 1)];

    const scores = await loadCompletedScores('league', tied);

    expect(scores).toBeNull();
    // Without weekly scores, points for decide, and Team 1 still ranks first.
    expect(computeSeeds(tied, scores ?? undefined).map((team) => team.sleeperRosterId)).toEqual([
      1, 2,
    ]);
  });

  it('returns null when Sleeper fails', async () => {
    jest.spyOn(sleeperApi, 'getLeagueMatchupsForWeek').mockRejectedValue(new Error('down'));
    await expect(loadCompletedScores('league', teams)).resolves.toBeNull();
  });
});
