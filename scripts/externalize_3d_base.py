#!/usr/bin/env python3
"""Tira a base do mapa 3D de dentro do HTML e grava num arquivo próprio em assets/data/.

Antes a base vinha embutida no HTML como texto gzip+base64 (PACKED_DATA_B64): o HTML ficava com ~2 MB,
era baixado de novo a cada mudança de qualquer linha da página e o navegador ainda precisava decodificar
o base64 e descompactar o gzip na thread principal.

Agora a base fica em assets/data/base-3d-*.js como `window.ARK_3D_BASE = {...};`. O arquivo:
- é baixado e guardado em cache separado do HTML (o ?v= muda só quando a base muda);
- vai comprimido pelo servidor/GitHub Pages, sem o acréscimo de ~33% do base64;
- é lido pelo próprio motor JS do navegador, sem atob/gzip manual;
- funciona também abrindo o HTML direto do disco (file://), porque é carregado como <script>.

Uso:
  python3 scripts/externalize_3d_base.py          # extrai a base embutida (se houver) e atualiza o ?v=
  python3 scripts/externalize_3d_base.py --check  # só confere que HTML e arquivo estão em dia (CI)
"""
from pathlib import Path
import base64
import gzip
import hashlib
import json
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
PAGES = {
    "vila_assuncao_3d.html": "assets/data/base-3d-vila.js",
    "map-base.html": "assets/data/base-3d-vila.js",
}
PREFIX = "window.ARK_3D_BASE="
B64_RE = re.compile(r"const PACKED_DATA_B64\s*=\s*['\"]([A-Za-z0-9+/=]+)['\"];")
SRC_RE = re.compile(r"(const BASE_3D_SRC\s*=\s*')([^']+)(';)")
PRELOAD_RE = re.compile(r'(<link rel="preload" as="script" id="ark-3d-base-preload" href=")([^"]+)(">)')

OLD_LOADER = """    async function loadEmbeddedData() {
      const clean = String(PACKED_DATA_B64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
      const pad = clean.length % 4 ? '='.repeat(4 - (clean.length % 4)) : '';
      const binStr = atob(clean + pad);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
      const txt = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
      return JSON.parse(txt);
    }"""
NEW_LOADER = """    // Performance: a base fica em assets/data/ (scripts/externalize_3d_base.py), com cache próprio,
    // em vez de vir embutida no HTML como gzip+base64.
    function loadEmbeddedData() {
      if (window.ARK_3D_BASE) return Promise.resolve(window.ARK_3D_BASE);
      return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = BASE_3D_SRC;
        s.async = true;
        s.onload = () => window.ARK_3D_BASE ? resolve(window.ARK_3D_BASE) : reject(new Error('base 3D vazia'));
        s.onerror = () => reject(new Error('não foi possível carregar a base 3D'));
        document.head.appendChild(s);
      });
    }"""


def read_base_js(path: Path) -> dict:
    txt = path.read_text(encoding="utf-8").strip()
    if not txt.startswith(PREFIX) or not txt.endswith(";"):
        raise ValueError(f"{path.name}: formato inesperado")
    return json.loads(txt[len(PREFIX):-1])


def write_base_js(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    path.write_text(PREFIX + body + ";\n", encoding="utf-8")


def version_of(path: Path) -> str:
    return hashlib.md5(path.read_bytes()).hexdigest()[:10]


def main() -> int:
    check = "--check" in sys.argv
    ok = True
    for page, rel in PAGES.items():
        html_path, js_path = ROOT / page, ROOT / rel
        html = html_path.read_text(encoding="utf-8")
        m = B64_RE.search(html)
        if m:
            if check:
                print(f"[FAIL] {page}: base ainda embutida; rode scripts/externalize_3d_base.py", file=sys.stderr)
                ok = False
                continue
            data = json.loads(gzip.decompress(base64.b64decode(m.group(1))).decode("utf-8"))
            write_base_js(js_path, data)
            if html.count(OLD_LOADER) != 1:
                print(f"[FAIL] {page}: carregador antigo não encontrado", file=sys.stderr)
                return 1
            html = html.replace(OLD_LOADER, NEW_LOADER)
            html = html[:m.start()] + f"const BASE_3D_SRC = '{rel}?v=0';" + html[m.end():]
            if 'id="ark-3d-base-preload"' not in html:
                html = html.replace("</head>", f'  <link rel="preload" as="script" id="ark-3d-base-preload" href="{rel}?v=0">\n</head>', 1)
            print(f"[externalize] {page}: base extraída para {rel} ({js_path.stat().st_size:,} bytes)")
        if not js_path.exists():
            print(f"[FAIL] {rel} não existe", file=sys.stderr)
            ok = False
            continue
        read_base_js(js_path)  # valida o formato
        want = f"{rel}?v={version_of(js_path)}"
        src, pre = SRC_RE.search(html), PRELOAD_RE.search(html)
        if not src or not pre:
            print(f"[FAIL] {page}: BASE_3D_SRC ou preload não encontrado", file=sys.stderr)
            ok = False
            continue
        if src.group(2) == want and pre.group(2) == want:
            print(f"[OK] {page} -> {want}")
            if not m:
                continue
        elif check:
            print(f"[FAIL] {page}: versão da base desatualizada; rode scripts/externalize_3d_base.py", file=sys.stderr)
            ok = False
            continue
        html = SRC_RE.sub(lambda x: x.group(1) + want + x.group(3), html, count=1)
        html = PRELOAD_RE.sub(lambda x: x.group(1) + want + x.group(3), html, count=1)
        html_path.write_text(html, encoding="utf-8")
        print(f"[externalize] {page} -> {want}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
