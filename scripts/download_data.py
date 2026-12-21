import json
import urllib.request
from pathlib import Path

from get import fetch

for name in ["events", "lineups"]:
    url = (
        "https://raw.githubusercontent.com/statsbomb/open-data/master/data/"
        + name
        + "/267569.json"
    )
    raw = urllib.request.urlopen(url, timeout=60).read()
    json.loads(raw)
    (Path(__file__).parent / (name + ".json")).write_bytes(raw)
(Path(__file__).parent / "data").mkdir(exist_ok=True)
for f in ["Labels-v2.json", "Labels-cameras.json"]:
    fetch(f)
