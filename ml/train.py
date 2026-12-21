"""Fit pass-to-shot and pass-completion classifiers with chronological match splitting."""

import itertools
import json
import math
from collections import defaultdict

import numpy as np
from fetch import CACHE, ROOT, cohort
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    log_loss,
    roc_auc_score,
)
from sklearn.preprocessing import StandardScaler

TRAIN_GAMES = 80
COHORT_GAMES = 120

FEATURES = [
    "end_x",
    "width_from_centre",
    "distance_to_goal",
    "goal_angle",
    "forward_gain",
    "pass_length",
    "into_box_area",
    "central_final_third",
    "switch",
    "cutback_shape",
    "forward_positive",
    "pass_angle",
    "log_pass_length",
    "forward_x_length",
]


def goal_angle(u, v):
    """Viewing angle (radians) subtended by the 7.32 m goal mouth from (u, v)."""
    dx = max(0.0, (120.0 - u) * 0.875)
    dy = abs(v - 40.0) * 0.85
    return math.atan2(7.32 * dx, dx * dx + dy * dy - 3.66 * 3.66)


def features(x, y, u, v):
    """Mirror-invariant geometric features observable at pass attempt / completion."""
    dx = (u - x) * 0.875
    dy = abs(v - y) * 0.85
    fwd = u - x
    plen = math.hypot(dx, dy)
    fwd_pos = max(0.0, fwd)
    return [
        u,
        abs(v - 40),
        math.hypot((120 - u) * 0.875, (v - 40) * 0.85),
        goal_angle(u, v),
        fwd,
        plen,
        int(u >= 102 and 18 <= v <= 62),
        int(u >= 80 and abs(v - 40) <= 12),
        int(abs(y - v) >= 32),
        int(x >= 102 and u < x and abs(v - 40) < abs(y - 40)),
        fwd_pos,
        math.atan2(dy, dx),
        math.log1p(plen),
        fwd_pos * plen,
    ]


def seconds(e):
    h, m, s = map(float, e["timestamp"].split(":"))
    return h * 3600 + m * 60 + s


def rows(events):
    """Yield (features, shot_within_10s) for completed passes; rebounds count once."""
    shots = defaultdict(list)

    def key(e):
        return (e["period"], e["possession"], e["team"]["id"])

    for e in events:
        if e["type"]["name"] == "Shot":
            shots[key(e)].append((e["index"], seconds(e)))
    for e in events:
        if e["type"]["name"] != "Pass" or "outcome" in e["pass"]:
            continue
        t = seconds(e) + e["duration"]
        outcome = any(i > e["index"] and 0 <= st - t <= 10 for i, st in shots[key(e)])
        yield features(*e["location"], *e["pass"]["end_location"][:2]), int(outcome)


def completion_rows(events):
    """Yield (features, completed) for all attempted passes."""
    for e in events:
        if e["type"]["name"] == "Pass":
            yield features(*e["location"], *e["pass"]["end_location"][:2]), int(
                "outcome" not in e["pass"]
            )


def sample(games, extractor):
    """Extract stacked feature matrix, binary target vector, and match group IDs."""
    xs, ys, groups = [], [], []
    for g in games:
        events = json.loads((CACHE / f"{g['id']}.json").read_text())
        for feat, label in extractor(events):
            xs.append(feat)
            ys.append(label)
            groups.append(g["id"])
    return np.array(xs), np.array(ys), np.array(groups)


def context_sample(games):
    """Extract geometry + kick-time event context for ceiling benchmarking."""
    xa, yc, xs, ys = [], [], [], []
    for g in games:
        events = json.loads((CACHE / f"{g['id']}.json").read_text())
        shots = defaultdict(list)
        for e in events:
            if e["type"]["name"] == "Shot":
                shots[(e["period"], e["possession"], e["team"]["id"])].append(
                    (e["index"], seconds(e))
                )
        for e in events:
            if e["type"]["name"] != "Pass":
                continue
            p = e["pass"]
            f = features(*e["location"], *p["end_location"][:2])
            dur = max(0.05, float(e.get("duration") or 0.5))
            hname = p.get("height", {}).get("name", "")
            row = f + [
                int(bool(e.get("under_pressure", False))),
                int(hname == "High Pass"),
                int(hname == "Low Pass"),
                int(bool(p.get("cross", False))),
                int(bool(p.get("through_ball", False))),
                f[5] / dur,
            ]
            comp = int("outcome" not in p)
            xa.append(row)
            yc.append(comp)
            if comp:
                t = seconds(e) + float(e.get("duration") or 0)
                key = (e["period"], e["possession"], e["team"]["id"])
                out = any(
                    i > e["index"] and 0 <= st - t <= 10 for i, st in shots[key]
                )
                xs.append(row)
                ys.append(int(out))
    return np.array(xa), np.array(yc), np.array(xs), np.array(ys)


def metrics(y, score):
    return {
        "n": int(len(y)),
        "positives": int(y.sum()),
        "baseRate": float(y.mean()),
        "auc": float(roc_auc_score(y, score)),
        "ap": float(average_precision_score(y, score)),
        "brier": float(brier_score_loss(y, score)),
        "logloss": float(log_loss(y, score)),
    }


