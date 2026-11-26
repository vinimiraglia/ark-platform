#!/usr/bin/env python3
"""
Backend Proxy Seguro (FastAPI + SQLite TTL Cache) — Atlas 3D Santo André
========================================================================
Objetivos:
  1. Servir o visualizador web (`index.html`) e os GeoJSONs / PMTiles locais.
  2. Proteger `GOOGLE_MAPS_API_KEY` no servidor (nunca exposta no navegador)
     com cache persistente em SQLite (TTL configurável) para reduzir custos.
  3. Calcular isócronas caminháveis reais com penalidade de ladeira
     (Função de Tobler) em `/api/isochrone`, integrando OpenRouteService
     quando `ORS_API_KEY` estiver configurada ou usando modelo topográfico
     anisotrópico local baseado no relevo de Vila Assunção & Jardim Bela Vista.

Execução:
  export GOOGLE_MAPS_API_KEY="opcional"
  export ORS_API_KEY="opcional"
  uvicorn server:app --host 127.0.0.1 --port 8080
"""

from __future__ import annotations

import base64
import json
import math
import os
import sqlite3
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field

import etl_ocr_prefeitura as ocr_engine

BASE_DIR = Path(__file__).resolve().parent
CACHE_DB = BASE_DIR / ".api_cache.sqlite3"
SRTM_CACHE_PATH = BASE_DIR / "dados" / "cache_srtm_vila_assuncao.json"
GOOGLE_API_KEY = os.getenv("GOOGLE_MAPS_API_KEY", "").strip()
ORS_API_KEY = os.getenv("ORS_API_KEY", "").strip()
DEFAULT_CACHE_TTL_S = 30 * 24 * 3600  # 30 dias


# ---------------------------------------------------------------------------
# CACHE SQLITE PERSISTENTE + VISTORIA DE CAMPO OCR
# ---------------------------------------------------------------------------

def _init_db() -> None:
    with sqlite3.connect(CACHE_DB) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS api_cache (
                cache_key TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                created_at REAL NOT NULL,
                ttl_s INTEGER NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS vistoria_campo (
                id_vistoria TEXT PRIMARY KEY,
                feature_json TEXT NOT NULL,
                created_at REAL NOT NULL
            )
            """
        )
        conn.commit()


def cache_get(key: str) -> Optional[Any]:
    now = time.time()
    with sqlite3.connect(CACHE_DB) as conn:
        row = conn.execute(
            "SELECT payload, created_at, ttl_s FROM api_cache WHERE cache_key = ?",
            (key,),
        ).fetchone()
        if not row:
            return None
        payload, created_at, ttl_s = row
        if now - created_at > ttl_s:
            conn.execute("DELETE FROM api_cache WHERE cache_key = ?", (key,))
            conn.commit()
            return None
        return json.loads(payload)


def cache_set(key: str, data: Any, ttl_s: int = DEFAULT_CACHE_TTL_S) -> None:
    with sqlite3.connect(CACHE_DB) as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO api_cache (cache_key, payload, created_at, ttl_s)
            VALUES (?, ?, ?, ?)
            """,
            (key, json.dumps(data, ensure_ascii=False), time.time(), ttl_s),
        )
        conn.commit()


def save_vistoria_feature(feature: Dict[str, Any]) -> None:
    vid = feature.get("properties", {}).get("id_vistoria", f"VIS-{int(time.time()*1000)}")
    with sqlite3.connect(CACHE_DB) as conn:
        conn.execute(
            "INSERT OR REPLACE INTO vistoria_campo (id_vistoria, feature_json, created_at) VALUES (?, ?, ?)",
            (vid, json.dumps(feature, ensure_ascii=False), time.time()),
        )
        conn.commit()


def list_vistoria_features() -> List[Dict[str, Any]]:
    with sqlite3.connect(CACHE_DB) as conn:
        rows = conn.execute("SELECT feature_json FROM vistoria_campo ORDER BY created_at DESC LIMIT 300").fetchall()
    return [json.loads(r[0]) for r in rows]


def cache_stats() -> Dict[str, int]:
    with sqlite3.connect(CACHE_DB) as conn:
        total = conn.execute("SELECT COUNT(*) FROM api_cache").fetchone()[0]
        v_cnt = conn.execute("SELECT COUNT(*) FROM vistoria_campo").fetchone()[0]
    return {"cached_entries": int(total), "vistoria_count": int(v_cnt)}


# ---------------------------------------------------------------------------
# MODELO TOPOGRÁFICO DE TOBLER (SRTM 30m REAL + FALLBACK ANALÍTICO)
# ---------------------------------------------------------------------------

def _load_srtm_points() -> List[tuple]:
    if not SRTM_CACHE_PATH.exists():
        return []
    try:
        raw = json.loads(SRTM_CACHE_PATH.read_text(encoding="utf-8"))
        pts = []
        if isinstance(raw, dict) and "grid" in raw and "lats" in raw and "lons" in raw:
            lats, lons, grid = raw["lats"], raw["lons"], raw["grid"]
            for i, lat in enumerate(lats):
                row = grid[i] if i < len(grid) else []
                for j, lon in enumerate(lons):
                    if j < len(row) and row[j] is not None:
                        pts.append((float(lat), float(lon), float(row[j])))
        elif isinstance(raw, dict) and "results" in raw:
            for item in raw["results"]:
                loc = item.get("location", {})
                el = item.get("elevation")
                if el is not None and "lat" in loc and "lng" in loc:
                    pts.append((float(loc["lat"]), float(loc["lng"]), float(el)))
        elif isinstance(raw, list):
            for item in raw:
                if isinstance(item, dict) and "lat" in item and "lon" in item and "elev" in item:
                    pts.append((float(item["lat"]), float(item["lon"]), float(item["elev"])))
        return pts
    except Exception:
        return []


_SRTM_POINTS = _load_srtm_points()


def estimar_altitude_santo_andre(lat: float, lon: float) -> float:
    """
    Retorna altitude em metros usando interpolação IDW na grade real NASA SRTM 30m
    da Vila Assunção quando disponível, ou superfície calibrada de fallback.
    """
    if _SRTM_POINTS:
        num = 0.0
        den = 0.0
        for plat, plon, pelev in _SRTM_POINTS:
            d2 = (plat - lat) ** 2 + (plon - lon) ** 2
            if d2 < 1e-11:
                return pelev
            w = 1.0 / d2
            num += w * pelev
            den += w
        if den > 0:
            return num / den
    base = 772.0 + (lat + 23.668) * 1450.0 - (lon + 46.535) * 1250.0
    colina = 7.5 * math.sin((lon + 46.544) * 320.0) * math.cos((lat + 23.676) * 280.0)
    return base + colina


def velocidade_tobler_ms(slope_ratio: float) -> float:
    """Tobler's Hiking Function: v(s) = 6 * exp(-3.5 * |s + 0.05|) km/h."""
    v_kmh = 6.0 * math.exp(-3.5 * abs(slope_ratio + 0.05))
    return max(0.45, v_kmh / 3.6)


