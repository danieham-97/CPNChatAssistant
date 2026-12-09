"""Build or refresh a local full-text index of the CPN directory and public site.
The document store is private to the server. Resume interrupted runs by rerunning.
"""

import argparse
import io
import json
import re
import sqlite3
import time
from collections import deque
from contextlib import closing
from datetime import datetime, timezone
from urllib.parse import urljoin, urlsplit, urlunsplit

from catalog import AGENT, ASSET_HOST, BASE, ROOT, clean, fetch, robots, safe_host
from lxml import html
from pypdf import PdfReader

DB = ROOT / "data/cpn.sqlite"
STOP = set(
    "a an i of at by the what how my is in on to from or can for do does tell me it are with and about which see this these have look looks your you plant crop field that most could why".split()
)
IGNORE = (
    "/cp/",
    "/account/",
    "/login",
    "/register",
    "/logout",
    "/img/",
    "/assets/",
    "/cdn-cgi/",
    "/forms/",
    "/search",
    "/api/",
)
SKIP_EXT = re.compile(
    r"\.(?:jpg|jpeg|png|gif|webp|mp4|mp3|zip|docx?|xlsx?|pptx?|svg|css|js|xml|ico)$",
    re.I,
)


def norm(value):
    u = urlsplit(urljoin(BASE + "/", value))
    path = u.path.rstrip("/") or "/"
    if (
        u.hostname == ASSET_HOST
        and u.path.lower().endswith(".pdf")
        and safe_host(u.geturl())
    ):
        return urlunsplit(("https", ASSET_HOST, u.path, "", ""))
    if (
        u.scheme not in ("http", "https")
        or u.hostname != "cropprotectionnetwork.org"
        or u.username
        or u.password
        or u.port not in (None, 443, 80)
    ):
        return None
    if path.startswith(IGNORE) or path == "/cp" or SKIP_EXT.search(path):
        return None
    return urlunsplit(("https", "cropprotectionnetwork.org", path, "", ""))


def tokens(text):
    return [
        w for w in re.findall(r"[^\W_]+", text.lower()) if w not in STOP and len(w) > 1
    ][:64]


def extract(raw, url):
    if raw.startswith(b"%PDF"):
        reader = PdfReader(io.BytesIO(raw))
        paragraphs = [clean(p.extract_text() or "") for p in reader.pages]
        return {
            "title": (reader.metadata.title if reader.metadata else None)
            or url.rsplit("/", 1)[-1],
            "body": "\n".join(p for p in paragraphs if p),
            "links": [],
            "photos": [],
        }
    root = html.fromstring(raw)
    links = sorted(
        set(
            u
            for href in root.xpath("//a[@href]/@href")
            if (u := norm(urljoin(url, href)))
        )
    )
    main = (root.xpath('//*[@id="app"]') or root.xpath("//main") or [root])[0]
    for el in main.xpath(
        ".//footer|.//nav|.//header|.//script|.//style|.//modal|.//template|.//form"
    ):
        el.drop_tree()
    title = clean(main.xpath("string(.//h1)")) or clean(root.xpath("string(//title)"))
    photos = []
    for node in main.xpath(".//v-image[@source]"):
        p = node.getparent()
        credit = clean(p.xpath('string(./div[contains(@class,"italic")])'))
        caption = clean(
            p.xpath(
                'string(./div[contains(@class,"bard") and not(contains(@class,"italic"))])'
            )
        ) or node.get("alt-text", "")
        src = urljoin(url, node.get("source"))
        if (
            credit
            and caption
            and urlsplit(src).hostname == "cropprotectionnetwork.org"
            and src.startswith(BASE + "/img/")
            and not re.search(r"cycle|illustrat|diagram|graph|map of", caption, re.I)
        ):
            photos.append(
                dict(
                    url=src,
                    caption=caption,
                    credit=credit.removeprefix("Image: ").strip(),
                    source=url,
                )
            )
    lines = []
    for e in main.xpath(".//h2|.//h3|.//p|.//li[not(.//p)]|.//tr"):
        t = clean(" ".join(e.itertext()))
        if (
            t.startswith(
                "This publication was developed by the Crop Protection Network"
            )
            or "In accordance with Federal civil rights law" in t
        ):
            break
        if t and t not in lines and not t.startswith(("Image:", "Gallery Images:")):
            lines.append(t)
    return dict(title=title, body="\n".join(lines), links=links, photos=photos)


