// frontend/src/utils/tiebreakers.ts
//
// The league constitution's tiebreaker for teams with the same record, used
// for division titles, playoff spots and seeding:
//
// - Two tied teams: a simulated head-to-head season. Their scores are compared
//   in every regular-season week, and the team that outscored the other in
//   more weeks ranks higher. The constitution was written for a 13-week
//   season; the league now plays 14 weeks, and every week counts.
// - Three or more: the two with the fewest total points meet first, and the
//   winner then meets the one with the most. With more teams, each winner
//   meets the next-highest scorer. The last winner ranks first, and the rest
//   are ordered by running the same procedure again.
// - Teams still level after the head-to-head are ordered by total points.

/** Regular-season scores per Sleeper roster id, Week 1 first. */
export type WeeklyScores = ReadonlyMap<number, readonly number[]>;

/**
 * Weeks `a` outscored `b` minus weeks `b` outscored `a`, over the weeks both
 * have a score for. Positive means `a` wins the simulated head-to-head.
 */
export function simulatedHeadToHead(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const weeks = Math.min(a.length, b.length);
  let margin = 0;
  for (let week = 0; week < weeks; week += 1) {
    if (a[week] > b[week]) margin += 1;
    else if (b[week] > a[week]) margin -= 1;
  }
  return margin;
}

export type TiebreakInputs<T> = {
  /** A team's regular-season scores, or undefined when they are unknown. */
  scoresOf: (team: T) => ArrayLike<number> | undefined;
  /** A team's total points for. */
  pointsOf: (team: T) => number;
};

/**
 * Orders teams that share a record, best first. Without weekly scores the
 * head-to-head is level, so total points decide. Teams level on everything
 * keep their input order.
 */
export function breakTies<T>(tied: readonly T[], inputs: TiebreakInputs<T>): T[] {
  const remaining = [...tied];
  const ordered: T[] = [];
  while (remaining.length > 1) {
    const top = tiebreakWinner(remaining, inputs);
    ordered.push(top);
    remaining.splice(remaining.indexOf(top), 1);
  }
  ordered.push(...remaining);
  return ordered;
}

/** The team the constitution's procedure ranks first among `group`. */
function tiebreakWinner<T>(group: readonly T[], { scoresOf, pointsOf }: TiebreakInputs<T>): T {
  const position = new Map(group.map((team, index) => [team, index]));
  // Fewest total points first. Equal totals put the later input first, so an
  // earlier team wins a meeting that nothing else decides.
  const ladder = [...group].sort(
    (a, b) => pointsOf(a) - pointsOf(b) || (position.get(b) ?? 0) - (position.get(a) ?? 0),
  );
  const meet = (a: T, b: T): T => {
    const headToHead = simulatedHeadToHead(scoresOf(a) ?? [], scoresOf(b) ?? []);
    if (headToHead !== 0) return headToHead > 0 ? a : b;
    const points = pointsOf(a) - pointsOf(b);
    if (points !== 0) return points > 0 ? a : b;
    return (position.get(a) ?? 0) < (position.get(b) ?? 0) ? a : b;
  };
  return ladder.slice(1).reduce(meet, ladder[0]);
}
