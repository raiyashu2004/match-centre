"""Regenerate the dashboard input after running analysis.py."""

import json
from pathlib import Path

import pandas as pd

here = Path(__file__).resolve().parent


def load(n):
    return pd.read_csv(here / "results" / (n + ".csv"))


events = load("events").drop(columns=["uid"])
raw = json.loads((here / "events.json").read_text())
players = load("players")
roster = {x.full: x.name for x in players.itertuples()}
idname = {e["player"]["id"]: roster[e["player"]["name"]] for e in raw if "player" in e}
starts = {
    idname[x["player"]["id"]]: x["position"]["name"]
    for e in raw[:2]
    for x in e["tactics"]["lineup"]
}
info = {}
for e in raw:
    if not "player" in e:
        continue
    name = idname[e["player"]["id"]]
    if name not in info and e.get("position"):
        info[name] = e["position"]["name"]
    if e.get("substitution"):
        events.loc[events.idx == e["index"], "receiver"] = roster[
            e["substitution"]["replacement"]["name"]
        ]
    if e.get("bad_behaviour"):
        events.loc[events.idx == e["index"], "card"] = e["bad_behaviour"]["card"][
            "name"
        ]
    if e.get("shot"):
        events.loc[events.idx == e["index"], "body"] = e["shot"]["body_part"]["name"]
players["role"] = players.name.map(info)
players["starter"] = players.name.isin(starts)
events = events.merge(load("shots")[["idx", "nearest", "gap_m"]], how="left")
events["time"] = events.minute * 60 + events.second + (events.period - 1) * 147
events = events.drop(columns=["minute", "second"])


def pack(df):
    return json.loads(df.to_json(orient="split", index=False, double_precision=10))


# The event feed stores start times. Use completion timestamps in the replay.
def received(e):
    h, m, s = map(float, e["timestamp"].split(":"))
    elapsed = h * 3600 + m * 60 + s
    return (2847 if e["period"] == 2 else 0) + elapsed + (e.get("duration") or 0)


assert [e["index"] for e in raw] == list(events.idx)
events["available"] = [round(received(e), 6) for e in raw]
dataset = {
    "events": pack(events),
    "players": pack(players),
    "snap": pack(load("snapshots").round(3)),
    "sync": pack(load("sync")),
}
(here.parent / "data/match.json").write_text(
    json.dumps(dataset, separators=(",", ":"), ensure_ascii=False)
)
