"""Audit coaching rule trigger base rates across 120 matches and YOLO preview sensitivity."""

import json
import math

import numpy as np
import pandas as pd
from fetch import CACHE, ROOT, cohort
from train import features, seconds

RULE_LABELS = {
    "all": "All 10-min windows (baseline)",
    "down": "One fewer player (red card)",
    "dominant_lane_ge2": "2+ entries in one dominant lane",
    "them_high_or_shots": "2+ flagged passes or 3+ shots conceded",
    "lead_neg": "Trailing on scoreboard",
    "lead_pos_late": "Leading late (75'+)",
    "us_entries_no_shot": "2+ box entries with 0 shots",
    "us_low_entries": "Under 2 attacking entries",
    "us_entries_ge2": "2+ attacking entries",
}


def box(a, b):
    return a >= 102 and 18 <= b <= 62


def audit_rules():
    """Measure rule trigger frequency and descriptive next-5-min rates over 120 matches."""
    games = cohort()
    model = json.loads((ROOT / "data/model.json").read_text())
    w_s = np.array(model["weights"])
    b_s = float(model["intercept"])

    counts = {k: [0, 0, 0, 0, 0] for k in RULE_LABELS}
    for g in games:
        events = json.loads((CACHE / f"{g['id']}.json").read_text())
        tids = sorted({e["team"]["id"] for e in events if "team" in e})
        if len(tids) != 2:
            continue
        h1_end = max((seconds(e) for e in events if e["period"] == 1), default=2700.0)
        parsed = []
        for e in events:
            typ = e["type"]["name"]
            tid = e["team"]["id"]
            avail = (
                (h1_end if e["period"] == 2 else 0.0)
                + seconds(e)
                + float(e.get("duration") or 0)
            )
            goal = int(
                typ == "Shot"
                and e.get("shot", {}).get("outcome", {}).get("name") == "Goal"
            )
            red = int(
                e.get("foul_committed", {}).get("card", {}).get("name") == "Red Card"
                or e.get("bad_behaviour", {}).get("card", {}).get("name") == "Red Card"
            )
            entry, v_end, risk = 0, None, 0.0
            if typ in ("Pass", "Carry"):
                x, y = e["location"][:2]
                end_loc = (
                    e["pass"]["end_location"]
                    if typ == "Pass"
                    else e["carry"]["end_location"]
                )
                u, v = end_loc[:2]
                ok = typ == "Pass" and "outcome" not in e["pass"]
                if (ok or typ == "Carry") and box(u, v) and not box(x, y):
                    entry, v_end = 1, v
                if ok:
                    fv = features(x, y, u, v)
                    risk = 1.0 / (1.0 + math.exp(-(float(np.dot(fv, w_s)) + b_s)))
            parsed.append((avail, tid, typ, goal, red, entry, v_end, risk))

        max_t = max(r[0] for r in parsed)
        for now in range(300, int(max_t) - 300, 60):
            past = [r for r in parsed if r[0] <= now]
            loc = [r for r in past if r[0] > now - 600]
            fut = [r for r in parsed if now < r[0] <= now + 300]
            late = now >= h1_end + 1800
            for us_id in tids:
                them_id = tids[1] if us_id == tids[0] else tids[0]
                us_score = sum(r[3] for r in past if r[1] == us_id)
                them_score = sum(r[3] for r in past if r[1] == them_id)
                us_reds = sum(r[4] for r in past if r[1] == us_id)
                them_reds = sum(r[4] for r in past if r[1] == them_id)
                us_loc = [r for r in loc if r[1] == us_id]
                them_loc = [r for r in loc if r[1] == them_id]
                us_entries = sum(r[5] for r in us_loc)
                them_entries = [r for r in them_loc if r[5]]
                lanes = [0, 0, 0]
                for r in them_entries:
                    lanes[0 if r[6] < 32 else 1 if r[6] <= 48 else 2] += 1
                max_lane = max(lanes)
                us_shots = sum(1 for r in us_loc if r[2] == "Shot")
                them_shots = sum(1 for r in them_loc if r[2] == "Shot")
                them_high = sum(1 for r in them_loc if r[7] >= 0.2)
                lead = us_score - them_score
                flags = {
                    "all": True,
                    "down": us_reds > them_reds,
                    "dominant_lane_ge2": max_lane >= 2 and lanes.count(max_lane) == 1,
                    "them_high_or_shots": them_high >= 2 or them_shots >= 3,
                    "lead_neg": lead < 0,
                    "lead_pos_late": lead > 0 and late,
                    "us_entries_no_shot": us_shots == 0 and us_entries >= 2,
                    "us_low_entries": us_entries < 2 and now > 240,
                    "us_entries_ge2": us_entries >= 2,
                }
                fu_us_sh = sum(1 for r in fut if r[1] == us_id and r[2] == "Shot")
                fu_th_sh = sum(1 for r in fut if r[1] == them_id and r[2] == "Shot")
                fu_us_en = sum(r[5] for r in fut if r[1] == us_id)
                fu_th_en = sum(r[5] for r in fut if r[1] == them_id)
                for k, active in flags.items():
                    if active:
                        c = counts[k]
                        c[0] += 1
                        c[1] += fu_us_sh
                        c[2] += fu_th_sh
                        c[3] += fu_us_en
                        c[4] += fu_th_en

    total = counts["all"][0]
    return {
        "matches": len(games),
        "windows": total,
        "rules": [
            {
                "key": k,
                "label": RULE_LABELS[k],
                "windows": counts[k][0],
                "share": counts[k][0] / total,
                "next5mUsShots": counts[k][1] / counts[k][0],
                "next5mThemShots": counts[k][2] / counts[k][0],
                "next5mUsEntries": counts[k][3] / counts[k][0],
                "next5mThemEntries": counts[k][4] / counts[k][0],
            }
            for k in RULE_LABELS
            if counts[k][0] > 0
        ],
    }


