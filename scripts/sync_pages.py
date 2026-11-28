#!/usr/bin/env python3
"""Sincroniza dashboard_insights.html -> index.html e valida sintaxe JS de todos os módulos."""
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "dashboard_insights.html"
DST = ROOT / "index.html"

html = SRC.read_text(encoding="utf-8")
idx = html.replace(
    "if (location.protocol.startsWith('http')) {",
    "if (location.protocol.startsWith('http') && !location.hostname.endsWith('github.io')) {",
)
DST.write_text(idx, encoding="utf-8")
print(f"[sync_pages] index.html sincronizado ({len(idx):,} bytes)")

# Validate inline script + external modular scripts with node --check
scripts = re.findall(r"<script(?:\s+[^>]*)?>(.*?)</script>", idx, re.S)
inline_js = max(scripts, key=len) if scripts else ""
tmp_js = Path("/tmp/ark_inline_check.js")
tmp_js.write_text(inline_js, encoding="utf-8")

to_check = [tmp_js]
for p in sorted((ROOT / "assets").glob("ark-*.js")):
    to_check.append(p)

for f in to_check:
    res = subprocess.run(["node", "--check", str(f)], capture_output=True, text=True)
    if res.returncode != 0:
        print(f"[FAIL] {f.name}:\n{res.stderr}", file=sys.stderr)
        sys.exit(1)
    print(f"[OK] syntax check: {f.name} ({f.stat().st_size:,} bytes)")
