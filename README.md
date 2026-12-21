# Match Centre

**Football decision support and post-match analysis**  
Real Madrid v Barcelona · La Liga · 23 April 2017

At 85:01 Madrid have just equalised. They have ten players. Do you send another runner forward or keep the far full-back behind the ball?

Match Centre pauses there so an analyst can explore the evidence, discuss the trade-off and record a decision before seeing what happened. A separate tagging mode lets staff try the same workflow during a different match.

[Live dashboard](https://raiyashu2004.github.io/match-centre/) · [Offline dashboard](dist/index.html) · [Coaching walkthrough](docs/COACHING.md) · [Model evaluation](docs/MODEL_CARD.md) · [Reproduction guide](docs/REPRODUCE.md) · [Data and credits](CREDITS.md) · [Match report](assets/Post_Match_Report.pdf)

## Run locally

Download [the standalone dashboard](dist/index.html) using GitHub’s **Download raw file** button and open it in a modern browser. The single HTML file includes the PDF and all interactive views. Alternatively, build from the project root with Python 3.10+.

```sh
python3 build.py
```

The build embeds the dashboard, fonts, trained coefficients, data and report in one HTML file. No server, API key or package install is required. Only the external video and source links need an internet connection. For a local development origin, run `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist` and open [localhost](http://127.0.0.1:8080).

## Three ways to explore

| Workspace | Workflow |
| --- | --- |
| Coach desk · Match replay | Pick a side and a 5, 10 or 15 minute window. Compare a completed pass with another destination, log an instruction and reveal the next five minutes. |
| Coach desk · Live tagging | Start a separate clock. Tag both teams, log the selected instruction, review the next five minutes and export a timestamped CSV. |
| Post-match analysis | Filter shots and team charts by match state, compare 26 participants, step through goal moves, inspect shot snapshots and review sample person detections. |

The replay uses action completion times. The other tabs and PDF intentionally contain the full result. The independent project has no affiliation with either club.

## Machine learning

Two lightweight scikit-learn classifiers run directly in the browser on 14 mirror-invariant geometric features: one estimates pass completion (`P(complete)`), and the second estimates whether a completed pass is followed by a same-team shot in the same possession within ten seconds (`P(shot | complete)`). Multiplying them gives expected shot threat when comparing unplayed target locations in the Pass Lab. A separate set of coaching rules uses recent play, the score and dismissals to propose actions, costs and checks.

| Pass-to-shot (33,079 test passes, 40 games) | ROC AUC ↑ | Average precision ↑ | Brier ↓ |
| --- | ---: | ---: | ---: |
| Training prevalence | 0.500 | 0.058 | 0.0548 |
| Distance to goal alone | 0.842 | 0.314 | 0.0464 |
| 14-feature logistic regression | **0.843** | 0.320 | **0.0461** |
| `HistGradientBoostingClassifier` (geometry) | **0.843** | **0.320** | **0.0461** |
| `+` Kick-time pressure/height/speed (GBDT) | 0.846 | 0.331 | 0.0458 |

| Pass completion (40,697 test passes, 40 games) | ROC AUC ↑ | Average precision ↑ | Brier ↓ |
| --- | ---: | ---: | ---: |
| `pass_length` alone | 0.597 | 0.808 | 0.1443 |
| 14-feature logistic regression | 0.857 | 0.959 | 0.1063 |
| `HistGradientBoostingClassifier` (geometry) | 0.887 | 0.968 | 0.0944 |
| `+` Kick-time pressure/height/speed (GBDT) | **0.917** | **0.978** | **0.0825** |

Trained on 80 earlier 2015/16 La Liga matches across all 20 clubs and evaluated chronologically on 40 subsequent fixtures before the featured Clásico (excluded from both sets). On shot creation, adding `goal_angle` and directional geometry produces a match-clustered 95% CI lift of `+0.002 to +0.010` AP over distance alone, while geometry-only GBDT ties logistic regression—and kick-time context (`under_pressure`, pass height, cross, speed) accounts for the remaining lift. See [the model card](docs/MODEL_CARD.md) for calibration, CIs, ablations, coaching-rule base rates, and the YOLO detection audit.

## How it works

```mermaid
flowchart LR
    A[StatsBomb events] --> B[Python match preparation]
    C[SoccerNet labels] --> B
    B --> D[Match tables]
    E[120 earlier fixtures] --> F[Train and evaluate]
    F --> G[Model coefficients]
    D --> H[Browser replay]
    G --> H
    G --> I[Manual live tags]
    H --> J[Coaching rules]
    I --> J
    J --> K[Review and CSV]
    L[YOLO11s previews] --> M[Video review]
```

| Path | Responsibility |
| --- | --- |
| `src/engine.js` | Pure pass scoring, replay state, coaching rules and before/after calculations |
| `src/bench.js` and `src/live.js` | Replay controls, pass lab, notebook, manual clock, tags and exports |
| `src/core.js` and `src/app.js` | Match aggregations, navigation, modal dialogs and downloads |
| `src/overview.js`, `shots.js`, `players.js` and `review.js` | Charts, tables, event sequences and video review |
| `ml/` | Training cohort fetcher, label generation, baselines, calibration and model export |
| `scripts/` and `data/` | Fixture preparation, model parameters, compact event tables and sample detections |
| `vision/` | Optional YOLO11s detection and anonymous BoT-SORT tracking for authorised footage |
| `tests/` | Node tests, Python label tests and reference predictions |

## Verification

```sh
python3 build.py
node --test tests/engine.test.js
```

Use Node 20+ for the tests. Nine additional Python tests require the optional packages in `requirements.txt`. [Reproduce the pipeline](docs/REPRODUCE.md) for retraining and computer vision instructions. The included GitHub Actions workflows run checks on every push and deploy `dist/` to GitHub Pages on `main`.

## Scope and data

Live tagging requires a human operator. Replay and manual logs are separate. Browser storage is local to the device and origin. Export before closing or moving between devices. No raw match video or personal notes ship with the project.

This tool cannot estimate the causal effect of a coaching change, identify every player from broadcast footage or forecast a win. Full-match trajectories require appropriate footage, camera calibration and identity validation.

Event data and shot xG by [StatsBomb Open Data](https://github.com/statsbomb/open-data). Action and camera labels by [SoccerNet](https://huggingface.co/datasets/SoccerNet/SN-Labels). Review [credits and reuse](CREDITS.md) before distributing files.

<img src="assets/statsbomb.png" width="160" alt="StatsBomb" />