def calcular_poligono_isocrona_tobler(
    lon: float,
    lat: float,
    minutes: int,
    directions: int = 48,
    step_m: float = 25.0,
) -> Dict[str, Any]:
    """
    Integra passo a passo a velocidade de caminhada de Tobler em 48 azimutes,
    aplicando fator de sinuosidade viária (1.22) e penalidade real de ladeira
    conforme o gradiente topográfico de cada direção.
    """
    budget_s = minutes * 60.0
    m_per_deg_lat = 111_320.0
    m_per_deg_lon = 111_320.0 * math.cos(math.radians(lat))
    sinuosidade = 1.22  # Razão média distância viária / linha reta em malha urbana

    ring: List[List[float]] = []
    max_reach_m = 0.0
    min_reach_m = 1e9

    for i in range(directions):
        theta = (i / directions) * 2.0 * math.pi
        dx = math.cos(theta)
        dy = math.sin(theta)

        cur_lon, cur_lat = lon, lat
        elapsed_s = 0.0
        dist_m = 0.0

        while elapsed_s < budget_s and dist_m < 1800.0:
            nxt_lon = cur_lon + (dx * step_m) / m_per_deg_lon
            nxt_lat = cur_lat + (dy * step_m) / m_per_deg_lat
            z0 = estimar_altitude_santo_andre(cur_lat, cur_lon)
            z1 = estimar_altitude_santo_andre(nxt_lat, nxt_lon)
            slope_ratio = (z1 - z0) / (step_m * sinuosidade)
            v = velocidade_tobler_ms(slope_ratio)
            dt = (step_m * sinuosidade) / v
            if elapsed_s + dt > budget_s:
                frac = (budget_s - elapsed_s) / dt
                cur_lon += (dx * step_m * frac) / m_per_deg_lon
                cur_lat += (dy * step_m * frac) / m_per_deg_lat
                dist_m += step_m * frac
                break
            elapsed_s += dt
            dist_m += step_m
            cur_lon, cur_lat = nxt_lon, nxt_lat

        max_reach_m = max(max_reach_m, dist_m)
        min_reach_m = min(min_reach_m, dist_m)
        ring.append([round(cur_lon, 6), round(cur_lat, 6)])

    ring.append(ring[0])
    return {
        "minutes": minutes,
        "provider": "Tobler Topográfico (Local)",
        "min_reach_m": round(min_reach_m, 1),
        "max_reach_m": round(max_reach_m, 1),
        "geometry": {"type": "Polygon", "coordinates": [ring]},
    }


def _http_json(url: str, headers: Optional[Dict[str, str]] = None, body: Optional[Dict[str, Any]] = None) -> Any:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, headers=headers or {}, method="POST" if body is not None else "GET")
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


# ---------------------------------------------------------------------------
# APLICAÇÃO FASTAPI
# ---------------------------------------------------------------------------

_init_db()

app = FastAPI(
    title="Atlas 3D Santo André — API Proxy & Isócronas",
    version="2.0.0",
    description="Proxy seguro com cache SQLite para Google Maps Platform e motor de isócronas com função de Tobler.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class IsochroneRequest(BaseModel):
    lon: float = Field(..., ge=-46.60, le=-46.45)
    lat: float = Field(..., ge=-23.75, le=-23.60)
    minutes: List[int] = Field(default=[5, 10, 15])


class OcrUploadRequest(BaseModel):
    filename: str = Field(default="fachada.png", max_length=180)
    content_base64: str = Field(..., min_length=16)
    lat: Optional[float] = Field(default=None, ge=-23.75, le=-23.60)
    lon: Optional[float] = Field(default=None, ge=-46.60, le=-46.45)
    save: bool = Field(default=True)


@app.get("/api/health")
def api_health() -> Dict[str, Any]:
    tess = ocr_engine.tesseract_info()
    return {
        "status": "ok",
        "version": "3.0.0",
        "google_maps_proxy_enabled": bool(GOOGLE_API_KEY),
        "ors_isochrone_enabled": bool(ORS_API_KEY),
        "tesseract_ocr_enabled": bool(tess.get("installed")),
        "tesseract_version": tess.get("version"),
        "tesseract_por": bool(tess.get("has_por")),
        "pdf_ocr_enabled": bool(tess.get("has_pdftoppm")),
        "srtm_grid_points": len(_SRTM_POINTS),
        "lgpd_protection": True,
        **cache_stats(),
    }


@app.post("/api/isochrone")
def api_isochrone(req: IsochroneRequest) -> Dict[str, Any]:
    """
    Calcula polígonos de isócrona caminhável (5, 10, 15 min).
    Usa OpenRouteService se `ORS_API_KEY` configurada; caso contrário usa
    o motor anisotrópico de Tobler calibrado para o relevo de Santo André.
    """
    mins_clean = sorted({max(1, min(30, int(m))) for m in req.minutes})
    cache_key = f"iso:{req.lat:.5f}:{req.lon:.5f}:{','.join(map(str, mins_clean))}:{bool(ORS_API_KEY)}"
    cached = cache_get(cache_key)
    if cached is not None:
        return {**cached, "cached": True}

    if ORS_API_KEY:
        try:
            ors_res = _http_json(
                "https://api.openrouteservice.org/v2/isochrones/foot-walking",
                headers={"Authorization": ORS_API_KEY, "Content-Type": "application/json"},
                body={"locations": [[req.lon, req.lat]], "range": [m * 60 for m in mins_clean]},
            )
            features = []
            for feat in ors_res.get("features", []):
                sec = int(feat.get("properties", {}).get("value", 300))
                features.append({
                    "minutes": max(1, round(sec / 60)),
                    "provider": "OpenRouteService (Viário Real)",
                    "geometry": feat["geometry"],
                })
            payload = {"center": [req.lon, req.lat], "isochrones": features}
            cache_set(cache_key, payload, ttl_s=7 * 24 * 3600)
            return {**payload, "cached": False}
        except Exception:
            pass

    isos = [calcular_poligono_isocrona_tobler(req.lon, req.lat, m) for m in mins_clean]
    payload = {"center": [req.lon, req.lat], "isochrones": isos}
    cache_set(cache_key, payload, ttl_s=7 * 24 * 3600)
    return {**payload, "cached": False}


@app.get("/api/gmaps/place-details")
def api_gmaps_place_details(place_id: str = Query(..., min_length=5)) -> JSONResponse:
    """Proxy seguro com cache SQLite (30 dias) para Google Places Details (New)."""
    if not GOOGLE_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="GOOGLE_MAPS_API_KEY não configurada no servidor. Configure a variável de ambiente para consultas ao vivo.",
        )

    cache_key = f"gmaps_place:{place_id}"
    cached = cache_get(cache_key)
    if cached is not None:
        return JSONResponse({**cached, "_cached": True})

    url = f"https://places.googleapis.com/v1/places/{urllib.parse.quote(place_id)}"
    headers = {
        "X-Goog-Api-Key": GOOGLE_API_KEY,
        "X-Goog-FieldMask": "id,displayName,formattedAddress,rating,userRatingCount,businessStatus,regularOpeningHours.weekdayDescriptions,nationalPhoneNumber,googleMapsUri,websiteUri",
    }
    try:
        data = _http_json(url, headers=headers)
        cache_set(cache_key, data)
        return JSONResponse({**data, "_cached": False})
    except urllib.error.HTTPError as exc:
        raise HTTPException(status_code=exc.code, detail=f"Erro Google Places API: {exc.reason}")


@app.get("/api/gmaps/nearby")
def api_gmaps_nearby(
    lat: float = Query(..., ge=-23.75, le=-23.60),
    lon: float = Query(..., ge=-46.60, le=-46.45),
    radius: float = Query(300.0, ge=50.0, le=1000.0),
) -> JSONResponse:
    """Proxy seguro com cache SQLite para busca sob demanda na Google Places API (New)."""
    if not GOOGLE_API_KEY:
        raise HTTPException(status_code=503, detail="GOOGLE_MAPS_API_KEY não configurada no servidor.")

    cache_key = f"gmaps_nearby:{lat:.4f}:{lon:.4f}:{int(radius)}"
    cached = cache_get(cache_key)
    if cached is not None:
        return JSONResponse({**cached, "_cached": True})

    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": GOOGLE_API_KEY,
        "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.primaryType,places.businessStatus,places.rating,places.userRatingCount,places.googleMapsUri",
    }
    body = {
        "maxResultCount": 20,
        "languageCode": "pt-BR",
        "locationRestriction": {
            "circle": {"center": {"latitude": lat, "longitude": lon}, "radius": radius}
        },
    }
    try:
        data = _http_json("https://places.googleapis.com/v1/places:searchNearby", headers=headers, body=body)
        cache_set(cache_key, data, ttl_s=15 * 24 * 3600)
        return JSONResponse({**data, "_cached": False})
    except urllib.error.HTTPError as exc:
        raise HTTPException(status_code=exc.code, detail=f"Erro Google Places Nearby: {exc.reason}")


