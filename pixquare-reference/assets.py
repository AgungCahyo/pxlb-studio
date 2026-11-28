import re
import json
import hashlib
import urllib.request
import urllib.parse
import time
from pathlib import Path

DOCS_DIR = Path("pixquare-knowledge-base/documentation")
ASSETS_DIR = Path("pixquare-knowledge-base/assets")
REPORT_DIR = Path("pixquare-knowledge-base/reports")

ASSETS_DIR.mkdir(parents=True, exist_ok=True)
REPORT_DIR.mkdir(parents=True, exist_ok=True)

IMAGE_PATTERNS = [
    r'!\[[^\]]*\]\((https?://[^)\s]+)',
    r'<img[^>]+src=["\']([^"\']+)["\']',
]

downloaded = []
failed = []
seen = set()

def safe_extension(url):
    path = urllib.parse.urlparse(url).path
    ext = Path(path).suffix.lower()

    if ext in [".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"]:
        return ext

    return ".bin"

def download(url, source):
    if url in seen:
        return

    seen.add(url)

    try:
        request = urllib.request.Request(
            url,
            headers={"User-Agent": "Mozilla/5.0"}
        )

        with urllib.request.urlopen(request, timeout=30) as response:
            data = response.read()

        if not data:
            raise Exception("Empty response")

        digest = hashlib.sha256(data).hexdigest()
        ext = safe_extension(url)
        filename = digest[:20] + ext

        destination = ASSETS_DIR / filename
        destination.write_bytes(data)

        downloaded.append({
            "url": url,
            "file": str(destination),
            "source": str(source),
            "size": len(data)
        })

        print(f"[SAVED] {filename}")

    except Exception as e:
        failed.append({
            "url": url,
            "source": str(source),
            "error": str(e)
        })

        print(f"[FAILED] {url} | {e}")

for md_file in DOCS_DIR.rglob("*.md"):
    content = md_file.read_text(encoding="utf-8")

    urls = []

    for pattern in IMAGE_PATTERNS:
        urls.extend(re.findall(pattern, content, re.IGNORECASE))

    for raw_url in urls:
        url = urllib.parse.urljoin(
            "https://docs.pixquare.art/",
            raw_url.strip()
        )

        download(url, md_file)
        time.sleep(0.2)

    print(f"[SCANNED] {md_file}")

(REPORT_DIR / "assets-downloaded.json").write_text(
    json.dumps(downloaded, indent=2, ensure_ascii=False),
    encoding="utf-8"
)

(REPORT_DIR / "assets-failed.json").write_text(
    json.dumps(failed, indent=2, ensure_ascii=False),
    encoding="utf-8"
)

print("\n========== COMPLETE ==========")
print(f"Downloaded : {len(downloaded)}")
print(f"Failed     : {len(failed)}")
print(f"Saved to   : {ASSETS_DIR}")