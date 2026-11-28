import { ARCHIVED_DRAFTS, archivedBoardData, findArchivedDraft } from './draftHistory';
import { buildDraftBoardSlots } from '../pages/draftBoardUtils';

describe('draft history archive', () => {
  it('lists completed seasons newest first, with every pick and slot', () => {
    const seasons = ARCHIVED_DRAFTS.map((archived) => Number(archived.season));
    expect(seasons).toEqual([...seasons].sort((a, b) => b - a));
    expect(seasons.length).toBeGreaterThan(0);

    for (const archived of ARCHIVED_DRAFTS) {
      expect(archived.picks).toHaveLength(archived.rounds * archived.teams);
      expect(Object.keys(archived.slotToRosterId)).toHaveLength(archived.teams);
      expect(archived.franchises).toHaveLength(archived.teams);
    }
  });

  it('labels the first Sleeper season a roster migration and the rest rookie drafts', () => {
    const oldest = ARCHIVED_DRAFTS[ARCHIVED_DRAFTS.length - 1];
    expect(oldest.kind).toBe('migration');
    expect(ARCHIVED_DRAFTS.slice(0, -1).every((archived) => archived.kind === 'rookie')).toBe(true);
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
    expect(findArchivedDraft('2019')).toBeUndefined();
  });
});
