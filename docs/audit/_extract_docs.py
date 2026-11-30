import os
import re

root = r"pixquare-reference/pixquare-knowledge-base/documentation"
out = r"docs/audit/_extracted"
os.makedirs(out, exist_ok=True)
count = 0
for dirpath, _, files in os.walk(root):
    for f in sorted(files):
        if not f.endswith(".md"):
            continue
        p = os.path.join(dirpath, f)
        text = open(p, encoding="utf-8").read()
        m = re.search(r"^# .+$", text, re.M)
        body = text[m.start() :] if m else text
        for marker in ["Last updated", "Powered by GitBook"]:
            i = body.rfind(marker)
            if i != -1:
                body = body[:i]
                break
        rel = os.path.relpath(p, root)
        dest_name = rel.replace("\\", "__").replace("/", "__")
        dest = os.path.join(out, dest_name)
        with open(dest, "w", encoding="utf-8") as fh:
            fh.write(body.strip() + "\n")
        count += 1
        print(f"{len(body.splitlines()):5d} {rel}")
print("FILES", count)
