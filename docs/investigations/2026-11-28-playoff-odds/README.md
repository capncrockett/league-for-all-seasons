# Playoff and bye odds: independent check (2026-11-28)

> Scope correction: this checked calculation agreement under the then-assumed PF-only sixth berth and PF tiebreak. The [owner-reviewed rules audit](../2026-12-01-playoff-seeding/README.md) rejects that berth and adopts the full-regular-season score-comparison tiebreak. Simulation agreement did not validate the league rules.

How the Playoffs and Bye columns on Standings (#16) were checked against live data. The approach follows the playoff-odds investigation in grundle-ball (its `docs/investigations/`, dated 2026-11-27).

## What the app computes

- **Model** ([seasonSimulation.ts](../../../frontend/src/utils/seasonSimulation.ts), ported from grundle-ball unchanged):
  - Each team's weekly score is Normal(mean, sd), floored at 0.
  - The mean is the team's average shrunk toward the league average by 2 weeks: `(n*teamMean + 2*leagueMean)/(n+2)`.
  - The sd is the team's own, floored at half the league sd.
  - 10,000 runs with a fixed seed, so the numbers don't change between renders.
- **Seeding** ([leagueOdds.ts](../../../frontend/src/utils/leagueOdds.ts)): the `computeSeeds` rules. Seeds 1-3 go to the division winners, seeds 4-5 to the next best records, and seed 6 to the highest points-for among everyone left. Records count wins only.
- **Inputs:** completed weekly scores (commissioner `custom_points` overrides win) and the remaining Sleeper pairings. If either is incomplete, the odds show `-` and a note explains why.
- **Display:** 100% and 0% appear only when the schedule-aware best/worst range has settled the cut. Otherwise the cells show `>99%`, `<1%`, or a rounded percent.
- **Known gap:** a week in progress counts as unplayed. Live points are ignored.

## Checks (live Sleeper data, 2026-11-28, during Week 12)

1. **Inputs.**
   - All 12 rosters had 11 games and 11 weekly scores.
   - Weeks 12-14 had 6 pairings each.
   - Each roster's points-for equaled the sum of its weekly scores, to within 0.01.
   - There were no commissioner overrides in Weeks 1-11.
2. **Independent re-implementation.** [odds_check.py](odds_check.py) was written from the model description above, not translated from the TypeScript. It uses Python's `random.gauss` and 20,000 runs. The page shows the app's 10,000-run result.

| Team                   | Page playoffs | Script playoffs | Page bye | Script bye |
| ---------------------- | ------------- | --------------- | -------- | ---------- |
| Tig Ol Bittys          | >99%          | 100.0%          | 99%      | 99.5%      |
| Passless Chaps         | 99%           | 99.6%           | 72%      | 71.8%      |
| 8-Pete                 | >99%          | 100.0%          | 5%       | 5.1%       |
| The Naberhood          | 96%           | 95.4%           | 19%      | 19.7%      |
| Better Business Burrow | 99%           | 99.0%           | 4%       | 3.8%       |
| Duck Norris            | 94%           | 93.3%           | <1%      | 0.0%       |
| Shlong long            | 12%           | 12.7%           | <1%      | 0.1%       |
| The other five teams   | <1%           | 0.0%            | 0%       | 0.0%       |

Every team agrees to within about one point. At 10,000 runs, the 95% sampling error is about ±1 point near 50% and smaller near the ends.

## Re-running the check

```bash
mkdir -p /tmp/lfas-odds && cd /tmp/lfas-odds
L=1378427936817815552   # LEAGUE_ID in frontend/src/config/league.ts
curl -s https://api.sleeper.app/v1/league/$L -o league.json
curl -s https://api.sleeper.app/v1/league/$L/rosters -o rosters.json
curl -s https://api.sleeper.app/v1/league/$L/users -o users.json
for w in $(seq 1 14); do curl -s https://api.sleeper.app/v1/league/$L/matchups/$w -o m$w.json; done
python3 -I path/to/docs/investigations/2026-11-28-playoff-odds/odds_check.py /tmp/lfas-odds 20000
```

Then compare with the Playoffs and Bye columns on `/standings`.
