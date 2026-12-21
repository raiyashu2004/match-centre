# Pass models

**Questions**  
1. **Pass completion:** Given an attempted pass's start and target geometry, how often does it reach a teammate (`P(complete)`)?
2. **Pass-to-shot:** Given a completed pass, how often does the same team shoot in that possession within ten seconds of receiving it (`P(shot | complete)`)?

Multiplying both scores yields expected shot threat (`P(complete) × P(shot | complete)`) when comparing unplayed alternative destinations in the Pass Lab. The unit is one pass. In the shot-within-10s task, a shot can qualify several passes in the same move, and a rebound does not give a pass a second positive label. Neither score is StatsBomb xG, which measures goal probability for a shot that has already been taken.

## Cohort and split

Both models train and evaluate on 120 earlier La Liga matches from StatsBomb Open Data ([the manifest](../data/cohort.json)), strictly ordered by date before the featured Clásico (match 267569, excluded from both splits).

| Split | Dates | Games | Attempted passes | Completion rate | Completed passes | Shot-in-10s rate |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Fit | 21 Aug – 19 Oct 2015 | 80 | 76,420 | 75.90% | 58,003 | 6.58% |
| Test | 8 May 2016 – 15 Apr 2017 | 40 | 40,697 | 81.28% | 33,079 | 5.81% |

The training split covers all 20 clubs in the 2015/16 La Liga season. The test split combines 12 late-season 2015/16 fixtures across clubs with all 28 pre-Clásico 2016/17 fixtures (which all feature Barcelona and their opponents), testing both cross-season drift and team-style shift.

## Labels and features

- **Completion label:** `1` when the StatsBomb `pass` object has no `outcome` field; `0` otherwise (`Incomplete`, `Out`, `Pass Offside`, etc.).
- **Shot-within-10s label:** Restricted to completed passes. Add `duration` to the pass timestamp to obtain arrival. A later-indexed shot must share team, period, and possession, with `shot_start - arrival` in `[0, 10]` seconds.

All actions attack right on the 120 × 80 provider grid. Metre conversions assume a 105 × 68 m pitch (`0.875` m/unit in x, `0.85` m/unit in y). For a pass from `(x, y)` to `(u, v)`, the 14 mirror-invariant geometric inputs are:

| Feature | Definition |
| --- | --- |
| `end_x` | `u` |
| `width_from_centre` | `abs(v − 40)` |
| `distance_to_goal` | Euclidean distance from `(u, v)` to `(120, 40)` in metres |
| `goal_angle` | Viewing angle (radians) subtended by the 7.32 m goal mouth from `(u, v)` |
| `forward_gain` | `u − x` in provider units |
| `pass_length` | Euclidean start-to-end distance in metres |
| `into_box_area` | `u ≥ 102` and `18 ≤ v ≤ 62` |
| `central_final_third` | `u ≥ 80` and `abs(v − 40) ≤ 12` |
| `switch` | `abs(y − v) ≥ 32` |
| `cutback_shape` | `x ≥ 102`, `u < x`, and `abs(v − 40) < abs(y − 40)` |
| `forward_positive` | `max(0, u − x)` |
| `pass_angle` | `atan2(abs(v − y) × 0.85, (u − x) × 0.875)` |
| `log_pass_length` | `log(1 + pass_length)` |
| `forward_x_length` | `forward_positive × pass_length` |

For browser inference, a `StandardScaler` fit on training rows is folded into raw L2 logistic regression weights (`C = 1`). A `HistGradientBoostingClassifier` (`max_iter = 200`, `max_depth = 4`, `learning_rate = 0.05`) is trained alongside on the exact same features as a non-linear benchmark. No recipient identity, assist flag, shot outcome, or future event is used. JavaScript parity tests check eight inputs (including zero-length and goal-line edge cases) for both models within `1e−10`.

## 1. Pass-to-shot evaluation

| Model | ROC AUC | Average precision | Brier score | Log loss |
| --- | ---: | ---: | ---: | ---: |
| Constant training rate | 0.5000 | 0.0581 | 0.05476 | 0.22214 |
| Distance to goal alone | 0.8422 | 0.3141 | 0.04639 | 0.17220 |
| 14-feature logistic regression | 0.8433 | 0.3200 | **0.04611** | **0.17133** |
| `HistGradientBoostingClassifier` (geometry) | 0.8433 | 0.3202 | 0.04612 | 0.17151 |
| 14-feat + kick context (LR benchmark) | 0.8445 | 0.3305 | 0.04588 | 0.17075 |
| `HistGradientBoostingClassifier` (+kick context) | **0.8456** | **0.3313** | **0.04578** | **0.17038** |

