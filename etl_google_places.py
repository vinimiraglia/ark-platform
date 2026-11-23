#!/usr/bin/env python3
"""
etl_google_places.py — Sincronização Oficial Google Maps (Places API New)
=========================================================================
Atualiza, reposiciona com precisão de fachada/rooftop e remove estabelecimentos
fechados/obsoletos na Vila Assunção (Santo André - SP) usando a Google Places
API (New) v1 (`places:searchNearby` e `places:searchText`) com cache SQLite.

Modos de uso:
  1. Estimar chamadas e custo antes de rodar:
       python3 etl_google_places.py --estimate

  2. Higienização imediata (sem API Key — remove imóveis 'Vago', 'Terreno Vago',
     'Garagem', etc. do CNEFE 2022 e reempacota `vila_assuncao_pack.b64`):
       python3 etl_google_places.py --clean-only

  3. Varredura completa da Vila Assunção via Google Maps (Places API New):
       export GOOGLE_MAPS_API_KEY="AIza..."
       python3 etl_google_places.py --sync-nearby

  4. Varredura + Reconciliação dos principais POIs legados (OSM/CNEFE):
       python3 etl_google_places.py --sync-nearby --reconcile-existing 150

  5. Substituir base comercial 100% por estabelecimentos verificados no Google Maps:
       python3 etl_google_places.py --sync-nearby --google-only
"""

from __future__ import annotations

import argparse
import base64
import gzip
import json
import math
import os
import re
import sqlite3
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "dados"
DATA_DIR.mkdir(exist_ok=True)

COMERCIOS_PATH = BASE_DIR / "comercios_ativos.geojson"
EDIFICACOES_PATH = BASE_DIR / "edificacoes_3d.geojson"
PACK_B64_PATH = DATA_DIR / "vila_assuncao_pack.b64"
CACHE_DB_PATH = DATA_DIR / "gmaps_places_cache.sqlite3"
REPORT_PATH = DATA_DIR / "relatorio_qualidade_pois.json"

# Recorte oficial dos 38 setores censitários da Vila Assunção (IBGE 3547809032)
BBOX = {"south": -23.6845, "west": -46.5327, "north": -23.6632, "east": -46.5202}
META_LAT0 = -23.6743
META_LON0 = -46.5266
M_LAT = 110536.0
M_LON = 101959.0

NEARBY_URL = "https://places.googleapis.com/v1/places:searchNearby"
TEXT_URL = "https://places.googleapis.com/v1/places:searchText"
FIELD_MASK = ",".join([
    "places.id",
    "places.displayName",
    "places.formattedAddress",
    "places.location",
    "places.primaryType",
    "places.primaryTypeDisplayName",
    "places.types",
    "places.businessStatus",
    "places.rating",
    "places.userRatingCount",
    "places.regularOpeningHours.weekdayDescriptions",
    "places.nationalPhoneNumber",
    "places.googleMapsUri",
])

# 6 grupos temáticos alinhados aos 6 macro-setores da plataforma
SECTOR_TYPE_GROUPS: List[Tuple[str, List[str]]] = [
    ("Alimentação", [
        "restaurant", "cafe", "bakery", "bar", "fast_food_restaurant",
        "pizza_restaurant", "ice_cream_shop", "meal_takeaway", "coffee_shop",
    ]),
    ("Saúde/Farmácia", [
        "pharmacy", "drugstore", "hospital", "doctor", "dentist",
        "medical_lab", "physiotherapist", "veterinary_care",
    ]),
    ("Varejo de Rua", [
        "supermarket", "grocery_store", "clothing_store", "shoe_store",
        "pet_store", "hardware_store", "book_store", "florist",
        "electronics_store", "auto_parts_store", "convenience_store",
    ]),
    ("Beleza/Estética", [
        "beauty_salon", "hair_salon", "barber_shop", "spa", "gym", "fitness_center",
    ]),
    ("Educação", [
        "school", "preschool", "primary_school", "secondary_school", "university",
    ]),
    ("Serviços/Escritórios", [
        "bank", "real_estate_agency", "lawyer", "accounting",
        "car_repair", "laundry", "insurance_agency", "travel_agency",
    ]),
]

