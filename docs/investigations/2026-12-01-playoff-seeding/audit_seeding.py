#!/usr/bin/env python3
"""Replay owner-reviewed LFAS rules using archived public numeric API data.

No network, application imports, private source files, or file writes.
"""

import json
import sys
from collections import defaultdict
from pathlib import Path


def score(row):
    override = row.get("custom_points")
    return row["points"] if override is None else override


def points(roster):
    settings = roster["settings"]
    return settings["fpts"] + settings["fpts_decimal"] / 100


def weekly_scores(season, key):
    return {int(week): {row["roster_id"]: score(row) for row in rows}
            for week, rows in season[key].items()}


def break_ties(group, weekly, weeks):
    """Select the low-to-high-PF ladder winner, then repeat on the rest."""
    remaining = list(group)
    position = {r["roster_id"]: i for i, r in enumerate(group)}

    def meet(a, b):
        x, y = a["roster_id"], b["roster_id"]
        margin = sum((weekly[w][x] > weekly[w][y]) -
                     (weekly[w][x] < weekly[w][y]) for w in weeks)
        if margin:
            return a if margin > 0 else b
        if points(a) != points(b):
            return a if points(a) > points(b) else b
        # Exact equality retains input order; no archived case needs it.
        return min((a, b), key=lambda r: position[r["roster_id"]])

    ordered = []
    while remaining:
        ladder = sorted(remaining, key=lambda r: (points(r), -position[r["roster_id"]]))
        winner = ladder[0]
        for opponent in ladder[1:]:
            winner = meet(winner, opponent)
        ordered.append(winner)
        remaining.remove(winner)
    return ordered


def rank(rosters, weekly, weeks):
    groups = defaultdict(list)
    for roster in rosters:
        s = roster["settings"]
        groups[(-s["wins"], s["losses"], s["ties"])].append(roster)
    return [r for record in sorted(groups)
            for r in break_ties(groups[record], weekly, weeks)]


def candidates(season, week_limit=None):
    rosters = season["rosters"]
    weekly = weekly_scores(season, "regular_season_matchups")
    weeks = sorted(w for w in weekly if week_limit is None or w <= week_limit)
    ordered = rank(rosters, weekly, weeks)
    divisions = sorted({r["settings"]["division"] for r in rosters})
    winners = [rank([r for r in rosters if r["settings"]["division"] == division],
                    weekly, weeks)[0] for division in divisions]
    winners = rank(winners, weekly, weeks)
    winner_ids = {r["roster_id"] for r in winners}
    remainder = rank([r for r in rosters if r["roster_id"] not in winner_ids], weekly, weeks)
    adopted = winners + remainder
    first_five = adopted[:5]
    rest = [r for r in ordered if r not in first_five]
    pf_sixth = max(rest, key=points)
    return {
        "adopted": adopted,
        "PF-sixth counterfactual": first_five + [pf_sixth] + [r for r in rest if r != pf_sixth],
        "record-only counterfactual": ordered,
    }


def opening_matches(order, bracket):
    ids = [r["roster_id"] for r in order]
    first = [g for g in bracket if g["r"] == 1]
    observed = {frozenset((g["t1"], g["t2"])) for g in first}
    opening_teams = set().union(*observed)
    semis = [g for g in bracket if g["r"] == 2 and not g.get("p")]
    byes = {g[k] for g in semis for k in ("t1", "t2")} - opening_teams
    expected = {frozenset((ids[3], ids[4])), frozenset((ids[2], ids[5]))}
    return observed == expected and byes == set(ids[:2])


def replay(season, order, fixed_champ=False, middling_by_score=False):
    ids = [r["roster_id"] for r in order]
    original_seed = {rid: i for i, rid in enumerate(ids)}
    post = weekly_scores(season, "postseason_matchups")

    def game(a, b, week, seeds=original_seed):
        if post[week][a] == post[week][b]:
            return (a, b) if seeds[a] < seeds[b] else (b, a)
        return (a, b) if post[week][a] > post[week][b] else (b, a)

    first = [game(ids[3], ids[4], 15), game(ids[2], ids[5], 15)]
    survivors = sorted(ids[:2] + [g[0] for g in first], key=original_seed.get)
    pairs = ([(ids[0], first[0][0]), (ids[1], first[1][0])] if fixed_champ else
             [(survivors[0], survivors[3]), (survivors[1], survivors[2])])
    semis = [game(a, b, 16) for a, b in pairs]
    champ = [*game(semis[0][0], semis[1][0], 17),
             *game(semis[0][1], semis[1][1], 17)]
    # Original seeds order Middling: the two quarterfinal losers, then 7 and 8.
    # The older rule ranked each pair by its Week 15 scores instead.
    def by_score(rid):
        return (-post[15][rid], original_seed[rid])

    middling_order = by_score if middling_by_score else original_seed.get
    dropped = sorted([g[1] for g in first], key=middling_order)
    waiting = sorted(ids[6:8], key=middling_order)
    fresh = dropped + waiting
    middle_seed = {rid: i for i, rid in enumerate(fresh)}
    middle_pairs = [(fresh[0], fresh[3]), (fresh[1], fresh[2])]
    ms = [game(a, b, 16, middle_seed) for a, b in middle_pairs]
    middle = [*game(ms[0][0], ms[1][0], 17, middle_seed),
              *game(ms[0][1], ms[1][1], 17, middle_seed)]
    ts = [game(ids[8], ids[11], 16), game(ids[9], ids[10], 16)]
    toilet = [*game(ts[0][0], ts[1][0], 17), *game(ts[0][1], ts[1][1], 17)]
    return {"champ": champ, "middling": middle, "toilet": toilet,
            "middling_seeds": fresh, "middling_pairs": middle_pairs}


