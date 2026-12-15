#!/usr/bin/env python3
"""Gera o CSS do Tailwind (v3.4.17) e grava no bloco <style id="ark-tw-static"> de dashboard_insights.html.

Substitui o script do Tailwind via CDN, que bloqueava a renderização e montava o CSS no navegador.
Uso: python3 scripts/build_css.py   (precisa de Node/npx; depois rode scripts/sync_pages.py)
"""
from pathlib import Path
import re
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent.parent
HTML = ROOT / "dashboard_insights.html"
TAILWIND = "tailwindcss@3.4.17"

with tempfile.TemporaryDirectory() as tmp:
    out = Path(tmp) / "tw.css"
    cmd = [
        "npx", "--yes", TAILWIND,
        "-c", str(ROOT / "tailwind.config.js"),
        "-i", str(ROOT / "scripts" / "tailwind.css"),
        "-o", str(out),
        "--minify",
    ]
    res = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
    if res.returncode != 0:
        print(res.stderr, file=sys.stderr)
        sys.exit(res.returncode)
    css = out.read_text(encoding="utf-8").strip()

html = HTML.read_text(encoding="utf-8")
pattern = re.compile(r'(<style id="ark-tw-static">)(.*?)(</style>)', re.S)
if not pattern.search(html):
    sys.exit('[build_css] bloco <style id="ark-tw-static"> não encontrado')
html = pattern.sub(lambda m: m.group(1) + "\n" + css + "\n" + m.group(3), html, count=1)
HTML.write_text(html, encoding="utf-8")
print(f"[build_css] CSS do Tailwind gerado ({len(css):,} bytes) em {HTML.name}")