# Regex para identificar registros de imóveis vagos / não-comércios no CNEFE 2022
NON_BUSINESS_RE = re.compile(
    r"(^|\b)(vago|vazio|terreno vago|galpao vago|imovel vago|sala vaga|"
    r"salao comercial|ponto comercial|sem placa|nao identificado|em reforma|"
    r"em construcao|obra parada|terreno com antena|garagem predio|"
    r"garagem do laboratorio|estacionamento privativo|fechado permanentemente)(\b|$)",
    re.I,
)
GENERIC_ONLY_NAMES = {
    "vago", "vazio", "estacionamento", "deposito", "garagem", "salao comercial",
    "terreno vago", "galpao vago", "ponto comercial", "obra", "em construcao",
    "fechado", "desocupado", "aluga se", "aluga-se", "aluguel",
}


def load_dotenv_key() -> str:
    env_key = os.getenv("GOOGLE_MAPS_API_KEY", "").strip()
    if env_key:
        return env_key
    env_file = BASE_DIR / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
            s = line.strip()
            if s.startswith("GOOGLE_MAPS_API_KEY="):
                val = s.split("=", 1)[1].strip().strip('"').strip("'")
                if val:
                    return val
    return ""


def norm_text(s: str) -> str:
    n = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", n.lower())).strip()


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def init_cache() -> sqlite3.Connection:
    conn = sqlite3.connect(str(CACHE_DB_PATH))
    conn.execute(
        "CREATE TABLE IF NOT EXISTS gmaps_cache ("
        "key TEXT PRIMARY KEY, payload TEXT NOT NULL, created_at REAL NOT NULL)"
    )
    conn.commit()
    return conn


def cache_get(conn: sqlite3.Connection, key: str, ttl_days: int = 30) -> Optional[Dict[str, Any]]:
    row = conn.execute("SELECT payload, created_at FROM gmaps_cache WHERE key = ?", (key,)).fetchone()
    if not row:
        return None
    if (time.time() - float(row[1])) > ttl_days * 86400:
        return None
    return json.loads(row[0])


def cache_set(conn: sqlite3.Connection, key: str, payload: Dict[str, Any]) -> None:
    conn.execute(
        "INSERT OR REPLACE INTO gmaps_cache(key, payload, created_at) VALUES (?, ?, ?)",
        (key, json.dumps(payload, ensure_ascii=False), time.time()),
    )
    conn.commit()


def call_google_places(url: str, body: Dict[str, Any], api_key: str) -> Dict[str, Any]:
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "X-Goog-Api-Key": api_key,
            "X-Goog-FieldMask": FIELD_MASK,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", errors="ignore")[:400]
        raise RuntimeError(f"Google Places HTTP {e.code}: {detail}") from e


def load_buildings_index() -> List[Dict[str, Any]]:
    if not EDIFICACOES_PATH.exists():
        return []
    fc = json.loads(EDIFICACOES_PATH.read_text(encoding="utf-8"))
    out = []
    for f in fc.get("features", []):
        p = f.get("properties", {})
        ring = f.get("geometry", {}).get("coordinates", [[]])[0]
        if not ring:
            continue
        lon = sum(pt[0] for pt in ring) / len(ring)
        lat = sum(pt[1] for pt in ring) / len(ring)
        out.append({
            "id": p.get("id_edificacao", ""),
            "lat": lat,
            "lon": lon,
            "h": float(p.get("altura_m") or 4.0),
            "addr": p.get("endereco", ""),
        })
    return out


