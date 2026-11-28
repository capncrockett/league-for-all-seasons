"""Independent check of LFAS playoff/bye odds on live Sleeper data.

Written from the model description, not by translating the TypeScript:
weekly score ~ Normal(mean shrunk 2 league-average weeks toward the league
mean, sd = max(own sd, half the league sd)), floored at 0. Seeds: division
winners (in standings order), then best records through seed 5, then the
highest points-for left, then the rest. Standings: wins, then points-for.
"""
import json, sys, random, statistics as st
from pathlib import Path

data = Path(sys.argv[1])
runs = int(sys.argv[2]) if len(sys.argv) > 2 else 20000
league = json.loads((data / 'league.json').read_text())
rosters = json.loads((data / 'rosters.json').read_text())
users = {u['user_id']: u for u in json.loads((data / 'users.json').read_text())}
reg_weeks = league['settings']['playoff_week_start'] - 1

def name(r):
    u = users.get(r['owner_id'], {})
    return (u.get('metadata') or {}).get('team_name') or u.get('display_name') or str(r['roster_id'])

teams = {}
for r in rosters:
    s = r['settings']
    teams[r['roster_id']] = dict(
        name=name(r), wins=s['wins'], gp=s['wins'] + s['losses'] + s.get('ties', 0),
        pf=s['fpts'] + s.get('fpts_decimal', 0) / 100, div=s.get('division'), scores=[])
done = max(t['gp'] for t in teams.values())
remaining = []
for w in range(1, reg_weeks + 1):
    rows = json.loads((data / f'm{w}.json').read_text())
    by_mid = {}
    for row in rows:
        if row.get('matchup_id') is None:
            continue
        by_mid.setdefault(row['matchup_id'], []).append(row)
        if w <= done:
            pts = row['custom_points'] if isinstance(row.get('custom_points'), (int, float)) else row['points']
            teams[row['roster_id']]['scores'].append(pts)
    if w > done:
        remaining += [(a['roster_id'], b['roster_id']) for a, b in (v for v in by_mid.values() if len(v) == 2)]

assert all(len(t['scores']) == t['gp'] for t in teams.values()), 'missing completed scores'
all_scores = [x for t in teams.values() for x in t['scores']]
lm, lsd = st.mean(all_scores), st.stdev(all_scores)
for t in teams.values():
    n = len(t['scores'])
    t['mu'] = (n * st.mean(t['scores']) + 2 * lm) / (n + 2)
    t['sd'] = max(st.stdev(t['scores']), lsd / 2)

# Current standings order breaks exact ties, like the page's base rank.
base = sorted(teams, key=lambda i: (-teams[i]['wins'], -teams[i]['pf']))
base_rank = {i: k for k, i in enumerate(base)}

def seed(wins, pf):
    order = sorted(teams, key=lambda i: (-wins[i], -pf[i], base_rank[i]))
    seeds, taken = [], set()
    for i in order:
        d = teams[i]['div']
        if d is not None and d not in taken:
            taken.add(d); seeds.append(i)
    for i in order:
        if len(seeds) >= 5: break
        if i not in seeds: seeds.append(i)
    rest = [i for i in order if i not in seeds]
    if rest:
        best_pf = max(rest, key=lambda i: pf[i]); seeds.append(best_pf)
    seeds += [i for i in order if i not in seeds]
    return seeds

rng = random.Random(7)
playoff = {i: 0 for i in teams}; bye = {i: 0 for i in teams}
for _ in range(runs):
    wins = {i: t['wins'] for i, t in teams.items()}
    pf = {i: t['pf'] for i, t in teams.items()}
    for a, b in remaining:
        sa = max(0.0, rng.gauss(teams[a]['mu'], teams[a]['sd']))
        sb = max(0.0, rng.gauss(teams[b]['mu'], teams[b]['sd']))
        pf[a] += sa; pf[b] += sb
        wins[a if sa >= sb else b] += 1
    for k, i in enumerate(seed(wins, pf)):
        if k < 6: playoff[i] += 1
        if k < 2: bye[i] += 1

print(f'completed weeks {done}, remaining games {len(remaining)}, runs {runs}')
for i in base:
    print(f"{teams[i]['name']}\t{100*playoff[i]/runs:.1f}\t{100*bye[i]/runs:.1f}")
