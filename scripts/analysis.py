import json
import math
from pathlib import Path

import numpy as np
import pandas as pd

root = Path(__file__).resolve().parent
out = root / "results"
out.mkdir(exist_ok=True)


def load(f):
    return json.loads((root / f).read_text())


def save(d, f):
    d.to_csv(out / (f + ".csv"), index=False)


E = load("events.json")
# Match report abbreviations keyed by provider ID, independent of lineup order.
labels = {
    5201: "Ramos",
    5202: "Nacho",
    5207: "Ronaldo",
    5456: "Kovačić",
    5463: "Modrić",
    5539: "Casemiro",
    5552: "Marcelo",
    5574: "Kroos",
    5597: "Navas",
    5695: "James",
    5719: "Asensio",
    5721: "Carvajal",
    6399: "Bale",
    19677: "Benzema",
    5203: "Busquets",
    5211: "Alba",
    5213: "Piqué",
    5216: "Iniesta",
    5246: "Suárez",
    5470: "Rakitić",
    5492: "Umtiti",
    5503: "Messi",
    6379: "Roberto",
    6402: "Alcácer",
    10802: "Gomes",
    20055: "ter Stegen",
}
roster = {}
for t in load("lineups.json"):
    team = {220: "RMA", 217: "BAR"}[t["team_id"]]
    for p in t["lineup"]:
        if p["positions"]:
            pid = p["player_id"]
            roster[pid] = (team, p["jersey_number"], labels[pid], p["player_name"])
assert set(roster) == set(labels)


def box(a, b):
    return a >= 102 and 18 <= b <= 62


def player(e):
    return roster.get(e.get("player", {}).get("id"), ["", "", "", ""])[2]


events = []
freeze = []
for e in E:
    i = e["index"]
    typ = e["type"]["name"]
    p = e.get("pass", {})
    s = e.get("shot", {})
    x, y = e.get("location", [None, None])
    u, v = p.get("end_location", e.get("carry", s).get("end_location", [None, None]))[
        :2
    ]
    team = "RMA" if e["team"]["id"] == 220 else "BAR"
    ok = typ == "Pass" and "outcome" not in p
    events.append(
        {
            "idx": i,
            "uid": e["id"],
            "period": e["period"],
            "clock": f"{e['minute']:02d}:{e['second']:02d}",
            "minute": e["minute"],
            "second": e["second"],
            "pos": e["possession"],
            "team": team,
            "name": player(e),
            "action": typ,
            "x": x,
            "y": y,
            "u": u,
            "v": v,
            "receiver": player({"player": p.get("recipient", {})}),
            "completed": int(ok),
            "entry": int((ok or typ == "Carry") and box(u, v) and not box(x, y)),
            "key_pass": int("assisted_shot_id" in p),
            "xg": s.get("statsbomb_xg", 0),
            "outcome": s.get("outcome", p.get("outcome", {})).get("name", ""),
            "goal": int(s.get("outcome", {}).get("name") == "Goal"),
            "pattern": e["play_pattern"]["name"],
            "card": e.get("foul_committed", {}).get("card", {}).get("name", ""),
        }
    )
    for j in s.get("freeze_frame", []):
        a, b = j["location"]
        freeze.append(
            {
                "idx": i,
                "name": player(j),
                "side": "attack" if j["teammate"] else "defence",
                "keeper": j["position"]["id"] == 1,
                "x": a,
                "y": b,
                "distance_m": math.hypot((a - x) * 105 / 120, (b - y) * 68 / 80),
            }
        )
d = pd.DataFrame(events)
f = pd.DataFrame(freeze)
red = d.loc[d.card == "Red Card", "idx"].item()
goals = d[d.goal == 1].idx.tolist()
d["phase"] = np.searchsorted([goals[0], goals[1], goals[2], red, goals[3]], d.idx)
s = d[d.action == "Shot"].copy()
near = (
    f.query("side=='defence' and not keeper")
    .sort_values("distance_m")
    .drop_duplicates("idx")
    .set_index("idx")
)
s["nearest"] = s.idx.map(near.name)
s["gap_m"] = s.idx.map(near.distance_m)
s["cum_xg"] = s.groupby("team").xg.cumsum()
assert len(d) == 3667 and len(s) == 38 and s.goal.sum() == 5 and len(roster) == 26
players = []
for team, num, n, full in roster.values():
    g = d[d.name == n]
    players.append(
        {
            "team": team,
            "no": num,
            "name": n,
            "full": full,
            "passes": sum(g.action == "Pass"),
            "complete": g.completed.sum(),
            "shot_assists": g.key_pass.sum(),
            "carries": sum(g.action == "Carry"),
            "entries": g.entry.sum(),
            "pressures": sum(g.action == "Pressure"),
            "shots": sum(g.action == "Shot"),
            "xg": g.xg.sum(),
            "goals": g.goal.sum(),
            "snapshots": sum(f.name == n) + sum(g.action == "Shot"),
        }
    )
pl = pd.DataFrame(players)
assert pl.shots.sum() == 38 and pl.passes.sum() == 1025
sn = pd.DataFrame(load("data/Labels-v2.json")["annotations"])
cams = pd.DataFrame(load("data/Labels-cameras.json")["annotations"])
for z in [sn, cams]:
    z["half"] = z.gameTime.str[0].astype(int)
    z["seconds"] = z.position.astype(float) / 1000
key = sn[sn.label.isin(["Goal", "Red card"])].copy()
k = d[d.idx.isin(goals + [red])]
assert key.team.tolist() == k.team.map({"RMA": "home", "BAR": "away"}).tolist()
key["statsbomb_clock"] = k.clock.values
key["player"] = k.name.values
pairs = (
    d.query("completed==1 and receiver!=''")
    .groupby(["team", "name", "receiver"])
    .size()
    .reset_index(name="count")
    .sort_values("count", ascending=False)
)
h = (
    d.groupby(["phase", "team"])
    .agg(
        entries=("entry", "sum"),
        goals=("goal", "sum"),
        xg=("xg", "sum"),
        shots=("action", lambda g: sum(g == "Shot")),
        pressures=("action", lambda g: sum(g == "Pressure")),
    )
    .reset_index()
)
for keyname, df in {
    "events": d,
    "shots": s,
    "snapshots": f,
    "players": pl,
    "pairs": pairs,
    "phases": h,
    "soccernet": sn,
    "cameras": cams,
    "sync": key,
    "winner": d[d.pos == 183],
}.items():
    save(df, keyname)
if __name__ == "__main__":
    print(h.to_string(index=False))
    print(pl.drop(columns="full").to_string(index=False))
    print(pl.groupby("team").sum(numeric_only=True))
    print(pairs.head(10))
    print(len(f), red)
    print(s.groupby("team").xg.sum())
    print(s.groupby(["period", "team"]).xg.sum())
