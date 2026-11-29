import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  archiveFleaflickerDraft,
  createSleeperPlayerMatcher,
  FLEAFLICKER_TEAM_TO_ROSTER,
  franchisesFromStandings,
  normalizeName,
  type FleaflickerDraftBoard,
} from './updateFleaflickerDrafts.ts';

// Fleaflicker team ids in roster order, so roster N is TEAM_IDS[N - 1].
const TEAM_IDS = Object.entries(FLEAFLICKER_TEAM_TO_ROSTER)
  .sort(([, a], [, b]) => a - b)
  .map(([teamId]) => Number(teamId));

const players = {
  '100': { full_name: 'DJ Moore', position: 'WR', years_exp: 8 },
  '200': { full_name: 'Mike Williams', position: 'WR', years_exp: 9 },
  '201': { full_name: 'Mike Williams', position: 'WR', years_exp: 3 },
  '300': { full_name: 'Marquise Brown', position: 'WR', years_exp: 7 },
  '400': { first_name: 'Jacksonville', last_name: 'Jaguars', position: 'DEF' },
  '500': { full_name: "N'Keal Harry", position: 'TE', years_exp: 7 },
};
const matchPlayer = createSleeperPlayerMatcher(players, 2026);

// Two rounds of a 12-team draft. `pickerOf(round, slot)` is the roster that made the pick.
const boardOf = (pickerOf: (round: number, slot: number) => number): FleaflickerDraftBoard => ({
  orderedSelections: [1, 2].flatMap((round) =>
    Array.from({ length: 12 }, (_, index) => index + 1).map((slot) => ({
      team: { id: TEAM_IDS[pickerOf(round, slot) - 1], name: 'Team' },
      player: {
        proPlayer: {
          id: round * 100 + slot,
          nameFull: `Player ${round.toString()}-${slot.toString()}`,
          nameFirst: 'Player',
          nameLast: `${round.toString()}-${slot.toString()}`,
          position: 'RB',
        },
      },
      slot: { round, slot, overall: (round - 1) * 12 + slot },
    })),
  ),
});

describe('createSleeperPlayerMatcher', () => {
  it('matches on a normalized name and position', () => {
    assert.equal(normalizeName('D.J. Moore Jr.'), 'djmoore');
    assert.deepEqual(matchPlayer('D.J. Moore', 'WR', null), {
      id: '100',
      position: 'WR',
    });
  });

  it('resolves a shared name to that season’s rookie, and gives up otherwise', () => {
    assert.equal(matchPlayer('Mike Williams', 'WR', 2023)?.id, '201');
    assert.equal(matchPlayer('Mike Williams', 'WR', null), null);
  });

  it('falls back to the name alone, and knows Fleaflicker’s nicknames', () => {
    // Listed as a WR on Fleaflicker, a TE on Sleeper.
    assert.equal(matchPlayer("N'Keal Harry", 'WR', 2019)?.id, '500');
    assert.equal(matchPlayer('Hollywood Brown', 'WR', 2019)?.id, '300');
    // Team defenses have no Fleaflicker position; the match supplies Sleeper's.
    assert.deepEqual(matchPlayer('Jacksonville Jaguars', null, null), {
      id: '400',
      position: 'DEF',
    });
  });
});

describe('franchisesFromStandings', () => {
  it('names each team as it was, under the Sleeper roster that continued it', () => {
    const franchises = franchisesFromStandings({
      divisions: [
        {
          teams: [
            {
              id: TEAM_IDS[6],
              name: ' The Cascadia Corsairs ',
              logoUrl: 'logo.jpg',
              owners: [{ displayName: 'CapnCrockett' }, { displayName: 'coachchism' }],
            },
            { id: TEAM_IDS[0], name: 'Hogan’s Heroes', owners: [] },
          ],
        },
      ],
    });

    assert.deepEqual(franchises, [
      {
        rosterId: 1,
        teamName: 'Hogan’s Heroes',
        managerName: '',
        avatarUrl: null,
      },
      {
        rosterId: 7,
        teamName: 'The Cascadia Corsairs',
        managerName: 'CapnCrockett & coachchism',
        avatarUrl: 'logo.jpg',
      },
    ]);
  });

  it('refuses a team with no roster mapping instead of guessing', () => {
    assert.throws(
      () =>
        franchisesFromStandings({
          divisions: [{ teams: [{ id: 1, name: 'Stranger' }] }],
        }),
      /no Sleeper roster mapping/,
    );
  });
});

describe('archiveFleaflickerDraft', () => {
  it('maps a snake draft’s even rounds back onto team columns', () => {
    // Snake: the team in column c picks c-th in odd rounds and (13 - c)-th in even ones.
    const board = boardOf((round, slot) => (round === 1 ? slot : 13 - slot));
    const archived = archiveFleaflickerDraft(
      { season: 2018, draftNumber: 1, kind: 'startup', type: 'snake' },
      board,
      [],
      matchPlayer,
    );

    assert.equal(archived.id, '2018-startup');
    assert.equal(archived.rounds, 2);
    assert.deepEqual(archived.slotToRosterId?.['12'], 12);
    // Pick 13 is the first pick of round 2, made by column 12's team.
    const pick13 = archived.picks.find((pick) => pick.pickNo === 13);
    assert.deepEqual([pick13?.slot, pick13?.rosterId], [12, 12]);
    // Every pick sits in its own team's column.
    assert.ok(
      archived.picks.every(
        (pick) => archived.slotToRosterId?.[String(pick.slot)] === pick.rosterId,
      ),
    );
  });

  it('keeps a rookie draft in pick order without slot owners', () => {
    // The order changes between rounds, as in the league's Fleaflicker rookie drafts.
    const board = boardOf((round, slot) => (round === 1 ? slot : ((slot + 4) % 12) + 1));
    const archived = archiveFleaflickerDraft(
      { season: 2023, draftNumber: 1, kind: 'rookie', type: 'linear' },
      board,
      [],
      matchPlayer,
    );

    assert.equal(archived.id, '2023');
    assert.equal(archived.source, 'fleaflicker');
    assert.equal(archived.slotToRosterId, null);
    const pick13 = archived.picks[12];
    assert.deepEqual([pick13.pickNo, pick13.round, pick13.slot, pick13.rosterId], [13, 2, 1, 6]);
    // Unmatched players keep a Fleaflicker id; NFL teams at draft time are unknown.
    assert.equal(pick13.playerId, 'fleaflicker-201');
    assert.equal(pick13.nflTeam, null);
  });

  it('drops the rounds past the ones the league really drafted', () => {
    // As in 2018, when the board ran past the intended rookie rounds.
    const archived = archiveFleaflickerDraft(
      { season: 2018, draftNumber: 2, kind: 'rookie', type: 'linear', rounds: 1 },
      boardOf((_, slot) => slot),
      [],
      matchPlayer,
    );

    assert.equal(archived.rounds, 1);
    assert.equal(archived.picks.length, 12);
    assert.ok(archived.picks.every((pick) => pick.round === 1));
  });
});