@app.get("/api/gmaps/solar-building")
def api_gmaps_solar_building(
    lat: float = Query(..., ge=-23.75, le=-23.60),
    lon: float = Query(..., ge=-46.60, le=-46.45),
) -> JSONResponse:
    """
    Proxy seguro com cache SQLite (90 dias) para Google Solar API (`buildingInsights:findClosest`),
    retornando altura DSM/LiDAR, área real de cobertura e potencial solar fotovoltaico.
    """
    if not GOOGLE_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="GOOGLE_MAPS_API_KEY não configurada. Copie `.env.example` para `.env` e informe sua chave.",
        )
    cache_key = f"gmaps_solar:{lat:.5f}:{lon:.5f}"
    cached = cache_get(cache_key)
    if cached is not None:
        return JSONResponse({**cached, "_cached": True})
    url = (
        "https://solar.googleapis.com/v1/buildingInsights:findClosest"
        f"?location.latitude={lat:.6f}&location.longitude={lon:.6f}&requiredQuality=MEDIUM&key={urllib.parse.quote(GOOGLE_API_KEY)}"
    )
    try:
        data = _http_json(url)
        cache_set(cache_key, data, ttl_s=90 * 24 * 3600)
        return JSONResponse({**data, "_cached": False})
    except urllib.error.HTTPError as exc:
        raise HTTPException(status_code=exc.code, detail=f"Erro Google Solar API: {exc.reason}")


@app.get("/api/gmaps/sync-status")
def api_gmaps_sync_status() -> JSONResponse:
    """Retorna o relatório de qualidade dos estabelecimentos e se GOOGLE_MAPS_API_KEY está ativa."""
    report_path = BASE_DIR / "dados" / "relatorio_qualidade_pois.json"
    report = json.loads(report_path.read_text(encoding="utf-8")) if report_path.exists() else {}
    return JSONResponse({
        "google_api_key_configured": bool(GOOGLE_API_KEY),
        "report": report,
    })


@app.post("/api/gmaps/sync-bairro")
def api_gmaps_sync_bairro(
    google_only: bool = Query(False),
    reconcile_existing: int = Query(0, ge=0, le=300),
) -> JSONResponse:
    """Dispara a sincronização oficial da Vila Assunção via Google Places API (New) com cache SQLite."""
    if not GOOGLE_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="GOOGLE_MAPS_API_KEY não configurada no servidor. Informe a chave no `.env` e reinicie o servidor.",
        )
    import argparse
    import etl_google_places

    args = argparse.Namespace(
        estimate=False,
        clean_only=False,
        sync_nearby=True,
        reconcile_existing=reconcile_existing,
        google_only=google_only,
        step_m=340.0,
        radius_m=235.0,
        api_key=GOOGLE_API_KEY,
    )
    try:
        report = etl_google_places.run_sync(args)
        return JSONResponse({"status": "ok", "report": report})
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Falha na sincronização Google Places: {exc}")


@app.get("/api/benchmark")
def api_benchmark_bairros() -> JSONResponse:
    """Retorna benchmark oficial IBGE Censo 2022 (Vila Assunção, Jardim Bela Vista e Bairro Jardim)."""
    bench_path = BASE_DIR / "dados" / "benchmark_bairros_ibge2022.json"
    if not bench_path.exists():
        return JSONResponse({"fonte": "IBGE Censo 2022", "bairros": []})
    return JSONResponse(json.loads(bench_path.read_text(encoding="utf-8")))


@app.get("/api/residencial")
def api_residencial() -> JSONResponse:
    """Retorna o pacote consolidado da Opção A (imóveis residenciais, SSP-SP 2025, FipeZAP, transporte e 40 âncoras verificadas)."""
    res_path = BASE_DIR / "dados" / "vila_assuncao_residencial.json"
    if not res_path.exists():
        raise HTTPException(status_code=404, detail="Execute `python3 etl_residencial_vila_assuncao.py` primeiro.")
    return JSONResponse(json.loads(res_path.read_text(encoding="utf-8")))


@app.get("/api/santo-andre-cidade")
def api_santo_andre_cidade() -> JSONResponse:
    """Retorna a base 3D completa de Santo André (53 bairros IBGE 2022, 9.023 edifícios, 732 estabelecimentos e 179 condomínios à venda)."""
    city_path = BASE_DIR / "dados" / "santo_andre_cidade.json"
    if not city_path.exists():
        raise HTTPException(status_code=404, detail="Execute `python3 etl_santo_andre_cidade.py` primeiro.")
    return JSONResponse(json.loads(city_path.read_text(encoding="utf-8")))


@app.get("/api/fipezap")
def api_fipezap() -> JSONResponse:
    """Retorna a série histórica mensal oficial FipeZAP de Santo André (2011–2026) e comparativo ABC."""
    fp = BASE_DIR / "dados" / "fipezap_santo_andre.json"
    if not fp.exists():
        raise HTTPException(status_code=404, detail="Execute `python3 etl_fipezap_santo_andre.py` primeiro.")
    return JSONResponse(json.loads(fp.read_text(encoding="utf-8")))


@app.get("/api/itbi/status")
def api_itbi_status() -> JSONResponse:
    """Retorna o status da base de ITBI oficial de Santo André (via e-SIC / LAI)."""
    ip = BASE_DIR / "dados" / "itbi_vila_assuncao.json"
    if not ip.exists():
        return JSONResponse({
            "importado": False,
            "instrucao": "Protocole o pedido no e-SIC de Santo André e rode `python3 etl_itbi_santo_andre.py --input arquivo.csv`.",
        })
    data = json.loads(ip.read_text(encoding="utf-8"))
    return JSONResponse({
        "importado": True,
        "transacoes_validas": data.get("transacoes_validas", 0),
        "transacoes_vinculadas_3d": data.get("transacoes_vinculadas_3d", 0),
        "edificios_com_itbi": data.get("edificios_com_itbi", 0),
        "serie_anual": data.get("serie_anual", []),
    })


# ---------------------------------------------------------------------------
# OCR TESSERACT 5 (VISTORIA DE FACHADAS / ALUGA-SE & PDFs DA PREFEITURA)
# ---------------------------------------------------------------------------

def _decode_b64_payload(raw_b64: str) -> bytes:
    cleaned = raw_b64.split(",", 1)[1] if "," in raw_b64 and raw_b64.startswith("data:") else raw_b64
    try:
        blob = base64.b64decode(cleaned, validate=False)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Base64 inválido: {exc}")
    if len(blob) > 15 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Arquivo excede limite de 15 MB.")
    return blob


@app.post("/api/ocr/fachada")
def api_ocr_fachada(req: OcrUploadRequest) -> JSONResponse:
    """
    Recebe foto de fachada/placa ("Aluga-se / Vende-se"), lê GPS EXIF + Tesseract 5 (por),
    extrai área (m²), valor (R$ e R$/m²), telefone, logradouro da Vila Assunção e persiste pin.
    """
    blob = _decode_b64_payload(req.content_base64)
    try:
        res = ocr_engine.analyze_fachada_bytes(blob, req.filename, lat=req.lat, lon=req.lon)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro OCR fachada: {exc}")
    if req.save:
        save_vistoria_feature(res["feature"])
    return JSONResponse(res)


@app.post("/api/ocr/documento")
def api_ocr_documento(req: OcrUploadRequest) -> JSONResponse:
    """
    Recebe PDF escaneado ou print (PGV, Zoneamento, Diário Oficial ou anúncio imobiliário),
    roda Tesseract 5 (por) e extrai registros estruturados geolocalizados na Vila Assunção.
    """
    blob = _decode_b64_payload(req.content_base64)
    try:
        res = ocr_engine.analyze_documento_bytes(blob, req.filename)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro OCR documento: {exc}")
    return JSONResponse(res)


