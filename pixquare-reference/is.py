import os
import csv
import json
import math
import hashlib
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

# =====================================================
# CONFIGURATION
# =====================================================

ROOT = Path(__file__).resolve().parent

OUTPUT = ROOT / "asset-catalog"
THUMB_DIR = OUTPUT / "thumbnails"
CONTACT_DIR = OUTPUT / "contact-sheets"

THUMB_SIZE = (480, 360)

COLS = 4
CELL_W = 520
CELL_H = 430

SUPPORTED_FORMATS = {
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"
}

# =====================================================
# INITIALIZATION
# =====================================================

THUMB_DIR.mkdir(parents=True, exist_ok=True)
CONTACT_DIR.mkdir(parents=True, exist_ok=True)

print("\n========================================")
print(" PXLB PIXQUARE VISUAL ASSET CATALOG")
print("========================================\n")

# =====================================================
# DISCOVER ASSETS
# =====================================================

files = sorted([
    p for p in ROOT.rglob("*")
    if p.is_file()
    and p.suffix.lower() in SUPPORTED_FORMATS
    and OUTPUT not in p.parents
])

print(f"Found {len(files)} assets.\n")

records = []

# =====================================================
# PROCESS IMAGES
# =====================================================

for index, path in enumerate(files, start=1):

    asset_id = f"PX-{index:05}"

    try:
        with Image.open(path) as img:

            width, height = img.size
            image_format = img.format

            file_size = path.stat().st_size

            relative_path = str(
                path.relative_to(ROOT)
            ).replace("\\", "/")

            # Stable hash of original file
            sha256 = hashlib.sha256(
                path.read_bytes()
            ).hexdigest()

            # Create high-quality thumbnail
            preview = img.copy()

            if preview.mode not in ("RGB", "RGBA"):
                preview = preview.convert("RGBA")

            preview.thumbnail(
                THUMB_SIZE,
                Image.Resampling.LANCZOS
            )

            thumb_path = THUMB_DIR / f"{asset_id}.png"

            preview.save(
                thumb_path,
                format="PNG",
                optimize=True
            )

            # Category from source directory
            category = path.parent.name

            records.append({
                "id": asset_id,
                "filename": path.name,
                "path": relative_path,
                "category": category,
                "format": image_format,
                "width": width,
                "height": height,
                "file_size": file_size,
                "sha256": sha256,
                "thumbnail": f"thumbnails/{asset_id}.png",
                "original": f"../{relative_path}"
            })

            print(
                f"[{asset_id}] "
                f"{path.name} "
                f"({width}x{height})"
            )

    except Exception as error:

        print(f"[ERROR] {path}: {error}")

# =====================================================
# EXPORT JSON
# =====================================================

with open(
    OUTPUT / "asset-manifest.json",
    "w",
    encoding="utf-8"
) as file:

    json.dump(
        records,
        file,
        indent=2,
        ensure_ascii=False
    )

# =====================================================
# EXPORT CSV
# =====================================================

if records:

    with open(
        OUTPUT / "catalog.csv",
        "w",
        newline="",
        encoding="utf-8-sig"
    ) as file:

        writer = csv.DictWriter(
            file,
            fieldnames=records[0].keys()
        )

        writer.writeheader()
        writer.writerows(records)

# =====================================================
# CONTACT SHEETS
# =====================================================

