"""Refresh searchable terms from the public CPN library's resource landing pages.

Run from the site root after refreshing data/catalog.json. A directory argument
can supply HTML snapshots named by the first 16 hex digits of SHA256(page URL).
Uses lxml, PyMuPDF and, for scanned PDFs, Tesseract. The output contains vocabulary, not copies of the source pages.
"""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from urllib.parse import urlsplit
import pymupdf
import json
import re
import sys
import shutil
import subprocess
from lxml import html

data = Path(__file__).resolve().parents[1] / "data"
snapshot = Path(sys.argv[1]) if len(sys.argv) > 1 else None
rows = json.loads((data / "catalog.json").read_text())["resources"]
select = """//div[contains(@class,'space-y-4') or contains(@class,'prose') or
    contains(concat(' ',normalize-space(@class),' '),' bard ')]//*[self::p or self::h2 or self::h3 or self::li]
    | //table//td | //table//th | //meta[@name='description']/@content | //v-image/@alt-text"""
generic = set("from into states extension crop protection network about with their that this these also between they disease publication have than when been field using more there which please provided figure each total some other only both during such resource copyright university authors rights reserved pest image photo credit page report podcast episode click learn here view website download".split())

def attachment_urls(doc):
    urls = []
    for anchor in doc.xpath("//a[@href]"):
        url = anchor.get("href")
        parsed = urlsplit(url)
        label = " ".join(anchor.text_content().lower().split())
        if (parsed.hostname in {"cropprotectionnetwork.s3.amazonaws.com", "crop-protection-network.s3.amazonaws.com", "cropprotectionnetwork.org"}
                and parsed.scheme == "https" and parsed.path.lower().endswith(".pdf")
                and ("download" in label or "[pdf" in label) and url not in urls):
            urls.append(url)
    return urls


def page_text(page):
    text = page.get_text()
    if re.search(r"[a-zA-Z]{4}", text) or not shutil.which("tesseract"):
        return text
    scale = min(2.4, 3000 / max(page.rect.width, page.rect.height))
    raster = page.get_pixmap(matrix=pymupdf.Matrix(scale,scale), colorspace=pymupdf.csGRAY)
    try:
        result = subprocess.run(["tesseract","stdin","stdout","--psm","11"],
                                input=raster.tobytes("png"), capture_output=True, timeout=60)
        if result.returncode == 0:
            return result.stdout.decode("utf-8", errors="ignore")
    except subprocess.TimeoutExpired:
        pass
    return text


def pdf_terms(url):
    cache = snapshot / (sha256(url.encode()).hexdigest()[:16] + ".pdf") if snapshot else None
    try:
        if cache and cache.exists():
            content = cache.read_bytes()
        else:
            with urlopen(Request(url, headers={"User-Agent":"CPNFieldGuide source index"}), timeout=20) as response:
                content = response.read(24_000_001)
            if len(content) > 24_000_000:
                return set()
            if cache:
                cache.write_bytes(content)
        with pymupdf.open(stream=content, filetype="pdf") as document:
            return {word for page in document for word in re.findall(r"[a-z]{3,}", page_text(page).lower())} - generic
    except (OSError, RuntimeError, ValueError):
        return set()

def index_row(row):
    url = row["url"]
    try:
        if snapshot:
            page = snapshot / (sha256(url.encode()).hexdigest()[:16] + ".html")
            if not page.exists():
                return None
            content = page.read_bytes()
        else:
            request = Request(url, headers={"User-Agent": "CPNFieldGuide source index"})
            with urlopen(request, timeout=25) as response:
                content = response.read()
    except HTTPError as error:
        if error.code in (404, 410):
            return None
        raise
    doc = html.fromstring(content)
    parts = [node if isinstance(node, str) else node.text_content() for node in doc.xpath(select)]
    terms = set(re.findall(r"[a-z]{3,}", " ".join(parts).lower())) - generic
    n_pdfs = 0
    for url in attachment_urls(doc):
        additional = pdf_terms(url)
        if additional:
            terms.update(additional)
            n_pdfs += 1
    return terms, n_pdfs

with ThreadPoolExecutor(5) as pool:
    results = list(pool.map(index_row, rows))
documents = [result[0] if result else None for result in results]
pdf_count = sum(result[1] for result in results if result)
frequency = Counter(word for terms in documents if terms for word in terms)
# Delta-encoded row numbers keep the download small. Order is bound to catalog URLs.
postings = {}
for i, words in enumerate(documents):
    for word in words or ():
        if frequency[word] <= len(rows)*0.80:
            postings.setdefault(word, []).append(i)
for word, ids in postings.items():
    postings[word] = [b-a for a,b in zip([0]+ids, ids)]
index = {"paths":[r["url"].split(".org/",1)[-1] for r in rows],
         "pdfAttachments":pdf_count, "missing":[i for i,v in enumerate(documents) if v is None], "terms":dict(sorted(postings.items()))}
output = data / "cpn-search.json"
output.write_text(json.dumps(index, ensure_ascii=False, separators=(",",":"))+"\n")
print(f"{len(rows)} resources, {sum(bool(d) for d in documents)} with page terms, {pdf_count} linked PDFs, {len(postings)} words, {output.stat().st_size} bytes")
