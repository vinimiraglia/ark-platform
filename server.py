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


@app.get("/{filename}")
def serve_static_file(filename: str) -> FileResponse:
    if filename not in ALLOWED_STATIC:
        raise HTTPException(status_code=404, detail="Arquivo não disponível")
    target = BASE_DIR / filename
    if not target.exists():
        raise HTTPException(status_code=404, detail=f"{filename} ainda não gerado pelo ETL")
    return FileResponse(target)