def audit_cv():
    """Audit shipped YOLO11s preview detections and threshold sensitivity."""
    pv = pd.read_csv(ROOT / "data/previews.csv")
    dt = pd.read_csv(ROOT / "data/detections.csv")
    dt["h"] = dt["y2"] - dt["y1"]
    merged = dt.merge(pv[["sample", "grass_share"]], on="sample")
    thresholds = []
    total_boxes = len(dt)
    total_cand = int(dt["pitch_candidate"].sum())
    for thr in [0.25, 0.40, 0.50, 0.65, 0.75]:
        sub = dt[dt["confidence"] >= thr]
        c_sub = sub[sub["pitch_candidate"] == 1]
        thresholds.append(
            {
                "confidence": thr,
                "boxes": int(len(sub)),
                "boxShare": float(len(sub) / total_boxes),
                "candidates": int(len(c_sub)),
                "candidateShare": float(len(c_sub) / total_cand),
                "medianHeightPx": float(c_sub["h"].median()) if len(c_sub) else 0.0,
            }
        )
    return {
        "frames": int(len(pv)),
        "pitchFrames": int((pv["grass_share"] > 0.38).sum()),
        "nonPitchFrames": int((pv["grass_share"] <= 0.38).sum()),
        "boxes": total_boxes,
        "candidates": total_cand,
        "rejected": total_boxes - total_cand,
        "rejectedNonGreenFrame": int((merged["grass_share"] <= 0.38).sum()),
        "rejectedHeight": int(((dt["h"] < 5) | (dt["h"] > 55)).sum()),
        "framesOver22Candidates": int((pv["candidates"] > 22).sum()),
        "thresholds": thresholds,
    }


def main():
    out = {"rules": audit_rules(), "cv": audit_cv()}
    (ROOT / "data/audit.json").write_text(json.dumps(out, indent=2) + "\n")
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
