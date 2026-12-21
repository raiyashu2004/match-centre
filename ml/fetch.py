"""Fetch the historical training cohort. Run from the project root."""

import json
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".cache"
BASE = "https://raw.githubusercontent.com/statsbomb/open-data/master/data/"


def cohort():
    return json.loads((ROOT / "data/cohort.json").read_text())


def fetch(m):
    target = CACHE / f"{m['id']}.json"
    if target.exists():
        return
    for attempt in range(3):
        try:
            with urlopen(BASE + f"events/{m['id']}.json", timeout=60) as resp:
                data = resp.read()
            assert len(json.loads(data)) > 500
            target.write_bytes(data)
            print(m["id"], len(data), flush=True)
            return
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2**attempt)


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True)
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(fetch, cohort()))
