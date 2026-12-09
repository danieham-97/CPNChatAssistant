"""Look up licensed, attributable reference photos from scientific image collections."""

import json
import re
from functools import lru_cache
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from catalog import AGENT, clean
from lxml import html

COLLECTIONS = (
    "bugwood.org",
    "insectimages.org",
    "ipmimages.org",
    "invasive.org",
    "forestryimages.org",
    "usda.gov",
)
LOOKUP = re.compile(
    r"^PHOTO_LOOKUP:\s*([A-Z][a-z]{2,35} [a-z]{2,35})\s*\|\s*([A-Za-z][A-Za-z -]{1,45})\s*$",
    re.M,
)


def host_matches(url, domains):
    try:
        p = urlsplit(url)
        return (
            p.scheme == "https"
            and not p.username
            and not p.password
            and p.port in (None, 443)
            and any(
                p.hostname == d or (p.hostname or "").endswith("." + d) for d in domains
            )
        )
    except ValueError:
        return False


def meta_text(meta, key):
    raw = meta.get(key, {}).get("value", "")
    if not raw:
        return ""
    return clean(html.fragment_fromstring(raw, create_parent="div").text_content())


def photo_metadata(page, taxon, crop):
    if not re.search(r"\b" + re.escape(taxon) + r"\b", page.get("title", ""), re.I):
        return None
    image = (page.get("imageinfo") or [{}])[0]
    meta = image.get("extmetadata", {})
    thumb = image.get("thumburl", "")
    source = image.get("descriptionurl", "")
    if (
        image.get("mime") not in ("image/jpeg", "image/png")
        or not host_matches(thumb, ("upload.wikimedia.org", "thumb.wikimedia.org"))
        or not host_matches(source, ("commons.wikimedia.org",))
    ):
        return None
    desc = meta_text(meta, "ImageDescription")
    if crop.lower() not in (desc + " " + page["title"]).lower() or re.search(
        r"\b(illustration|diagram|drawing|specimen plate|distribution map|culture plate)\b",
        desc,
        re.I,
    ):
        return None
    credits = meta.get("Credit", {}).get("value", "") or "<span></span>"
    links = html.fragment_fromstring(credits, create_parent="div").xpath(".//a/@href")
    original = next(
        (
            u
            for u in links
            if host_matches(u, COLLECTIONS)
            and re.search(r"imgnum=\d+|/images/|/image|/photo|/is/", u, re.I)
        ),
        None,
    )
    artist = meta_text(meta, "Attribution") or meta_text(meta, "Artist")
    if not original or not artist or len(artist) > 420:
        return None
    license_name = meta_text(meta, "LicenseShortName")
    license_link = meta.get("LicenseUrl", {}).get("value", "")
    if license_name.lower() in ("public domain", "cc0", "cc0 1.0"):
        license_link = source + "#Licensing"
    elif not (
        license_name.lower().startswith("cc by ")
        and host_matches(license_link, ("creativecommons.org",))
        and urlsplit(license_link).path.startswith("/licenses/by/")
    ):
        return None
    # Keep the complete frame. The linked record retains the original description.
    return dict(
        url=thumb,
        source=source,
        topic=taxon,
        crop=crop,
        caption="Reference photograph of " + taxon,
        credit=artist,
        license=license_name,
        licenseUrl=license_link,
        original=original,
    )


@lru_cache(maxsize=128)
def lookup(taxon, crop):
    params = dict(
        action="query",
        format="json",
        generator="search",
        gsrnamespace=6,
        gsrsearch=f'"{taxon}" "{crop}" Bugwood',
        gsrlimit=8,
        prop="imageinfo",
        iiprop="url|extmetadata|mime",
        iiurlwidth=640,
    )
    req = Request(
        "https://commons.wikimedia.org/w/api.php?" + urlencode(params),
        headers={"User-Agent": AGENT},
    )
    with urlopen(req, timeout=8) as response:
        data = json.loads(response.read(1_500_000))
    pages = sorted(
        data.get("query", {}).get("pages", {}).values(),
        key=lambda p: p.get("index", 99),
    )
    return next((p for page in pages if (p := photo_metadata(page, taxon, crop))), None)


def research_photo(research_text, sources):
    m = LOOKUP.search(research_text)
    if not m:
        return None
    taxon, crop = (v.strip() for v in m.groups())
    for s in sources.values():
        note = (s["title"] + " " + s["note"]).lower()
        if taxon.lower() not in note or crop.lower() not in note:
            continue
        try:
            photo = lookup(taxon, crop)
        except (OSError, ValueError, TypeError, KeyError):
            return None
        if photo:
            return dict(photo, id="collection-photo", evidence=s["url"])
        return None
    return None
