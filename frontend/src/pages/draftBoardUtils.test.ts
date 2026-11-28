import type { SleeperDraft, SleeperDraftPick, SleeperTradedPick } from '../api/sleeper';
import { buildDraftBoardSlots } from './draftBoardUtils';

const draft: SleeperDraft = {
  draft_id: 'draft-2026',
  league_id: 'league-2026',
  season: '2026',
  status: 'drafting',
  type: 'linear',
  settings: { rounds: 2, teams: 3 },
  slot_to_roster_id: { '1': 3, '2': 7, '3': 4 },
};

const picks: SleeperDraftPick[] = [
  {
    draft_id: 'draft-2026',
    draft_slot: 1,
    pick_no: 1,
    round: 1,
    picked_by: 'user-1',
    player_id: 'player-1',
    roster_id: 9,
    metadata: { first_name: 'Rookie', last_name: 'One', position: 'RB', team: 'SEA' },
  },
];

const tradedPicks: SleeperTradedPick[] = [
  { season: '2026', round: 2, roster_id: 7, owner_id: 12, previous_owner_id: 7 },
];

describe('buildDraftBoardSlots', () => {
  it('creates every slot in a linear draft and uses the selected pick owner', () => {
    const board = buildDraftBoardSlots(draft, picks, tradedPicks);

    expect(board).toHaveLength(6);
    expect(board[0]).toMatchObject({
      pickNumber: 1,
      round: 1,
      slot: 1,
      originalRosterId: 3,
      ownerRosterId: 9,
      isTraded: true,
    });
    expect(board[0].pick?.player_id).toBe('player-1');
  });

  it('assigns an unmade pick to its current owner after a trade', () => {
    const board = buildDraftBoardSlots(draft, picks, tradedPicks);

    expect(board[4]).toMatchObject({
      pickNumber: 5,
      round: 2,
      slot: 2,
      originalRosterId: 7,
      ownerRosterId: 12,
      isTraded: true,
    });
  });

  it('does not mark a pick as traded when it remains with its original roster', () => {
    const board = buildDraftBoardSlots(draft, [], []);

    expect(board[2]).toMatchObject({ originalRosterId: 4, ownerRosterId: 4, isTraded: false });
  });

  it('reverses even rounds of a snake draft, so each column stays with one team', () => {
    const snake: SleeperDraft = { ...draft, type: 'snake', status: 'complete' };
    const snakePicks = [1, 2, 3, 4, 5, 6].map((pickNo) => ({
      ...picks[0],
      pick_no: pickNo,
      player_id: `player-${pickNo.toString()}`,
      // The team in column c picks c-th in round 1 and (4 - c)-th in round 2.
      roster_id: snake.slot_to_roster_id[String(pickNo <= 3 ? pickNo : 7 - pickNo)],
    }));

    const board = buildDraftBoardSlots(snake, snakePicks, []);

    expect(board.map((slot) => [slot.round, slot.slot, slot.pick?.pick_no])).toEqual([
      [1, 1, 1],
      [1, 2, 2],
      [1, 3, 3],
      [2, 1, 6],
      [2, 2, 5],
      [2, 3, 4],
    ]);
    expect(board.some((slot) => slot.isTraded)).toBe(false);
  });
});
