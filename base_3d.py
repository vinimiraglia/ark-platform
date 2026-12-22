"""Leitura e gravação da base do mapa 3D (`vila_assuncao_3d.html` e `map-base.html`).

A base pode estar embutida na página (PACKED_DATA_B64, gzip+base64) ou num arquivo próprio em
assets/data/, apontado por BASE_3D_SRC. As rotinas de atualização usam só estas funções e nunca
escrevem em index.html, que é uma cópia de dashboard_insights.html.
"""

from __future__ import annotations

import base64
import gzip
import hashlib
import json
import re
from pathlib import Path
from typing import Any, Dict, Optional

ROOT = Path(__file__).resolve().parent
PAGINA_BASE = ROOT / "vila_assuncao_3d.html"

_EMBUTIDA = re.compile(r"(PACKED_DATA_B64\s*=\s*['\"`])([A-Za-z0-9+/=]+)(['\"`])")
_EXTERNA = re.compile(r"BASE_3D_SRC\s*=\s*'([^'?#]+)[^']*'")
_PREFIXO = "window.ARK_3D_BASE="


def ler_base(pagina: Path = PAGINA_BASE) -> Optional[Dict[str, Any]]:
    """Base usada pela página, ou None se a página não tiver uma."""
    if not pagina.exists():
        return None
    html = pagina.read_text(encoding="utf-8", errors="ignore")
    m = _EMBUTIDA.search(html)
    if m:
        return json.loads(gzip.decompress(base64.b64decode(m.group(2))))
    m = _EXTERNA.search(html)
    if m:
        arquivo = pagina.parent / m.group(1)
        if arquivo.is_file():
            txt = arquivo.read_text(encoding="utf-8").strip()
            if txt.startswith(_PREFIXO) and txt.endswith(";"):
                return json.loads(txt[len(_PREFIXO):-1])
    return None


def _validar(antes: Dict[str, Any], depois: Dict[str, Any]) -> None:
    """Impede que uma atualização com falha apague boa parte da base publicada."""
    for chave in ("bairros", "empreendimentos_reais"):
        n0, n1 = len(antes.get(chave) or []), len(depois.get(chave) or [])
        if n0 and n1 < n0 * 0.8:
            raise RuntimeError(f"A nova base tem {n1} itens em '{chave}', contra {n0} na atual. Nada foi gravado.")


def gravar_base(dados: Dict[str, Any], pagina: Path = PAGINA_BASE) -> None:
    """Grava a base no mesmo formato em que a página já a usa."""
    atual = ler_base(pagina)
    if atual is None:
        raise RuntimeError(f"Base do mapa 3D não encontrada em {pagina.name}")
    _validar(atual, dados)
    corpo = json.dumps(dados, ensure_ascii=False, separators=(",", ":"))
    html = pagina.read_text(encoding="utf-8")
    m = _EMBUTIDA.search(html)
    if m:
        # mtime=0: a mesma base gera sempre o mesmo texto, sem mudança falsa no Git
        b64 = base64.b64encode(gzip.compress(corpo.encode("utf-8"), compresslevel=9, mtime=0)).decode("ascii")
        pagina.write_text(html[: m.start(2)] + b64 + html[m.end(2):], encoding="utf-8")
        return
    caminho = _EXTERNA.search(html).group(1)
    arquivo = pagina.parent / caminho
    arquivo.write_text(_PREFIXO + corpo + ";\n", encoding="utf-8")
    versao = hashlib.md5(arquivo.read_bytes()).hexdigest()[:10]
    # map-base.html usa o mesmo arquivo: o ?v= muda em todas as páginas que apontam para ele
    for p in pagina.parent.glob("*.html"):
        txt = p.read_text(encoding="utf-8")
        novo = re.sub(re.escape(caminho) + r"(\?v=[0-9a-f]+)?", f"{caminho}?v={versao}", txt)
        if novo != txt:
            p.write_text(novo, encoding="utf-8")
