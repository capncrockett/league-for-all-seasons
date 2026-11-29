import { ARCHIVED_DRAFTS, archivedBoardData, findArchivedDraft } from './draftHistory';
import { buildDraftBoardSlots } from '../pages/draftBoardUtils';

describe('draft history archive', () => {
  it('lists Sleeper and Fleaflicker drafts newest first, each under its own key', () => {
    expect(ARCHIVED_DRAFTS.map((archived) => archived.id)).toEqual([
      '2025',
      '2024',
      '2023',
      '2022',
      '2021',
      '2020',
      '2019',
      '2018',
      '2018-startup',
    ]);
    expect(ARCHIVED_DRAFTS.map((archived) => archived.source)).toEqual([
      'sleeper',
      'sleeper',
      ...Array<string>(7).fill('fleaflicker'),
    ]);

    for (const archived of ARCHIVED_DRAFTS) {
      expect(archived.franchises.map((team) => team.rosterId)).toEqual(
        Array.from({ length: archived.teams }, (_, index) => index + 1),
      );
      // Only the 2018 startup left a pick unmade: 28.12.
      const unmade: Record<string, number> = { '2018-startup': 1 };
      expect(archived.picks).toHaveLength(
        archived.rounds * archived.teams - (unmade[archived.id] ?? 0),
      );
    }
  });

  it('keeps the real 2023 rookie draft from Fleaflicker, not the Sleeper roster migration', () => {
    const rookie2023 = findArchivedDraft('2023');
    expect(rookie2023).toMatchObject({ source: 'fleaflicker', kind: 'rookie', rounds: 4 });
    // Bijan Robinson went 1.01 to Schlong long, the franchise that is Sleeper roster 10.
    expect(rookie2023?.picks[0]).toMatchObject({
      pickNo: 1,
      lastName: 'Robinson',
      rosterId: 10,
    });
    // Fleaflicker's rookie drafts changed order between rounds and don't record pick owners.
    expect(rookie2023?.slotToRosterId).toBeNull();
  });

  it('keeps only the four real rounds of the 2018 rookie draft', () => {
    // Rounds 5-12 were an accident of Fleaflicker's setup, filled with joke picks.
    const rookie2018 = findArchivedDraft('2018');
    expect(rookie2018).toMatchObject({ kind: 'rookie', rounds: 4 });
    expect(rookie2018?.picks).toHaveLength(48);
    expect(rookie2018?.picks[0]).toMatchObject({ pickNo: 1, lastName: 'Barkley' });
  });

  it('lays out the 2018 startup as a snake draft with every column owned by one team', () => {
    const startup = findArchivedDraft('2018-startup');
    expect(startup).toMatchObject({ kind: 'startup', type: 'snake', rounds: 28 });
    if (!startup) return;

    const { draft, picks } = archivedBoardData(startup);
    const board = buildDraftBoardSlots(draft, picks, []);
    expect(board.filter((slot) => slot.isTraded)).toHaveLength(0);
    // Round 2 runs right to left: column 12 holds the round's first pick (13th overall).
    const round2Column12 = board.find((slot) => slot.round === 2 && slot.slot === 12);
    expect(round2Column12?.pick?.pick_no).toBe(13);
  });

  it('converts a season into board data that marks traded picks', () => {
    const archived = findArchivedDraft('2025');
    expect(archived).toBeDefined();
    if (!archived) return;

    const { draft, picks, teamByRosterId } = archivedBoardData(archived);
    const board = buildDraftBoardSlots(draft, picks, []);

    expect(draft.status).toBe('complete');
    expect(board).toHaveLength(archived.rounds * archived.teams);
    const traded = board.filter((slot) => slot.isTraded);
    expect(traded.length).toBeGreaterThan(0);
    for (const slot of traded) {
      expect(slot.ownerRosterId).toBe(slot.pick?.roster_id);
      expect(slot.ownerRosterId).not.toBe(slot.originalRosterId);
      expect(teamByRosterId.get(slot.ownerRosterId)?.owner).toBeTruthy();
    }
  });

  it('returns nothing for a season that was never archived', () => {
    expect(findArchivedDraft('2017')).toBeUndefined();
  });
});