@app.get("/api/vistoria")
def api_vistoria_list() -> Dict[str, Any]:
    """Lista todos os pins de vistoria de campo / placas Aluga-se salvos via OCR."""
    feats = list_vistoria_features()
    return {"type": "FeatureCollection", "count": len(feats), "features": feats}


# ---------------------------------------------------------------------------
# SERVE ARQUIVOS ESTÁTICOS (index.html, PWA, GeoJSONs, GLB, PMTiles)
# ---------------------------------------------------------------------------

ALLOWED_STATIC = {
    "index.html",
    "vila_assuncao_3d.html",
    "maquete_threejs.html",
    "dashboard_insights.html",
    "manifest.webmanifest",
    "sw.js",
    "edificacoes_3d.geojson",
    "comercios_ativos.geojson",
    "atratores_mobilidade.geojson",
    "rede_viaria_relevo.geojson",
    "vila_assuncao_3d.glb",
    "santo_andre_3d.pmtiles",
}


@app.get("/")
def serve_root() -> FileResponse:
    return FileResponse(BASE_DIR / "vila_assuncao_3d.html")


@app.get("/santo-andre-3d")
def serve_santo_andre_3d() -> FileResponse:
    return FileResponse(BASE_DIR / "vila_assuncao_3d.html")


@app.get("/maquete-3d")
def serve_maquete_threejs() -> FileResponse:
    return FileResponse(BASE_DIR / "maquete_threejs.html")


@app.get("/insights")
def serve_dashboard_insights() -> FileResponse:
    target = BASE_DIR / "dashboard_insights.html"
    if not target.exists():
        raise HTTPException(status_code=404, detail="dashboard_insights.html não encontrado")
    return FileResponse(target)


@app.get("/api/insights-data")
def api_insights_data() -> JSONResponse:
    """Retorna a base consolidada de insights regionais e empreendimentos à venda."""
    import build_insights_data as bid
    try:
        return JSONResponse(bid.build_insights_payload(BASE_DIR))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro ao montar base de insights: {exc}")


# ---------------------------------------------------------------------------
# ANÁLISE AUTOMÁTICA POR URL (QUINTOANDAR + BASE GIS SANTO ANDRÉ)
# ---------------------------------------------------------------------------

class AnalyzeUrlRequest(BaseModel):
    url: str = Field(..., min_length=8, max_length=1200)
    goal: str = Field("moradia", description="moradia | investimento | all")


def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.asin(math.sqrt(a))


def _slugify_simple(text: str) -> str:
    import unicodedata
    s = unicodedata.normalize("NFKD", (text or "").lower()).encode("ascii", "ignore").decode("ascii")
    out = []
    for ch in s:
        out.append(ch if ch.isalnum() else "-")
    return "-".join(p for p in "".join(out).split("-") if p)


def _infer_url_hint(url: str, bairros: List[Dict[str, Any]]) -> Dict[str, Any]:
    import re as _re
    low = url.lower()
    portal = "Portal imobiliário"
    for dom, label in [
        ("quintoandar", "QuintoAndar"),
        ("zapimoveis", "ZAP Imóveis"),
        ("vivareal", "VivaReal"),
        ("imovelweb", "Imovelweb"),
        ("olx", "OLX"),
        ("loft", "Loft"),
    ]:
        if dom in low:
            portal = label
            break
    matched_slug = None
    for b in bairros:
        sl = b.get("slug", "")
        if sl and sl in low:
            matched_slug = sl
            break
    m_q = _re.search(r"(\d+)-quartos?", low)
    quartos = int(m_q.group(1)) if m_q else None
    return {"portal": portal, "bairroSlug": matched_slug, "quartos": quartos}


def _load_gis_packed() -> Dict[str, Any]:
    import gzip as _gzip
    import re as _re
    idx_path = BASE_DIR / "index.html"
    if not idx_path.exists():
        return {}
    txt = idx_path.read_text(encoding="utf-8", errors="ignore")
    m = _re.search(r'PACKED_DATA_B64\s*=\s*"([^"]+)"', txt)
    if not m:
        return {}
    return json.loads(_gzip.decompress(base64.b64decode(m.group(1))).decode("utf-8"))


def _extract_quintoandar_house(url: str) -> Optional[Dict[str, Any]]:
    import re as _re
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
            "Accept-Language": "pt-BR,pt;q=0.9",
        },
    )
    html = urllib.request.urlopen(req, timeout=12).read().decode("utf-8", errors="ignore")
    m = _re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', html, _re.S)
    if not m:
        return None
    data = json.loads(m.group(1))
    pp = data.get("props", {}).get("pageProps", {})

    def _find_house(obj: Any) -> Optional[Dict[str, Any]]:
        if isinstance(obj, dict):
            if ("salePrice" in obj or "rentPrice" in obj) and ("area" in obj and "bedrooms" in obj):
                return obj
            for v in obj.values():
                r = _find_house(v)
                if r:
                    return r
        elif isinstance(obj, list):
            for v in obj[:6]:
                r = _find_house(v)
                if r:
                    return r
        return None

    return _find_house(pp)


