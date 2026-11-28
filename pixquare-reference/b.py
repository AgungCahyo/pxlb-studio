from pathlib import Path
import re
import json

DOCS = Path("pixquare-knowledge-base/documentation")
KNOWLEDGE = Path("pixquare-knowledge-base/knowledge")
REPORTS = Path("pixquare-knowledge-base/reports")

KNOWLEDGE.mkdir(parents=True, exist_ok=True)

CATEGORIES = {
    "APPLICATION": {
        "title": "Application Overview",
        "keywords": ["overview", "interface", "general"]
    },
    "CANVAS": {
        "title": "Canvas & Drawing Surface",
        "keywords": ["canvas", "resize", "guide-line", "reference-images"]
    },
    "TOOLS": {
        "title": "Drawing Tools",
        "keywords": [
            "brush", "eraser", "line", "shape", "selection",
            "color-bucket", "eye-dropper", "text", "liquify",
            "outline", "anti-aliasing", "color-replace",
            "color-adjustment", "levels-adjustment", "modifiers"
        ]
    },
    "LAYERS": {
        "title": "Layers & Cel System",
        "keywords": [
            "layer", "layers", "cel", "group", "tilemap",
            "magic-layers", "reference-layers"
        ]
    },
    "ANIMATION": {
        "title": "Animation & Timeline",
        "keywords": ["animation", "timeline", "frame", "timelapse"]
    },
    "COLOR-PALETTE": {
        "title": "Color & Palette System",
        "keywords": [
            "palette", "color", "gradient", "shading",
            "lospec", "color-reduction"
        ]
    },
    "FILE-FORMAT": {
        "title": "File Format & Import Export",
        "keywords": [
            "pixquare-file", "binary-specs", "export",
            "import", "integration", "pxpc", "pxtl"
        ]
    },
    "UI-INTERACTION": {
        "title": "Interface & User Interaction",
        "keywords": [
            "gesture", "shortcut", "hand", "joystick",
            "interface", "clipboard", "deep-link"
        ]
    },
    "ADDITIONAL-FEATURES": {
        "title": "Additional Features",
        "keywords": [
            "symmetry", "reference", "theme", "gallery",
            "custom-object", "storage"
        ]
    }
}


def read_markdown(path):
    return path.read_text(encoding="utf-8", errors="replace")


def extract_title(content, path):
    match = re.search(r"^#\s+(.+)$", content, re.MULTILINE)
    return match.group(1).strip() if match else path.stem.replace("-", " ").title()


def extract_headings(content):
    headings = re.findall(
        r"^(#{2,4})\s+(.+)$",
        content,
        re.MULTILINE
    )
    return headings


def categorize(path):
    text = str(path).lower()
    matched = []

    for category, data in CATEGORIES.items():
        if any(keyword in text for keyword in data["keywords"]):
            matched.append(category)

    return matched or ["APPLICATION"]


files = sorted(DOCS.rglob("*.md"))

if not files:
    raise SystemExit("Tidak ada file Markdown ditemukan!")

documents = []
category_documents = {key: [] for key in CATEGORIES}

for path in files:
    content = read_markdown(path)
    relative = path.relative_to(DOCS).as_posix()

    document = {
        "title": extract_title(content, path),
        "path": relative,
        "headings": extract_headings(content),
        "categories": categorize(path)
    }

    documents.append(document)

    for category in document["categories"]:
        category_documents[category].append(document)


# INDEX
index = [
    "# PXLB Technical Knowledge Base",
    "",
    "Technical reference compiled from Pixquare documentation.",
    "",
    f"Total source documents: **{len(documents)}**",
    "",
    "## Topic Index",
    ""
]

for category, data in CATEGORIES.items():
    index.append(f"### {data['title']}")
    index.append(f"Reference: `{category}.md`")
    index.append(f"Documents: {len(category_documents[category])}")
    index.append("")

index.extend([
    "## Source Documentation",
    ""
])

for doc in documents:
    index.append(
        f"- [{doc['title']}](../documentation/{doc['path']})"
    )

(KNOWLEDGE / "INDEX.md").write_text(
    "\n".join(index),
    encoding="utf-8"
)


# TOPIC DOCUMENTS
for category, data in CATEGORIES.items():
    output = [
        f"# {data['title']}",
        "",
        "> This file is an automatically generated source index.",
        "> Consult the original documentation for authoritative details.",
        "",
        f"Total references: {len(category_documents[category])}",
        "",
    ]

    for doc in category_documents[category]:
        output.append(f"## {doc['title']}")
        output.append(f"Source: `documentation/{doc['path']}`")
        output.append("")

        if doc["headings"]:
            output.append("### Contents")
            for level, heading in doc["headings"]:
                indent = "  " * (len(level) - 2)
                output.append(f"{indent}- {heading}")
            output.append("")

    (KNOWLEDGE / f"{category}.md").write_text(
        "\n".join(output),
        encoding="utf-8"
    )


# FEATURE MAPPING TEMPLATE
mapping = """# Pixquare → PXLB Studio Feature Mapping

Tujuan dokumen ini adalah membandingkan fitur Pixquare dengan implementasi PXLB Studio.

## Status

- IMPLEMENTED: Fitur sudah tersedia di PXLB.
- PARTIAL: Fitur tersedia tetapi belum lengkap.
- NOT IMPLEMENTED: Belum tersedia.
- NOT VERIFIED: Belum diperiksa.
- NOT APPLICABLE: Tidak relevan dengan PXLB.

## Feature Analysis

Untuk setiap fitur, gunakan format berikut:

### Nama Fitur

**Pixquare Source:**
- Dokumentasi:
- Perilaku yang dijelaskan:
- Batasan:

**PXLB Implementation:**
- Status:
- File atau modul terkait:
- Perilaku saat ini:

**Gap Analysis:**
- Perbedaan:
- Kekurangan:
- Risiko:

**Recommendation:**
- Rekomendasi implementasi:
- Prioritas:
- Dependencies:

---

Jangan menganggap fitur sudah diimplementasikan hanya karena dokumentasi Pixquare menjelaskannya.
Semua status PXLB harus diverifikasi terhadap source code PXLB Studio.
"""

(KNOWLEDGE / "FEATURE-MAPPING-PXLB.md").write_text(
    mapping,
    encoding="utf-8"
)


# REPORT
report = {
    "total_documents": len(documents),
    "categories": {
        category: len(items)
        for category, items in category_documents.items()
    },
    "documents": documents
}

REPORTS.mkdir(parents=True, exist_ok=True)

(REPORTS / "knowledge-index.json").write_text(
    json.dumps(report, indent=2, ensure_ascii=False),
    encoding="utf-8"
)

print("\n========== KNOWLEDGE BASE GENERATED ==========")
print("Documents:", len(documents))

for category, items in category_documents.items():
    print(f"{category}: {len(items)}")

print("\nOutput:", KNOWLEDGE)