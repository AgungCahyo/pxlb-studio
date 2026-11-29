import re
import csv
import json
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parent

KB = ROOT / "pixquare-knowledge-base"
ASSETS = KB / "assets"
CATALOG = ROOT / "asset-catalog"

MANIFEST = CATALOG / "asset-manifest.json"
OUTPUT = CATALOG / "documentation-mapping"

OUTPUT.mkdir(parents=True, exist_ok=True)

# --------------------------------------------------
# LOAD ASSET MANIFEST
# --------------------------------------------------

if not MANIFEST.exists():
    raise FileNotFoundError(
        f"Manifest tidak ditemukan: {MANIFEST}"
    )

assets = json.loads(
    MANIFEST.read_text(encoding="utf-8")
)

# Index menggunakan beberapa kemungkinan nama/path
asset_index = {}

for asset in assets:

    filename = asset["filename"].lower()

    relative_path = asset["path"].replace("\\", "/").lower()

    asset_index.setdefault(filename, []).append(asset)
    asset_index.setdefault(relative_path, []).append(asset)


# --------------------------------------------------
# FIND MARKDOWN FILES
# --------------------------------------------------

markdown_files = list(KB.rglob("*.md"))

print(f"Markdown files: {len(markdown_files)}")
print(f"Assets indexed: {len(assets)}")


# --------------------------------------------------
# IMAGE REFERENCE REGEX
# --------------------------------------------------

markdown_image = re.compile(
    r'!\[([^\]]*)\]\(\s*(?:<([^>]+)>|([^\s)]+))'
    r'(?:\s+["\'][^"\']*["\'])?\s*\)',
    re.IGNORECASE
)

html_image = re.compile(
    r'<img\b[^>]*?\bsrc\s*=\s*["\']([^"\']+)["\']'
    r'[^>]*>',
    re.IGNORECASE | re.DOTALL
)

# Reference-style Markdown:
# ![Alt][image-reference]
reference_image = re.compile(
    r'!\[([^\]]*)\]\[([^\]]*)\]',
    re.IGNORECASE
)

reference_definition = re.compile(
    r'^\s*\[([^\]]+)\]:\s*(?:<([^>]+)>|(\S+))',
    re.MULTILINE
)


# --------------------------------------------------
# NORMALIZE IMAGE PATH
# --------------------------------------------------

def normalize_path(value):

    value = unquote(value.strip())

    parsed = urlparse(value)

    if parsed.scheme in ("http", "https"):
        value = parsed.path

    value = value.split("?")[0].split("#")[0]

    return value.replace("\\", "/")


def resolve_asset(source, markdown_file):

    source = normalize_path(source)

    if not source:
        return None

    filename = Path(source).name.lower()

    # Exact filename match
    candidates = asset_index.get(filename, [])

    if len(candidates) == 1:
        return candidates[0]

    # Try relative path from Markdown
    possible_paths = [
        markdown_file.parent / source,
        KB / source,
        ROOT / source,
        ASSETS / source,
    ]

    for candidate in possible_paths:

        if candidate.exists() and candidate.is_file():

            resolved = candidate.resolve()

            for asset in assets:

                asset_path = (
                    ROOT / asset["path"]
                ).resolve()

                if asset_path == resolved:
                    return asset

    # Try suffix matching
    for asset in assets:

        asset_path = asset["path"].replace("\\", "/").lower()

        if asset_path.endswith(source.lower()):
            return asset

    # Multiple same-name files: avoid guessing
    return None


# --------------------------------------------------
# SCAN DOCUMENTATION
# --------------------------------------------------

mapping = []
unmatched = []
reference_definitions = {}