def create_contact_sheet(items, filename):

    rows = math.ceil(len(items) / COLS)

    sheet = Image.new(
        "RGB",
        (COLS * CELL_W, rows * CELL_H),
        "#e8e8e8"
    )

    draw = ImageDraw.Draw(sheet)

    for index, item in enumerate(items):

        x = (index % COLS) * CELL_W
        y = (index // COLS) * CELL_H

        thumb_path = OUTPUT / item["thumbnail"]

        with Image.open(thumb_path) as img:

            img = img.convert("RGBA")

            sheet.paste(
                img,
                (x + 20, y + 15),
                img
            )

        draw.text(
            (x + 20, y + 385),
            item["id"],
            fill="#111111"
        )

        draw.text(
            (x + 20, y + 405),
            item["filename"][:55],
            fill="#333333"
        )

    sheet.save(
        CONTACT_DIR / filename,
        quality=95
    )


# All assets, divided into pages
for start in range(0, len(records), 40):

    batch = records[start:start + 40]

    page = (start // 40) + 1

    create_contact_sheet(
        batch,
        f"contact-sheet-{page:03}.jpg"
    )

# =====================================================
# CATEGORY GROUPING
# =====================================================

categories = {}

for item in records:

    category = item["category"]

    categories.setdefault(
        category, []
    ).append(item)

for category, items in categories.items():

    safe_name = "".join(
        c if c.isalnum() or c in "-_" else "_"
        for c in category
    )

    create_contact_sheet(
        items,
        f"category-{safe_name}.jpg"
    )

# =====================================================
# HTML GALLERY
# =====================================================

html = r"""
<!DOCTYPE html>
<html lang="en">

<head>

<meta charset="UTF-8">

<meta name="viewport"
content="width=device-width, initial-scale=1">

<title>PXLB - Pixquare Asset Catalog</title>

<style>

* {
    box-sizing: border-box;
}

body {
    margin: 0;
    background: #17191e;
    color: #f4f4f4;
    font-family: Arial, sans-serif;
}

header {
    padding: 24px;
    background: #22252c;
    position: sticky;
    top: 0;
    z-index: 5;
}

h1 {
    margin: 0 0 8px;
    font-size: 22px;
}

.stats {
    color: #aaa;
    font-size: 13px;
    margin-bottom: 18px;
}

.controls {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
}

input, select {
    padding: 11px;
    border: 1px solid #444;
    background: #17191e;
    color: white;
    border-radius: 4px;
}

input {
    flex: 1;
    min-width: 200px;
}

main {
    padding: 22px;
}

.grid {
    display: grid;
    grid-template-columns:
        repeat(auto-fill, minmax(230px, 1fr));
    gap: 16px;
}

.card {
    background: #252830;
    border: 1px solid #383c45;
    padding: 10px;
    cursor: pointer;
    min-width: 0;
}

.card:hover {
    border-color: #59bceb;
}

.card img {
    width: 100%;
    height: 190px;
    object-fit: contain;
    background: #111318;
}

.id {
    color: #59bceb;
    font-size: 12px;
    margin-top: 10px;
}

.name {
    font-size: 13px;
    overflow-wrap: anywhere;
    margin: 6px 0;
}

.meta {
    color: #999;
    font-size: 11px;
}

.modal {
    display: none;
    position: fixed;
    inset: 0;
    z-index: 10;
    background: rgba(0,0,0,.94);
    overflow: auto;
    padding: 25px;
}

.modal img {
    display: block;
    max-width: 95%;
    max-height: 78vh;
    object-fit: contain;
    margin: 20px auto;
}

.modal-content {
    max-width: 1100px;
    margin: auto;
    text-align: center;
}

.modal button {
    padding: 10px 20px;
    cursor: pointer;
}

.modal p {
    color: #bbb;
    overflow-wrap: anywhere;
}

@media(max-width:600px) {

    main {
        padding: 12px;
    }

    header {
        padding: 15px;
    }

}

</style>

</head>

<body>

<header>

<h1>PXLB / PIXQUARE ASSET CATALOG</h1>

<div class="stats" id="stats"></div>

<div class="controls">

<input
id="search"
placeholder="Search filename, ID, category..."
>

<select id="category">
<option value="">All categories</option>
</select>

<select id="sort">
<option value="id">Asset ID</option>
<option value="name">Filename</option>
<option value="resolution">Resolution</option>
</select>

</div>

</header>

<main>

<div class="grid" id="grid"></div>

</main>

<div class="modal" id="modal"
onclick="closeModal(event)">

<div class="modal-content">

<button onclick="hideModal()">
Close
</button>

<h2 id="modal-title"></h2>

<img id="modal-image">

<p id="modal-meta"></p>

<p id="modal-path"></p>

<a id="original-link"
target="_blank">
Open original image
</a>

</div>

</div>

<script>

let assets = [];

const grid = document.getElementById("grid");
const search = document.getElementById("search");
const category = document.getElementById("category");
const sort = document.getElementById("sort");

fetch("asset-manifest.json")
.then(response => response.json())
.then(data => {

    assets = data;

    const categories = [
        ...new Set(data.map(x => x.category))
    ].sort();

    categories.forEach(name => {

        const option = document.createElement("option");

        option.value = name;
        option.textContent = name;

        category.appendChild(option);

    });

    document.getElementById("stats").textContent =
        `${data.length} original assets indexed`;

    render();

});

function render() {

    const query = search.value.toLowerCase();

    const selected = category.value;

    let filtered = assets.filter(item => {

        const text = [
            item.id,
            item.filename,
            item.category,
            item.path
        ].join(" ").toLowerCase();

        return text.includes(query) &&
        (!selected || item.category === selected);

    });

    if(sort.value === "name") {
        filtered.sort((a,b) =>
            a.filename.localeCompare(b.filename)
        );
    }

    if(sort.value === "resolution") {
        filtered.sort((a,b) =>
            (b.width*b.height)-(a.width*a.height)
        );
    }

    grid.replaceChildren();

    filtered.forEach(item => {

        const card = document.createElement("div");
        card.className = "card";

        const img = document.createElement("img");
        img.src = item.thumbnail;
        img.loading = "lazy";

        const id = document.createElement("div");
        id.className = "id";
        id.textContent = item.id;

        const name = document.createElement("div");
        name.className = "name";
        name.textContent = item.filename;

        const meta = document.createElement("div");
        meta.className = "meta";
        meta.textContent =
            `${item.width} × ${item.height} | ${item.format} | ${item.category}`;

        card.append(img,id,name,meta);

        card.onclick = () => openModal(item);

        grid.appendChild(card);

    });

    document.getElementById("stats").textContent =
        `${filtered.length} / ${assets.length} assets`;
}

function openModal(item) {

    document.getElementById("modal").style.display = "block";

    document.getElementById("modal-title").textContent =
        item.id + " — " + item.filename;

    document.getElementById("modal-image").src =
        item.original;

    document.getElementById("modal-meta").textContent =
        `${item.width} × ${item.height} | ${item.format} | ${item.file_size} bytes`;

    document.getElementById("modal-path").textContent =
        item.path;

    document.getElementById("original-link").href =
        item.original;

}

function hideModal() {
    document.getElementById("modal").style.display = "none";
}

function closeModal(event) {
    if(event.target.id === "modal") hideModal();
}

search.addEventListener("input",render);
category.addEventListener("change",render);
sort.addEventListener("change",render);

document.addEventListener("keydown", event => {
    if(event.key === "Escape") hideModal();
});

</script>

</body>
</html>
"""

(OUTPUT / "index.html").write_text(
    html,
    encoding="utf-8"
)

# =====================================================
# REPORT
# =====================================================

report = f"""
# PIXQUARE ASSET INVENTORY

Total assets: {len(records)}

## Categories

"""

for category, items in sorted(categories.items()):

    report += f"- {category}: {len(items)} assets\n"

(OUTPUT / "ASSET-INVENTORY.md").write_text(
    report,
    encoding="utf-8"
)

# =====================================================
# SUMMARY
# =====================================================

print("\n========================================")
print(" CATALOG GENERATION COMPLETE")
print("========================================")

print(f"Total assets: {len(records)}")
print(f"Categories: {len(categories)}")

print(f"\nOutput: {OUTPUT}")

print("\nGenerated:")
print("- index.html")
print("- asset-manifest.json")
print("- catalog.csv")
print("- ASSET-INVENTORY.md")
print("- contact-sheets/")
print("- thumbnails/")

print("\nOpen index.html in your browser.")