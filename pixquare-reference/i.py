from pathlib import Path
import json
import mimetypes

ASSET_DIR = Path("pixquare-knowledge-base/assets")
REPORT_DIR = Path("pixquare-knowledge-base/reports")

REPORT_DIR.mkdir(parents=True, exist_ok=True)

signatures = {
    b"\x89PNG\r\n\x1a\n": ".png",
    b"\xff\xd8\xff": ".jpg",
    b"GIF87a": ".gif",
    b"GIF89a": ".gif",
    b"RIFF": ".webp",
    b"<svg": ".svg",
    b"<?xml": ".svg",
}

results = []
counts = {}

for file in ASSET_DIR.iterdir():
    if not file.is_file():
        continue

    with file.open("rb") as f:
        header = f.read(32).lstrip()

    ext = None

    for signature, extension in signatures.items():
        if header.startswith(signature):
            ext = extension
            break

    if ext is None and header.startswith(b"RIFF"):
        ext = ".webp"

    if ext is None:
        ext = ".unknown"

    counts[ext] = counts.get(ext, 0) + 1

    results.append({
        "file": file.name,
        "detected_format": ext,
        "size": file.stat().st_size
    })

    if ext != ".unknown" and file.suffix.lower() == ".bin":
        new_file = file.with_suffix(ext)

        if not new_file.exists():
            file.rename(new_file)
            results[-1]["renamed_to"] = new_file.name

report = {
    "total": len(results),
    "formats": counts,
    "assets": results
}

(REPORT_DIR / "asset-inventory.json").write_text(
    json.dumps(report, indent=2, ensure_ascii=False),
    encoding="utf-8"
)

print("\n========== ASSET INVENTORY ==========")
print("Total:", len(results))

for ext, count in counts.items():
    print(f"{ext}: {count}")

print("\nReport: reports/asset-inventory.json")