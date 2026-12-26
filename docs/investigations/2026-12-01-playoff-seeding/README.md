# Owner-reviewed playoff rules and historical replay

Updated December 26, 2026. This audit records the league's adopted rules, including the commissioners' December 16 decisions. It supersedes the earlier assumption that total points alone broke records.

## Evidence and publication boundary

Calculations use archived **public Sleeper API data** for 2023-2025: league settings, numeric roster standings, weekly scores, both platform brackets, and the following rookie draft's original slots and trade records. The [snapshot](sleeper-evidence.json) excludes account IDs, display names and player lists.

The owner also supplied league records that are **not published**. This write-up summarizes what they establish in our own words. It contains no source-file citations, quotations, member identities or source reproductions. The public record of the owner's decisions is [issue #65's rule reconciliation](https://github.com/capncrockett/league-for-all-seasons/issues/65#issuecomment-7337679257), with the earlier [manual-entry and current-practice clarification](https://github.com/capncrockett/league-for-all-seasons/issues/65#issuecomment-7337269670). The local agent board is not part of the repository.

The platform brackets provide historical pairing evidence. For live games, LFAS follows the posted Sleeper Champ semifinals and sets the Middling and Toilet games within their own pools. Following-year draft slots are useful independent constraints, but two known manual-entry errors must not be turned into invented league rules. Original slot ownership is taken from `slot_to_roster_id`; a pick's `roster_id` is its recipient after trades.

## Current adopted rules

### Qualification and record tiebreaks

- Keep the three division winners in seeds 1-3, ordered by record. The remaining teams occupy seeds 4-12 by record. The first six qualify; there is no points-for-only berth.
- Break equal records by comparing the tied teams' scores **in every regular-season week**, even when they were not scheduled against each other. The team with more higher-scoring weeks ranks first. This is not ordinary scheduled head-to-head.
- For three tied teams, compare the two with the lowest total points first, then compare that winner with the highest-scoring team. Total points settle an equal weekly comparison.
- After selecting the highest-ranked team, apply the procedure again to those left. The adopted implementation extends the low-to-high-points ladder to larger groups.
- Use the whole regular season: thirteen weeks through 2020, fourteen since 2021. The tiebreak rule stayed the same when the schedule expanded.
- Apply the tiebreak within the group competing for the same result: a division title, the ordering of division winners, or the remaining seeds. A completely unresolved equality can retain a stable display order; no archived replay needs that final technical fallback.

### Champ Bowl

Week 15 is 4 vs 5 and 3 vs 6, with byes for 1 and 2. The commissioners agreed to keep reseeding and use Sleeper's posted Champ semifinals on the site. Until Sleeper posts both games, the site calculates the pairings from the highest and lowest surviving original seeds once Week 15 is final. Week 17 determines the champion and runner-up, plus third and fourth. The original rookie picks are 1.12, 1.11, 1.10 and 1.09 respectively. A tied playoff game advances the higher seed.

### Middling Bowl

The two Champ quarterfinal losers join original seeds 7 and 8. **Original playoff seeds set the order**: the better-seeded loser is Middling 1, the other loser is Middling 2, original seed 7 is Middling 3 and original seed 8 is Middling 4. Week 15 scores do not change it.

Week 16 is Middling 1 vs 4 and 2 vs 3, so seed 8 plays the better-seeded loser and seed 7 plays the other. The Week 17 winners' game determines picks 1.05/1.06, and the losers' game determines 1.07/1.08. Winning earns the earlier pick.

The older rules ranked both pairs by Week 15 score. Both methods produce the same archived pairings, so the history could not settle the question. The owner first adopted scores for the quarterfinal losers; the commissioners then chose original seeds for all four teams on December 16.

### Toilet Bowl and calendar

Keep the current schedule: original seeds 9-12 do not play a meaningful Toilet game in Week 15. Week 16 is 9 vs 12 and 10 vs 11. Week 17 winners play for ninth/tenth, and losers for eleventh/twelfth. Their finish determines priority in the draft lottery, not a guaranteed draft pick. Ticket counts are **15/8/5/3**. Each Toilet Bowl team that outscores the league champion in Week 17 earns one bonus entry.

In 2021, when the NFL expanded to an **18-week regular season**, LFAS extended its regular season from thirteen to fourteen weeks and moved the playoffs from Weeks 14-16 to Weeks 15-17. The 2018 constitution still shows the earlier calendar. NFL Week 18 is outside this playoff bracket. The Toilet Bowl now uses the last two playoff weeks rather than the first two described in the older rules.

## Commissioner decisions, December 16, 2026

| Topic             | Decision                                                          | Older rule                                                       |
| ----------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------- |
| Division priority | Division winners occupy seeds 1-3.                                | Guaranteed them a berth but seeded all qualifiers by record.     |
| Lottery weights   | 15/8/5/3 entries by Toilet finish.                                | 15/11/8/6.                                                       |
| Lottery bonus     | One entry per Toilet team that outscores the champion in Week 17. | The same bonus, in the old Week 16 final.                        |
| Middling order    | Original seeds. Week 15 scores do not count.                      | Ranked the two losers, and seeds 7 and 8, by that week's scores. |

Two housekeeping items remain: update the old schedule references in the league's written rules, and confirm whether any later governing amendments exist.

## Champ Bowl semifinal evidence

The 2018 constitution gives seeds 1 and 2 byes, specifies the opening games, and leaves Champ semifinal opponents unspecified. The owner confirmed the league's highest-versus-lowest semifinal rule on December 1, 2026. The December 16 commissioner decision retained division winners as seeds 1-3, with the other seeds ordered by record and the full-season tiebreak. [Owner's confirmation](https://github.com/capncrockett/league-for-all-seasons/issues/65#issuecomment-7337269670) · [Commissioner decisions](https://github.com/capncrockett/league-for-all-seasons/issues/67#issuecomment-7782947124)

The linked Sleeper seasons start in 2023, following the 2018-2022 Fleaflicker era. The table uses original LFAS seeds and cross-checks each Sleeper winners-bracket semifinal against the Week 16 matchup records. The former site used a fixed path that sent the 4-vs-5 winner to #1 and the 3-vs-6 winner to #2. [Sleeper API reference](https://docs.sleeper.com/#getting-the-playoff-bracket)

| Season                                                                        | Week 15 winners | Sleeper Week 16      | Site's earlier calculation | What the comparison shows                                          |
| ----------------------------------------------------------------------------- | --------------- | -------------------- | -------------------------- | ------------------------------------------------------------------ |
| [2023](https://api.sleeper.app/v1/league/980544337282936832/winners_bracket)  | #4 and #6       | #1 vs. #6, #2 vs. #4 | #1 vs. #6, #2 vs. #4       | Matches reseeding and differs from the former site's fixed path.   |
| [2024](https://api.sleeper.app/v1/league/1076231811723808768/winners_bracket) | #5 and #6       | #1 vs. #6, #2 vs. #5 | #1 vs. #6, #2 vs. #5       | Matches reseeding and differs from the former site's fixed path.   |
| [2025](https://api.sleeper.app/v1/league/1225292474453336064/winners_bracket) | #5 and #3       | #1 vs. #5, #2 vs. #3 | #1 vs. #5, #2 vs. #3       | Both methods give these pairings.                                  |
| [2026](https://api.sleeper.app/v1/league/1378427936817815552/winners_bracket) | #4 and #3       | #1 vs. #3, #2 vs. #4 | #1 vs. #4, #2 vs. #3       | Sleeper's posted games differ from the site's earlier calculation. |

The 2024 league discussion confirms the commissioner reviewed the opening seeds and accepted the Champ bracket that sent #6 to #1. The 2025 discussion and league bracket records corroborate that year's Champ results and put seeds 7 and 8 into Middling, consistent with filling the sixth Champ berth by record. Across 2023-2025, #1 faced winners from both opening-round paths in different years, and all three seasons fit the adopted reseeding rule.

All four league records return the same `playoff_seed_type` value of `1`. The published API reference leaves the numeric code undefined. In a December 2026 follow-up, the commissioners agreed to continue reseeding and let the posted Champ pairings determine the site's live semifinals. Sleeper's 2026 consolation games include #7 vs. #10 and #8 vs. #9. LFAS seeds Middling and Toilet within their own four-team pools. In Week 17, each bowl pairs its two semifinal winners and its two semifinal losers. [2026 league settings](https://api.sleeper.app/v1/league/1378427936817815552) · [2026 Week 16 matchups](https://api.sleeper.app/v1/league/1378427936817815552/matchups/16)

## Public-data replay

The archived adopted seed orders are below. Every ID is a numeric public roster ID; it identifies the franchise across those linked seasons.

| Season | League ID           | Adopted seeds 1-8        | Middling order 1-4 |
| ------ | ------------------- | ------------------------ | ------------------ |
| 2023   | 980544337282936832  | 1, 7, 6, 2, 10, 12, 5, 4 | 6, 10, 5, 4        |
| 2024   | 1076231811723808768 | 10, 2, 8, 5, 1, 9, 6, 7  | 8, 5, 6, 7         |
| 2025   | 1225292474453336064 | 10, 9, 6, 8, 5, 2, 1, 12 | 8, 2, 1, 12        |

The season-comparison tiebreak gives the same seeds 1-8 as the old PF comparator in these examples, but that does **not** make PF the rule. In 2023 it changes the order of the last two Toilet seeds. Week 14 is part of that season and must count: roster 5 versus roster 12 is 7-6 through Week 13 but finishes 7-7, so total points select roster 12 and change the three-team ladder's outcome. Omitting the final regular-season week would produce seeds 1-6 of `1, 7, 6, 2, 5, 10`; the full season produces `1, 7, 6, 2, 10, 12`. This is a check for incomplete input, not a choice between different tiebreak rules.

| Season | Champ finish, first to fourth | Middling finish, fifth to eighth | Reviewed Toilet finish, ninth to twelfth |
| ------ | ----------------------------- | -------------------------------- | ---------------------------------------- |
| 2023   | 12, 2, 1, 7                   | 6, 10, 5, 4                      | Not independently reviewed here.         |
| 2024   | 9, 2, 1, 10                   | 8, 6, 7, 5                       | 4, 12, 3, 11                             |
| 2025   | 10, 9, 6, 5                   | 8, 1, 2, 12                      | 4, 3, 7, 11                              |

The model reproduces all reviewed outcomes. Keeping fixed Champ semifinal paths changes the champion/runner-up in 2023 and 2024. The PF-sixth counterfactual also disagrees with the 2025 championship opening field, although draft slots alone cannot distinguish it that year because both candidate teams would ultimately enter Middling. Owner-supplied league records and the owner's ruling independently reject the PF berth.

The following draft contains two owner-reviewed manual-entry inversions: slots 1.09/1.10 after 2023, and 1.07/1.08 after 2024. The original 2026 draft slots 1.05-1.12 match the 2025 replay completely. The owner identified the earlier inversions as entry mistakes; the reviewed results and scores take precedence. Do not create a different tournament or pick-order rule to fit the mistakes.

Public sources: [2023 league](https://api.sleeper.app/v1/league/980544337282936832), [2024 league](https://api.sleeper.app/v1/league/1076231811723808768), [2025 league](https://api.sleeper.app/v1/league/1225292474453336064), [2024 draft](https://api.sleeper.app/v1/draft/1076231811723808769), [2025 draft](https://api.sleeper.app/v1/draft/1225292474465923072), [2026 draft](https://api.sleeper.app/v1/draft/1378427936830394368). Append `/rosters`, `/matchups/{week}`, `/winners_bracket` or `/losers_bracket` to a league endpoint, and `/picks` or `/traded_picks` to a draft endpoint as appropriate.

The public Fleaflicker original-slot reconstruction and earlier-era context are tracked in [issue #62](https://github.com/capncrockett/league-for-all-seasons/issues/62) and [issue #65](https://github.com/capncrockett/league-for-all-seasons/issues/65). This standalone replay is scoped to the three completed Sleeper seasons, not an assertion that earlier original draft orders cannot be reconstructed.

## Reconciliation and reproduction

Weeks 1-14 reconcile with every stored record/PF total in 2023 and 2025. In 2024, roster 9's stored PF is 1,409.66 versus weekly 1,368.96; roster 10 is stored as 11-3/1,374.04 PF versus weekly 10-4/1,357.64; roster 12 is stored as 3-11 versus weekly 4-10. No score overrides were returned. The snapshot preserves both the aggregate and weekly inputs without inventing the reason for their difference.

The [November 28 odds investigation](../2026-11-28-playoff-odds/README.md) validated calculation agreement under the then-assumed seeding, not LFAS's governing rules. Its model agreement cannot validate the inherited PF berth or the old tiebreak.

Run the independent audit from the repository root:

```bash
python3 docs/investigations/2026-12-01-playoff-seeding/audit_seeding.py
```

It imports no application code, accesses no network or private files, and writes no files. It checks the full-season tiebreak, current Middling policy, higher-seed playoff tie handling, reviewed placements, original draft slots, known manual-entry exceptions and aggregate-score discrepancies.

The implementation and this audit are reviewed together in [PR #68](https://github.com/capncrockett/league-for-all-seasons/pull/68). The commissioner decisions are tracked in [issue #67](https://github.com/capncrockett/league-for-all-seasons/issues/67).