for md in markdown_files:

    content = md.read_text(
        encoding="utf-8",
        errors="replace"
    )

    page_path = str(
        md.relative_to(KB)
    ).replace("\\", "/")

    page_title = md.stem.replace("-", " ").replace("_", " ").title()

    definitions = {}

    for match in reference_definition.finditer(content):

        label = match.group(1).strip().lower()

        source = match.group(2) or match.group(3)

        if source:
            definitions[label] = source.strip()

    reference_definitions[page_path] = definitions

    references = []

    # Standard Markdown images
    for match in markdown_image.finditer(content):

        alt = match.group(1)

        source = match.group(2) or match.group(3)

        if source:
            references.append({
                "source": source,
                "alt": alt,
                "type": "markdown"
            })

    # HTML images
    for match in html_image.finditer(content):

        tag = match.group(0)

        alt_match = re.search(
            r'\balt\s*=\s*["\']([^"\']*)["\']',
            tag,
            re.IGNORECASE
        )

        references.append({
            "source": match.group(1),
            "alt": alt_match.group(1) if alt_match else "",
            "type": "html"
        })

    # Reference-style images
    for match in reference_image.finditer(content):

        label = (
            match.group(2) or match.group(1)
        ).strip().lower()

        source = definitions.get(label)

        if source:

            references.append({
                "source": source,
                "alt": match.group(1),
                "type": "reference"
            })

    for ref in references:

        asset = resolve_asset(
            ref["source"],
            md
        )

        record = {
            "page": page_path,
            "page_title": page_title,
            "image_source": ref["source"],
            "alt_text": ref["alt"],
            "reference_type": ref["type"],
            "asset_id": asset["id"] if asset else None,
            "filename": asset["filename"] if asset else None,
            "asset_path": asset["path"] if asset else None,
        }

        if asset:
            mapping.append(record)
        else:
            unmatched.append(record)


# --------------------------------------------------
# GROUP ASSETS BY DOCUMENTATION PAGE
# --------------------------------------------------

page_groups = {}

for item in mapping:

    page = item["page"]

    page_groups.setdefault(
        page, []
    ).append(item)


# --------------------------------------------------
# GROUP DOCUMENTATION BY ASSET
# --------------------------------------------------

asset_groups = {}

for item in mapping:

    asset_id = item["asset_id"]

    asset_groups.setdefault(
        asset_id, []
    ).append(item)


# --------------------------------------------------
# EXPORT JSON
# --------------------------------------------------

result = {
    "summary": {
        "markdown_files": len(markdown_files),
        "assets_indexed": len(assets),
        "matched_references": len(mapping),
        "unique_assets_matched": len(asset_groups),
        "unmatched_references": len(unmatched),
        "pages_with_images": len(page_groups)
    },
    "pages": page_groups,
    "assets": asset_groups,
    "unmatched": unmatched
}

(OUTPUT / "documentation-image-map.json").write_text(
    json.dumps(result, indent=2, ensure_ascii=False),
    encoding="utf-8"
)


# --------------------------------------------------
# EXPORT CSV
# --------------------------------------------------

if mapping:

    with open(
        OUTPUT / "documentation-image-map.csv",
        "w",
        newline="",
        encoding="utf-8-sig"
    ) as f:

        writer = csv.DictWriter(
            f,
            fieldnames=mapping[0].keys()
        )

        writer.writeheader()
        writer.writerows(mapping)


# --------------------------------------------------
# EXPORT UNMATCHED REFERENCES
# --------------------------------------------------

with open(
    OUTPUT / "unmatched-references.json",
    "w",
    encoding="utf-8"
) as f:

    json.dump(
        unmatched,
        f,
        indent=2,
        ensure_ascii=False
    )


# --------------------------------------------------
# REPORT
# --------------------------------------------------

summary = result["summary"]

report = f"""
# PIXQUARE DOCUMENTATION ASSET MAPPING

- Markdown files: {summary['markdown_files']}
- Indexed assets: {summary['assets_indexed']}
- Matched references: {summary['matched_references']}
- Unique matched assets: {summary['unique_assets_matched']}
- Pages with images: {summary['pages_with_images']}
- Unmatched references: {summary['unmatched_references']}

## Pages

"""

for page, items in sorted(page_groups.items()):

    report += f"\n### {page}\n\n"

    for item in items:

        report += (
            f"- {item['asset_id']} — "
            f"{item['filename']} — "
            f"{item['alt_text']}\n"
        )

(OUTPUT / "MAPPING-REPORT.md").write_text(
    report,
    encoding="utf-8"
)


# --------------------------------------------------
# FINAL
# --------------------------------------------------

print("\n======================================")
print(" DOCUMENTATION MAPPING COMPLETE")
print("======================================")

for key, value in summary.items():
    print(f"{key}: {value}")

print(f"\nOutput: {OUTPUT}")