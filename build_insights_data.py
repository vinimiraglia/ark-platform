#!/usr/bin/env python3
"""Extrai e consolida a base enxuta do Dashboard de Insights de Santo André."""
from __future__ import annotations

import base64
import gzip
import json
import math
import re
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent


def _hav_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(min(1.0, a)))


def _get_macro(b: Dict[str, Any]) -> str:
    s = b.get("slug", "")
    lat = b.get("lat", -23.66)
    lon = b.get("lon", -46.53)
    if s in (
        "centro", "jardim", "vila-assuncao", "vila-bastos", "vila-gilda",
        "vila-guiomar", "jardim-bela-vista", "casa-branca", "paraiso",
        "campestre", "vila-valparaiso", "vila-scarpelli", "jardim-jamaica",
    ):
        return "Centro & Eixo Nobre"
    if lat > -23.648:
        return "2º Subdistrito / Utinga"
    if lon > -46.505:
        return "Região Leste / Oratório"
    if lat < -23.695:
        return "Vila Luzita & Sul"
    return "Anel Intermediário"


def _simplify_poly(poly: List[float], max_pts: int = 18) -> List[int]:
    if not poly or len(poly) < 6:
        return []
    n = len(poly) // 2
    step = max(1, n // max_pts)
    out: List[int] = []
    for i in range(0, n, step):
        out.append(round(poly[2 * i]))
        out.append(round(poly[2 * i + 1]))
    return out


BASE_3D_JS_PREFIX = "window.ARK_3D_BASE="


def load_3d_base_from_html(html_path: Path) -> Optional[Dict[str, Any]]:
    """Lê a base do mapa 3D usada por uma página.

    Aceita os dois formatos: a base embutida no HTML (PACKED_DATA_B64, gzip+base64) e o arquivo
    separado em assets/data/ apontado por BASE_3D_SRC (ver scripts/externalize_3d_base.py).
    """
    if not html_path.exists():
        return None
    html = html_path.read_text(encoding="utf-8", errors="ignore")
    m = re.search(r"PACKED_DATA_B64\s*=\s*['\"]([A-Za-z0-9+/=]+)['\"]", html)
    if m:
        return json.loads(gzip.decompress(base64.b64decode(m.group(1))))
    m = re.search(r"BASE_3D_SRC\s*=\s*'([^'?#]+)", html)
    if m:
        js_path = (html_path.parent / m.group(1)).resolve()
        if js_path.is_file():
            txt = js_path.read_text(encoding="utf-8").strip()
            if txt.startswith(BASE_3D_JS_PREFIX) and txt.endswith(";"):
                return json.loads(txt[len(BASE_3D_JS_PREFIX):-1])
    return None


def build_insights_payload(base_dir: Path = BASE_DIR) -> Dict[str, Any]:
    d = None
    for candidate_name in ("map-base.html", "index.html", "vila_assuncao_3d.html"):
        d = load_3d_base_from_html(base_dir / candidate_name)
        if d is not None:
            break
    if d is None:
        ark_data_path = base_dir / "assets" / "ark-data.json"
        if ark_data_path.exists():
            return json.loads(ark_data_path.read_text(encoding="utf-8"))
        raise RuntimeError("PACKED_DATA_B64 não encontrado em map-base.html/index.html nem assets/ark-data.json")

    # Prefer fresh catalogo_imobiliario_santo_andre.json if present
    cat_path = base_dir / "catalogo_imobiliario_santo_andre.json"
    if cat_path.exists():
        cat = json.loads(cat_path.read_text(encoding="utf-8"))
        emps_raw = cat.get("empreendimentos", d.get("empreendimentos_reais", []))
    else:
        emps_raw = d.get("empreendimentos_reais", [])

    # Named landmarks/anchors (city_pois + atratores_mobilidade)
    anchors: List[Dict[str, Any]] = []
    seen = set()
    generic_names = {"parque / praça", "praça", "parque", "sem nome", ""}

    for p in d.get("city_pois", []):
        name = (p[3] or "").strip()
        lat, lon = p[6], p[7]
        if name and name.lower() not in generic_names and lat and lon and name not in seen:
            seen.add(name)
            anchors.append({"n": name, "lat": lat, "lon": lon, "c": "Âncora"})

    atr_path = base_dir / "atratores_mobilidade.geojson"
    if atr_path.exists():
        for feat in json.loads(atr_path.read_text(encoding="utf-8")).get("features", []):
            pr = feat.get("properties", {})
            name = (pr.get("nome") or "").strip()
            lat, lon = pr.get("lat"), pr.get("lon")
            if name and name.lower() not in generic_names and lat and lon and name not in seen:
                seen.add(name)
                anchors.append({
                    "n": name,
                    "lat": lat,
                    "lon": lon,
                    "c": pr.get("tipo_atrator") or "Mobilidade",
                })

    # Active businesses for 600m radius count
    com_pts = []
    com_path = base_dir / "comercios_ativos.geojson"
    if com_path.exists():
        for feat in json.loads(com_path.read_text(encoding="utf-8")).get("features", []):
            pr = feat.get("properties", {})
            if pr.get("lat") and pr.get("lon"):
                com_pts.append((pr["lat"], pr["lon"], float(pr.get("google_rating") or 0)))

    # Optional ITBI status
    itbi_path = base_dir / "dados" / "itbi_vila_assuncao.json"
    itbi_oficial = itbi_path.exists()

    # Build bairros with simplified SVG polygons + macroregion + commute
    bairros = []
    bairros_by_slug: Dict[str, Dict[str, Any]] = {}
    for b in d.get("bairros", []):
        comm = b.get("commute") or {}
        item = {
            "slug": b["slug"],
            "name": b["name"],
            "macro": _get_macro(b),
            "pop": b.get("pop", 0),
            "dom": b.get("dom", 0),
            "vac": b.get("vac", 0),
            "renda": b.get("renda", 0),
            "mediana": b.get("mediana", 0),
            "area": b.get("area_km2", 0),
            "pm2": b.get("precoM2", 0),
            "alug": b.get("alugM2", 0),
            "score": b.get("score", 0),
            "seg": b.get("seg", 0),
            "pois": b.get("pois", 0),
            "verts": b.get("verts", 0),
            "flood": b.get("flood", 0),
            "tag": b.get("tag", ""),
            "luos": b.get("zonaLuos", ""),
            "cx": round(b.get("cx", 0)),
            "cy": round(b.get("cy", 0)),
            "lat": b.get("lat"),
            "lng": b.get("lon"),
            "poly": _simplify_poly(b.get("poly", [])),
            "st": comm.get("st", "Estação Celso Daniel – SA"),
            "st_m": comm.get("st_dist_m", 0),
            "st_min": comm.get("st_min", 0),
        }
        bairros.append(item)
        bairros_by_slug[item["slug"]] = item

    # Build enriched empreendimentos with nearest 3 named anchors + 600m commerce count
    emps = []
    for e in emps_raw:
        lat, lon = e.get("lat"), e.get("lon")
        near = []
        c600 = 0
        if lat and lon:
            dists = sorted(
                ((round(_hav_m(lat, lon, a["lat"], a["lon"])), a["n"], a["c"]) for a in anchors),
                key=lambda x: x[0],
            )
            near = [[dist, nm, cat] for dist, nm, cat in dists[:3]]
            c600 = sum(1 for (clat, clon, _) in com_pts if _hav_m(lat, lon, clat, clon) <= 600)

        bench = e.get("bench") or {}
        emps.append({
            "slug": e["slug"],
            "bairro": e["bairro"],
            "macro": bairros_by_slug.get(e["slug"], {}).get("macro", "Anel Intermediário"),
            "nome": e["nome"],
            "const": e.get("construtora", ""),
            "end": e.get("endereco", ""),
            "est": e.get("estagio", "pronto"),
            "ent": e.get("entrega", ""),
            "pad": e.get("padrao", ""),
            "preco": e.get("minPreco", 0),
            "m2Min": e.get("m2Min", 0),
            "m2Max": e.get("m2Max", 0),
            "pm2": e.get("pm2Med", 0),
            "pm2Min": e.get("pm2Min", 0),
            "pm2Max": e.get("pm2Max", 0),
            "alug": e.get("alugM2", 0),
            "unid": e.get("unidades", 1),
            "url": e.get("url", ""),
            "regMed": bench.get("reg_med_m2", 0),
            "delta": bench.get("delta_reg_pct", 0),
            "status": bench.get("status_preco", "dentro"),
            "itbi": bench.get("itbi_ref_m2", 0),
            "comps": bench.get("reg_comps", 0),
            "near": near,
            "c600": c600,
        })

    fz = d.get("fipezap") or {}
    city = d.get("city") or {}
    mkt = d.get("market") or {}
    return {
        "city": {
            "pop": city.get("pop_total", 0),
            "dom": city.get("dom_total", 0),
            "bairros": city.get("bairros_total", len(bairros)),
            "emps": len(emps),
            "pois": city.get("pois_total", 0),
            "pm2": mkt.get("venda_m2_medio_brl", 0),
            "alug": mkt.get("aluguel_m2_medio_brl", 0),
            "yield": mkt.get("yield_anual_est_pct", 0),
            "fipezap_mes": city.get("fipezap_mes") or fz.get("ultimo_mes", ""),
            "imobs": city.get("imobiliarias_total", 0),
            "itbi_oficial": itbi_oficial,
        },
        "fipezap": {
            "ultimo": fz.get("ultimo"),
            "acum_venda": fz.get("acum_venda"),
            "acum_aluguel": fz.get("acum_aluguel"),
            "abc": fz.get("abc"),
            "serie": (fz.get("serie") or [])[-48:],
        },
        "bairros": bairros,
        "emps": emps,
    }


def rebuild_dashboard_html(base_dir: Path = BASE_DIR) -> int:
    payload = build_insights_payload(base_dir)
    data_str = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    html_path = base_dir / "dashboard_insights.html"
    html = html_path.read_text(encoding="utf-8")
    updated, count = re.subn(
        r"let DATA = \{.*?\};",
        lambda _: f"let DATA = {data_str};",
        html,
        count=1,
        flags=re.DOTALL,
    )
    if count != 1:
        raise RuntimeError("Marcador `let DATA = {...};` não encontrado em dashboard_insights.html")
    html_path.write_text(updated, encoding="utf-8")
    return len(updated)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Consolida dados do dashboard de insights de Santo André.")
    parser.add_argument("--rebuild-html", action="store_true", help="Atualiza o JSON embutido em dashboard_insights.html")
    parser.add_argument("--output", type=str, default="", help="Caminho opcional para salvar o JSON consolidado")
    args = parser.parse_args()

    if args.rebuild_html:
        size = rebuild_dashboard_html()
        print(f"OK: dashboard_insights.html atualizado ({size} bytes)")
    else:
        payload = build_insights_payload()
        s = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        out = Path(args.output) if args.output else Path("/tmp/sa_dashboard_data_v2.json")
        out.write_text(s, encoding="utf-8")
        print(f"OK: {len(payload['bairros'])} bairros, {len(payload['emps'])} emps, {len(s)} bytes -> {out}")
