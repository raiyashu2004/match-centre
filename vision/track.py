"""Process one continuous clip or one SoccerNet half. All IDs are anonymous."""

import argparse
import csv
import math
from pathlib import Path

import cv2
from ultralytics import YOLO

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("video")
p.add_argument(
    "--half",
    type=int,
    choices=[1, 2],
    help="Only for a synchronized SoccerNet half file",
)
p.add_argument("--start", type=float, default=0)
p.add_argument("--end", type=float)
p.add_argument("--out", type=Path, required=True)
p.add_argument("--device", default="cpu")
p.add_argument("--size", type=int, default=1280)
p.add_argument("--weights", default="yolo11s.pt")
args = p.parse_args()
cap = cv2.VideoCapture(args.video)
if not cap.isOpened():
    raise ValueError("Could not open video")
fps = cap.get(cv2.CAP_PROP_FPS)
if fps <= 0 or args.start < 0:
    raise ValueError("Invalid frame rate or start")
args.out.mkdir(exist_ok=False, parents=True)
first = math.ceil(args.start * fps)
stop = math.ceil(args.end * fps) if args.end is not None else float("inf")
if first:
    cap.set(cv2.CAP_PROP_POS_FRAMES, first)
segments = []
if args.half:
    last = 0.0
    with open(Path(__file__).parent.parent / "data/cameras.csv") as file:
        for row in csv.DictReader(file):
            if int(row["half"]) != args.half:
                continue
            end = float(row["seconds"])
            if row["replay"] == "real-time" and row["label"].startswith("Main camera"):
                segments.append((last, end))
            last = end
else:
    segments = [(0, float("inf"))]
model = YOLO(args.weights)
writer = None
prev = None
i = first
hits = 0
with (
    open(args.out / "tracks.csv", "w", newline="") as csvfile,
    open(args.out / "frames.csv", "w", newline="") as logfile,
):
    table = csv.writer(csvfile)
    audit = csv.writer(logfile)
    table.writerow(
        [
            "frame",
            "video_s",
            "segment",
            "track_id",
            "x1",
            "y1",
            "x2",
            "y2",
            "foot_x",
            "foot_y",
            "confidence",
        ]
    )
    audit.writerow(["frame", "video_s", "segment", "people"])
    while i < stop:
        ok, img = cap.read()
        if not ok:
            break
        sec = i / fps
        seg = next((j for j, (a, b) in enumerate(segments, 1) if a <= sec < b), 0)
        if writer is None:
            writer = cv2.VideoWriter(
                str(args.out / "review.mp4"),
                cv2.VideoWriter_fourcc(*"mp4v"),
                fps,
                (img.shape[1], img.shape[0]),
            )
            if not writer.isOpened():
                raise RuntimeError("Install an MP4 encoder")
        count = 0
        if seg:
            if prev is not None and seg != prev:
                for tracker in model.predictor.trackers:
                    tracker.reset()
            prev = seg
            boxes = model.track(
                img,
                persist=True,
                tracker="botsort.yaml",
                classes=[0],
                conf=0.10,
                iou=0.65,
                imgsz=args.size,
                device=args.device,
                verbose=False,
            )[0].boxes
            if boxes.id is not None:
                for tid, box, conf in zip(
                    boxes.id.int().tolist(), boxes.xyxy.tolist(), boxes.conf.tolist()
                ):
                    x, y, u, v = box
                    key = f"{seg}-{tid}"
                    table.writerow([i, sec, seg, key, *box, (x + u) / 2, v, conf])
                    cv2.rectangle(
                        img, (int(x), int(y)), (int(u), int(v)), (90, 240, 180), 2
                    )
                    cv2.putText(
                        img,
                        key,
                        (int(x), max(12, int(y) - 3)),
                        0,
                        0.5,
                        (90, 240, 180),
                        1,
                    )
                    hits += 1
                    count += 1
        else:
            cv2.putText(img, "Skipped camera view", (12, 28), 0, 0.7, (70, 175, 255), 2)
        audit.writerow([i, sec, seg, count])
        writer.write(img)
        i += 1
cap.release()
if writer is None:
    raise ValueError("No frames decoded")
writer.release()
print(i - first, "frames and", hits, "person observations")