def build_active_grid(buildings: List[Dict[str, Any]], step_m: float = 340.0, radius_m: float = 235.0) -> List[Tuple[float, float, float]]:
    """Gera grade cobrindo apenas células da Vila Assunção que possuem edificações reais."""
    dlat = step_m / M_LAT
    dlon = step_m / M_LON
    cells: List[Tuple[float, float, float]] = []
    lat = BBOX["south"] + dlat * 0.4
    while lat <= BBOX["north"] - dlat * 0.15:
        lon = BBOX["west"] + dlon * 0.4
        while lon <= BBOX["east"] - dlon * 0.15:
            # Mantém somente células com >= 5 edificações reais dentro do raio
            nearby_blds = sum(1 for b in buildings if haversine_m(lat, lon, b["lat"], b["lon"]) <= radius_m)
            if nearby_blds >= 5:
                cells.append((round(lat, 6), round(lon, 6), radius_m))
            lon += dlon
        lat += dlat
    return cells


def classify_google_sector(primary_type: str, types: List[str], fallback: str) -> str:
    all_t = set([primary_type or ""] + list(types or []))
    for sector, tlist in SECTOR_TYPE_GROUPS:
        if any(t in all_t for t in tlist):
            return sector
    return fallback


def snap_to_nearest_building(lat: float, lon: float, buildings: List[Dict[str, Any]], max_dist_m: float = 38.0) -> Tuple[str, float]:
    best_id = ""
    best_h = 3.5
    best_d = max_dist_m
    for b in buildings:
        if abs(b["lat"] - lat) > 0.0005 or abs(b["lon"] - lon) > 0.0005:
            continue
        d = haversine_m(lat, lon, b["lat"], b["lon"])
        if d < best_d:
            best_d = d
            best_id = b["id"]
            best_h = min(6.0, max(3.2, b["h"] * 0.4))
    return best_id, round(best_h, 1)


def place_to_feature(place: Dict[str, Any], fallback_sector: str, buildings: List[Dict[str, Any]], seq_id: int) -> Optional[Dict[str, Any]]:
    status = place.get("businessStatus", "OPERATIONAL")
    if status in ("CLOSED_PERMANENTLY", "CLOSED_TEMPORARILY"):
        return None
    loc = place.get("location") or {}
    lat = loc.get("latitude")
    lon = loc.get("longitude")
    if lat is None or lon is None:
        return None
    if not (BBOX["south"] - 0.001 <= lat <= BBOX["north"] + 0.001 and BBOX["west"] - 0.001 <= lon <= BBOX["east"] + 0.001):
        return None

    name = (place.get("displayName") or {}).get("text", "").strip()
    if not name:
        return None
    addr = place.get("formattedAddress", "Vila Assunção, Santo André - SP").replace(", Brasil", "").replace(", Brazil", "")
    # Limpa endereço curto mantendo rua e número
    addr_short = addr.split(" - ")[0].strip() if " - " in addr else addr
    ptype = place.get("primaryType", "")
    types = place.get("types", [])
    sector = classify_google_sector(ptype, types, fallback_sector)
    hours_list = (place.get("regularOpeningHours") or {}).get("weekdayDescriptions") or []
    hours_str = " | ".join(hours_list[:2]) if hours_list else ""
    bld_id, h_base = snap_to_nearest_building(lat, lon, buildings)

    return {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [round(float(lon), 6), round(float(lat), 6)]},
        "properties": {
            "id_comercio": f"GMAPS-{seq_id:05d}",
            "id_edificacao": bld_id,
            "cnpj": "",
            "nome_fantasia": name,
            "razao_social": name.upper(),
            "cnae_principal": (place.get("primaryTypeDisplayName") or {}).get("text", ptype),
            "macro_setor": sector,
            "endereco": addr_short,
            "bairro": "Vila Assunção",
            "cep": "",
            "provavel_mei_residencial": False,
            "provavel_cnpj_zumbi": False,
            "score_confianca_ativa": 98,
            "tipo_sinalizacao": "Google Maps Verificado",
            "fontes_str": "Google Maps",
            "google_place_id": place.get("id", ""),
            "google_rating": place.get("rating"),
            "google_reviews": int(place.get("userRatingCount") or 0),
            "google_status": status,
            "horario_funcionamento": hours_str,
            "telefone": place.get("nationalPhoneNumber", ""),
            "google_maps_url": place.get("googleMapsUri") or (
                f"https://www.google.com/maps/search/?api=1&query={urllib.parse.quote_plus(name + ' Vila Assunção Santo André SP')}"
            ),
            "altura_base_m": h_base,
            "lat": round(float(lat), 6),
            "lon": round(float(lon), 6),
        },
    }


