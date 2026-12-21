# Reproduction guide

Run commands from the project root. The dashboard uses the checked-in compact data. Downloading match events is optional.

## 1. Build and test

```sh
python3 build.py
node --test tests/engine.test.js
```

The first command uses the Python 3.10+ standard library. The second uses Node 20+ with no npm packages. The build embeds assets and JSON in `dist/index.html`. It can be opened directly or served by any static host. The repository includes a prebuilt copy in `dist/index.html`. Run the build after source changes and commit the refreshed HTML alongside them.

For full training and Python tests, use Python 3.12 in an isolated environment. These examples use macOS or Linux.

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
```

On Windows, activate the virtual environment with `.venv\Scripts\Activate.ps1` in PowerShell. The nine Python tests use small synthetic actions to isolate the time window, possession, team, period, order, rebounds, assist fields, completion labeling, and flank-mirror symmetry, and verify consistency between `data/model.json` and `data/audit.json`.

## 2. Retrain the classifier

```sh
python ml/fetch.py
python ml/train.py
python ml/audit.py
python build.py
node --test tests/engine.test.js
```

`ml/fetch.py` downloads the [120 listed fixtures](../data/cohort.json) to `.cache/` and skips existing files. Remove an individual cache file to refresh it. `ml/train.py` uses the first 80 matches (2015/16 La Liga) to fit the scalers, logistic regressions, gradient-boosted and kick-context benchmarks, and baselines; the next 40 matches (late 2015/16 and pre-Clásico 2016/17) provide chronological evaluation, match-clustered bootstrap CIs, and feature ablations, regenerating `data/model.json` and `tests/parity.json`. `ml/audit.py` regenerates `data/audit.json` (120-match coaching-rule base rates and preview-detection sensitivity). Machine-specific floating point differences are expected in the last few decimals. Provider revisions can change historical numbers. Review test failures before updating fixtures or reported results.

## 3. Rebuild the historical fixture

```sh
python scripts/download_data.py
python scripts/analysis.py
python scripts/prepare.py
python build.py
node --test tests/engine.test.js
```

The downloader reads StatsBomb match 267569 and the corresponding SoccerNet action and camera labels. These commands need network access and depend on provider availability. The analysis script creates tables under `scripts/results/`. The preparation step regenerates `data/match.json`. To refresh the optional camera index for the tracker, copy `scripts/results/cameras.csv` to `data/cameras.csv` after checking the source alignment.

Tables use a columns array and a parallel data matrix. Their row order follows the provider event index. Match data include 3,667 events, 26 players, 38 shots, 438 other player locations in shot snapshots, and six cross-provider anchors. The match clock and broadcast time are distinct. The first half occupies 2,847 whole seconds in the combined timeline. The second half begins at the 45th football minute. Action completion adds the provider duration to the fractional period timestamp. Charts and tables in the post-match tabs use event order and start times.

The historical pipeline is specific to this match. Changing the match ID alone will not port its aliases, commentary, event anchors, added time, report or tests. The manual tagging workspace can be used for another match without altering the fixture.

## 4. Optional computer vision

Use a separate environment with a supported PyTorch build. OpenCV needs an MP4 encoder. The first run may fetch the configured YOLO weights.

```sh
python3.12 -m venv .venv-vision
source .venv-vision/bin/activate
python -m pip install -r vision/requirements.txt
python vision/track.py clip.mp4 --out run01 --device cpu
```

Supply an authorised continuous camera view. For a time-limited section, add `--start 10 --end 30` in seconds. For an aligned, unedited SoccerNet half of the featured match, add `--half 1` or `--half 2`. Use a fresh output directory. Camera annotations apply to the original half file only. Do not apply them to the YouTube edit.

The script writes `tracks.csv` with anonymous segment and track keys, image bounds, footpoints and confidence, `frames.csv` with coverage, and `review.mp4` with overlays. It filters for people. Camera cuts, substitutions and off-screen movement can break identities. Track IDs are local to each segment. Referees and non-players can appear. No metres, velocities, named players or persistent identities are inferred from these boxes. This standalone script does not stream data into the dashboard.

The dashboard includes already-computed detections for 646 preview images. If authorised original sheets are available as `p0.jpg` to `p71.jpg` in a folder, each a 3 × 3 grid of 320 × 180 images, the optional command below regenerates the sample tables. Save a backup of the original CSVs before a new run.

```sh
python vision/detect_previews.py /path/to/preview-sheets
python build.py
```

The preview detector uses YOLO11s, the person class, 0.25 confidence and 0.65 IoU at image size 640. Grass coverage, local turf and box height give a rough candidate flag. The summary for the supplied run is 4,422 person boxes and 3,514 candidates. These counts include repeated people. Review the summary text in `src/review.js` if detections change. No raw imagery or model weights are bundled.

## 5. Before sharing

Use the [data and asset credits](../CREDITS.md). Exclude raw downloaded feeds, credentials, footage, local tags, caches, personal notes and model weight files. The test workflow builds and checks every push and pull request; the Pages workflow publishes `dist/` to GitHub Pages from `main`.
