# League For All Seasons

League For All Seasons (LFAS) is the companion site for a 12-team Sleeper dynasty fantasy football league. This glossary defines the league's terms. It has no implementation details; see [docs/agent-workflow.md](docs/agent-workflow.md) for where things live.

## Language

The [owner-reviewed playoff-rules audit](docs/investigations/2026-12-01-playoff-seeding/README.md) defines the agreed rules. Owner-supplied league records are not published. These terms describe the implemented rules. The commissioners' December 16, 2026 decisions are tracked in [issue #67](https://github.com/capncrockett/league-for-all-seasons/issues/67).

**League For All Seasons (LFAS)**:
Both the league and this site. Say "the site" when you mean the app.
_Avoid_: Keeper Bowl Playoffs, Grundle (names from the grundle-ball repo this site was split from)

**Team**:
A franchise in the league: its roster, rookie picks, and record. A team keeps its identity if a new Manager takes it over.
_Avoid_: Manager when you mean the franchise

**Manager**:
The person running a Team in Sleeper, shown by their Sleeper display name.
_Avoid_: Owner in new copy (older code uses `owner`)

**Season**:
One NFL year of the league: a 14-week fantasy regular season, then playoff Weeks 15-17. The NFL now has 18 regular-season weeks; Week 18 is outside this playoff bracket.

**Season chain**:
Sleeper creates a new league record, with a new league ID, for every dynasty season, and links each one to the last through `previous_league_id`. The site points at the current season's ID, which changes every year.
_Avoid_: Assuming a league ID is permanent

**Division**:
One of three 4-team groups Sleeper assigns. A division's best record wins it.

**Seed**:
A Team's place in the final regular-season order, 1-12. It decides which bowl the Team plays in.

**Division-winner seeds**:
Seeds 1-3 go to the three division winners, ordered by record and the season-comparison tiebreak, even if a non-winner has a better record.

**Record seeds**:
Seeds 4-12 go to the remaining teams by record. The first three of those are the record qualifiers in the Champ Bowl. There is no separate points-for berth.

**Season-comparison tiebreak**:
Compare tied teams' scores in every regular-season week, even when they were not actual opponents. More higher-scoring weeks wins; total points break a level comparison. For a larger tied group, start with the lowest-scoring pair and compare each winner with the next-highest scorer. Select the top team, then repeat for the rest. All 14 regular-season weeks count now.

**Playoff score tie**:
The higher seed advances.

**Bye**:
Seeds 1-2 skip Champ Bowl Round 1.

**Best/Worst range (B/W)**:
The best and worst seed a Team can still finish with, given the real remaining schedule.
_Avoid_: Projection (B/W is what's possible, not what's likely)

**Playoff odds, Bye odds**:
The share of simulated finishes where a Team lands in seeds 1-6 (playoffs) or 1-2 (bye). They are estimates. They read 100% or 0% only once B/W settles it.

**Champ Bowl**:
Seeds 1-6. The title bracket. Live Playoffs and Matchups honor the semifinal pairings posted in Sleeper. Its finishers draft 1.09-1.12 in the next rookie draft.

**Middling Bowl**:
Seeds 7-8 plus the Champ Bowl Round 1 losers. Original seeds set the Week 16 games: the better-seeded loser plays seed 8 and the other plays seed 7. Week 15 scores don't change the pairings. Its finishers draft 1.05-1.08; winning earns the earlier pick.

**Toilet Bowl**:
Seeds 9-12. It plays for lottery tickets instead of a title.

**Lottery tickets**:
Finishing 9th, 10th, 11th, or 12th earns 15, 8, 5, or 3 tickets. Each Toilet Bowl Team that outscores the league champion in Week 17 earns one bonus ticket.

**Rookie draft**:
The annual dynasty draft of incoming rookies. Each season's Sleeper league record points to its draft. Picks can be traded.

**Draftboard**:
The page that shows the current season's rookie draft live, pick by pick, including traded picks.

**Live Playoffs**:
The Playoffs view showing the real brackets as games are played. Playoffs opens on it once the regular season is final.

**If Today**:
The Playoffs view showing the brackets as if the season ended now, with race write-ups (Bubble Watch, Bye Chase, Division Races). Playoffs opens on it until the regular season is final.

**Commissioner-edited score**:
A weekly score the commissioner set by hand in Sleeper, for example a vacant team's median score. It's marked with an asterisk.

**Matchup history**:
Stored weekly results, kept per league and season, that drive the stat-correction (`sc`) hints on Standings.
