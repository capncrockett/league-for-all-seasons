import type { SleeperDraft, SleeperDraftPick, SleeperTradedPick } from '../api/sleeper';

export interface DraftBoardSlot {
  pickNumber: number;
  round: number;
  slot: number;
  originalRosterId: number;
  ownerRosterId: number;
  isTraded: boolean;
  pick?: SleeperDraftPick;
}

export function buildDraftBoardSlots(
  draft: SleeperDraft,
  picks: SleeperDraftPick[],
  tradedPicks: SleeperTradedPick[],
): DraftBoardSlot[] {
  const picksByNumber = new Map(picks.map((pick) => [pick.pick_no, pick]));
  const slots: DraftBoardSlot[] = [];

  for (let round = 1; round <= draft.settings.rounds; round += 1) {
    for (let slot = 1; slot <= draft.settings.teams; slot += 1) {
      const pickNumber = (round - 1) * draft.settings.teams + slot;
      const originalRosterId = draft.slot_to_roster_id[String(slot)];
      const trade = tradedPicks.find(
        (item) =>
          item.season === draft.season &&
          item.round === round &&
          item.roster_id === originalRosterId,
      );
      const pick = picksByNumber.get(pickNumber);

      slots.push({
        pickNumber,
        round,
        slot,
        originalRosterId,
        ownerRosterId: pick?.roster_id ?? trade?.owner_id ?? originalRosterId,
        isTraded: (pick?.roster_id ?? trade?.owner_id ?? originalRosterId) !== originalRosterId,
        pick,
      });
    }
  }

  return slots;
}