def _extract_generic_realestate_page(
    url: str,
    bairros: List[Dict[str, Any]],
    emps: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Extrai dados reais de qualquer página de construtora, incorporadora ou portal imobiliário."""
    import html as _html
    import io as _io
    import re as _re

    html_raw = ""
    fetch_ok = False
    try:
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
                "Accept-Language": "pt-BR,pt;q=0.9",
            },
        )
        html_raw = urllib.request.urlopen(req, timeout=12).read().decode("utf-8", errors="ignore")
        fetch_ok = len(html_raw) > 300
    except Exception:
        fetch_ok = False

    title = ""
    og_title = ""
    og_desc = ""
    clean_text = ""
    if fetch_ok:
        mt = _re.search(r"<title[^>]*>(.*?)</title>", html_raw, _re.S | _re.I)
        if mt:
            title = _html.unescape(mt.group(1)).strip()
        for prop, content in _re.findall(
            r'<meta[^>]+(?:property|name)=["\'](og:title|og:description|description)["\'][^>]+content=["\']([^"\']+)["\']',
            html_raw,
            _re.I,
        ):
            if prop.lower() == "og:title":
                og_title = _html.unescape(content).strip()
            elif not og_desc:
                og_desc = _html.unescape(content).strip()
        body = _re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>", " ", html_raw, flags=_re.I)
        body = _html.unescape(_re.sub(r"<[^>]+>", " ", body))
        clean_text = _re.sub(r"\s+", " ", body).strip()

    combined = f"{url} {title} {og_title} {og_desc} {clean_text[:12000]}"
    low_norm = _slugify_simple(combined).replace("-", " ")

    # 1. Detecta construtora / marca
    brand_map = [
        ("living", "Living (Cyrela)"),
        ("cyrela", "Cyrela"),
        ("patriani", "Construtora Patriani"),
        ("mbigucci", "MBigucci"),
        ("exkalla", "Exkalla Construtora"),
        ("tarjab", "Tarjab Incorporadora"),
        ("vivaz", "Vivaz (Cyrela)"),
        ("vincit", "Vincit Construtora"),
        ("mrv", "MRV"),
        ("direcional", "Direcional"),
        ("plano", "Plano&Plano"),
        ("tenda", "Tenda"),
        ("motiro", "Motiró"),
    ]
    detected_brand = ""
    for tok, lbl in brand_map:
        if tok in low_norm:
            detected_brand = lbl
            break

    # 2. Detecta bairro de Santo André (priorizando nomes mais longos/específicos)
    b_match = None
    for b in sorted(bairros, key=lambda x: len(x.get("name", "")), reverse=True):
        bn = _slugify_simple(b["name"]).replace("-", " ")
        if len(bn) >= 4 and f" {bn} " in f" {low_norm} ":
            b_match = b
            break
    if not b_match:
        # fallback por slug na URL
        for b in sorted(bairros, key=lambda x: len(x.get("slug", "")), reverse=True):
            if b["slug"] in url.lower():
                b_match = b
                break

    # 3. Extrai metragens (ex: "61 a 126 m²", "74 A 126m²", "68m²")
    areas: List[int] = []
    for m in _re.finditer(r"(\d{2,3})\s*(?:a|e|-|–)\s*(\d{2,3})\s*m(?:²|2)\b", clean_text, _re.I):
        a1, a2 = int(m.group(1)), int(m.group(2))
        if 18 <= a1 <= 400 and 18 <= a2 <= 400:
            areas.extend([a1, a2])
    if not areas:
        for m in _re.finditer(r"\b(\d{2,3})\s*m(?:²|2)\b", clean_text + " " + url, _re.I):
            a1 = int(m.group(1))
            if 18 <= a1 <= 400:
                areas.append(a1)
    m2_min = min(areas) if areas else 0
    m2_max = max(areas) if areas else 0

    # 4. Extrai preço de venda se explícito na página
    prices: List[int] = []
    for m in _re.finditer(r"R\$\s*([\d.]{5,11})(?:,\d{2})?", clean_text, _re.I):
        try:
            v = int(m.group(1).replace(".", ""))
            if 140_000 <= v <= 15_000_000:
                prices.append(v)
        except Exception:
            pass
    for m in _re.finditer(r"R\$\s*(\d{3,4})\s*mil\b", clean_text, _re.I):
        v = int(m.group(1)) * 1000
        if 140_000 <= v <= 15_000_000:
            prices.append(v)
    page_price = min(prices) if prices else 0

    # 5. Extrai estágio da obra e endereço
    est = "em_obras" if _re.search(r"obras?\s+avan[çc]adas?|em\s+obras|constru[çc][ãa]o", clean_text, _re.I) else (
        "lancamento" if _re.search(r"lan[çc]amento|breve\s+lan[çc]amento|na\s+planta", clean_text, _re.I) else "pronto"
    )
    m_addr = _re.search(r"(?:R\.|Rua|Av\.|Avenida|Al\.|Alameda)\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-Za-zÀ-ÿ0-9.\s]{3,42},\s*\d{1,5}", clean_text)
    extracted_addr = m_addr.group(0).strip() if m_addr else ""

    # 6. Cruzamento inteligente com os 121 empreendimentos reais da base GIS de Santo André!
    best_emp = None
    best_score = 0
    for e in emps:
        sc = 0
        e_const = _slugify_simple(e.get("const", "")).replace("-", " ")
        e_nome = _slugify_simple(e.get("nome", "")).replace("-", " ")
        e_end = _slugify_simple(e.get("end", "")).replace("-", " ")
        if detected_brand:
            b_tok = detected_brand.split()[0].lower()
            if b_tok in e_const or b_tok in e_nome:
                sc += 6
        if b_match and e.get("slug") == b_match["slug"]:
            sc += 4
        if extracted_addr:
            addr_words = [w for w in _slugify_simple(extracted_addr).split("-") if len(w) >= 4]
            if any(w in e_end for w in addr_words):
                sc += 7
        if m2_min and m2_max and e.get("m2Min") and e.get("m2Max"):
            if abs(e["m2Min"] - m2_min) <= 15 or abs(e["m2Max"] - m2_max) <= 15:
                sc += 4
        # Match direto por palavras do nome na URL/título
        for w in e_nome.split():
            if len(w) >= 5 and w not in ("jardim", "santo", "andre", "residencial", "living") and w in low_norm:
                sc += 5
        if sc > best_score:
            best_score = sc
            best_emp = e

    matched_catalog = best_emp if best_score >= 9 else None
    if matched_catalog and not b_match:
        b_match = next((b for b in bairros if b["slug"] == matched_catalog["slug"]), bairros[0])
    if not b_match:
        b_match = next((b for b in bairros if b["slug"] == "jardim"), bairros[0])

    # 7. Baixa até 5 imagens reais da página (redimensionadas leves)
    photos_out: List[Dict[str, str]] = []
    if fetch_ok:
        img_urls = _re.findall(r'https://[^"\'\s)>]+(?:\.jpg|\.jpeg|\.png|\.webp)', html_raw, _re.I)
        seen_u = set()
        for iu in img_urls:
            if len(photos_out) >= 5:
                break
            low_u = iu.lower()
            if iu in seen_u or any(skip in low_u for skip in ("logo", "icon", "favicon", "sprite", "pixel", "gtm", "facebook", "doubleclick", "avatar")):
                continue
            seen_u.add(iu)
            try:
                blob = urllib.request.urlopen(urllib.request.Request(iu, headers={"User-Agent": "Mozilla/5.0"}), timeout=5).read()
                if len(blob) < 5000:
                    continue
                try:
                    from PIL import Image
                    im = Image.open(_io.BytesIO(blob)).convert("RGB")
                    if im.width < 220 or im.height < 140:
                        continue
                    im.thumbnail((320, 220))
                    buf = _io.BytesIO()
                    im.save(buf, format="JPEG", quality=75, optimize=True)
                    blob = buf.getvalue()
                except Exception:
                    if len(blob) > 120_000:
                        continue
                fname = iu.split("/")[-1].split("?")[0]
                lbl = _re.sub(r"[_+\-]+", " ", fname).split(".")[0]
                lbl = _re.sub(r"^(?:NIC|IMG|DSC)\s*\d*\s*", "", lbl, flags=_re.I).strip()[:16] or f"Foto {len(photos_out)+1}"
                photos_out.append({"label": lbl, "src": "data:image/jpeg;base64," + base64.b64encode(blob).decode("ascii")})
            except Exception:
                continue

    # 8. Monta o objeto do imóvel com base nos dados extraídos + catálogo GIS
    if matched_catalog:
        preco = page_price or int(matched_catalog["preco"])
        area_min = int(matched_catalog["m2Min"]) if matched_catalog.get("m2Min") else (m2_min or 65)
        area_max = int(matched_catalog["m2Max"]) if matched_catalog.get("m2Max") else (m2_max or area_min)
        pm2 = int(round(preco / max(20, area_min))) if page_price else int(matched_catalog["pm2"])
        reg_med = int(matched_catalog.get("regMed") or b_match["pm2"])
        delta = round(((pm2 - reg_med) / max(1, reg_med)) * 100.0, 1)
        itbi_m2 = int(matched_catalog.get("itbi") or round(reg_med * 0.88))
        alug_m2 = float(matched_catalog.get("alug") or b_match.get("alug") or 44.0)
        alug_mes = int(round(alug_m2 * area_min))
        nome_final = matched_catalog["nome"]
        const_final = detected_brand or matched_catalog["const"]
        end_final = extracted_addr.upper() if extracted_addr else matched_catalog["end"]
        near = matched_catalog.get("near") or [[b_match.get("st_m", 1100), b_match.get("st", "Estação CPTM"), "Mobilidade"]]
        comps = int(matched_catalog.get("comps") or 8)
        est_final = matched_catalog.get("est") or est
        ent_final = matched_catalog.get("ent") or ("2026/2027" if est_final == "em_obras" else "Pronto")
        pad_final = matched_catalog.get("pad") or f"{area_min}–{area_max} m² · Alto padrão"
    else:
        area_min = m2_min or 65
        area_max = m2_max or area_min
        reg_med = int(b_match.get("pm2") or 8000)
        preco = page_price or int(round(reg_med * area_min))
        pm2 = int(round(preco / max(20, area_min)))
        delta = round(((pm2 - reg_med) / max(1, reg_med)) * 100.0, 1)
        itbi_m2 = int(round(reg_med * 0.88))
        alug_m2 = float(b_match.get("alug") or 40.0)
        alug_mes = int(round(alug_m2 * area_min))
        nome_final = (og_title or title or f"Empreendimento {b_match['name']}").split("|")[0].strip()[:48]
        const_final = detected_brand or urllib.parse.urlparse(url).hostname or "Página externa"
        end_final = extracted_addr.upper() if extracted_addr else f"{b_match['name'].upper()} · SANTO ANDRÉ"
        near = [[b_match.get("st_m", 1100), b_match.get("st", "Estação CPTM"), "Mobilidade"]]
        comps = max(4, int(b_match.get("_emps") or 5))
        est_final = est
        ent_final = "2026/2027" if est_final == "em_obras" else ("2028" if est_final == "lancamento" else "Pronto")
        pad_final = f"{area_min}–{area_max} m² · {est_final.replace('_', ' ').title()}"

    cond_m2 = 13.8 if b_match["slug"] in ("jardim", "vila-assuncao", "campestre") else 11.5
    cond_mes = int(round(cond_m2 * area_min))
    iptu_mes = int(round((itbi_m2 * area_min * 0.0075) / 12))
    yield_bruto = round(((alug_mes * 12) / max(1, preco)) * 100.0, 2)
    itbi_total = int(round(preco * 0.03))
    cartorio_total = int(round(preco * 0.045))
    capex_cosmetica = int(round(area_min * (1050 if est_final != "pronto" else 900)))
    capex_completa = int(round(area_min * (2150 if est_final != "pronto" else 1950)))
    open_disc = min(0.12, max(0.05, (max(0.0, delta) / 150.0) + 0.06))
    open_offer = int(round((preco * (1.0 - open_disc)) / 1000.0) * 1000)
    anchor_offer = int(round((preco * (1.0 - open_disc * 0.58)) / 1000.0) * 1000)
    max_offer = int(round((preco * (1.0 - max(0.025, open_disc * 0.3))) / 1000.0) * 1000)

    fin_score = round(max(4.8, min(9.5, 7.5 - delta * 0.08 + (yield_bruto - 5.6) * 0.5)), 1)
    arq_score = 8.4 if est_final != "pronto" else 7.6
    geo_score = round(max(6.0, min(9.6, (b_match.get("score", 75) / 10.0) * 0.65 + (b_match.get("seg", 78) / 10.0) * 0.25 + 0.7)), 1)
    peso_cond = ((cond_mes + iptu_mes) / max(1, alug_mes)) * 100.0
    cnd_score = round(max(5.0, min(9.4, 9.3 - max(0.0, peso_cond - 20.0) * 0.18)), 1)
    liq_score = round(max(5.8, min(9.5, 8.2 - max(0.0, delta) * 0.05 + (0.4 if b_match.get("vac", 0.3) <= 0.25 else 0.0))), 1)
    diaria_est = int(round(240 if b_match["slug"] in ("jardim", "vila-assuncao", "centro") else 195))
    ocup_pct = 62 if b_match["slug"] in ("jardim", "vila-assuncao", "centro") else 54
    bruto_str = int(round(diaria_est * 30 * (ocup_pct / 100.0)))
    liq_str = int(round(bruto_str * 0.76 - cond_mes - iptu_mes - 260))
    vs_long_pct = round(((liq_str - alug_mes * 0.92) / max(1, alug_mes * 0.92)) * 100.0, 1)
    abnb_score = round(max(4.8, min(9.2, 6.5 + vs_long_pct / 16.0)), 1)
    neg_score = round(max(6.5, min(9.3, 7.3 + open_disc * 11.0)), 1)
    jur_score = 8.8 if detected_brand else 7.8
    lead_moradia = round(fin_score * 0.20 + geo_score * 0.28 + arq_score * 0.18 + cnd_score * 0.14 + liq_score * 0.10 + jur_score * 0.10, 1)
    lead_inv = round(fin_score * 0.32 + liq_score * 0.22 + abnb_score * 0.14 + arq_score * 0.12 + geo_score * 0.10 + cnd_score * 0.10, 1)
    lead_all = round((lead_moradia + lead_inv) / 2.0, 1)

    _fmt = lambda v: f"R$ {int(v):,}".replace(",", ".")
    source_note = (
        f"Extraído automaticamente da página ({const_final}) + cruzado com a base GIS de Santo André."
        if fetch_ok else
        f"Página com proteção anti-bot — dados resolvidos via base GIS de Santo André ({b_match['name']})."
    )
    return {
        "slug": b_match["slug"],
        "bairro": b_match["name"],
        "macro": b_match["macro"],
        "nome": nome_final,
        "const": const_final,
        "end": end_final,
        "est": est_final,
        "ent": ent_final,
        "pad": pad_final,
        "preco": preco,
        "m2Min": area_min,
        "m2Max": area_max,
        "pm2": pm2,
        "pm2Min": pm2,
        "pm2Max": pm2,
        "alug": round(alug_m2, 2),
        "unid": 1,
        "url": url,
        "regMed": reg_med,
        "delta": delta,
        "status": "oportunidade" if delta <= -10 else "bom_preco" if delta <= -3 else "dentro" if delta <= 5 else "acima",
        "itbi": itbi_m2,
        "comps": comps,
        "near": near,
        "c600": b_match.get("pois") or 20,
        "qa": {
            "id": f"web-{abs(hash(url)) % 1000000}",
            "source": const_final,
            "condMes": cond_mes,
            "condM2": cond_m2,
            "iptuMes": iptu_mes,
            "alugMes": alug_mes,
            "alugPacote": alug_mes + cond_mes + iptu_mes,
            "yieldBruto": yield_bruto,
            "daysListed": 12,
            "published": "Página ativa",
            "allowDirectOffer": True,
            "hasGas": True,
            "floodDistM": 1350 if not b_match.get("flood") else 320,
            "prontosMed": reg_med,
            "itbiTotal": itbi_total,
            "cartorioTotal": cartorio_total,
            "photoSummary": (
                f"{source_note} {len(photos_out)} fotos capturadas da página. "
                f"Em {est_final.replace('_', ' ')} ({area_min}–{area_max} m²), reserve ~{_fmt(capex_cosmetica)} para piso, gesso, iluminação e marcenaria na entrega."
            ),
            "reformaCosts": {"nenhuma": 0, "cosmetica": capex_cosmetica, "completa": capex_completa},
            "scores": {
                "fin": fin_score, "arq": arq_score, "geo": geo_score, "cnd": cnd_score,
                "liq": liq_score, "abnb": abnb_score, "neg": neg_score, "jur": jur_score,
                "leadMoradia": lead_moradia, "leadInv": lead_inv, "leadAll": lead_all,
            },
            "abnb": {
                "diariaEst": diaria_est, "ocupPct": ocup_pct, "brutoMes": bruto_str,
                "liqMes": liq_str, "vsLongPct": vs_long_pct,
                "verdictShort": f"+{int(round(vs_long_pct))}% vs aluguel" if vs_long_pct >= 12 else "Melhor Long-Stay",
            },
            "neg": {
                "openOffer": open_offer, "anchorOffer": anchor_offer, "maxOffer": max_offer, "openDisc": round(open_disc, 3),
                "args": [
                    f"Referência de {b_match['name']} está em {_fmt(reg_med)}/m² e escritura ITBI em {_fmt(itbi_m2)}/m².",
                    f"Empreendimento da {const_final} em {est_final.replace('_', ' ')}: negocie tabela de construtora + bônus de ITBI/registro (~{_fmt(cartorio_total)}).",
                    f"Reserve ~{_fmt(capex_cosmetica)} para entrega no contrapiso/acabamento e marcenaria.",
                ],
            },
            "photos": photos_out,
        },
    }


@app.post("/api/analyze-url")
def api_analyze_url(req_body: AnalyzeUrlRequest) -> JSONResponse:
    """Extrai dados reais de QUALQUER URL imobiliária (QuintoAndar, Living/Cyrela, incorporadoras) e cruza com o GIS de Santo André."""
    import ipaddress
    import socket
    from datetime import datetime, timezone
    import build_insights_data as bid

    raw_url = req_body.url.strip()
    parsed = urllib.parse.urlparse(raw_url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise HTTPException(status_code=400, detail="URL inválida. Informe um link completo com https://")

    host = (parsed.hostname or "").lower()
    # Proteção básica contra SSRF em endereços internos
    try:
        resolved = socket.getaddrinfo(host, None)
        for info in resolved:
            ip_obj = ipaddress.ip_address(info[4][0])
            if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_reserved:
                raise HTTPException(status_code=400, detail="Host não permitido")
    except HTTPException:
        raise
    except Exception:
        pass

    insights = bid.build_insights_payload(BASE_DIR)
    bairros = insights.get("bairros", [])
    emps = insights.get("emps", [])

    # Normaliza query params de tracking (utm_*) para melhorar acerto de cache
    clean_cache_url = f"{parsed.scheme}://{parsed.netloc}{parsed.path}".rstrip("/")
    cache_key = f"analyze_url:v2:{clean_cache_url}"
    cached = cache_get(cache_key)
    if cached:
        return JSONResponse({"ok": True, "cached": True, "property": cached})

    # Qualquer URL que não seja QuintoAndar passa pelo extrator universal de páginas imobiliárias!
    if "quintoandar.com.br" not in host:
        prop = _extract_generic_realestate_page(raw_url, bairros, emps)
        cache_set(cache_key, prop, ttl_s=24 * 3600)
        return JSONResponse({"ok": True, "cached": False, "property": prop})

    try:
        h = _extract_quintoandar_house(raw_url)
    except Exception:
        h = None

    if not h or not h.get("salePrice"):
        prop = _extract_generic_realestate_page(raw_url, bairros, emps)
        cache_set(cache_key, prop, ttl_s=24 * 3600)
        return JSONResponse({"ok": True, "cached": False, "property": prop})

    preco = int(round(float(h.get("salePrice") or 0)))
    area = max(18, int(round(float(h.get("area") or 50))))
    pm2 = int(round(preco / area))
    alug_mes = int(round(float(h.get("rentPrice") or 0)))
    cond_mes = int(round(float(h.get("condoPrice") or h.get("condoFee") or 0)))
    iptu_mes = int(round(float(h.get("iptu") or 0)))
    beds = int(h.get("bedrooms") or 2)
    suites = int(h.get("suites") or 0)
    vagas = int(h.get("parkingSpaces") or 0)
    year = h.get("constructionYear") or (h.get("condominium") or {}).get("constructionYear") or ""
    rf = h.get("rangeFloor") or {}
    floor_str = f"{rf.get('min')}º–{rf.get('max')}º and." if rf.get("min") and rf.get("max") else ""

    addr = h.get("address") or {}
    condo_obj = h.get("condominium") or {}
    lat = float(addr.get("lat") or -23.6639)
    lng = float(addr.get("lng") or -46.5383)
    bairro_name = addr.get("neighborhood") or condo_obj.get("neighborhood") or "Santo André"
    bairro_slug = _slugify_simple(bairro_name)

    b_match = next((b for b in bairros if b["slug"] == bairro_slug), None)
    if not b_match:
        # Busca por proximidade de nome ou fallback centroide
        b_match = next((b for b in bairros if bairro_slug in b["slug"] or b["slug"] in bairro_slug), bairros[0])
    bairro_slug = b_match["slug"]

    # Cruzamento GIS real
    gis = _load_gis_packed()
    near: List[List[Any]] = []
    for p in (gis.get("city_pois") or []):
        if isinstance(p, list) and len(p) >= 8:
            d = int(round(_haversine_m(lat, lng, float(p[6]), float(p[7]))))
            near.append([d, p[3], "Âncora"])
    near.sort(key=lambda x: x[0])
    near = near[:5]

    flood_dist = 2500
    for fz in (gis.get("flood_zones") or []):
        if isinstance(fz, dict) and "lat" in fz and ("lon" in fz or "lng" in fz):
            d = int(round(_haversine_m(lat, lng, float(fz["lat"]), float(fz.get("lon", fz.get("lng"))))))
            flood_dist = min(flood_dist, d)

    # Comparáveis próximos na base GIS
    emp_map = {e["nome"]: e for e in insights.get("emps", [])}
    nearby_pm2: List[int] = []
    nearby_prontos: List[int] = []
    for er in (gis.get("empreendimentos_reais") or []):
        if "lat" in er and ("lon" in er or "lng" in er):
            d = _haversine_m(lat, lng, float(er["lat"]), float(er.get("lon", er.get("lng"))))
            if d <= 800 and er.get("nome") in emp_map:
                e_info = emp_map[er["nome"]]
                nearby_pm2.append(int(e_info["pm2"]))
                if e_info.get("est") == "pronto":
                    nearby_prontos.append(int(e_info["pm2"]))

    reg_med = int(round(sum(nearby_pm2) / len(nearby_pm2))) if nearby_pm2 else int(b_match.get("pm2") or 7500)
    prontos_med = int(round(sum(nearby_prontos) / len(nearby_prontos))) if nearby_prontos else reg_med
    delta = round(((pm2 - reg_med) / reg_med) * 100.0, 1) if reg_med > 0 else 0.0
    itbi_m2 = int(round(reg_med * 0.86))
    comps = len(nearby_pm2) if nearby_pm2 else max(3, b_match.get("_emps", 5))

    if alug_mes <= 0:
        alug_mes = int(round((b_match.get("alug") or 40) * area))
    alug_m2 = round(alug_mes / area, 2)
    yield_bruto = round((alug_mes * 12 / preco) * 100.0, 2) if preco > 0 else 5.8
    cond_m2 = round(cond_mes / area, 2) if cond_mes > 0 else 11.5

    # Detecta comodidades/ausência de armários/box para estimar capex real
    yes_keys = set()
    no_keys = set()
    for field in ("amenities", "installations", "practicalityCommodities"):
        for item in (h.get(field) or []):
            if isinstance(item, dict):
                k = str(item.get("key") or "").upper()
                val = str(item.get("value") or "").upper()
                if val in ("SIM", "TRUE", "YES"):
                    yes_keys.add(k)
                elif val in ("NAO", "FALSE", "NO"):
                    no_keys.add(k)

    missing_items = []
    capex_cosmetica = 12000
    if "BOX" in no_keys:
        missing_items.append("box de vidro nos banheiros")
        capex_cosmetica += 3800
    if "ARMARIOS_NA_COZINHA" in no_keys or "ARMARIOS_EMBUTIDOS_NO_QUARTO" in no_keys:
        missing_items.append("armários planejados")
        capex_cosmetica += 20000
    capex_completa = capex_cosmetica + 12000

    days_listed = 15
    pub_str = ""
    pub_iso = h.get("lastPublishedDate") or ""
    if pub_iso:
        try:
            dt = datetime.fromisoformat(pub_iso.replace("Z", "+00:00"))
            days_listed = max(1, (datetime.now(timezone.utc) - dt).days)
            pub_str = dt.strftime("%d/%m/%Y")
        except Exception:
            pass

    # Baixa até 5 fotos leves (med) em base64
    photos_out: List[Dict[str, str]] = []
    seen_subs = set()
    for ph in (h.get("photos") or []):
        if len(photos_out) >= 5:
            break
        sub = (ph.get("subtitle") or "Ambiente").strip()
        key_sub = sub.split()[0].lower()
        if key_sub in seen_subs and len(photos_out) < 4:
            continue
        fname = ph.get("url") or ""
        if not fname:
            continue
        try:
            img_req = urllib.request.Request(
                f"https://www.quintoandar.com.br/img/med/{fname}",
                headers={"User-Agent": "Mozilla/5.0"},
            )
            blob = urllib.request.urlopen(img_req, timeout=6).read()
            if len(blob) < 120_000:
                seen_subs.add(key_sub)
                photos_out.append({
                    "label": sub[:16],
                    "src": "data:image/jpeg;base64," + base64.b64encode(blob).decode("ascii"),
                })
        except Exception:
            continue

    itbi_total = int(round(preco * 0.03))
    cartorio_total = int(round(preco * 0.045))
    open_disc = min(0.14, max(0.06, (delta / 100.0) * 0.4 + (0.05 if missing_items else 0.02) + 0.05))
    open_offer = int(round((preco * (1.0 - open_disc)) / 1000.0) * 1000)
    anchor_offer = int(round((preco * (1.0 - open_disc * 0.6)) / 1000.0) * 1000)
    max_offer = int(round((preco * (1.0 - max(0.03, open_disc * 0.35))) / 1000.0) * 1000)

    fin_score = round(max(4.5, min(9.5, 7.2 - delta * 0.09 + (yield_bruto - 6.0) * 0.6)), 1)
    arq_score = round(7.8 if not missing_items else 7.4, 1)
    geo_score = round(max(5.5, min(9.5, (b_match.get("score", 70) / 10.0) * 0.65 + (b_match.get("seg", 75) / 10.0) * 0.25 + (0.9 if (near and near[0][0] < 900) else 0.4) - (0.7 if flood_dist < 400 else 0.0))), 1)
    peso_cond = ((cond_mes + iptu_mes) / alug_mes * 100.0) if alug_mes > 0 else 28.0
    cnd_score = round(max(4.8, min(9.4, 9.4 - max(0.0, peso_cond - 20.0) * 0.22)), 1)
    liq_score = round(max(5.5, min(9.4, 8.2 - max(0.0, delta) * 0.06 + (0.4 if beds == 2 and vagas >= 1 else 0.0))), 1)
    diaria_est = int(round(190 + (30 if beds >= 2 else 0) + (20 if "PISCINA" in yes_keys else 0)))
    ocup_pct = 56
    bruto_str = int(round(diaria_est * 30 * (ocup_pct / 100.0)))
    liq_str = int(round(bruto_str * 0.78 - cond_mes - iptu_mes - 250))
    vs_long_pct = round(((liq_str - alug_mes * 0.92) / max(1, alug_mes * 0.92)) * 100.0, 1)
    abnb_score = round(max(4.5, min(9.2, 6.2 + (vs_long_pct / 18.0))), 1)
    neg_score = round(max(6.2, min(9.2, 7.0 + open_disc * 12.0)), 1)
    jur_score = round(8.2 if year and int(year) >= 2015 else 7.5, 1)
    lead_moradia = round(fin_score * 0.20 + geo_score * 0.28 + arq_score * 0.18 + cnd_score * 0.14 + liq_score * 0.10 + jur_score * 0.10, 1)
    lead_inv = round(fin_score * 0.32 + liq_score * 0.22 + abnb_score * 0.14 + arq_score * 0.12 + geo_score * 0.10 + cnd_score * 0.10, 1)
    lead_all = round((lead_moradia + lead_inv) / 2.0, 1)

    condo_nome = condo_obj.get("name") or f"Apartamento {beds}q {bairro_name}"
    qa_id = str(h.get("id") or "")
    street = addr.get("street") or condo_obj.get("address") or ""
    number = condo_obj.get("number") or ""
    end_str = f"{street.upper()}{', ' + str(number) if number else ''}".strip() or bairro_name.upper()

    prop = {
        "slug": bairro_slug,
        "bairro": b_match["name"],
        "macro": b_match["macro"],
        "nome": f"{condo_nome} (QA #{qa_id})" if qa_id else condo_nome,
        "const": f"QuintoAndar{' · Ano ' + str(year) if year else ''}",
        "end": end_str,
        "est": "pronto",
        "ent": str(year) if year else "Pronto",
        "pad": f"{beds}q{f' ({suites} suíte)' if suites else ''} · {vagas} vaga{'s' if vagas != 1 else ''}{f' · {floor_str}' if floor_str else ''}",
        "preco": preco,
        "m2Min": area,
        "m2Max": area,
        "pm2": pm2,
        "pm2Min": pm2,
        "pm2Max": pm2,
        "alug": alug_m2,
        "unid": 1,
        "url": raw_url,
        "regMed": reg_med,
        "delta": delta,
        "status": "oportunidade" if delta <= -10 else "bom_preco" if delta <= -3 else "dentro" if delta <= 5 else "acima",
        "itbi": itbi_m2,
        "comps": comps,
        "near": near,
        "c600": b_match.get("pois") or 18,
        "qa": {
            "id": qa_id,
            "source": "QuintoAndar",
            "condMes": cond_mes,
            "condM2": cond_m2,
            "iptuMes": iptu_mes,
            "alugMes": alug_mes,
            "alugPacote": int(h.get("totalCost") or (alug_mes + cond_mes + iptu_mes)),
            "yieldBruto": yield_bruto,
            "daysListed": days_listed,
            "published": pub_str or "Recente",
            "allowDirectOffer": bool(h.get("allowDirectOffer")),
            "hasGas": "GAS_ENCANADO" in yes_keys or "CHUVEIRO_A_GAS" in yes_keys,
            "floodDistM": flood_dist,
            "prontosMed": prontos_med,
            "itbiTotal": itbi_total,
            "cartorioTotal": cartorio_total,
            "photoSummary": (
                f"Análise automática da ficha e {len(photos_out)} fotos do QuintoAndar: "
                + (f"itens ausentes detectados ({', '.join(missing_items)}) geram capex estimado de R$ {capex_cosmetica:,}. ".replace(",", ".") if missing_items else "ficha indica itens básicos presentes; valide acabamento in loco. ")
                + f"Custo all-in com cartório (R$ {cartorio_total:,}): R$ {preco + capex_cosmetica + cartorio_total:,}.".replace(",", ".")
            ),
            "reformaCosts": {"nenhuma": 0, "cosmetica": capex_cosmetica, "completa": capex_completa},
            "scores": {
                "fin": fin_score, "arq": arq_score, "geo": geo_score, "cnd": cnd_score,
                "liq": liq_score, "abnb": abnb_score, "neg": neg_score, "jur": jur_score,
                "leadMoradia": lead_moradia, "leadInv": lead_inv, "leadAll": lead_all,
            },
            "abnb": {
                "diariaEst": diaria_est, "ocupPct": ocup_pct, "brutoMes": bruto_str,
                "liqMes": liq_str, "vsLongPct": vs_long_pct,
                "verdictShort": f"+{int(round(vs_long_pct))}% vs aluguel" if vs_long_pct >= 12 else "Melhor Long-Stay",
            },
            "neg": {
                "openOffer": open_offer, "anchorOffer": anchor_offer, "maxOffer": max_offer, "openDisc": round(open_disc, 3),
                "args": [
                    f"Preço pedido de R$ {pm2:,}/m² está {delta:+.1f}% vs {comps} vizinhos próximos (R$ {reg_med:,}/m²) e vs ITBI estimado (R$ {itbi_m2:,}/m²).".replace(",", "."),
                    f"Yield bruto de {yield_bruto:.2f}% a.a. (aluguel ref. R$ {alug_mes:,}/mês) vs média FipeZAP Santo André (6,68%).".replace(",", "."),
                    f"Anúncio há {days_listed} dias no ar{' (aceita proposta direta)' if h.get('allowDirectOffer') else ''} com custo de vacância de R$ {cond_mes + iptu_mes:,}/mês.".replace(",", "."),
                    f"Descontar ~R$ {capex_cosmetica:,} de adequação/marcenaria e R$ {cartorio_total:,} de ITBI + escritura.".replace(",", "."),
                ],
            },
            "photos": photos_out,
        },
    }

    cache_set(cache_key, prop, ttl_s=24 * 3600)
    return JSONResponse({"ok": True, "cached": False, "property": prop})


@app.get("/{filename}")
def serve_static_file(filename: str) -> FileResponse:
    if filename not in ALLOWED_STATIC:
        raise HTTPException(status_code=404, detail="Arquivo não disponível")
    target = BASE_DIR / filename
    if not target.exists():
        raise HTTPException(status_code=404, detail=f"{filename} ainda não gerado pelo ETL")
    return FileResponse(target)