def is_junk_legacy_poi(props: Dict[str, Any]) -> bool:
    name = str(props.get("nome_fantasia") or "").strip()
    nn = norm_text(name)
    if not nn or len(nn) <= 2:
        return True
    if nn in GENERIC_ONLY_NAMES:
        return True
    if NON_BUSINESS_RE.search(nn):
        return True
    # Remove registros 'vago' mesmo combinados (ex: 'Clinica Medica Vago')
    if re.search(r"\bvag[oa]\b", nn):
        return True
    return False


def decluster_exact_coords(features: List[Dict[str, Any]]) -> int:
    """Desempilha POIs que caíram exatamente na mesma coordenada (ex: centro da quadra CNEFE)
    em um micro-anel de 4 a 8 metros para ficarem todos legíveis e clicáveis no mapa 3D."""
    buckets: Dict[Tuple[float, float], List[Dict[str, Any]]] = {}
    for f in features:
        lon, lat = f["geometry"]["coordinates"]
        key = (round(lat, 5), round(lon, 5))
        buckets.setdefault(key, []).append(f)

    moved = 0
    for key, group in buckets.items():
        if len(group) <= 1:
            continue
        # Mantém o primeiro (maior prioridade/Google Maps) fixo na coordenada exata
        group.sort(key=lambda f: -int(f["properties"].get("score_confianca_ativa") or 0))
        lat0, lon0 = group[0]["geometry"]["coordinates"][1], group[0]["geometry"]["coordinates"][0]
        for idx, feat in enumerate(group[1:], start=1):
            ring = 1 + (idx - 1) // 8
            angle = (2 * math.pi * ((idx - 1) % 8)) / min(8, len(group) - 1)
            dist_m = 4.2 * ring
            nlat = round(lat0 + (math.sin(angle) * dist_m) / M_LAT, 6)
            nlon = round(lon0 + (math.cos(angle) * dist_m) / M_LON, 6)
            feat["geometry"]["coordinates"] = [nlon, nlat]
            feat["properties"]["lat"] = nlat
            feat["properties"]["lon"] = nlon
            moved += 1
    return moved


def repack_vila_assuncao_b64(features: List[Dict[str, Any]]) -> Tuple[int, int]:
    """Atualiza somente a lista `c` (comércios) dentro de `dados/vila_assuncao_pack.b64`
    mantendo intactas as 2.166 edificações, 178 vias, 37 mobilidade e 3 bairros benchmark."""
    if not PACK_B64_PATH.exists():
        return 0, 0
    raw = json.loads(gzip.decompress(base64.b64decode(PACK_B64_PATH.read_text(encoding="utf-8").strip())))
    cats: List[str] = raw["cats"]
    cat_idx = {c: i for i, c in enumerate(cats)}

    packed_c = []
    for f in features:
        p = f["properties"]
        lon, lat = f["geometry"]["coordinates"]
        x = round((lon - META_LON0) * M_LON, 1)
        y = round((lat - META_LAT0) * M_LAT, 1)
        ci = cat_idx.get(p.get("macro_setor"), cat_idx.get("Serviços/Escritórios", 4))
        packed_c.append([
            x,
            y,
            ci,
            str(p.get("nome_fantasia") or "")[:72],
            str(p.get("endereco") or "Vila Assunção")[:64],
            1 if p.get("provavel_mei_residencial") else 0,
            1 if p.get("provavel_cnpj_zumbi") else 0,
            round(float(p.get("google_rating") or 0), 1),
            int(p.get("google_reviews") or 0),
            str(p.get("fontes_str") or "CNEFE")[:28],
            str(p.get("tipo_sinalizacao") or "Fachada Confirmada")[:28],
        ])

    raw["c"] = packed_c
    gz = gzip.compress(json.dumps(raw, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), compresslevel=9)
    b64 = base64.b64encode(gz).decode("ascii")
    PACK_B64_PATH.write_text(b64, encoding="utf-8")
    return len(packed_c), len(b64)


