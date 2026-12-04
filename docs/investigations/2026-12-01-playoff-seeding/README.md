# Owner-reviewed playoff rules and historical replay

Updated December 4, 2026. This audit records the owner's adopted rules and the decisions still with the commissioners. It supersedes the earlier assumption that total points alone broke records and that Middling followed original playoff seeds.

## Evidence and publication boundary

Calculations use archived **public Sleeper API data** for 2023-2025: league settings, numeric roster standings, weekly scores, both platform brackets, and the following rookie draft's original slots and trade records. The [snapshot](sleeper-evidence.json) excludes account IDs, display names and player lists.

The owner also supplied league records that are **not published**. This write-up summarizes what they establish in our own words. It contains no source-file citations, quotations, member identities or source reproductions. The public record of the owner's decisions is [issue #65's rule reconciliation](https://github.com/capncrockett/league-for-all-seasons/issues/65#issuecomment-7337679257), with the earlier [manual-entry and current-practice clarification](https://github.com/capncrockett/league-for-all-seasons/issues/65#issuecomment-7337269670). The local agent board is not part of the repository.

Platform brackets are observations, not the authority for LFAS placement: platforms do not represent the custom Middling structure reliably. Following-year draft slots are useful independent constraints, but two known manual-entry errors must not be turned into invented league rules. Original slot ownership is taken from `slot_to_roster_id`; a pick's `roster_id` is its recipient after trades.

## Current adopted rules

### Qualification and record tiebreaks

- Keep the three division winners in seeds 1-3, ordered by record, until the commissioners resolve the older record-only seeding rule. The remaining teams occupy seeds 4-12 by record. The first six qualify; there is no points-for-only berth.
- Break equal records by comparing the tied teams' scores **in every regular-season week**, even when they were not scheduled against each other. The team with more higher-scoring weeks ranks first. This is not ordinary scheduled head-to-head.
- For three tied teams, compare the two with the lowest total points first, then compare that winner with the highest-scoring team. Total points settle an equal weekly comparison.
- After selecting the highest-ranked team, apply the procedure again to those left. The adopted implementation extends the low-to-high-points ladder to larger groups.
- Use the whole regular season: thirteen weeks through 2020, fourteen since 2021. The tiebreak rule stayed the same when the schedule expanded.
- Apply the tiebreak within the group competing for the same result: a division title, the ordering of division winners, or the remaining seeds. A completely unresolved equality can retain a stable display order; no archived replay needs that final technical fallback.

### Champ Bowl

Week 15 is 4 vs 5 and 3 vs 6, with byes for 1 and 2. The Week 16 survivors are reseeded so the highest original seed plays the lowest. Week 17 determines the champion and runner-up, plus third and fourth. The original rookie picks are 1.12, 1.11, 1.10 and 1.09 respectively. A tied playoff game advances the higher seed.

### Middling Bowl

The two Champ quarterfinal losers join original seeds 7 and 8. **Rank the two quarterfinal losers by their Week 15 scores**, giving them fresh Middling seeds 1 and 2; equal scores use the better original seed. Until the commissioners decide otherwise, original seed 7 stays Middling 3 and original seed 8 stays Middling 4: their Week 15 scores do not swap them.

Week 16 is fresh 1 vs 4 and 2 vs 3. The Week 17 winners' game determines picks 1.05/1.06, and the losers' game determines 1.07/1.08. Winning earns the earlier pick.

Both score-based seeding and the previously inferred original-seed rule happen to produce the same archived pairings. That coincidence did not uniquely establish the original-seed rule; the owner adopted the score-based rule for the quarterfinal losers.

### Toilet Bowl and calendar

Keep the current schedule: original seeds 9-12 do not play a meaningful Toilet game in Week 15. Week 16 is 9 vs 12 and 10 vs 11. Week 17 winners play for ninth/tenth, and losers for eleventh/twelfth. Their finish determines priority in the draft lottery, not a guaranteed draft pick. Current ticket counts remain **15/8/5/3** pending the commissioners' decision. The proposed bonus entry is not part of the active rule set yet.

In 2021, when the NFL expanded to an **18-week regular season**, LFAS extended its regular season from thirteen to fourteen weeks and moved the playoffs from Weeks 14-16 to Weeks 15-17. The 2018 constitution still shows the earlier calendar. NFL Week 18 is outside this playoff bracket. The Toilet Bowl now uses the last two playoff weeks rather than the first two described in the older rules.

## Decisions still with the commissioners

| Topic              | Current practice retained                     | Alternative or unresolved point                                                                       |
| ------------------ | --------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Division priority  | Division winners occupy seeds 1-3.            | Older rules guaranteed a berth but seeded all qualifiers by record.                                   |
| Lottery weights    | 15/8/5/3 entries by Toilet finish.            | Older rules used 15/11/8/6.                                                                           |
| Lottery bonus      | No additional entry is counted yet.           | The owner wants to restore one entry for a Toilet team that outscores the champion in the final week. |
| Toilet weeks       | Week 15 idle; rounds in Weeks 16-17.          | Older rules placed the rounds in the first two playoff weeks.                                         |
| Original seeds 7/8 | Keep their relative order in Middling.        | Older rules compared their first-week playoff scores to rank Middling 3/4.                            |
| Calendar/version   | Use the present fourteen-week fantasy season. | Update the old schedule references and confirm whether any later governing amendments exist.          |

These questions do not authorize adopting every older rule automatically. The owner explicitly requested current practice wherever the versions differ while the commissioners decide.

## Public-data replay

The archived adopted seed orders are below. Every ID is a numeric public roster ID; it identifies the franchise across those linked seasons.

| Season | League ID           | Adopted seeds 1-8        | Fresh Middling seeds 1-4 |
| ------ | ------------------- | ------------------------ | ------------------------ |
| 2023   | 980544337282936832  | 1, 7, 6, 2, 10, 12, 5, 4 | 6, 10, 5, 4              |
| 2024   | 1076231811723808768 | 10, 2, 8, 5, 1, 9, 6, 7  | 8, 5, 6, 7               |
| 2025   | 1225292474453336064 | 10, 9, 6, 8, 5, 2, 1, 12 | 8, 2, 1, 12              |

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

The implementation and this audit are reviewed together in [PR #68](https://github.com/capncrockett/league-for-all-seasons/pull/68). Pending commissioner decisions are tracked in [issue #67](https://github.com/capncrockett/league-for-all-seasons/issues/67). The construction notices remain until those decisions are settled.
