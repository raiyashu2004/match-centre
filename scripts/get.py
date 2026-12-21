import urllib.request
from pathlib import Path
from urllib.parse import quote

game = "spain_laliga/2016-2017/2017-04-23 - 21-45 Real Madrid 2 - 3 Barcelona/"


def fetch(f):
    r = urllib.request.urlopen(
        "https://huggingface.co/datasets/SoccerNet/SN-Labels/resolve/main/"
        + quote(game + f),
        timeout=35,
    )
    print(f, r.status)
    (Path(__file__).parent / "data" / f).write_bytes(r.read())
