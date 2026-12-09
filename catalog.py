"""Refresh the public CPN resource directory, following its real pagination."""

import json
import os
import re
import time
from collections import deque
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import parse_qs, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.robotparser import RobotFileParser

from lxml import html

ROOT = Path(__file__).resolve().parent
BASE = "https://cropprotectionnetwork.org"
AGENT = "CPNFieldGuide/1.0 (educational resource index)"
MAX_BYTES = 4_000_000


def clean(s):
    return " ".join(s.split())


SITE_HOST = "cropprotectionnetwork.org"
ASSET_HOST = "cropprotectionnetwork.s3.amazonaws.com"


def safe_host(url):
    p = urlsplit(url)
    return (
        p.scheme == "https"
        and not p.username
        and not p.password
        and p.port in (None, 443)
        and (
            p.hostname == SITE_HOST
            or (
                p.hostname == ASSET_HOST
                and (p.path.lower().endswith(".pdf") or p.path == "/robots.txt")
            )
        )
    )


class CpnRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not safe_host(newurl):
            raise ValueError("Redirect outside the CPN publication hosts")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, limit=MAX_BYTES, *, timeout=22, attempts=3):
    if not safe_host(url):
        raise ValueError("Unrecognized publication host")
    opener = build_opener(CpnRedirects())
    for attempt in range(attempts):
        try:
            with opener.open(
                Request(url, headers={"User-Agent": AGENT}), timeout=timeout
            ) as r:
                if not safe_host(r.url):
                    raise ValueError("Redirect outside the CPN website")
                data = r.read(limit + 1)
                if len(data) > limit:
                    raise ValueError("Page exceeds download limit")
                return data
        except (OSError, TimeoutError) as exc:
            if attempt == attempts - 1 or (
                isinstance(exc, HTTPError) and exc.code < 500 and exc.code != 429
            ):
                raise
            time.sleep(2**attempt)


def robots(origin=BASE, **fetch_options):
    parser = RobotFileParser()
    try:
        parser.parse(
            fetch(origin + "/robots.txt", **fetch_options).decode().splitlines()
        )
    except HTTPError as err:
        if err.code != 404:
            raise
        parser.parse([])
    return parser


def parse_listing(raw):
    doc = html.fromstring(raw)
    rows = []
    for a in doc.xpath('//*[@id="app"]//a[.//h3][@href]'):
        url = urljoin(BASE, a.get("href"))
        if urlsplit(url).hostname != "cropprotectionnetwork.org":
            continue
        typ = a.xpath('string(.//div[contains(@class,"inline-block")])')
        rows.append(
            dict(
                title=clean(a.xpath("string(.//h3)")),
                url=url,
                kind=clean(typ) or "Resource",
                date=clean(a.xpath("string(.//p[1])")),
            )
        )
    pages = set()
    for href in doc.xpath('//a[contains(@href,"page=")]/@href'):
        parsed = urlsplit(urljoin(BASE, href))
        val = parse_qs(parsed.query).get("page", [""])[0]
        if (
            parsed.hostname == "cropprotectionnetwork.org"
            and parsed.path.rstrip("/") == "/library"
            and re.fullmatch(r"[1-9]\d{0,3}", val)
        ):
            pages.add(int(val))
    # The site's numbered navigation stops at 20 even when more result pages exist.
    if rows:
        total = re.search(r"([\d,]+)\s+Results Found", clean(doc.text_content()), re.I)
        if total:
            # The listing exposes a "Showing X to Y of Z results" range.
            page_range = re.search(
                r"Showing\s+([\d,]+)\s+(?:to|[-–])\s+([\d,]+)",
                clean(doc.text_content()),
                re.I,
            )
            if page_range and page_range.group(1) == "1":
                size = int(page_range.group(2).replace(",", ""))
            else:
                size = 20
            count = int(total.group(1).replace(",", ""))
            if size and 0 < count <= 200_000:
                pages.update(range(1, (count + size - 1) // size + 1))
    return rows, pages


def refresh():
    rp = robots()
    pending, seen, entries = deque([1]), {1}, {}
    delay = max(0.35, rp.crawl_delay(AGENT) or rp.crawl_delay("*") or 0)
    while pending:
        page = pending.popleft()
        url = BASE + ("/library" if page == 1 else "/library?q=&page=" + str(page))
        if not rp.can_fetch(AGENT, url):
            raise RuntimeError("Directory blocked by robots.txt")
        rows, pages = parse_listing(fetch(url))
        if not rows:
            raise RuntimeError(
                f"No parseable entries on page {page}. Existing directory retained."
            )
        for row in rows:
            entries[row["url"]] = row
        pending.extend(sorted(pages - seen))
        seen |= pages
        print(f"Page {page}: {len(entries)} distinct resources", flush=True)
        time.sleep(delay)
    target = ROOT / "data/catalog.json"
    tmp = target.with_suffix(f".{os.getpid()}.tmp")
    tmp.write_text(
        json.dumps(
            {"pages": len(seen), "resources": list(entries.values())},
            ensure_ascii=False,
        )
    )
    tmp.replace(target)


if __name__ == "__main__":
    refresh()