def calibration_bins(y, score, edges):
    bins = []
    for lo, hi in itertools.pairwise(edges):
        mask = (score >= lo) & (score < hi)
        if mask.any():
            bins.append(
                {
                    "lo": lo,
                    "hi": min(hi, 1),
                    "count": int(mask.sum()),
                    "predicted": float(score[mask].mean()),
                    "observed": float(y[mask].mean()),
                }
            )
    return bins


def fit_logistic(X_tr, y_tr, X_te):
    """Standardize on train, fit L2 logistic regression, and fold scaling into weights."""
    scale = StandardScaler().fit(X_tr)
    model = LogisticRegression(C=1, max_iter=2000, solver="lbfgs").fit(
        scale.transform(X_tr), y_tr
    )
    score = model.predict_proba(scale.transform(X_te))[:, 1]
    weights = model.coef_[0] / scale.scale_
    intercept = model.intercept_[0] - weights @ scale.mean_
    assert np.allclose(score, 1 / (1 + np.exp(-X_te @ weights - intercept)))
    return weights, float(intercept), model.coef_[0], score


def cluster_ci(y, score, groups, ref_score=None, n_boot=500, seed=42):
    """Match-clustered bootstrap 95% intervals (and paired deltas vs ref_score)."""
    rng = np.random.default_rng(seed)
    uniq = np.unique(groups)
    idx_by_group = [np.where(groups == g)[0] for g in uniq]
    stats = defaultdict(list)
    deltas = defaultdict(list)
    for _ in range(n_boot):
        pick = rng.integers(0, len(uniq), size=len(uniq))
        idx = np.concatenate([idx_by_group[i] for i in pick])
        yb, pb = y[idx], score[idx]
        auc = roc_auc_score(yb, pb)
        ap = average_precision_score(yb, pb)
        brier = brier_score_loss(yb, pb)
        ll = log_loss(yb, pb)
        stats["auc"].append(auc)
        stats["ap"].append(ap)
        stats["brier"].append(brier)
        stats["logloss"].append(ll)
        if ref_score is not None:
            rb = ref_score[idx]
            deltas["auc"].append(auc - roc_auc_score(yb, rb))
            deltas["ap"].append(ap - average_precision_score(yb, rb))
            deltas["brier"].append(brier - brier_score_loss(yb, rb))
            deltas["logloss"].append(ll - log_loss(yb, rb))
    pct_band = lambda d: {
        k: [float(np.percentile(v, 2.5)), float(np.percentile(v, 97.5))]
        for k, v in d.items()
    }
    return pct_band(stats), (pct_band(deltas) if ref_score is not None else None)


def ablation_table(X_tr, y_tr, X_te, y_te, std_coefs, base_score):
    """Leave-one-feature-out test-set deltas relative to the full logistic model."""
    base_auc = roc_auc_score(y_te, base_score)
    base_ap = average_precision_score(y_te, base_score)
    base_brier = brier_score_loss(y_te, base_score)
    out = []
    for i, name in enumerate(FEATURES):
        cols = [j for j in range(len(FEATURES)) if j != i]
        _, _, _, pi = fit_logistic(X_tr[:, cols], y_tr, X_te[:, cols])
        out.append(
            {
                "feature": name,
                "stdCoef": float(std_coefs[i]),
                "deltaAuc": float(roc_auc_score(y_te, pi) - base_auc),
                "deltaAp": float(average_precision_score(y_te, pi) - base_ap),
                "deltaBrier": float(brier_score_loss(y_te, pi) - base_brier),
            }
        )
    return out