def run_sync(args: argparse.Namespace) -> Dict[str, Any]:
    buildings = load_buildings_index()
    grid = build_active_grid(buildings, step_m=args.step_m, radius_m=args.radius_m)

    if args.estimate:
        nearby_calls = len(grid) * len(SECTOR_TYPE_GROUPS)
        reconcile_calls = int(args.reconcile_existing or 0)
        total_calls = nearby_calls + reconcile_calls
        est_usd = round((nearby_calls * 0.032) + (reconcile_calls * 0.032), 2)
        summary = {
            "grid_cells": len(grid),
            "sector_groups": len(SECTOR_TYPE_GROUPS),
            "nearby_calls": nearby_calls,
            "reconcile_calls": reconcile_calls,
            "total_calls": total_calls,
            "estimated_cost_usd_enterprise_sku": est_usd,
            "covered_by_google_free_tier": est_usd < 150.0,
        }
        print(json.dumps(summary, ensure_ascii=False, indent=2))
        return summary

    existing_fc = json.loads(COMERCIOS_PATH.read_text(encoding="utf-8"))
    legacy_feats = existing_fc.get("features", [])
    orig_count = len(legacy_feats)

    google_by_place_id: Dict[str, Dict[str, Any]] = {}
    removed_closed = 0
    repositioned_count = 0
    api_calls_live = 0
    api_calls_cached = 0

    if not args.clean_only:
        api_key = (args.api_key or load_dotenv_key()).strip()
        if not api_key:
            raise SystemExit(
                "ERRO: GOOGLE_MAPS_API_KEY não configurada.\n"
                "Defina no `.env` (`GOOGLE_MAPS_API_KEY=AIza...`) ou passe `--api-key AIza...`.\n"
                "Para rodar apenas a limpeza sem chave, use `--clean-only`."
            )

        conn = init_cache()
        if args.sync_nearby:
            print(f"[Google Places] Varrendo {len(grid)} células × {len(SECTOR_TYPE_GROUPS)} setores na Vila Assunção...")
            seq = 1
            for ci, (lat, lon, rad) in enumerate(grid, start=1):
                for sector, types in SECTOR_TYPE_GROUPS:
                    ckey = f"nearby:{lat:.5f}:{lon:.5f}:{int(rad)}:{sector}"
                    data = cache_get(conn, ckey)
                    if data is not None:
                        api_calls_cached += 1
                    else:
                        body = {
                            "includedTypes": types,
                            "maxResultCount": 20,
                            "languageCode": "pt-BR",
                            "regionCode": "BR",
                            "rankPreference": "DISTANCE",
                            "locationRestriction": {
                                "circle": {
                                    "center": {"latitude": lat, "longitude": lon},
                                    "radius": float(rad),
                                }
                            },
                        }
                        data = call_google_places(NEARBY_URL, body, api_key)
                        cache_set(conn, ckey, data)
                        api_calls_live += 1
                        time.sleep(0.08)

                    for place in data.get("places", []):
                        pid = place.get("id")
                        if not pid or pid in google_by_place_id:
                            continue
                        feat = place_to_feature(place, sector, buildings, seq)
                        if feat is None:
                            if place.get("businessStatus") in ("CLOSED_PERMANENTLY", "CLOSED_TEMPORARILY"):
                                removed_closed += 1
                            continue
                        google_by_place_id[pid] = feat
                        seq += 1
                if ci % 5 == 0 or ci == len(grid):
                    print(f"  -> Célula {ci}/{len(grid)} | Google Maps únicos ativos: {len(google_by_place_id)} (live={api_calls_live}, cache={api_calls_cached})")

        # Reconciliação opcional de POIs legados via places:searchText
        reconciled_legacy: List[Dict[str, Any]] = []
        if args.reconcile_existing > 0 and not args.google_only:
            # Prioriza OSM e estabelecimentos com nome claro não-lixo
            candidates = [f for f in legacy_feats if not is_junk_legacy_poi(f["properties"])]
            candidates.sort(key=lambda f: (0 if "OSM" in str(f["properties"].get("fontes_str")) else 1))
            for f in candidates[: args.reconcile_existing]:
                p = f["properties"]
                name = p.get("nome_fantasia", "")
                addr = p.get("endereco", "")
                q = f"{name} {addr} Vila Assunção Santo André SP".strip()
                ckey = f"text:{norm_text(q)}"
                data = cache_get(conn, ckey)
                if data is not None:
                    api_calls_cached += 1
                else:
                    body = {
                        "textQuery": q,
                        "languageCode": "pt-BR",
                        "regionCode": "BR",
                        "maxResultCount": 1,
                        "locationBias": {
                            "rectangle": {
                                "low": {"latitude": BBOX["south"], "longitude": BBOX["west"]},
                                "high": {"latitude": BBOX["north"], "longitude": BBOX["east"]},
                            }
                        },
                    }
                    data = call_google_places(TEXT_URL, body, api_key)
                    cache_set(conn, ckey, data)
                    api_calls_live += 1
                    time.sleep(0.08)

                places = data.get("places") or []
                if not places:
                    continue
                pl = places[0]
                if pl.get("businessStatus") in ("CLOSED_PERMANENTLY", "CLOSED_TEMPORARILY"):
                    removed_closed += 1
                    continue
                pid = pl.get("id")
                if pid and pid not in google_by_place_id:
                    new_feat = place_to_feature(pl, p.get("macro_setor", "Serviços/Escritórios"), buildings, len(google_by_place_id) + 1)
                    if new_feat:
                        old_lon, old_lat = f["geometry"]["coordinates"]
                        new_lon, new_lat = new_feat["geometry"]["coordinates"]
                        if haversine_m(old_lat, old_lon, new_lat, new_lon) > 12.0:
                            repositioned_count += 1
                        google_by_place_id[pid] = new_feat
        conn.close()

    # Monta lista final deduplicada (Google Maps com prioridade absoluta + legado higienizado)
    final_features: List[Dict[str, Any]] = list(google_by_place_id.values())
    removed_junk = 0
    deduped_legacy = 0

    def is_same_business(nn: str, gnn: str) -> bool:
        if not nn or not gnn:
            return False
        if nn == gnn:
            return True
        # Evita fundir nomes genéricos como "clinica ..." ou "consultorio ..." de médicos diferentes
        generic_prefixes = ("clinica ", "consultorio ", "escritorio ", "salao ", "loja ", "bar ", "restaurante ", "padaria ", "mercado ", "farmacia ", "drogaria ", "escola ", "colegio ", "imobiliaria ", "oficina ", "auto ")
        a, b = nn, gnn
        for pref in generic_prefixes:
            if a.startswith(pref):
                a = a[len(pref):].strip()
            if b.startswith(pref):
                b = b[len(pref):].strip()
        if len(a) >= 6 and len(b) >= 6 and (a == b or (a in b and len(a) / len(b) >= 0.72) or (b in a and len(b) / len(a) >= 0.72)):
            return True
        return False

    if not args.google_only:
        # Processa primeiro os que já têm Google Maps / OSM para nunca perder os mais confiáveis
        ordered_legacy = sorted(
            legacy_feats,
            key=lambda f: (0 if "Google Maps" in str(f["properties"].get("fontes_str")) else (1 if "OSM" in str(f["properties"].get("fontes_str")) else 2)),
        )
        for f in ordered_legacy:
            p = f["properties"]
            if is_junk_legacy_poi(p):
                removed_junk += 1
                continue
            lon, lat = f["geometry"]["coordinates"]
            if not (BBOX["south"] - 0.001 <= lat <= BBOX["north"] + 0.001 and BBOX["west"] - 0.001 <= lon <= BBOX["east"] + 0.001):
                removed_junk += 1
                continue

            nn = norm_text(p.get("nome_fantasia", ""))
            is_dup = False
            for gf in final_features:
                glon, glat = gf["geometry"]["coordinates"]
                d = haversine_m(lat, lon, glat, glon)
                if d <= 55.0 and is_same_business(nn, norm_text(gf["properties"].get("nome_fantasia", ""))):
                    is_dup = True
                    break
            if is_dup:
                deduped_legacy += 1
                continue

            # Garante vínculo de edificação se vazio
            if not p.get("id_edificacao"):
                bid, h_base = snap_to_nearest_building(lat, lon, buildings)
                if bid:
                    p["id_edificacao"] = bid
                    p["altura_base_m"] = h_base
            final_features.append(f)

    declustered = decluster_exact_coords(final_features)

    # Ordena: Google Maps verificados primeiro (por número de avaliações), depois OSM, depois CNEFE
    def sort_key(f: Dict[str, Any]) -> Tuple[int, int, str]:
        p = f["properties"]
        src = str(p.get("fontes_str") or "")
        prio = 0 if "Google Maps" in src else (1 if "OSM" in src else 2)
        return (prio, -int(p.get("google_reviews") or 0), str(p.get("nome_fantasia") or ""))

    final_features.sort(key=sort_key)

    # Salva GeoJSON atualizado
    out_fc = {"type": "FeatureCollection", "features": final_features}
    COMERCIOS_PATH.write_text(json.dumps(out_fc, ensure_ascii=False), encoding="utf-8")

    # Reempacota dados/vila_assuncao_pack.b64 automaticamente
    packed_c_len, packed_b64_len = repack_vila_assuncao_b64(final_features)

    report = {
        "mode": "clean_only" if args.clean_only else ("google_only" if args.google_only else "google_sync_merged"),
        "original_pois": orig_count,
        "final_pois": len(final_features),
        "google_maps_verified": sum(1 for f in final_features if "Google Maps" in str(f["properties"].get("fontes_str"))),
        "removed_junk_vacant_cnefe": removed_junk,
        "removed_closed_google": removed_closed,
        "deduped_against_google": deduped_legacy,
        "repositioned_by_google": repositioned_count,
        "declustered_stacked_coords": declustered,
        "api_calls_live": api_calls_live,
        "api_calls_cached": api_calls_cached,
        "pack_b64_pois": packed_c_len,
        "pack_b64_chars": packed_b64_len,
    }
    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="Atualização de POIs da Vila Assunção via Google Places API (New)")
    parser.add_argument("--estimate", action="store_true", help="Mostra estimativa de chamadas e custo antes de executar")
    parser.add_argument("--clean-only", action="store_true", help="Higieniza registros vagos/empilhados sem usar API key")
    parser.add_argument("--sync-nearby", action="store_true", help="Varre toda a Vila Assunção via Google Places searchNearby")
    parser.add_argument("--reconcile-existing", type=int, default=0, help="Valida N estabelecimentos legados via searchText")
    parser.add_argument("--google-only", action="store_true", help="Mantém apenas estabelecimentos confirmados pelo Google Maps")
    parser.add_argument("--step-m", type=float, default=340.0, help="Espaçamento da grade de varredura em metros (padrão: 340m)")
    parser.add_argument("--radius-m", type=float, default=235.0, help="Raio de cada célula searchNearby em metros (padrão: 235m)")
    parser.add_argument("--api-key", type=str, default="", help="Chave GOOGLE_MAPS_API_KEY (opcional se definida no .env)")
    args = parser.parse_args()
    if not (args.estimate or args.clean_only or args.sync_nearby or args.reconcile_existing > 0):
        args.estimate = True
    run_sync(args)


if __name__ == "__main__":
    main()