Match-clustered 95% bootstrap confidence intervals (`500` resamples of the 40 test matches):
- **14-feature logistic regression:** ROC AUC `0.8338–0.8530`, Average precision `0.2959–0.3437`, Brier `0.04332–0.04862`.
- **Paired delta vs distance alone:** ΔAUC `−0.0001 to +0.0021`, ΔAP `+0.0024 to +0.0100`, ΔBrier `−0.00044 to −0.00012`.

Adding `goal_angle` and directional geometry produces a consistent Average Precision and Brier gain over distance alone, while geometry-only `HistGradientBoostingClassifier` ties linear logistic regression (`0.8433` AUC, `0.3202` AP). Adding kick-time StatsBomb context (`under_pressure`, `pass.height`, `cross`, `through_ball`, `pass_speed`) raises AP to `0.3313`, confirming that pressure and ball-flight context—not geometric non-linearity—is the main missing signal. The browser model stays purely geometric so manual live pitch-clicks and counterfactual dragging work without extra annotations.

### Leave-one-feature-out ablation (test set)

Removing a feature shifts test metrics relative to the full 14-feature logistic model (`negative ΔAP` = model worsens when removed):

| Dropped feature | Std. coef | ΔAUC | ΔAP | ΔBrier |
| --- | ---: | ---: | ---: | ---: |
| `distance_to_goal` | −2.115 | −0.00115 | −0.00345 | +0.000229 |
| `goal_angle` | +0.048 | −0.00010 | −0.00193 | +0.000026 |
| `into_box_area` | −0.032 | −0.00012 | −0.00121 | +0.000005 |
| `switch` | −0.019 | −0.00002 | −0.00031 | −0.000000 |
| `pass_angle` | +0.092 | +0.00001 | −0.00021 | +0.000002 |
| `end_x` | −0.549 | −0.00001 | −0.00020 | +0.000033 |
| `central_final_third` | +0.015 | −0.00002 | −0.00020 | +0.000012 |
| `width_from_centre` | +0.035 | +0.00007 | −0.00007 | +0.000010 |
| `forward_positive` | +0.032 | +0.00001 | −0.00001 | +0.000000 |
| `forward_gain` | +0.193 | −0.00035 | +0.00003 | −0.000006 |
| `forward_x_length` | −0.295 | −0.00039 | +0.00012 | +0.000022 |
| `log_pass_length` | −0.106 | −0.00001 | +0.00015 | +0.000003 |
| `pass_length` | +0.230 | −0.00005 | +0.00017 | +0.000012 |
| `cutback_shape` | +0.037 | −0.00071 | +0.00052 | +0.000008 |

### Calibration and operational threshold (`P(shot | complete)`)

| Predicted band | Passes | Mean estimate | Observed shot rate |
| --- | ---: | ---: | ---: |
| 0–5% | 21,537 | 1.6% | 1.5% |
| 5–10% | 5,249 | 7.2% | 5.8% |
| 10–20% | 3,599 | 14.0% | 11.6% |
| 20–40% | 2,021 | 27.6% | 26.0% |
| 40–100% | 673 | 53.8% | 51.1% |

At the 20% alert threshold, the review queue contains `869` true positives and `1,825` false positives (`32.3%` precision, `45.2%` recall), leaving `1,052` qualifying passes unflagged alongside `29,333` true negatives.

## 2. Pass completion evaluation

| Model | ROC AUC | Average precision | Brier score | Log loss |
| --- | ---: | ---: | ---: | ---: |
| Constant training rate | 0.5000 | 0.8128 | 0.15504 | 0.49050 |
| `pass_length` alone | 0.5973 | 0.8077 | 0.14427 | 0.46479 |
| 14-feature logistic regression | 0.8572 | 0.9586 | 0.10627 | 0.34470 |
| `HistGradientBoostingClassifier` (geometry) | 0.8866 | 0.9679 | 0.09442 | 0.30867 |
| 14-feat + kick context (LR benchmark) | 0.8877 | 0.9687 | 0.09616 | 0.31272 |
| `HistGradientBoostingClassifier` (+kick context) | **0.9168** | **0.9776** | **0.08248** | **0.27106** |

