import asyncio
import json
import re
import xml.etree.ElementTree as ET

from pathlib import Path
from urllib.parse import urlparse

from crawl4ai import AsyncWebCrawler, CrawlerRunConfig, CacheMode


# ==========================================
# CONFIGURATION
# ==========================================

SITEMAP = Path("sitemap-pages.xml")

OUTPUT = Path("pixquare-knowledge-base")

DOCS = OUTPUT / "documentation"
REPORTS = OUTPUT / "reports"

BASE_DOMAIN = "docs.pixquare.art"

MAX_RETRIES = 3
REQUEST_DELAY = 0.5

STATE_FILE = REPORTS / "progress.json"
SUCCESS_FILE = REPORTS / "successful.json"
FAILED_FILE = REPORTS / "failed.json"


# ==========================================
# DIRECTORY SETUP
# ==========================================

DOCS.mkdir(parents=True, exist_ok=True)
REPORTS.mkdir(parents=True, exist_ok=True)


def load_json(path, default):
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            pass

    return default


def save_json(path, data):
    path.write_text(
        json.dumps(data, indent=2, ensure_ascii=False),
        encoding="utf-8"
    )


# ==========================================
# SITEMAP PARSER
# ==========================================

def get_sitemap_urls():

    if not SITEMAP.exists():
        raise FileNotFoundError("sitemap-pages.xml tidak ditemukan")

    root = ET.parse(SITEMAP).getroot()

    urls = []

    for element in root.findall(".//{*}url"):

        loc = element.find("{*}loc")

        if loc is None or not loc.text:
            continue

        url = loc.text.strip()

        parsed = urlparse(url)

        if parsed.netloc != BASE_DOMAIN:
            continue

        if parsed.scheme != "https":
            continue

        if url not in urls:
            urls.append(url)

    return urls


# ==========================================
# FILE PATH GENERATOR
# ==========================================

def get_output_path(url):

    parsed = urlparse(url)

    path = parsed.path.strip("/")

    if not path:
        path = "index"

    parts = path.split("/")

    filename = parts[-1] + ".md"

    folder = DOCS.joinpath(*parts[:-1])

    folder.mkdir(parents=True, exist_ok=True)

    return folder / filename


# ==========================================
# MARKDOWN EXTRACTION
# ==========================================

def extract_markdown(result):

    markdown = result.markdown

    if hasattr(markdown, "raw_markdown"):
        markdown = markdown.raw_markdown

    if not isinstance(markdown, str):
        return ""

    return markdown.strip()


# ==========================================
# SCRAPER
# ==========================================

async def scrape_page(crawler, url):

    config = CrawlerRunConfig(
        cache_mode=CacheMode.BYPASS,
        check_robots_txt=True,
        page_timeout=60000
    )

    for attempt in range(1, MAX_RETRIES + 1):

        try:

            result = await crawler.arun(
                url,
                config=config
            )

            if not result.success:
                raise Exception(
                    getattr(result, "error_message", "Scraping failed")
                )

            markdown = extract_markdown(result)

            if not markdown:
                raise Exception("Markdown kosong")

            metadata = result.metadata or {}

            title = metadata.get("title", "")

            content = f"""---
title: "{title.replace('"', "'")}"
source: "{url}"
---

{markdown}
"""

            output_path = get_output_path(url)

            output_path.write_text(
                content,
                encoding="utf-8"
            )

            return {
                "url": url,
                "title": title,
                "file": str(output_path),
                "status": "success"
            }

        except Exception as error:

            print(
                f"[RETRY {attempt}/{MAX_RETRIES}] "
                f"{url} | {error}",
                flush=True
            )

            if attempt < MAX_RETRIES:
                await asyncio.sleep(attempt * 2)

    return {
        "url": url,
        "status": "failed"
    }


# ==========================================
# MAIN
# ==========================================

async def main():

    urls = get_sitemap_urls()

    completed = load_json(STATE_FILE, [])
    failed = load_json(FAILED_FILE, [])

    completed_urls = {
        item["url"] for item in completed
        if item.get("status") == "success"
    }

    remaining = [
        url for url in urls
        if url not in completed_urls
    ]

    print("\n" + "=" * 60)
    print("PIXQUARE DOCUMENTATION COLLECTOR")
    print("=" * 60)

    print(f"Total URLs     : {len(urls)}")
    print(f"Already saved  : {len(completed_urls)}")
    print(f"Remaining      : {len(remaining)}")

    print("=" * 60 + "\n")

    try:

        async with AsyncWebCrawler() as crawler:

            for number, url in enumerate(remaining, 1):

                print(
                    f"[{number}/{len(remaining)}] "
                    f"FETCHING: {url}",
                    flush=True
                )

                result = await scrape_page(crawler, url)

                if result["status"] == "success":

                    completed.append(result)

                    completed_urls.add(url)

                    print(
                        f"[SAVED] {result['file']}",
                        flush=True
                    )

                else:

                    failed.append(result)

                    print(
                        f"[FAILED] {url}",
                        flush=True
                    )

                # Save progress immediately
                save_json(STATE_FILE, completed)
                save_json(SUCCESS_FILE, completed)
                save_json(FAILED_FILE, failed)

                await asyncio.sleep(REQUEST_DELAY)

    except KeyboardInterrupt:

        print("\nCrawling dihentikan. Progress sudah disimpan.")

    finally:

        save_json(STATE_FILE, completed)
        save_json(SUCCESS_FILE, completed)
        save_json(FAILED_FILE, failed)

    print("\n" + "=" * 60)
    print("CRAWLING REPORT")
    print("=" * 60)

    print(f"Total URLs : {len(urls)}")
    print(f"Success    : {len(completed)}")
    print(f"Failed     : {len(failed)}")
    print(f"Remaining  : {len(urls) - len(completed_urls)}")

    print("=" * 60)


if __name__ == "__main__":
    asyncio.run(main())