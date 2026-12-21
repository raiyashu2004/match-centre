"""Build a standalone dashboard with Python 3.10+ and no external packages."""

import base64
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC, ASSETS, DATA = [ROOT / x for x in ("src", "assets", "data")]


def table(name):
    with (DATA / name).open(newline="", encoding="utf-8") as stream:
        rows = csv.reader(stream)
        columns = next(rows)
        data = [[float(a) if "." in a else int(a) for a in row] for row in rows]
    return {"columns": columns, "data": data}


def build():
    dataset = json.loads((DATA / "match.json").read_text(encoding="utf-8"))
    dataset.update(
        model=json.loads((DATA / "model.json").read_text()),
        audit=json.loads((DATA / "audit.json").read_text()),
        samples=table("previews.csv"),
        detections=table("detections.csv"),
    )
    files = {
        "CREDIT": "statsbomb.png",
        "MADR": "madrid.svg",
        "BARC": "barca.svg",
        "STAD": "stadium.jpg",
        "PDF": "Post_Match_Report.pdf",
        "FONT1": "Inter_400Regular.woff2",
        "FONT2": "Inter_700Bold.woff2",
        "FONT3": "BarlowCondensed_700Bold.woff2",
    }

    def combine(names):
        return "\n".join((SRC / name).read_text(encoding="utf-8") for name in names)

    result = combine(["layout.html"])
    parts = {
        "/*CSS*/": combine(["style.css", "bench.css"]),
        "/*JSON*/": json.dumps(
            dataset, ensure_ascii=False, separators=(",", ":")
        ).replace("</", "<\\/"),
        "/*APP*/": combine(
            [
                "core.js",
                "engine.js",
                "overview.js",
                "shots.js",
                "players.js",
                "review.js",
                "bench.js",
                "live.js",
                "app.js",
            ]
        ),
    }
    for k, v in parts.items():
        assert k in result, k
        result = result.replace(k, v)
    for key, name in files.items():
        tag = "@@" + key + "@@"
        assert tag in result
        result = result.replace(
            tag, base64.b64encode((ASSETS / name).read_bytes()).decode()
        )
    for font in ["INTER", "BARLOW"]:
        result += (
            "\n<!--"
            + (ASSETS / (font + "-OFL.txt"))
            .read_text(encoding="utf-8")
            .replace("--", "—")
            + "-->"
        )
    dest = ROOT / "dist/index.html"
    dest.parent.mkdir(exist_ok=True)
    dest.write_text(result, encoding="utf-8")
    print(f"Wrote {dest} ({dest.stat().st_size:,} bytes)")


if __name__ == "__main__":
    build()