def prepare(con):
    con.executescript("""
    CREATE TABLE IF NOT EXISTS documents(url TEXT PRIMARY KEY,title TEXT,body TEXT,photos TEXT,links TEXT,updated REAL);
    CREATE VIRTUAL TABLE IF NOT EXISTS passages USING fts5(url UNINDEXED,title,body,tokenize='porter unicode61');
    """)


def save(con, url, d):
    words = d["body"].split()
    with con:
        con.execute(
            "INSERT OR REPLACE INTO documents VALUES(?,?,?,?,?,?)",
            (
                url,
                d["title"],
                d["body"],
                json.dumps(d["photos"]),
                json.dumps(d["links"]),
                time.time(),
            ),
        )
        con.execute("DELETE FROM passages WHERE url=?", (url,))
        con.executemany(
            "INSERT INTO passages VALUES(?,?,?)",
            [
                (url, d["title"], " ".join(words[i : i + 240]))
                for i in range(0, len(words), 200)
            ],
        )


def search(query, limit=6):
    if not DB.is_file():
        return []
    words = list(dict.fromkeys(tokens(query)))
    if not words:
        return []
    with closing(sqlite3.connect(f"file:{DB}?mode=ro", uri=True, timeout=3)) as con:
        rows = con.execute(
            """SELECT p.url,p.title,p.body,d.photos,d.updated FROM passages p
            JOIN documents d ON d.url=p.url WHERE passages MATCH ? ORDER BY bm25(passages,0,5,1) LIMIT 48""",
            (" OR ".join('"' + w + '"' for w in words),),
        ).fetchall()
    found = {}
    for url, title, body, photos, updated in rows:
        if url not in found:
            found[url] = dict(
                title=title,
                url=url,
                note=body,
                photos=json.loads(photos),
                indexed=datetime.fromtimestamp(updated, timezone.utc)
                .date()
                .isoformat(),
            )
        if len(found) >= limit:
            break
    return list(found.values())


def run(max_pages, refresh_days):
    permissions = {BASE: robots()}
    seeds = [
        BASE + "/",
        BASE + "/library",
        BASE + "/tools",
        BASE + "/encyclopedia",
        BASE + "/publications",
    ]
    seeds += [
        r["url"]
        for r in json.loads((ROOT / "data/catalog.json").read_text())["resources"]
    ]
    pending = deque(dict.fromkeys(filter(None, map(norm, seeds))))
    seen = set(pending)
    fetched = skipped = failed = 0
    with closing(sqlite3.connect(DB, timeout=30)) as con:
        prepare(con)
        while pending and (not max_pages or fetched + failed < max_pages):
            url = pending.popleft()
            origin = "https://" + urlsplit(url).hostname
            if origin not in permissions:
                try:
                    permissions[origin] = robots(origin)
                except OSError:
                    permissions[origin] = None
            rp = permissions[origin]
            if not rp or not rp.can_fetch(AGENT, url):
                skipped += 1
                continue
            delay = max(0.5, rp.crawl_delay(AGENT) or rp.crawl_delay("*") or 0)
            row = con.execute(
                "SELECT updated,links FROM documents WHERE url=?", (url,)
            ).fetchone()
            if row and time.time() - row[0] < refresh_days * 86400:
                links = json.loads(row[1])
            else:
                try:
                    d = extract(fetch(url, 16_000_000), url)
                    save(con, url, d)
                    fetched += 1
                    links = d["links"]
                except Exception as e:
                    failed += 1
                    links = json.loads(row[1]) if row else []
                    print("Skipped", url, type(e).__name__, flush=True)
                time.sleep(delay)
            fresh = set(links) - seen
            pending.extend(sorted(fresh))
            seen.update(fresh)
    print(
        json.dumps(
            dict(
                fetched=fetched,
                robots_skips=skipped,
                failures=failed,
                remaining=len(pending),
            )
        )
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--max-pages", type=int, default=0, help="0 visits the reachable public pages"
    )
    p.add_argument("--refresh-days", type=int, default=7)
    a = p.parse_args()
    run(a.max_pages, a.refresh_days)