def record_discrepancies(season):
    totals = {r["roster_id"]: {"wins": 0, "losses": 0, "ties": 0, "pf": 0}
              for r in season["rosters"]}
    for rows in season["regular_season_matchups"].values():
        groups = defaultdict(list)
        for row in rows:
            groups[row["matchup_id"]].append(row)
        for pair in groups.values():
            if len(pair) != 2:
                raise ValueError("Expected two teams per regular-season matchup")
            for own, other in (pair, pair[::-1]):
                a, b = score(own), score(other)
                result = "wins" if a > b else "losses" if a < b else "ties"
                totals[own["roster_id"]][result] += 1
                totals[own["roster_id"]]["pf"] += a
    differences = []
    for roster in season["rosters"]:
        rid, stored = roster["roster_id"], roster["settings"]
        calculated = totals[rid]
        if (any(stored[k] != calculated[k] for k in ("wins", "losses", "ties")) or
                abs(points(roster) - calculated["pf"]) > 0.011):
            differences.append(rid)
    return differences


def main():
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("sleeper-evidence.json")
    data = json.loads(path.read_text())
    reviewed = data["owner_reviewed_placements"]["seasons"]
    for season in sorted(data["seasons"], key=lambda s: s["league"]["season"]):
        year = season["league"]["season"]
        weeks = weekly_scores(season, "regular_season_matchups")
        if sorted(weeks) != list(range(1, 15)):
            raise ValueError("Historical replay requires all fourteen regular-season weeks")
        orders = candidates(season)
        order = orders["adopted"]
        result = replay(season, order)
        print(f"{year}: adopted seeds 1-12 = {[r['roster_id'] for r in order]}")
        for label, expected in reviewed[year].items():
            if result[label] != expected:
                raise AssertionError(f"{year} {label}: {result[label]} != reviewed {expected}")
            print(f"  {label} finishes: {result[label]}; reviewed result matches")
        print(f"  Middling order: {result['middling_seeds']}; pairs: {result['middling_pairs']}")
        written_alternative = replay(season, order, middling_by_score=True)
        print("  Ordering Middling by Week 15 scores changes archived pairs="
              f"{written_alternative['middling_pairs'] != result['middling_pairs']}")
        for label, choice in orders.items():
            print(f"  {label}: platform opening pairs/byes match="
                  f"{opening_matches(choice, season['winners_bracket'])}")
        fixed = replay(season, order, fixed_champ=True)
        print(f"  Fixed Champ routing preserves champion/runner-up={fixed['champ'][:2] == result['champ'][:2]}")
        draft = season["following_rookie_draft"]
        slots = {int(k): v for k, v in draft["slot_to_roster_id"].items()}
        expected_slots = {12-i: rid for i, rid in enumerate(result["champ"])}
        expected_slots.update({5+i: rid for i, rid in enumerate(result["middling"])})
        mismatches = [slot for slot in sorted(expected_slots) if slots[slot] != expected_slots[slot]]
        known = {"2023": [9, 10], "2024": [7, 8], "2025": []}[year]
        if mismatches != known:
            raise AssertionError(f"Unexpected original draft-slot differences: {year}: {mismatches}")
        print(f"  Known manual draft-entry differences: {mismatches}")
        if set(result["toilet"]) != {slots[k] for k in range(1, 5)}:
            raise AssertionError("Lottery franchise group differs from the bottom four")
        traded = sum(p["round"] == 1 and slots[p["draft_slot"]] != p["roster_id"]
                     for p in draft["picks"])
        print(f"  Lottery group matches; traded first-round recipients ignored: {traded}")
        print(f"  Aggregate record/PF discrepancies by roster: {record_discrepancies(season)}")
        if year == "2023":
            # Week 14 belongs to this season; omitting it leaves the input incomplete.
            without_final_week = candidates(season, week_limit=13)["adopted"]
            print("  Incomplete 2023 season (Week 14 omitted), seeds 1-6: "
                  f"{[r['roster_id'] for r in without_final_week[:6]]}")
        print()
    print("PASS: all owner-reviewed outcomes replay; only the two known draft-entry inversions remain.")


if __name__ == "__main__":
    main()
