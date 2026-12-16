// Replays the completed Sleeper seasons through the seeding and bracket rules
// and checks them against what the league actually played. Rosters are
// Sleeper roster ids; see the playoff-seeding investigation for the sources.

import type { SleeperMatchup } from '../api/sleeper';
import { buildLiveBracket, type PlayoffRound } from '../bracket/liveBracket';
import { knownGames } from '../bracket/playoffMatchups';
import type { BracketSlot, BracketSlotId } from '../bracket/types';
import type { Team } from '../models/fantasy';
import { LFAS_HISTORY } from '../test/fixtures/lfasHistory';
import { computeSeeds } from './sleeperTransforms';

type Season = keyof typeof LFAS_HISTORY;

const seededTeams = (season: Season): Team[] => {
  const history = LFAS_HISTORY[season];
  const teams: Team[] = history.map((team) => ({
    teamName: `Roster ${team.rosterId.toString()}`,
    ownerDisplayName: '',
    teamAvatarUrl: null,
    userAvatarUrl: null,
    sleeperRosterId: team.rosterId,
    sleeperUserId: team.rosterId.toString(),
    divisionId: team.divisionId,
    record: { wins: team.wins, losses: team.losses, ties: team.ties },
    pointsFor: team.pointsFor,
    pointsAgainst: 0,
    rank: 0,
  }));
  const weekly = new Map(history.map((team) => [team.rosterId, team.weeklyScores]));
  return computeSeeds(teams, weekly);
};

/** A season's bracket as Live and Matchups build it once the given week begins. */
const bracketAt = (season: Season, currentWeek: number): BracketSlot[] => {
  const rows = (index: number): SleeperMatchup[] =>
    LFAS_HISTORY[season].map((team) => ({
      roster_id: team.rosterId,
      // The builder must never need Sleeper's pairings.
      matchup_id: null,
      points: team.playoffScores[index],
      starters: [],
      players: [],
    }));
  return buildLiveBracket(
    seededTeams(season),
    { round1: rows(0), round2: rows(1), finals: rows(2) },
    currentWeek,
  );
};

/** Each known game in a round, by slot, as its two seeds in order. */
const gamesBySeed = (season: Season, round: PlayoffRound, currentWeek: number) => {
  const seeds = new Map(seededTeams(season).map((team) => [team.sleeperRosterId, team.seed ?? 0]));
  return Object.fromEntries(
    knownGames(bracketAt(season, currentWeek), round).map((game) => [
      game.id,
      game.positions.map((position) => seeds.get(position?.teamId ?? 0) ?? 0).sort((x, y) => x - y),
    ]),
  );
};

const rostersIn = (slots: BracketSlot[], slotId: BracketSlotId) =>
  slots.find((slot) => slot.id === slotId)?.positions.map((position) => position?.teamId);

describe('league rules against completed seasons', () => {
  it.each([
    // Seeds 1-8. Division winners take 1-3, everyone else goes by record.
    [2023, [1, 7, 6, 2, 10, 12, 5, 4]],
    [2024, [10, 2, 8, 5, 1, 9, 6, 7]],
    // In 2025 a points-for 6th seed would have taken roster 1 (7-7) over roster 2 (8-6).
    [2025, [10, 9, 6, 8, 5, 2, 1, 12]],
  ] as const)('seeds %i as the league did', (season, seeds) => {
    expect(
      seededTeams(season)
        .slice(0, 8)
        .map((team) => team.sleeperRosterId),
    ).toEqual(seeds);
  });

  it('seeds the 2025 Toilet Bowl as the commissioner bracket did', () => {
    expect(
      seededTeams(2025)
        .slice(8)
        .map((team) => team.sleeperRosterId),
    ).toEqual([3, 4, 11, 7]);
  });

  it.each([
    // Seed 1 plays the lowest seed left. Fixed routing gets 2023 and 2024 wrong.
    [2023, [1, 12], [7, 2]],
    [2024, [10, 9], [2, 1]],
    [2025, [10, 5], [9, 6]],
  ] as const)('reseeds the %i Champ semifinals', (season, semi1, semi2) => {
    const slots = bracketAt(season, 16);
    expect(rostersIn(slots, 'champ_r2_g1')).toEqual(semi1);
    expect(rostersIn(slots, 'champ_r2_g2')).toEqual(semi2);
  });

  it.each([
    // The better-seeded Champ Round 1 loser plays seed 8, the other seed 7.
    // 2023's next draft fits more than one pairing, so it is not checked here.
    [2024, [8, 7], [5, 6]],
    [2025, [8, 12], [2, 1]],
  ] as const)('pairs the %i Middling semifinals', (season, semi1, semi2) => {
    const slots = bracketAt(season, 16);
    expect(rostersIn(slots, 'keeper_m1')).toEqual(semi1);
    expect(rostersIn(slots, 'keeper_m2')).toEqual(semi2);
  });

  // Sleeper listed every one of 2025's Week 16 games, and its Champ and Toilet
  // games in Week 17. It paired some 2023 and 2024 teams differently.
  it.each([
    [
      2023,
      { champ_r2_g1: [1, 6], champ_r2_g2: [2, 4], keeper_m1: [3, 8], keeper_m2: [5, 7] },
      { champ_finals: [4, 6], champ_3rd: [1, 2], keeper_5th_6th: [3, 5], keeper_7th_8th: [7, 8] },
      { toilet_finals: [9, 10], toilet_9th_10th: [11, 12] },
    ],
    [
      2024,
      { champ_r2_g1: [1, 6], champ_r2_g2: [2, 5], keeper_m1: [3, 8], keeper_m2: [4, 7] },
      { champ_finals: [2, 6], champ_3rd: [1, 5], keeper_5th_6th: [3, 7], keeper_7th_8th: [4, 8] },
      { toilet_finals: [11, 12], toilet_9th_10th: [9, 10] },
    ],
    [
      2025,
      { champ_r2_g1: [1, 5], champ_r2_g2: [2, 3], keeper_m1: [4, 8], keeper_m2: [6, 7] },
      { champ_finals: [1, 2], champ_3rd: [3, 5], keeper_5th_6th: [4, 7], keeper_7th_8th: [6, 8] },
      { toilet_finals: [9, 10], toilet_9th_10th: [11, 12] },
    ],
  ] as const)('pairs every %i playoff game by league rules', (season, week16, finals, toilet) => {
    expect(gamesBySeed(season, 'round1', 15)).toEqual({ champ_r1_g1: [4, 5], champ_r1_g2: [3, 6] });
    expect(gamesBySeed(season, 'round2', 16)).toEqual({
      ...week16,
      toilet_r2_g1: [9, 12],
      toilet_r2_g2: [10, 11],
    });
    expect(gamesBySeed(season, 'finals', 17)).toEqual({ ...finals, ...toilet });
  });

  it('knows only the Toilet semifinals until Week 15 is over, and no finals until Week 16 is', () => {
    expect(gamesBySeed(2025, 'round2', 15)).toEqual({
      toilet_r2_g1: [9, 12],
      toilet_r2_g2: [10, 11],
    });
    expect(gamesBySeed(2025, 'finals', 16)).toEqual({});
  });
});