def train():
    games = cohort()
    assert len(games) == COHORT_GAMES and len({x["id"] for x in games}) == COHORT_GAMES
    assert all(g["date"] < "2017-04-23" and g["id"] != 267569 for g in games)
    assert games == sorted(games, key=lambda g: (g["date"], g["id"]))

    tr_games, te_games = games[:TRAIN_GAMES], games[TRAIN_GAMES:]

    # 1. Pass-to-shot model (conditional on pass completion)
    Xs_tr, ys_tr, _ = sample(tr_games, rows)
    Xs_te, ys_te, ms_te = sample(te_games, rows)
    s_weights, s_intercept, s_std_coefs, s_score = fit_logistic(Xs_tr, ys_tr, Xs_te)

    dist_col = FEATURES.index("distance_to_goal")
    dist_model = LogisticRegression(max_iter=1000).fit(Xs_tr[:, [dist_col]], ys_tr)
    dist_score = dist_model.predict_proba(Xs_te[:, [dist_col]])[:, 1]

    s_hgbt = HistGradientBoostingClassifier(
        max_iter=200, max_depth=4, learning_rate=0.05, random_state=42
    ).fit(Xs_tr, ys_tr)
    s_hgbt_score = s_hgbt.predict_proba(Xs_te)[:, 1]

    s_ci, s_delta_ci = cluster_ci(ys_te, s_score, ms_te, ref_score=dist_score)
    s_ablation = ablation_table(Xs_tr, ys_tr, Xs_te, ys_te, s_std_coefs, s_score)

    alerts = s_score >= 0.2
    hit_count = int(ys_te[alerts].sum())

    # 2. Pass-completion model (all attempted passes)
    Xc_tr, yc_tr, _ = sample(tr_games, completion_rows)
    Xc_te, yc_te, mc_te = sample(te_games, completion_rows)
    c_weights, c_intercept, _, c_score = fit_logistic(Xc_tr, yc_tr, Xc_te)

    len_col = FEATURES.index("pass_length")
    len_model = LogisticRegression(max_iter=1000).fit(Xc_tr[:, [len_col]], yc_tr)
    len_score = len_model.predict_proba(Xc_te[:, [len_col]])[:, 1]

    c_hgbt = HistGradientBoostingClassifier(
        max_iter=200, max_depth=4, learning_rate=0.05, random_state=42
    ).fit(Xc_tr, yc_tr)
    c_hgbt_score = c_hgbt.predict_proba(Xc_te)[:, 1]

    c_ci, _ = cluster_ci(yc_te, c_score, mc_te)

    # 3. Context-augmented ceiling benchmark (geometry + pressure, height, cross, speed)
    Xca_tr, ycc_tr, Xcs_tr, ycs_tr = context_sample(tr_games)
    Xca_te, ycc_te, Xcs_te, ycs_te = context_sample(te_games)
    _, _, _, sc_lr = fit_logistic(Xcs_tr, ycs_tr, Xcs_te)
    sc_hgbt = (
        HistGradientBoostingClassifier(
            max_iter=200, max_depth=4, learning_rate=0.05, random_state=42
        )
        .fit(Xcs_tr, ycs_tr)
        .predict_proba(Xcs_te)[:, 1]
    )
    _, _, _, cc_lr = fit_logistic(Xca_tr, ycc_tr, Xca_te)
    cc_hgbt = (
        HistGradientBoostingClassifier(
            max_iter=200, max_depth=4, learning_rate=0.05, random_state=42
        )
        .fit(Xca_tr, ycc_tr)
        .predict_proba(Xca_te)[:, 1]
    )

    info = {
        "alert": {
            "threshold": 0.2,
            "count": int(alerts.sum()),
            "hits": hit_count,
            "precision": float(hit_count / alerts.sum()),
            "recall": float(hit_count / ys_te.sum()),
        },
        "name": "Pass to shot",
        "version": 2,
        "features": FEATURES,
        "weights": s_weights.tolist(),
        "intercept": s_intercept,
        "trainGames": [g["id"] for g in tr_games],
        "testGames": [g["id"] for g in te_games],
        "trainN": int(len(ys_tr)),
        "trainBase": float(ys_tr.mean()),
        "test": metrics(ys_te, s_score),
        "constant": metrics(ys_te, np.full(len(ys_te), ys_tr.mean())),
        "distance": metrics(ys_te, dist_score),
        "hgbt": metrics(ys_te, s_hgbt_score),
        "contextLr": metrics(ycs_te, sc_lr),
        "contextHgbt": metrics(ycs_te, sc_hgbt),
        "ci": s_ci,
        "deltaCi": s_delta_ci,
        "calibration": calibration_bins(ys_te, s_score, [0, 0.05, 0.10, 0.20, 0.4, 1.001]),
        "ablation": s_ablation,
        "completion": {
            "name": "Pass completion",
            "trainN": int(len(yc_tr)),
            "trainBase": float(yc_tr.mean()),
            "weights": c_weights.tolist(),
            "intercept": c_intercept,
            "test": metrics(yc_te, c_score),
            "constant": metrics(yc_te, np.full(len(yc_te), yc_tr.mean())),
            "lengthOnly": metrics(yc_te, len_score),
            "hgbt": metrics(yc_te, c_hgbt_score),
            "contextLr": metrics(ycc_te, cc_lr),
            "contextHgbt": metrics(ycc_te, cc_hgbt),
            "ci": c_ci,
            "calibration": calibration_bins(yc_te, c_score, [0, 0.50, 0.70, 0.85, 0.95, 1.001]),
        },
    }
    (ROOT / "data/model.json").write_text(json.dumps(info, indent=2) + "\n")

    sigmoid = lambda x, w, b: float(1.0 / (1.0 + math.exp(-(float(np.dot(x, w)) + b))))
    cases = []
    for coords in [
        [61, 15, 99, 61],
        [114, 10, 105, 40],
        [23, 40, 57, 51],
        [94, 35, 109, 40],
        [30, 12, 14, 31],
        [110, 15, 102, 18],
        [60, 40, 60, 40],
        [118, 40, 120, 40],
    ]:
        fv = features(*coords)
        cases.append(
            [
                coords,
                sigmoid(fv, s_weights, s_intercept),
                sigmoid(fv, c_weights, c_intercept),
            ]
        )
    (ROOT / "tests/parity.json").write_text(json.dumps(cases, indent=2) + "\n")
    print(json.dumps(info, indent=2))


if __name__ == "__main__":
    train()
