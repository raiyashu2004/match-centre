"""Run on the public LaLiga preview sheets p0.jpg to p71.jpg, 3x3 320x180 tiles."""

import argparse
from pathlib import Path

import cv2
import pandas as pd
from ultralytics import YOLO

p = argparse.ArgumentParser()
p.add_argument("folder", type=Path)
p.add_argument("--model", default="yolo11s.pt")
args = p.parse_args()
model = YOLO(args.model)
out = Path(__file__).parent.parent / "data"
rows = []
frames = []
for page in range(72):
    sheet = cv2.imread(str(args.folder / f"p{page}.jpg"))
    if sheet is None:
        raise ValueError(page)
    tiles = [
        sheet[i // 3 * 180 : i // 3 * 180 + 180, i % 3 * 320 : i % 3 * 320 + 320].copy()
        for i in range(9)
        if page * 9 + i < 646
    ]
    for i, res in enumerate(
        model.predict(
            tiles,
            imgsz=640,
            conf=0.25,
            iou=0.65,
            classes=[0],
            verbose=False,
            device="cpu",
        )
    ):
        n = page * 9 + i
        hsv = cv2.cvtColor(tiles[i], cv2.COLOR_BGR2HSV)
        green = cv2.inRange(hsv, (28, 40, 36), (90, 255, 255)).mean() / 255
        small = 0
        for j, b in enumerate(res.boxes.data.tolist()):
            x, y, u, v, score, _ = b
            patch = hsv[
                max(0, int(v) - 2) : int(v) + 4, max(0, int(x) - 2) : int(u) + 3
            ]
            turf = (
                cv2.inRange(patch, (28, 40, 36), (90, 255, 255)).mean() / 255
                if patch.size
                else 0
            )
            candidate = int(green > 0.38 and turf >= 0.2 and 5 <= v - y <= 55)
            small += candidate
            rows.append([n, n * 10, j, x, y, u, v, score, candidate])
        frames.append([n, n * 10, green, len(res.boxes), small])
    if page % 10 == 0:
        print(page, flush=True)
pd.DataFrame(
    rows,
    columns=[
        "sample",
        "approx_s",
        "box",
        "x1",
        "y1",
        "x2",
        "y2",
        "confidence",
        "pitch_candidate",
    ],
).to_csv(out / "detections.csv", index=False)
pd.DataFrame(
    frames, columns=["sample", "approx_s", "grass_share", "people", "candidates"]
).to_csv(out / "previews.csv", index=False)
print(len(frames), len(rows), sum(a[-1] for a in frames))
