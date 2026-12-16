// src/bracket/roundOneMatchups.ts
import type { SleeperMatchup } from '../api/sleeper';
import { PLAYOFF_WEEKS } from '../config/league';
import type { Team } from '../models/fantasy';
import { assignSeedsToBracketSlots } from './seedAssignment';

/**
 * Week 15 rows paired by league rules instead of Sleeper's. Only the Champ Bowl
 * plays that week, but Sleeper also pairs up seeds 9-12 in a consolation round
 * the league does not use. The games come from the same seeded bracket Live
 * shows. Every other team gets a null matchup id: it has no game.
 */
export function leagueRoundOneRows(rows: SleeperMatchup[], teams: Team[]): SleeperMatchup[] {
  const gameByRoster = new Map<number, number>();
  assignSeedsToBracketSlots(teams)
    .filter((slot) => slot.round === 'champ_round_1')
    .forEach((slot, index) => {
      slot.positions.forEach((position) => {
        if (position?.teamId != null) gameByRoster.set(position.teamId, index + 1);
      });
    });
  const seedByRoster = new Map(teams.map((team) => [team.sleeperRosterId, team.seed ?? Infinity]));
  const seedOf = (row: SleeperMatchup) => seedByRoster.get(row.roster_id) ?? Infinity;

  return rows
    .map((row) => ({ ...row, matchup_id: gameByRoster.get(row.roster_id) ?? null }))
    .sort((a, b) => seedOf(a) - seedOf(b));
}

/** Why a team has no Week 15 game; nothing for seeds 3-6, who always play. */
export function roundOneOffReason(seed: number): string | undefined {
  if (seed <= 2) return 'Bye to the Champ Semis';
  if (seed <= 6) return undefined;
  const bowl = seed <= 8 ? 'Middling' : 'Toilet';
  return `${bowl} Bowl starts Week ${PLAYOFF_WEEKS.round2.toString()}`;
}
