"""Build state-specific public office and town directories for the static site."""
import csv
import json
import re
import sys
from collections import defaultdict
from html import unescape
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen

OFFICES = "https://npic.orst.edu/mlr/countyExt.json"
PLACES = "https://www2.census.gov/geo/docs/reference/codes2020/national_place2020.txt"
OUT = Path(__file__).resolve().parents[1] / "data" / "extension"


def clean(value):
    return " ".join(unescape(str(value or "")).split())


def build(offices, places):
    states = {}
    towns = defaultdict(lambda: defaultdict(set))
    records = defaultdict(list)
    for row in offices["data"]:
        state = row["stateAbbr"].strip()
        if state == "FM":
            continue
        states[state] = {"AS": "American Samoa", "DC": "District of Columbia",
                         "VI": "U.S. Virgin Islands"}.get(state, row["state"])
        name, city, phone, url = (clean(row[k]) for k in ("organization", "city", "tel1", "internet"))
        if urlsplit(url).scheme not in ("http", "https"):
            url = ""
        if not re.search(r"\d[\s.()-]*\d", phone):
            phone = ""
        if name and (phone or url):
            records[state].append(dict(name=name, city=city, phone=phone, url=url))
    for row in csv.DictReader(places.splitlines(), delimiter="|"):
        state = row["STATE"]
        place = re.sub(r" (?:CDP|city|town|village|borough|township|municipality|comunidad|zona urbana)$",
                       "", row["PLACENAME"], flags=re.I)
        counties = [c.strip() for c in row["COUNTIES"].split("~~~") if c.strip()]
        if counties and state in states:
            towns[state][place].update(counties)
    OUT.mkdir(parents=True, exist_ok=True)
    for code in sorted(states):
        payload = {"offices": records[code], "towns": {p: sorted(cs) for p, cs in sorted(towns[code].items())}}
        (OUT / (code + ".json")).write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n")
    (OUT / "states.json").write_text(json.dumps(states, sort_keys=True, indent=2) + "\n")


if __name__ == "__main__":
    if len(sys.argv) == 3:
        offices, places = (Path(p).read_bytes() for p in sys.argv[1:])
    else:
        offices, places = (urlopen(url, timeout=60).read() for url in (OFFICES, PLACES))
    build(json.loads(offices), places.decode("utf-8-sig"))
