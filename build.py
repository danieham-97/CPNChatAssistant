"""Build the same self-contained interface used for offline review and hosting."""

import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def build():
    static = ROOT / "static"
    data = ROOT / "data"
    guides = json.loads((data / "guides.json").read_text())
    resources = json.loads((data / "catalog.json").read_text())["resources"]
    site = json.loads((data / "site_pages.json").read_text())
    payload = dict(
        guides=guides,
        catalog=resources + site,
        catalogCount=len(resources),
        fieldSource="https://commons.wikimedia.org/wiki/File:NRCSIA99359_-_Iowa_(3411)(NRCS_Photo_Gallery).jpg",
        images={
            p.stem: "data:image/jpeg;base64,"
            + base64.b64encode(p.read_bytes()).decode()
            for p in (static / "photos").glob("*.jpg")
        },
    )
    html = (
        (static / "template.html")
        .read_text()
        .replace(
            "/*LOGO*/",
            "data:image/png;base64,"
            + base64.b64encode(
                (static / "brand/cpn-primary-logo.png").read_bytes()
            ).decode(),
        )
        .replace("/*STYLE*/", (static / "style.css").read_text())
        .replace("/*SCRIPT*/", (static / "app.js").read_text())
    )
    html = html.replace(
        "/*DATA*/",
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace(
            "<", "\\u003c"
        ),
    )
    tmp = ROOT / "index.tmp.html"
    tmp.write_text(html)
    tmp.replace(ROOT / "index.html")


if __name__ == "__main__":
    build()