Match-clustered 95% bootstrap CIs for the 14-feature completion logistic model: ROC AUC `0.8520–0.8624`, Average precision `0.9548–0.9627`, Brier `0.10203–0.11111`.

| Predicted band | Attempted passes | Mean estimate | Observed completion rate |
| --- | ---: | ---: | ---: |
| 0–50% | 5,211 | 31.6% | 33.0% |
| 50–70% | 4,506 | 61.6% | 62.9% |
| 70–85% | 9,837 | 78.0% | 83.6% |
| 85–95% | 10,647 | 90.7% | 93.8% |
| 95–100% | 10,496 | 97.3% | 98.3% |

Two structural effects are visible here:
1. **Direction beats raw length:** `pass_length` alone achieves only `0.5973` AUC because long *backwards* passes are safe while long *forward* passes are risky. Adding directional geometry and asymmetric forward-length terms lifts logistic regression to `0.8572` AUC, and `HistGradientBoostingClassifier` captures further nonlinear spatial interactions (`0.8866` AUC).
2. **Team-style covariate shift & aerial context:** Training on all 20 clubs (`75.90%` base rate) slightly underpredicts completion in the `70–95%` bands on a test set weighted toward high-possession Barcelona fixtures (`81.28%` overall). Adding kick-time aerial/pressure context pushes `HistGradientBoostingClassifier` to `0.9168` AUC (`0.08248` Brier), showing how strongly pass height and pressure separate contested long balls from ground passes.

## 3. Coaching rule base rates & CV detection audit

Generated by [the audit script](../ml/audit.py) and stored in [audit.json](../data/audit.json).

### Coaching rule trigger frequencies (20,396 windows across 120 matches)

| Rule condition | Window share | Next 5m our shots | Next 5m opp. shots | Next 5m opp. entries |
| --- | ---: | ---: | ---: | ---: |
| Baseline (all 10-min windows) | 100.0% | 0.69 | 0.69 | 0.83 |
| One fewer player (`red card`) | 2.5% | 0.44 | 0.96 | 1.45 |
| 2+ entries in one dominant lane | 25.6% | 0.62 | 0.84 | 1.10 |
| 2+ flagged passes or 3+ shots conceded | 65.8% | 0.64 | 0.76 | 0.93 |
| Trailing on scoreboard | 29.4% | 0.73 | 0.66 | 0.92 |
| Leading late (`75'+`) | 5.8% | 0.68 | 0.80 | 0.88 |
| 2+ box entries with 0 shots | 4.4% | 0.72 | 0.68 | 0.84 |
| Under 2 attacking entries | 56.5% | 0.61 | 0.75 | 0.91 |

Note that `2+ flagged passes or 3+ shots conceded` fires in `65.8%` of 10-minute windows (making it a common baseline prompt rather than a rare alarm), whereas `one fewer player` (`2.5%`) shows the steepest descriptive shift (`0.96` opponent shots and `1.45` entries in the next 5 minutes vs `0.69` / `0.83` overall).

### Preview CV detection audit (646 frames, 4,422 boxes)

- **Frame & size filtering:** `480` of `646` frames pass `grass_share > 0.38` (`166` non-pitch frames rejected). Of `4,422` YOLO11s person boxes at `0.25` confidence, `908` are filtered out (`711` on non-green frames, `730` outside `5–55 px` height), leaving `3,514` pitch candidates. `0` frames exceed `22` candidates.
- **Confidence sensitivity on `320 × 180` tiles:** Pitch candidates have a median height of `18.9 px`. Raising confidence from `0.25` to `0.40`, `0.50`, `0.65`, and `0.75` retains `60.1%` (`2,111`), `34.9%` (`1,225`), `8.0%` (`280`), and `1.3%` (`45`) of candidates respectively—showing why `0.25` + turf/size filtering is required at preview resolution. Raw preview images are not bundled, so human-labeled precision/recall cannot be computed offline.

## Use and failure modes

- Neither model sees defenders, pressure, passing lanes, offside, or receiver movement. Multiplying `P(complete) × P(shot | complete)` penalizes low-probability long balls into the box, but a high expected score still cannot tell whether a lane is open.
- When an analyst hand-picks passes in live tagging, selection changes the base rate; treat percentages as relative spatial guides.
- Coaching instructions follow transparent threshold rules ([the engine](../src/engine.js)). They have no measured causal effect on goals, points, or wins.

[Full metrics and coefficients](../data/model.json) · [Implementation](../ml/train.py) · [Source credit](../CREDITS.md)
