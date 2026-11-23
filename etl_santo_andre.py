#!/usr/bin/env python3
"""
===============================================================================
ETAPA 1 (v2.0) — PIPELINE ETL GEOESPACIAL 3D AVANÇADO
Bairros: Vila Assunção & Jardim Bela Vista | Santo André - SP
Código IBGE: 3547809 | Código TOM RFB: 7057
Bounding Box: Sul -23.6765, Oeste -46.5445, Norte -23.6585, Leste -46.5265
===============================================================================

Melhorias v2.0 integradas:
  1. Malha de Edificações 3D + Altimetria DSM + Relevo (Função de Tobler):
     - OpenStreetMap (`building=*`, malha viária `drive` e `walk`).
     - Google Solar API DSM (`buildingInsights:findClosest`) como reforço de
       altura real quando `height`/`building:levels` ausentes e chave ativa.
     - Elevação (Google Elevation API -> fallback OpenTopoData SRTM 30m) +
       cálculo de declividade e tempo de caminhada penalizado por ladeira
       (Tobler's Hiking Function) exportado em `rede_viaria_relevo.geojson`.
  2. Base Residencial (CNEFE 2022) + Setores Censitários IBGE 2022:
     - Contagem exata de domicílios particulares (`COD_ESPECIE` 1 e 2) por prédio.
     - Cruzamento espacial com Setores Censitários (renda domiciliar média,
       taxa de vacância e potencial de consumo mensal em R$).
  3. Base Comercial Completa (CNPJ RFB + Google Maps Places + OSM + CNEFE 6):
     - Deduplicação fuzzy avançada via `rapidfuzz` (com fallback `difflib`).
     - Detecção de **Prováveis CNPJs Zumbis** (ativos formalmente na RFB sem
       fachada no OSM/CNEFE e sem atividade/avaliação no Google Maps) + score
       de confiança operacional (`0–100`).
     - Detecção de **MEI Residencial / Escritório Virtual** + **Anonimização LGPD**
       automática de CPFs e nomes de pessoa física em razões sociais de MEIs.
  4. Camada de Mobilidade e Atratores (`atratores_mobilidade.geojson`):
     - Paradas de trólebus/ônibus, hospitais, escolas e parques com fluxo
       flutuante diário estimado.

Saídas otimizadas para web (EPSG:4326):
  - edificacoes_3d.geojson
  - comercios_ativos.geojson
  - atratores_mobilidade.geojson
  - rede_viaria_relevo.geojson
===============================================================================
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import os
import re
import time
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import geopandas as gpd
import numpy as np
import osmnx as ox
import pandas as pd
import requests
from shapely.geometry import Point
from shapely.validation import make_valid

try:
    from rapidfuzz import fuzz as rf_fuzz
    HAS_RAPIDFUZZ = True
except ImportError:
    rf_fuzz = None
    HAS_RAPIDFUZZ = False

try:
    import networkx as nx
    HAS_NETWORKX = True
except ImportError:
    nx = None
    HAS_NETWORKX = False

# ---------------------------------------------------------------------------
# CONFIGURAÇÃO GLOBAL E PARÂMETROS GEOGRÁFICOS
# ---------------------------------------------------------------------------

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("etl_santo_andre")

IBGE_MUNICIPIO = "3547809"
RFB_TOM_SANTO_ANDRE = "7057"

BBOX = {
    "south": -23.6765,
    "west": -46.5445,
    "north": -23.6585,
    "east": -46.5265,
}

CRS_WGS84 = "EPSG:4326"
CRS_UTM_SP = "EPSG:31983"  # SIRGAS 2000 / UTM Zone 23S

# Faixas oficiais de CEP de Vila Assunção e Jardim Bela Vista (Santo André - SP)
CEP_RANGES_ALVO: List[Tuple[int, int, str]] = [
    (9020170, 9030710, "Vila Assunção"),
    (9040020, 9041456, "Jardim Bela Vista"),
]

# Constantes de modelagem urbana e socioeconômica
PE_DIREITO_PADRAO_M = 3.2
AREA_MEDIA_APTO_M2 = 95.0
FATOR_MORADORES_POR_UNIDADE = 2.6
PROPENSÃO_CONSUMO_LOCAL = 0.42  # Fração média da renda domiciliar gasta em bens/serviços de proximidade

# Renda domiciliar média calibrada (fallback quando shapefile de setores IBGE 2022 não é fornecido)
RENDA_FALLBACK_BAIRRO: Dict[str, float] = {
    "Vila Assunção": 11450.0,
    "Jardim Bela Vista": 10800.0,
}

CNAE_4DIG_OVERRIDES: Dict[str, str] = {
    "4771": "Saúde/Farmácia",
    "4772": "Beleza/Estética",
    "4721": "Alimentação",
    "4722": "Alimentação",
    "4723": "Alimentação",
    "4724": "Alimentação",
    "4729": "Alimentação",
}

CNAE_2DIG_MACRO_SETOR: Dict[str, str] = {
    "10": "Alimentação",
    "11": "Alimentação",
    "56": "Alimentação",
    "86": "Saúde/Farmácia",
    "87": "Saúde/Farmácia",
    "75": "Saúde/Farmácia",
    "45": "Varejo de Rua",
    "46": "Varejo de Rua",
    "47": "Varejo de Rua",
    "85": "Educação",
    "96": "Beleza/Estética",
    "93": "Beleza/Estética",
    "58": "Serviços/Escritórios",
    "59": "Serviços/Escritórios",
    "61": "Serviços/Escritórios",
    "62": "Serviços/Escritórios",
    "63": "Serviços/Escritórios",
    "64": "Serviços/Escritórios",
    "65": "Serviços/Escritórios",
    "66": "Serviços/Escritórios",
    "68": "Serviços/Escritórios",
    "69": "Serviços/Escritórios",
    "70": "Serviços/Escritórios",
    "71": "Serviços/Escritórios",
    "72": "Serviços/Escritórios",
    "73": "Serviços/Escritórios",
    "74": "Serviços/Escritórios",
    "77": "Serviços/Escritórios",
    "78": "Serviços/Escritórios",
    "79": "Serviços/Escritórios",
    "80": "Serviços/Escritórios",
    "81": "Serviços/Escritórios",
    "82": "Serviços/Escritórios",
    "94": "Serviços/Escritórios",
    "95": "Serviços/Escritórios",
}

GOOGLE_TYPE_TO_SETOR: Dict[str, str] = {
    "restaurant": "Alimentação",
    "cafe": "Alimentação",
    "bakery": "Alimentação",
    "bar": "Alimentação",
    "meal_delivery": "Alimentação",
    "meal_takeaway": "Alimentação",
    "pizza_restaurant": "Alimentação",
    "hamburger_restaurant": "Alimentação",
    "japanese_restaurant": "Alimentação",
    "italian_restaurant": "Alimentação",
    "brazilian_restaurant": "Alimentação",
    "ice_cream_shop": "Alimentação",
    "coffee_shop": "Alimentação",
    "pharmacy": "Saúde/Farmácia",
    "drugstore": "Saúde/Farmácia",
    "hospital": "Saúde/Farmácia",
    "doctor": "Saúde/Farmácia",
    "dentist": "Saúde/Farmácia",
    "medical_lab": "Saúde/Farmácia",
    "physiotherapist": "Saúde/Farmácia",
    "veterinary_care": "Saúde/Farmácia",
    "supermarket": "Varejo de Rua",
    "grocery_store": "Varejo de Rua",
    "convenience_store": "Varejo de Rua",
    "clothing_store": "Varejo de Rua",
    "shoe_store": "Varejo de Rua",
    "pet_store": "Varejo de Rua",
    "hardware_store": "Varejo de Rua",
    "furniture_store": "Varejo de Rua",
    "book_store": "Varejo de Rua",
    "florist": "Varejo de Rua",
    "store": "Varejo de Rua",
    "shopping_mall": "Varejo de Rua",
    "school": "Educação",
    "primary_school": "Educação",
    "secondary_school": "Educação",
    "university": "Educação",
    "preschool": "Educação",
    "beauty_salon": "Beleza/Estética",
    "hair_salon": "Beleza/Estética",
    "barber_shop": "Beleza/Estética",
    "spa": "Beleza/Estética",
    "nail_salon": "Beleza/Estética",
    "gym": "Beleza/Estética",
    "fitness_center": "Beleza/Estética",
    "real_estate_agency": "Serviços/Escritórios",
    "lawyer": "Serviços/Escritórios",
    "accounting": "Serviços/Escritórios",
    "bank": "Serviços/Escritórios",
    "insurance_agency": "Serviços/Escritórios",
    "travel_agency": "Serviços/Escritórios",
    "car_repair": "Serviços/Escritórios",
    "laundry": "Serviços/Escritórios",
    "consultant": "Serviços/Escritórios",
}


# ---------------------------------------------------------------------------
# UTILITÁRIOS DE NORMALIZAÇÃO, SIMILARIDADE, TOBLER E LGPD
# ---------------------------------------------------------------------------

def normalizar_texto(valor: Any) -> str:
    if valor is None or (isinstance(valor, float) and math.isnan(valor)):
        return ""
    s = str(valor).strip().upper()
    s = unicodedata.normalize("NFKD", s).encode("ASCII", "ignore").decode("ASCII")
    s = re.sub(r"[^A-Z0-9\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def similaridade_nomes(a: str, b: str) -> float:
    """Usa rapidfuzz (token_sort_ratio) se disponível; caso contrário difflib."""
    na, nb = normalizar_texto(a), normalizar_texto(b)
    if not na or not nb:
        return 0.0
    if HAS_RAPIDFUZZ and rf_fuzz is not None:
        return float(rf_fuzz.token_sort_ratio(na, nb)) / 100.0
    return SequenceMatcher(None, na, nb).ratio()


def velocidade_caminhada_tobler_ms(declividade_ratio: float) -> float:
    """
    Função de caminhada de Tobler (1993):
      v(s) = 6 * exp(-3.5 * |s + 0.05|) km/h
    Retorna velocidade em m/s penalizada por subidas/descidas íngremes.
    """
    v_kmh = 6.0 * math.exp(-3.5 * abs(declividade_ratio + 0.05))
    return max(0.35, v_kmh / 3.6)


def limpar_cep(cep: Any) -> str:
    if cep is None or (isinstance(cep, float) and math.isnan(cep)):
        return ""
    digits = re.sub(r"\D", "", str(cep))
    return digits.zfill(8) if 5 <= len(digits) <= 8 else ""


def cep_no_recorte(cep: str) -> Optional[str]:
    digits = limpar_cep(cep)
    if not digits:
        return None
    cep_int = int(digits)
    for inicio, fim, bairro in CEP_RANGES_ALVO:
        if inicio <= cep_int <= fim:
            return bairro
    return None


def inferir_bairro_por_coord(lat: float, lon: float) -> str:
    if lon < -46.5358 and lat > -23.6712:
        return "Jardim Bela Vista"
    if lon < -46.5342 and lat > -23.6660:
        return "Jardim Bela Vista"
    return "Vila Assunção"


def anonimizar_lgpd_mei(
    razao_social: str,
    nome_fantasia: str,
    is_mei: bool,
    cnae: str = "",
) -> Tuple[str, str, bool]:
    """
    Conformidade LGPD: mascara automaticamente CPFs embutidos na razão social
    (padrão MEI da Receita Federal: '12.345.678 NOME COMPLETO' ou 'NOME 12345678901')
    e protege dados pessoais de microempreendedores residenciais.
    """
    cpf_pattern = re.compile(r"\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b|\b\d{11}\b")
    tem_cpf = bool(cpf_pattern.search(razao_social or "")) or bool(cpf_pattern.search(nome_fantasia or ""))

    if is_mei or tem_cpf:
        razao_limpa = f"MEI ANONIMIZADO (LGPD) · CNAE {cnae or 'N/D'}"
        fantasia_limpa = cpf_pattern.sub("[CPF PROTEGIDO]", nome_fantasia or "").strip()
        if not fantasia_limpa or normalizar_texto(fantasia_limpa) == normalizar_texto(razao_social):
            fantasia_limpa = f"Prestador MEI · CNAE {cnae or 'N/D'}"
        return razao_limpa, fantasia_limpa, True

    return razao_social, nome_fantasia, False


def classificar_macro_setor(
    cnae: Optional[str] = None,
    google_primary_type: Optional[str] = None,
    osm_tags: Optional[Dict[str, Any]] = None,
) -> str:
    if cnae:
        digits = re.sub(r"\D", "", str(cnae))
        if len(digits) >= 4 and digits[:4] in CNAE_4DIG_OVERRIDES:
            return CNAE_4DIG_OVERRIDES[digits[:4]]
        if len(digits) >= 2 and digits[:2] in CNAE_2DIG_MACRO_SETOR:
            return CNAE_2DIG_MACRO_SETOR[digits[:2]]

    if google_primary_type:
        g_key = str(google_primary_type).strip().lower()
        if g_key in GOOGLE_TYPE_TO_SETOR:
            return GOOGLE_TYPE_TO_SETOR[g_key]

    if osm_tags:
        amenity = str(osm_tags.get("amenity") or "").lower()
        shop = str(osm_tags.get("shop") or "").lower()
        office = str(osm_tags.get("office") or "").lower()
        healthcare = str(osm_tags.get("healthcare") or "").lower()

        if amenity in {"restaurant", "cafe", "fast_food", "bar", "pub", "bakery", "ice_cream", "food_court"}:
            return "Alimentação"
        if shop in {"bakery", "butcher", "confectionery", "pastry", "coffee", "deli", "greengrocer"}:
            return "Alimentação"
        if healthcare or amenity in {"pharmacy", "hospital", "clinic", "doctors", "dentist", "veterinary"}:
            return "Saúde/Farmácia"
        if amenity in {"school", "college", "university", "kindergarten", "language_school"}:
            return "Educação"
        if shop in {"beauty", "hairdresser", "cosmetics", "perfumery", "massage"} or amenity == "fitness_centre":
            return "Beleza/Estética"
        if office or amenity in {"bank", "post_office", "bureau_de_change"}:
            return "Serviços/Escritórios"
        if shop:
            return "Varejo de Rua"

    return "Serviços/Escritórios"


def parse_altura_osm(val: Any) -> Optional[float]:
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    s = str(val).strip().lower().replace(",", ".")
    match = re.search(r"(\d+(?:\.\d+)?)", s)
    if not match:
        return None
    num = float(match.group(1))
    if "ft" in s or "'" in s:
        num *= 0.3048
    return round(num, 2) if 2.0 <= num <= 250.0 else None


def parse_pavimentos_osm(val: Any) -> Optional[int]:
    if val is None or (isinstance(val, float) and math.isnan(val)):
        return None
    s = str(val).strip().replace(",", ".")
    match = re.search(r"(\d+(?:\.\d+)?)", s)
    if not match:
        return None
    levels = int(round(float(match.group(1))))
    return levels if 1 <= levels <= 70 else None


def classificar_declividade(pct: float) -> str:
    if pct < 3.0:
        return "Plano (<3%)"
    if pct < 6.0:
        return "Inclinação Leve (3–6%)"
    if pct < 10.0:
        return "Ladeira Moderada (6–10%)"
    return "Ladeira Íngreme (>10%)"


def gerar_link_google_maps(lat: float, lon: float, place_id: Optional[str] = None, query: Optional[str] = None) -> str:
    if place_id:
        return f"https://www.google.com/maps/search/?api=1&query={lat:.6f},{lon:.6f}&query_place_id={place_id}"
    if query:
        from urllib.parse import quote_plus
        return f"https://www.google.com/maps/search/?api=1&query={quote_plus(query)}"
    return f"https://www.google.com/maps/@?api=1&map_action=map&center={lat:.6f},{lon:.6f}&zoom=19"


def formatar_cnpj(cnpj14: str) -> str:
    d = re.sub(r"\D", "", str(cnpj14 or "")).zfill(14)
    if len(d) != 14 or d == "00000000000000":
        return ""
    return f"{d[:2]}.{d[2:5]}.{d[5:8]}/{d[8:12]}-{d[12:]}"


def arredondar_geometria(geom, precision: int = 6):
    if geom is None or geom.is_empty:
        return geom
    from shapely import set_precision
    try:
        return make_valid(set_precision(geom, grid_size=10 ** (-precision)))
    except Exception:
        return make_valid(geom)


# ---------------------------------------------------------------------------
# CLIENTE GOOGLE MAPS PLATFORM (PLACES NEW, ELEVATION, GEOCODING, SOLAR DSM)
# ---------------------------------------------------------------------------

class GoogleMapsClient:
    """
    Cliente unificado com cache em disco para Google Maps Platform:
      - Places API (New): varredura em grade (grid tiling) com status, rating e reviews.
      - Elevation API: altimetria para declividade viária e função de Tobler.
      - Geocoding API: fallback geocoding para CNPJs sem coordenada CNEFE.
      - Solar API (DSM): validação de cobertura/altura de edificações sem tags OSM.
    """

    PLACES_NEARBY_URL = "https://places.googleapis.com/v1/places:searchNearby"
    ELEVATION_URL = "https://maps.googleapis.com/maps/api/elevation/json"
    GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json"
    SOLAR_INSIGHTS_URL = "https://solar.googleapis.com/v1/buildingInsights:findClosest"

    TYPE_GROUPS: List[List[str]] = [
        ["restaurant", "cafe", "bakery", "bar", "meal_takeaway", "ice_cream_shop", "coffee_shop"],
        ["pharmacy", "drugstore", "hospital", "doctor", "dentist", "medical_lab", "veterinary_care"],
        ["supermarket", "grocery_store", "convenience_store", "clothing_store", "pet_store", "store"],
        ["school", "university", "preschool", "beauty_salon", "hair_salon", "barber_shop", "gym"],
        ["real_estate_agency", "lawyer", "accounting", "bank", "insurance_agency", "car_repair"],
    ]

    def __init__(self, api_key: Optional[str], cache_dir: Path, enable_solar_dsm: bool = False):
        self.api_key = (api_key or "").strip()
        self.enabled = bool(self.api_key)
        self.enable_solar_dsm = enable_solar_dsm and self.enabled
        self.cache_dir = cache_dir
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.session = requests.Session()

    def _load_cache(self, name: str) -> Any:
        p = self.cache_dir / name
        if p.exists():
            return json.loads(p.read_text(encoding="utf-8"))
        return None

    def _save_cache(self, name: str, data: Any) -> None:
        p = self.cache_dir / name
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def buscar_elevacoes(self, coords: List[Tuple[float, float]]) -> Optional[List[float]]:
        if not self.enabled or not coords:
            return None

        elevations: List[float] = []
        batch_size = 250
        for i in range(0, len(coords), batch_size):
            batch = coords[i : i + batch_size]
            loc_str = "|".join(f"{lat:.6f},{lon:.6f}" for lat, lon in batch)
            try:
                resp = self.session.get(
                    self.ELEVATION_URL,
                    params={"locations": loc_str, "key": self.api_key},
                    timeout=20,
                )
                resp.raise_for_status()
                payload = resp.json()
                if payload.get("status") != "OK":
                    return None
                elevations.extend(float(r["elevation"]) for r in payload["results"])
                time.sleep(0.08)
            except Exception as exc:
                logger.warning("Falha na Google Elevation API: %s", exc)
                return None
        return elevations

    def consultar_altura_solar_dsm(self, lat: float, lon: float, elevacao_solo_m: float) -> Optional[float]:
        """
        Consulta Google Solar API (`buildingInsights:findClosest`) para obter
        altura da cobertura acima do solo via DSM (0.1m–0.5m), quando habilitado.
        """
        if not self.enable_solar_dsm:
            return None
        cache_file = "cache_gmaps_solar_dsm.json"
        cache = self._load_cache(cache_file) or {}
        key = f"{lat:.5f},{lon:.5f}"
        if key in cache:
            return cache[key]

        try:
            resp = self.session.get(
                self.SOLAR_INSIGHTS_URL,
                params={
                    "location.latitude": f"{lat:.6f}",
                    "location.longitude": f"{lon:.6f}",
                    "requiredQuality": "MEDIUM",
                    "key": self.api_key,
                },
                timeout=12,
            )
            if resp.status_code != 200:
                cache[key] = None
                self._save_cache(cache_file, cache)
                return None
            data = resp.json()
            roof_stats = (data.get("solarPotential") or {}).get("roofSegmentStats", [])
            if roof_stats:
                max_plane = max(float(seg.get("planeHeightAtCenterMeters", 0.0)) for seg in roof_stats)
                altura_est = round(max_plane - elevacao_solo_m, 1)
                if 2.8 <= altura_est <= 180.0:
                    cache[key] = altura_est
                    self._save_cache(cache_file, cache)
                    return altura_est
            cache[key] = None
            self._save_cache(cache_file, cache)
        except Exception as exc:
            logger.debug("Solar DSM indisponível para %s: %s", key, exc)
        return None

    def varrer_comercios_bbox(self, bbox: Dict[str, float], grid_step_m: float = 420.0) -> gpd.GeoDataFrame:
        cache_file = "cache_gmaps_places.json"
        cached = self._load_cache(cache_file)
        if cached is not None:
            logger.info("Carregando %d POIs do Google Maps do cache local.", len(cached))
            return self._places_to_gdf(cached)

        if not self.enabled:
            logger.info("GOOGLE_MAPS_API_KEY não configurada; pulando coleta online da Places API.")
            return gpd.GeoDataFrame(columns=["geometry"], geometry="geometry", crs=CRS_WGS84)

        logger.info("Varrendo grade na Google Places API (New)...")
        lat_deg_step = grid_step_m / 111_320.0
        mid_lat = (bbox["south"] + bbox["north"]) / 2.0
        lon_deg_step = grid_step_m / (111_320.0 * math.cos(math.radians(mid_lat)))

        lats = np.arange(bbox["south"] + lat_deg_step / 2, bbox["north"], lat_deg_step)
        lons = np.arange(bbox["west"] + lon_deg_step / 2, bbox["east"], lon_deg_step)

        headers = {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": self.api_key,
            "X-Goog-FieldMask": ",".join([
                "places.id",
                "places.displayName",
                "places.formattedAddress",
                "places.location",
                "places.types",
                "places.primaryType",
                "places.primaryTypeDisplayName",
                "places.businessStatus",
                "places.rating",
                "places.userRatingCount",
                "places.regularOpeningHours.weekdayDescriptions",
                "places.nationalPhoneNumber",
                "places.googleMapsUri",
                "places.priceLevel",
            ]),
        }

        places_by_id: Dict[str, Dict[str, Any]] = {}
        radius_m = grid_step_m * 0.78

        for lat in lats:
            for lon in lons:
                for type_group in self.TYPE_GROUPS:
                    body = {
                        "includedTypes": type_group,
                        "maxResultCount": 20,
                        "languageCode": "pt-BR",
                        "locationRestriction": {
                            "circle": {
                                "center": {"latitude": float(lat), "longitude": float(lon)},
                                "radius": float(radius_m),
                            }
                        },
                    }
                    try:
                        resp = self.session.post(self.PLACES_NEARBY_URL, headers=headers, json=body, timeout=20)
                        if resp.status_code == 429:
                            time.sleep(1.5)
                            continue
                        resp.raise_for_status()
                        for place in resp.json().get("places", []):
                            pid = place.get("id")
                            if pid:
                                places_by_id[pid] = place
                        time.sleep(0.08)
                    except Exception as exc:
                        logger.warning("Erro célula Google Places (%.4f, %.4f): %s", lat, lon, exc)

        records = list(places_by_id.values())
        self._save_cache(cache_file, records)
        logger.info("Google Places API retornou %d estabelecimentos únicos.", len(records))
        return self._places_to_gdf(records)

    def _places_to_gdf(self, places: List[Dict[str, Any]]) -> gpd.GeoDataFrame:
        rows = []
        for p in places:
            loc = p.get("location", {})
            lat, lon = loc.get("latitude"), loc.get("longitude")
            if lat is None or lon is None:
                continue
            if not (BBOX["south"] <= lat <= BBOX["north"] and BBOX["west"] <= lon <= BBOX["east"]):
                continue
            hours = p.get("regularOpeningHours", {}).get("weekdayDescriptions", [])
            rows.append({
                "google_place_id": p.get("id", ""),
                "nome_fantasia": (p.get("displayName") or {}).get("text", ""),
                "endereco_gmaps": p.get("formattedAddress", ""),
                "google_primary_type": p.get("primaryType", ""),
                "google_type_label": (p.get("primaryTypeDisplayName") or {}).get("text", ""),
                "google_status": p.get("businessStatus", "OPERATIONAL"),
                "google_rating": p.get("rating"),
                "google_reviews": p.get("userRatingCount", 0) or 0,
                "horario_funcionamento": " | ".join(hours[:2]) if hours else "",
                "telefone": p.get("nationalPhoneNumber", ""),
                "google_maps_url": p.get("googleMapsUri") or gerar_link_google_maps(lat, lon, p.get("id")),
                "lat": float(lat),
                "lon": float(lon),
                "geometry": Point(float(lon), float(lat)),
            })
        if not rows:
            return gpd.GeoDataFrame(columns=["geometry"], geometry="geometry", crs=CRS_WGS84)
        return gpd.GeoDataFrame(rows, geometry="geometry", crs=CRS_WGS84)

    def geocodificar_endereco(self, endereco: str) -> Optional[Tuple[float, float]]:
        if not self.enabled or not endereco:
            return None
        cache_file = "cache_gmaps_geocode.json"
        cache = self._load_cache(cache_file) or {}
        key = normalizar_texto(endereco)
        if key in cache:
            val = cache[key]
            return (val[0], val[1]) if val else None

        try:
            resp = self.session.get(
                self.GEOCODE_URL,
                params={
                    "address": f"{endereco}, Santo André - SP, Brasil",
                    "bounds": f"{BBOX['south']},{BBOX['west']}|{BBOX['north']},{BBOX['east']}",
                    "key": self.api_key,
                },
                timeout=15,
            )
            resp.raise_for_status()
            payload = resp.json()
            if payload.get("status") == "OK" and payload.get("results"):
                loc = payload["results"][0]["geometry"]["location"]
                coord = (float(loc["lat"]), float(loc["lng"]))
                cache[key] = list(coord)
                self._save_cache(cache_file, cache)
                return coord
            cache[key] = None
            self._save_cache(cache_file, cache)
        except Exception as exc:
            logger.debug("Falha geocoding Google Maps (%s): %s", endereco, exc)
        return None


# ---------------------------------------------------------------------------
# PASSO 1: MALHA DE EDIFICAÇÕES 3D + RELEVO + TEMPO DE CAMINHADA (TOBLER)
# ---------------------------------------------------------------------------

def consultar_elevacao_aberta(coords: List[Tuple[float, float]]) -> List[float]:
    elevs: List[float] = []
    batch_size = 100
    session = requests.Session()

    for i in range(0, len(coords), batch_size):
        batch = coords[i : i + batch_size]
        ok = False
        try:
            locs = "|".join(f"{lat:.6f},{lon:.6f}" for lat, lon in batch)
            r = session.get(f"https://api.opentopodata.org/v1/srtm30m?locations={locs}", timeout=20)
            if r.status_code == 200 and r.json().get("status") == "OK":
                elevs.extend(float(item.get("elevation") or 770.0) for item in r.json()["results"])
                ok = True
                time.sleep(1.05)
        except Exception:
            pass

        if not ok:
            try:
                payload = {"locations": [{"latitude": lat, "longitude": lon} for lat, lon in batch]}
                r = session.post("https://api.open-elevation.com/api/v1/lookup", json=payload, timeout=20)
                if r.status_code == 200 and "results" in r.json():
                    elevs.extend(float(item.get("elevation") or 770.0) for item in r.json()["results"])
                    ok = True
            except Exception:
                pass

        if not ok:
            for lat, lon in batch:
                alt = 772.0 + (lat + 23.668) * 1450.0 - (lon + 46.535) * 1200.0
                elevs.append(round(alt, 1))

    return elevs


def extrair_edificacoes_vias_e_mobilidade_osm(
    bbox: Dict[str, float],
    gmaps: GoogleMapsClient,
) -> Tuple[gpd.GeoDataFrame, gpd.GeoDataFrame, gpd.GeoDataFrame]:
    """
    Baixa edificações, malha viária caminhável (com declividade e peso de Tobler)
    e pontos de mobilidade / atratores (paradas de trólebus/ônibus, parques, hospitais).
    """
    logger.info("1/5 Baixando edificações, malha viária e atratores de mobilidade (OSMnx)...")
    ox.settings.use_cache = True
    ox.settings.timeout = 180

    ox_major = int(ox.__version__.split(".")[0])
    if ox_major >= 2:
        bbox_tuple = (bbox["west"], bbox["south"], bbox["east"], bbox["north"])
        buildings = ox.features_from_bbox(bbox=bbox_tuple, tags={"building": True})
        graph = ox.graph_from_bbox(bbox=bbox_tuple, network_type="walk", simplify=True)
        mob_raw = ox.features_from_bbox(
            bbox=bbox_tuple,
            tags={"highway": "bus_stop", "public_transport": ["platform", "station"], "leisure": "park"},
        )
    else:
        buildings = ox.features_from_bbox(
            north=bbox["north"], south=bbox["south"], east=bbox["east"], west=bbox["west"],
            tags={"building": True},
        )
        graph = ox.graph_from_bbox(
            north=bbox["north"], south=bbox["south"], east=bbox["east"], west=bbox["west"],
            network_type="walk", simplify=True,
        )
        mob_raw = ox.features_from_bbox(
            north=bbox["north"], south=bbox["south"], east=bbox["east"], west=bbox["west"],
            tags={"highway": "bus_stop", "public_transport": ["platform", "station"], "leisure": "park"},
        )

    buildings = buildings[buildings.geometry.type.isin(["Polygon", "MultiPolygon"])].copy().reset_index()
    buildings["geometry"] = buildings["geometry"].apply(make_valid)
    buildings = buildings.to_crs(CRS_WGS84)
    buildings["area_m2"] = buildings.to_crs(CRS_UTM_SP).geometry.area.round(1)
    buildings = buildings[buildings["area_m2"] >= 18.0].copy()

    def _estimar_altura_inicial(row) -> Tuple[Optional[float], Optional[int], str]:
        h_tag = parse_altura_osm(row.get("height"))
        lvl_tag = parse_pavimentos_osm(row.get("building:levels"))
        if h_tag is not None:
            pav = lvl_tag or max(1, int(round(h_tag / PE_DIREITO_PADRAO_M)))
            return h_tag, pav, "OSM height"
        if lvl_tag is not None:
            return round(lvl_tag * PE_DIREITO_PADRAO_M, 2), lvl_tag, "OSM levels*3.2m"
        return None, None, "Pendente CNEFE/DSM"

    alturas = buildings.apply(_estimar_altura_inicial, axis=1)
    buildings["altura_m"] = [a[0] for a in alturas]
    buildings["pavimentos"] = [a[1] for a in alturas]
    buildings["fonte_altura"] = [a[2] for a in alturas]

    def _endereco_osm(row) -> str:
        rua = str(row.get("addr:street") or "").strip()
        num = str(row.get("addr:housenumber") or "").strip()
        return f"{rua}, {num}" if (rua and num) else rua

    buildings["osm_id"] = buildings.apply(
        lambda r: f"{r.get('element_type', r.get('element', 'way'))}/{r.get('osmid', r.get('id', ''))}",
        axis=1,
    )
    buildings["nome_edificio"] = buildings.get("name", pd.Series("", index=buildings.index)).fillna("").astype(str)
    buildings["osm_building_tag"] = buildings.get("building", pd.Series("yes", index=buildings.index)).fillna("yes").astype(str)
    buildings["endereco_osm"] = buildings.apply(_endereco_osm, axis=1)
    buildings["cep_osm"] = buildings.get("addr:postcode", pd.Series("", index=buildings.index)).apply(limpar_cep)

    # Elevação dos nós viários + declividade + tempo de caminhada Tobler
    nodes_gdf, edges_gdf = ox.graph_to_gdfs(graph)
    node_coords = [(float(geom.y), float(geom.x)) for geom in nodes_gdf.geometry]
    node_elevs = gmaps.buscar_elevacoes(node_coords) or consultar_elevacao_aberta(node_coords)
    nodes_gdf["elevation_m"] = node_elevs
    elev_map = nodes_gdf["elevation_m"].to_dict()

    edges_gdf = edges_gdf.reset_index()
    def _calc_edge_metrics(row) -> pd.Series:
        length = max(1.0, float(row.get("length") or 1.0))
        z_u = elev_map.get(row["u"], 772.0)
        z_v = elev_map.get(row["v"], 772.0)
        slope_ratio = (z_v - z_u) / length
        grade_pct = round(min(abs(slope_ratio) * 100.0, 28.0), 2)
        v_tobler = velocidade_caminhada_tobler_ms(slope_ratio)
        tempo_tobler_s = round(length / v_tobler, 1)
        return pd.Series({
            "declividade_pct": grade_pct,
            "elevacao_media_m": round((z_u + z_v) / 2.0, 1),
            "tempo_tobler_s": tempo_tobler_s,
            "classe_relevo": classificar_declividade(grade_pct),
        })

    edge_metrics = edges_gdf.apply(_calc_edge_metrics, axis=1)
    for col in edge_metrics.columns:
        edges_gdf[col] = edge_metrics[col]
    edges_gdf["nome_via"] = edges_gdf.get("name", pd.Series("", index=edges_gdf.index)).apply(
        lambda v: v[0] if isinstance(v, list) else (str(v) if pd.notna(v) else "")
    )

    # Spatial join métrico: declividade da via adjacente -> edificação
    b_utm = buildings[["osm_id", "geometry"]].to_crs(CRS_UTM_SP)
    e_utm = edges_gdf[["nome_via", "declividade_pct", "elevacao_media_m", "geometry"]].to_crs(CRS_UTM_SP)
    joined_via = gpd.sjoin_nearest(b_utm, e_utm, how="left", max_distance=85.0, distance_col="dist_via_m")
    via_agg = joined_via.groupby("osm_id", as_index=False).agg(
        declividade_via_pct=("declividade_pct", "mean"),
        elevacao_m=("elevacao_media_m", "mean"),
        via_adjacente=("nome_via", "first"),
    )
    buildings = buildings.merge(via_agg, on="osm_id", how="left")
    buildings["declividade_via_pct"] = buildings["declividade_via_pct"].fillna(2.5).round(2)
    buildings["elevacao_m"] = buildings["elevacao_m"].fillna(775.0).round(1)
    buildings["classe_relevo"] = buildings["declividade_via_pct"].apply(classificar_declividade)
    buildings["via_adjacente"] = buildings["via_adjacente"].fillna("")

    # Reforço opcional de altura via Google Solar API DSM para edifícios sem altura OSM
    if gmaps.enable_solar_dsm:
        sem_altura = buildings["altura_m"].isna()
        logger.info("Consultando Google Solar API DSM para %d edificações sem altura OSM...", int(sem_altura.sum()))
        for idx, row in buildings[sem_altura].iterrows():
            cent = row.geometry.centroid
            h_dsm = gmaps.consultar_altura_solar_dsm(cent.y, cent.x, float(row["elevacao_m"]))
            if h_dsm is not None:
                buildings.at[idx, "altura_m"] = h_dsm
                buildings.at[idx, "pavimentos"] = max(1, int(round(h_dsm / PE_DIREITO_PADRAO_M)))
                buildings.at[idx, "fonte_altura"] = "Google Solar DSM"

    # Atratores de mobilidade e fluxo flutuante
    mob_rows = []
    if not mob_raw.empty:
        mob_raw = mob_raw.reset_index().to_crs(CRS_WGS84)
        mob_cent = mob_raw.to_crs(CRS_UTM_SP).geometry.centroid.to_crs(CRS_WGS84)
        for i, row in mob_raw.iterrows():
            pt = mob_cent.iloc[i]
            is_park = str(row.get("leisure") or "") == "park"
            nome = str(row.get("name") or ("Parque / Praça" if is_park else "Parada Ônibus / Trólebus")).strip()
            tipo = "Parque / Lazer" if is_park else "Parada Ônibus / Trólebus"
            fluxo = 1800 if is_park else 650
            mob_rows.append({
                "id_atrator": f"MOB-{len(mob_rows)+1:04d}",
                "nome": nome,
                "tipo_atrator": tipo,
                "bairro": inferir_bairro_por_coord(pt.y, pt.x),
                "fluxo_diario_estimado": fluxo,
                "lat": round(pt.y, 6),
                "lon": round(pt.x, 6),
                "geometry": pt,
            })

    gdf_mob = (
        gpd.GeoDataFrame(mob_rows, geometry="geometry", crs=CRS_WGS84)
        if mob_rows
        else gpd.GeoDataFrame(columns=["geometry"], geometry="geometry", crs=CRS_WGS84)
    )
    logger.info("Extraídos: %d edificações, %d segmentos viários, %d atratores de mobilidade.", len(buildings), len(edges_gdf), len(gdf_mob))
    return buildings, edges_gdf, gdf_mob


# ---------------------------------------------------------------------------
# PASSO 2: CNEFE 2022 + SETORES CENSITÁRIOS IBGE 2022 (RENDA & CONSUMO)
# ---------------------------------------------------------------------------

def carregar_cnefe_2022(cnefe_csv: Optional[Path], bbox: Dict[str, float]) -> Tuple[gpd.GeoDataFrame, gpd.GeoDataFrame]:
    empty = gpd.GeoDataFrame(columns=["geometry"], geometry="geometry", crs=CRS_WGS84)
    if not cnefe_csv or not cnefe_csv.exists():
        logger.warning("CSV do CNEFE 2022 não informado (%s).", cnefe_csv)
        return empty, empty

    logger.info("2/5 Processando microdados CNEFE 2022 (%s)...", cnefe_csv)
    cols_desejadas = {
        "COD_MUNICIPIO", "COD_ESPECIE", "LATITUDE", "LONGITUDE",
        "CEP", "NOM_TIPO_SEGLOGR", "NOM_TITULO_SEGLOGR", "NOM_SEGLOGR",
        "NUM_ENDERECO", "DSC_ESTABELECIMENTO", "DSC_LOCALIDADE",
    }
    with open(cnefe_csv, "r", encoding="utf-8", errors="ignore") as f:
        header_line = f.readline()
    sep = ";" if header_line.count(";") >= header_line.count(",") else ","

    res_chunks, com_chunks = [], []
    for chunk in pd.read_csv(
        cnefe_csv, sep=sep, dtype=str, chunksize=150_000,
        encoding="utf-8", encoding_errors="ignore",
        usecols=lambda c: c.strip().upper() in cols_desejadas,
    ):
        chunk.columns = [c.strip().upper() for c in chunk.columns]
        if "COD_MUNICIPIO" in chunk.columns:
            chunk = chunk[chunk["COD_MUNICIPIO"].str.strip() == IBGE_MUNICIPIO]
        if chunk.empty:
            continue
        chunk["lat"] = pd.to_numeric(chunk["LATITUDE"].str.replace(",", ".", regex=False), errors="coerce")
        chunk["lon"] = pd.to_numeric(chunk["LONGITUDE"].str.replace(",", ".", regex=False), errors="coerce")
        chunk = chunk[
            chunk["lat"].between(bbox["south"], bbox["north"])
            & chunk["lon"].between(bbox["west"], bbox["east"])
        ].copy()
        if chunk.empty:
            continue
        chunk["COD_ESPECIE"] = pd.to_numeric(chunk["COD_ESPECIE"], errors="coerce")
        chunk["cep_limpo"] = chunk.get("CEP", pd.Series("", index=chunk.index)).apply(limpar_cep)
        logr = (
            chunk.get("NOM_TIPO_SEGLOGR", pd.Series("", index=chunk.index)).fillna("") + " "
            + chunk.get("NOM_TITULO_SEGLOGR", pd.Series("", index=chunk.index)).fillna("") + " "
            + chunk.get("NOM_SEGLOGR", pd.Series("", index=chunk.index)).fillna("")
        ).str.replace(r"\s+", " ", regex=True).str.strip()
        num = chunk.get("NUM_ENDERECO", pd.Series("", index=chunk.index)).fillna("").str.strip()
        chunk["endereco_cnefe"] = np.where(num != "", logr + ", " + num, logr)
        res_chunks.append(chunk[chunk["COD_ESPECIE"].isin([1, 2])])
        com_chunks.append(chunk[chunk["COD_ESPECIE"] == 6])

    if res_chunks:
        df_res = pd.concat(res_chunks, ignore_index=True)
        df_res["lat_r"] = df_res["lat"].round(5)
        df_res["lon_r"] = df_res["lon"].round(5)
        lotes = df_res.groupby(["lat_r", "lon_r"], as_index=False).agg(
            unidades_residenciais=("COD_ESPECIE", "count"),
            endereco_cnefe=("endereco_cnefe", "first"),
            cep_cnefe=("cep_limpo", "first"),
            lat=("lat", "mean"),
            lon=("lon", "mean"),
        )
        gdf_res = gpd.GeoDataFrame(lotes, geometry=gpd.points_from_xy(lotes["lon"], lotes["lat"]), crs=CRS_WGS84)
    else:
        gdf_res = empty

    if com_chunks:
        df_com = pd.concat(com_chunks, ignore_index=True)
        gdf_com = gpd.GeoDataFrame(
            df_com[["endereco_cnefe", "cep_limpo", "DSC_ESTABELECIMENTO", "lat", "lon"]].rename(
                columns={"DSC_ESTABELECIMENTO": "nome_cnefe"}
            ),
            geometry=gpd.points_from_xy(df_com["lon"], df_com["lat"]),
            crs=CRS_WGS84,
        )
    else:
        gdf_com = empty

    return gdf_res, gdf_com


def cruzar_setores_censitarios_renda(
    buildings: gpd.GeoDataFrame,
    setores_path: Optional[Path],
    renda_csv: Optional[Path],
) -> gpd.GeoDataFrame:
    """
    Cruza cada edificação com a malha de Setores Censitários IBGE 2022 (shapefile/gpkg)
    + tabela de rendimento nominal médio domiciliar. Caso os arquivos do Censo não sejam
    fornecidos, aplica estimativa calibrada por bairro e tipologia construtiva.
    """
    buildings = buildings.copy()
    buildings["cd_setor_ibge"] = ""
    buildings["renda_domiciliar_media_brl"] = np.nan

    if setores_path and setores_path.exists():
        logger.info("3/5 Cruzando edificações com Setores Censitários IBGE 2022 (%s)...", setores_path)
        setores = gpd.read_file(setores_path).to_crs(CRS_UTM_SP)
        col_cd = next((c for c in setores.columns if c.upper() in {"CD_SETOR", "CD_GEOCODI", "COD_SETOR"}), None)
        if col_cd:
            setores = setores.rename(columns={col_cd: "cd_setor_ibge"})
            setores["cd_setor_ibge"] = setores["cd_setor_ibge"].astype(str).str.strip()
            if renda_csv and renda_csv.exists():
                df_renda = pd.read_csv(renda_csv, sep=None, engine="python", dtype=str)
                df_renda.columns = [c.strip().upper() for c in df_renda.columns]
                c_key = next((c for c in df_renda.columns if "SETOR" in c), df_renda.columns[0])
                c_val = next((c for c in df_renda.columns if "RENDA" in c or "V005" in c or "REND" in c), None)
                if c_val:
                    df_renda["renda_domiciliar_media_brl"] = pd.to_numeric(
                        df_renda[c_val].str.replace(",", ".", regex=False), errors="coerce"
                    )
                    setores = setores.merge(
                        df_renda[[c_key, "renda_domiciliar_media_brl"]].rename(columns={c_key: "cd_setor_ibge"}),
                        on="cd_setor_ibge",
                        how="left",
                    )

            b_cent = buildings[["osm_id", "geometry"]].to_crs(CRS_UTM_SP).copy()
            b_cent["geometry"] = b_cent.geometry.centroid
            cols_keep = ["cd_setor_ibge", "geometry"] + (
                ["renda_domiciliar_media_brl"] if "renda_domiciliar_media_brl" in setores.columns else []
            )
            j_set = gpd.sjoin(b_cent, setores[cols_keep], how="left", predicate="within")
            j_set = j_set[~j_set["osm_id"].duplicated(keep="first")]
            buildings = buildings.drop(columns=["cd_setor_ibge", "renda_domiciliar_media_brl"])
            buildings = buildings.merge(
                j_set[[c for c in ["osm_id", "cd_setor_ibge", "renda_domiciliar_media_brl"] if c in j_set.columns]],
                on="osm_id",
                how="left",
            )

    return buildings


def cruzar_cnefe_com_edificacoes(buildings: gpd.GeoDataFrame, gdf_res: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    buildings = buildings.copy()
    buildings["unidades_residenciais"] = 0
    buildings["endereco_cnefe"] = ""
    buildings["cep_cnefe"] = ""

    if not gdf_res.empty:
        b_utm = buildings[["osm_id", "geometry"]].to_crs(CRS_UTM_SP)
        r_utm = gdf_res.to_crs(CRS_UTM_SP)

        in_poly = gpd.sjoin(r_utm, b_utm, how="left", predicate="within")
        matched_mask = in_poly["osm_id"].notna()
        matched_1 = in_poly[matched_mask].copy()

        unmatched = r_utm.loc[in_poly[~matched_mask].index].copy()
        if not unmatched.empty:
            matched_2 = gpd.sjoin_nearest(unmatched, b_utm, how="inner", max_distance=18.0, distance_col="dist_cnefe_m")
            matched_all = pd.concat([matched_1, matched_2], ignore_index=True)
        else:
            matched_all = matched_1

        if not matched_all.empty:
            agg_res = matched_all.groupby("osm_id", as_index=False).agg(
                unidades_residenciais=("unidades_residenciais", "sum"),
                endereco_cnefe=("endereco_cnefe", "first"),
                cep_cnefe=("cep_cnefe", "first"),
            )
            buildings = buildings.drop(columns=["unidades_residenciais", "endereco_cnefe", "cep_cnefe"])
            buildings = buildings.merge(agg_res, on="osm_id", how="left")
            buildings["unidades_residenciais"] = buildings["unidades_residenciais"].fillna(0).astype(int)
            buildings["endereco_cnefe"] = buildings["endereco_cnefe"].fillna("")
            buildings["cep_cnefe"] = buildings["cep_cnefe"].fillna("")

    return buildings


# ---------------------------------------------------------------------------
# PASSO 3: COMÉRCIOS ATIVOS, ZOMBIE CNPJ DETECTION & LGPD
# ---------------------------------------------------------------------------

def carregar_cnpjs_ativos(
    rfb_estab_dir: Optional[Path],
    rfb_emp_dir: Optional[Path],
    cnefe_lookup: Dict[str, Tuple[float, float]],
    gmaps: GoogleMapsClient,
) -> gpd.GeoDataFrame:
    empty = gpd.GeoDataFrame(columns=["geometry"], geometry="geometry", crs=CRS_WGS84)
    if not rfb_estab_dir or not rfb_estab_dir.exists():
        logger.warning("Diretório da base RFB Estabelecimentos não informado (%s).", rfb_estab_dir)
        return empty

    logger.info("4/5 Processando CNPJs ativos da Receita Federal em %s...", rfb_estab_dir)
    estab_usecols = [0, 1, 2, 4, 5, 10, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]
    estab_names = [
        "cnpj_basico", "cnpj_ordem", "cnpj_dv", "nome_fantasia", "situacao_cadastral",
        "data_inicio_atividade", "cnae_principal", "tipo_logradouro", "logradouro", "numero",
        "complemento", "bairro", "cep", "uf", "municipio_tom", "ddd1", "telefone1",
    ]

    arquivos = sorted(list(rfb_estab_dir.glob("*.csv")) + list(rfb_estab_dir.glob("*ESTABELE*")))
    filtrados: List[pd.DataFrame] = []

    for arq in arquivos:
        for chunk in pd.read_csv(
            arq, sep=";", header=None, names=estab_names, usecols=estab_usecols,
            dtype=str, encoding="latin1", chunksize=200_000,
        ):
            chunk = chunk[chunk["situacao_cadastral"].str.strip() == "02"]
            if chunk.empty:
                continue
            chunk["cep_limpo"] = chunk["cep"].apply(limpar_cep)
            chunk["bairro_recorte"] = chunk["cep_limpo"].apply(cep_no_recorte)
            chunk = chunk[chunk["bairro_recorte"].notna()].copy()
            if not chunk.empty:
                filtrados.append(chunk)

    if not filtrados:
        return empty

    df_estab = pd.concat(filtrados, ignore_index=True)
    df_estab["cnpj"] = (
        df_estab["cnpj_basico"].str.zfill(8)
        + df_estab["cnpj_ordem"].str.zfill(4)
        + df_estab["cnpj_dv"].str.zfill(2)
    )

    razao_map: Dict[str, Tuple[str, str]] = {}
    if rfb_emp_dir and rfb_emp_dir.exists():
        cnpjs_alvo = set(df_estab["cnpj_basico"])
        emp_arqs = sorted(list(rfb_emp_dir.glob("*.csv")) + list(rfb_emp_dir.glob("*EMPRE*")))
        for arq in emp_arqs:
            for chunk in pd.read_csv(
                arq, sep=";", header=None, usecols=[0, 1, 5],
                names=["cnpj_basico", "razao_social", "porte"], dtype=str, encoding="latin1", chunksize=250_000,
            ):
                sub = chunk[chunk["cnpj_basico"].isin(cnpjs_alvo)]
                for row in sub.itertuples(index=False):
                    razao_map[row.cnpj_basico] = (str(row.razao_social or ""), str(row.porte or ""))

    df_estab["razao_social"] = df_estab["cnpj_basico"].map(lambda k: razao_map.get(k, ("", ""))[0])
    df_estab["porte_rfb"] = df_estab["cnpj_basico"].map(lambda k: razao_map.get(k, ("", ""))[1])
    df_estab["nome_exibicao"] = df_estab["nome_fantasia"].fillna("").str.strip()
    df_estab.loc[df_estab["nome_exibicao"] == "", "nome_exibicao"] = df_estab["razao_social"]
    df_estab["endereco_completo"] = (
        df_estab["tipo_logradouro"].fillna("") + " " + df_estab["logradouro"].fillna("")
        + ", " + df_estab["numero"].fillna("")
    ).str.replace(r"\s+", " ", regex=True).str.strip(" ,")

    lats, lons = [], []
    for row in df_estab.itertuples(index=False):
        chave = f"{row.cep_limpo}|{re.sub(r'[^0-9]', '', str(row.numero or ''))}"
        coord = cnefe_lookup.get(chave) or cnefe_lookup.get(row.cep_limpo)
        if coord is None:
            coord = gmaps.geocodificar_endereco(f"{row.endereco_completo}, CEP {row.cep_limpo}")
        lats.append(coord[0] if coord else np.nan)
        lons.append(coord[1] if coord else np.nan)

    df_estab["lat"] = lats
    df_estab["lon"] = lons
    df_estab = df_estab.dropna(subset=["lat", "lon"]).copy()
    df_estab = df_estab[
        df_estab["lat"].between(BBOX["south"], BBOX["north"])
        & df_estab["lon"].between(BBOX["west"], BBOX["east"])
    ].copy()

    return gpd.GeoDataFrame(df_estab, geometry=gpd.points_from_xy(df_estab["lon"], df_estab["lat"]), crs=CRS_WGS84)


def extrair_pois_osm(bbox: Dict[str, float]) -> gpd.GeoDataFrame:
    tags = {"shop": True, "amenity": True, "office": True, "healthcare": True}
    ox_major = int(ox.__version__.split(".")[0])
    if ox_major >= 2:
        pois = ox.features_from_bbox(bbox=(bbox["west"], bbox["south"], bbox["east"], bbox["north"]), tags=tags)
    else:
        pois = ox.features_from_bbox(
            north=bbox["north"], south=bbox["south"], east=bbox["east"], west=bbox["west"], tags=tags
        )
    if pois.empty:
        return gpd.GeoDataFrame(columns=["geometry"], geometry="geometry", crs=CRS_WGS84)

    pois = pois.reset_index().to_crs(CRS_WGS84)
    pois["geometry"] = pois.to_crs(CRS_UTM_SP).geometry.centroid.to_crs(CRS_WGS84)
    ignorar = {"bench", "waste_basket", "parking", "bicycle_parking", "recycling", "drinking_water", "toilets"}
    if "amenity" in pois.columns:
        pois = pois[~pois["amenity"].isin(ignorar)].copy()

    pois["nome_osm"] = pois.get("name", pd.Series("", index=pois.index)).fillna("").astype(str)
    pois["setor_osm"] = pois.apply(
        lambda r: classificar_macro_setor(
            osm_tags={"amenity": r.get("amenity"), "shop": r.get("shop"), "office": r.get("office"), "healthcare": r.get("healthcare")}
        ),
        axis=1,
    )
    pois["lat"] = pois.geometry.y
    pois["lon"] = pois.geometry.x
    return pois


def fundir_e_enriquecer_comercios(
    gdf_cnpj: gpd.GeoDataFrame,
    gdf_gmaps: gpd.GeoDataFrame,
    gdf_osm: gpd.GeoDataFrame,
    gdf_cnefe_com: gpd.GeoDataFrame,
    buildings: gpd.GeoDataFrame,
    aplicar_lgpd: bool = True,
) -> Tuple[gpd.GeoDataFrame, gpd.GeoDataFrame]:
    registros: List[Dict[str, Any]] = []

    for r in gdf_cnpj.itertuples(index=False):
        cnae = re.sub(r"\D", "", str(getattr(r, "cnae_principal", "") or ""))
        registros.append({
            "cnpj": formatar_cnpj(getattr(r, "cnpj", "")),
            "nome_fantasia": getattr(r, "nome_exibicao", "") or getattr(r, "razao_social", ""),
            "razao_social": getattr(r, "razao_social", ""),
            "data_inicio_atividade": str(getattr(r, "data_inicio_atividade", "") or ""),
            "cnae_principal": cnae,
            "macro_setor": classificar_macro_setor(cnae=cnae),
            "endereco": getattr(r, "endereco_completo", ""),
            "bairro": getattr(r, "bairro_recorte", "") or inferir_bairro_por_coord(r.lat, r.lon),
            "cep": getattr(r, "cep_limpo", ""),
            "porte_rfb": getattr(r, "porte_rfb", ""),
            "complemento": getattr(r, "complemento", "") or "",
            "telefone": f"({getattr(r, 'ddd1', '')}) {getattr(r, 'telefone1', '')}".strip(" ()"),
            "google_place_id": "",
            "google_rating": None,
            "google_reviews": 0,
            "google_status": "",
            "horario_funcionamento": "",
            "google_maps_url": gerar_link_google_maps(r.lat, r.lon, query=f"{getattr(r, 'nome_exibicao', '')} {getattr(r, 'endereco_completo', '')}"),
            "validado_fachada_osm": False,
            "validado_fachada_gmaps": False,
            "validado_cnefe_comercial": False,
            "fontes": ["CNPJ"],
            "lat": float(r.lat),
            "lon": float(r.lon),
            "geometry": Point(float(r.lon), float(r.lat)),
        })

    def _match_existente(lat: float, lon: float, nome: str) -> Optional[int]:
        melhor_idx, melhor_score = None, 0.0
        for idx, rec in enumerate(registros):
            dist_m = math.hypot((lat - rec["lat"]) * 111_320.0, (lon - rec["lon"]) * 102_000.0)
            if dist_m > 40.0:
                continue
            sim = similaridade_nomes(nome, rec["nome_fantasia"])
            score = sim + (1.0 - dist_m / 42.0) * 0.35
            if sim >= 0.56 and score > melhor_score:
                melhor_idx, melhor_score = idx, score
        return melhor_idx

    if not gdf_gmaps.empty:
        for r in gdf_gmaps.itertuples(index=False):
            idx = _match_existente(r.lat, r.lon, r.nome_fantasia)
            if idx is not None:
                rec = registros[idx]
                rec["google_place_id"] = r.google_place_id
                rec["google_rating"] = r.google_rating
                rec["google_reviews"] = int(r.google_reviews or 0)
                rec["google_status"] = r.google_status
                rec["horario_funcionamento"] = r.horario_funcionamento
                rec["google_maps_url"] = r.google_maps_url
                rec["validado_fachada_gmaps"] = r.google_status == "OPERATIONAL"
                if r.telefone and not rec["telefone"]:
                    rec["telefone"] = r.telefone
                if "Google Maps" not in rec["fontes"]:
                    rec["fontes"].append("Google Maps")
            elif r.google_status != "CLOSED_PERMANENTLY":
                registros.append({
                    "cnpj": "",
                    "nome_fantasia": r.nome_fantasia,
                    "razao_social": r.nome_fantasia,
                    "data_inicio_atividade": "",
                    "cnae_principal": "",
                    "macro_setor": classificar_macro_setor(google_primary_type=r.google_primary_type),
                    "endereco": r.endereco_gmaps,
                    "bairro": inferir_bairro_por_coord(r.lat, r.lon),
                    "cep": "",
                    "porte_rfb": "",
                    "complemento": "",
                    "telefone": r.telefone,
                    "google_place_id": r.google_place_id,
                    "google_rating": r.google_rating,
                    "google_reviews": int(r.google_reviews or 0),
                    "google_status": r.google_status,
                    "horario_funcionamento": r.horario_funcionamento,
                    "google_maps_url": r.google_maps_url,
                    "validado_fachada_osm": False,
                    "validado_fachada_gmaps": True,
                    "validado_cnefe_comercial": False,
                    "fontes": ["Google Maps"],
                    "lat": float(r.lat),
                    "lon": float(r.lon),
                    "geometry": Point(float(r.lon), float(r.lat)),
                })

    if not gdf_osm.empty:
        for r in gdf_osm.itertuples(index=False):
            nome = getattr(r, "nome_osm", "")
            idx = _match_existente(r.lat, r.lon, nome)
            if idx is not None:
                registros[idx]["validado_fachada_osm"] = True
                if "OSM" not in registros[idx]["fontes"]:
                    registros[idx]["fontes"].append("OSM")
            elif nome:
                registros.append({
                    "cnpj": "",
                    "nome_fantasia": nome,
                    "razao_social": nome,
                    "data_inicio_atividade": "",
                    "cnae_principal": "",
                    "macro_setor": getattr(r, "setor_osm", "Varejo de Rua"),
                    "endereco": "",
                    "bairro": inferir_bairro_por_coord(r.lat, r.lon),
                    "cep": "",
                    "porte_rfb": "",
                    "complemento": "",
                    "telefone": "",
                    "google_place_id": "",
                    "google_rating": None,
                    "google_reviews": 0,
                    "google_status": "",
                    "horario_funcionamento": "",
                    "google_maps_url": gerar_link_google_maps(r.lat, r.lon, query=f"{nome} Santo André SP"),
                    "validado_fachada_osm": True,
                    "validado_fachada_gmaps": False,
                    "validado_cnefe_comercial": False,
                    "fontes": ["OSM"],
                    "lat": float(r.lat),
                    "lon": float(r.lon),
                    "geometry": Point(float(r.lon), float(r.lat)),
                })

    gdf_com = (
        gpd.GeoDataFrame(registros, geometry="geometry", crs=CRS_WGS84)
        if registros
        else gpd.GeoDataFrame(columns=["geometry"], geometry="geometry", crs=CRS_WGS84)
    )

    b_utm = buildings[["osm_id", "geometry"]].to_crs(CRS_UTM_SP)
    edificacoes_com_cnefe6: set = set()
    if not gdf_cnefe_com.empty:
        j_c6 = gpd.sjoin_nearest(gdf_cnefe_com.to_crs(CRS_UTM_SP), b_utm, how="inner", max_distance=20.0)
        edificacoes_com_cnefe6 = set(j_c6["osm_id"].dropna().unique())

    buildings = buildings.copy()
    buildings["id_edificacao"] = [f"ED-{i+1:05d}" for i in range(len(buildings))]
    osm_to_edid = dict(zip(buildings["osm_id"], buildings["id_edificacao"]))

    if not gdf_com.empty:
        j_com = gpd.sjoin_nearest(gdf_com.to_crs(CRS_UTM_SP)[["geometry"]], b_utm, how="left", max_distance=22.0)
        j_com = j_com[~j_com.index.duplicated(keep="first")]
        gdf_com["osm_id_edif"] = j_com["osm_id"]
        gdf_com["id_edificacao"] = gdf_com["osm_id_edif"].map(osm_to_edid).fillna("")
        gdf_com["validado_cnefe_comercial"] = gdf_com["osm_id_edif"].isin(edificacoes_com_cnefe6)
        gdf_com.loc[gdf_com["validado_cnefe_comercial"], "fontes"] = gdf_com.loc[
            gdf_com["validado_cnefe_comercial"], "fontes"
        ].apply(lambda f: f + ["CNEFE"] if "CNEFE" not in f else f)

        unid_map = dict(zip(buildings["id_edificacao"], buildings["unidades_residenciais"]))
        osm_tag_map = dict(zip(buildings["id_edificacao"], buildings["osm_building_tag"]))

        sem_fachada = ~(
            gdf_com["validado_fachada_osm"]
            | gdf_com["validado_fachada_gmaps"]
            | gdf_com["validado_cnefe_comercial"]
        )
        servicos_por_edif = (
            gdf_com[sem_fachada & (gdf_com["macro_setor"] == "Serviços/Escritórios")]
            .groupby("id_edificacao")
            .size()
            .to_dict()
        )

        # Heurística combinada: MEI Residencial / Escritório Virtual + CNPJ Zumbi + Score de Confiança + LGPD
        def _avaliar_empresa(row) -> pd.Series:
            tem_gmaps = bool(row["validado_fachada_gmaps"])
            tem_osm = bool(row["validado_fachada_osm"])
            tem_cnefe = bool(row["validado_cnefe_comercial"])
            g_status = str(row.get("google_status") or "")
            reviews = int(row.get("google_reviews") or 0)

            ed_id = row["id_edificacao"]
            unid_res = unid_map.get(ed_id, 0)
            b_tag = str(osm_tag_map.get(ed_id, "")).lower()
            comp = normalizar_texto(row.get("complemento", ""))
            edif_res = unid_res >= 1 or b_tag in {"apartments", "house", "residential", "detached"}
            tem_apto = bool(re.search(r"\b(AP|APTO|APARTAMENTO|BL|BLOCO|TORRE|CASA)\b", comp))
            n_serv = servicos_por_edif.get(ed_id, 0)

            # Score de confiança de atividade real (0–100)
            score = 20
            if tem_gmaps:
                score += 45
            if reviews >= 20:
                score += 15
            elif reviews >= 3:
                score += 8
            if tem_osm:
                score += 12
            if tem_cnefe:
                score += 10
            if g_status in {"CLOSED_PERMANENTLY", "CLOSED_TEMPORARILY"}:
                score = 5

            is_mei = False
            is_zumbi = False
            if g_status in {"CLOSED_PERMANENTLY", "CLOSED_TEMPORARILY"}:
                is_zumbi = True
                sinal = "Provável CNPJ Zumbi (Fechado no Google Maps)"
            elif tem_gmaps or tem_osm or tem_cnefe:
                sinal = "Fachada Confirmada"
            elif edif_res and n_serv >= 2 and row["macro_setor"] == "Serviços/Escritórios":
                is_mei = True
                sinal = "Provável Escritório Virtual / MEI Residencial"
            elif (edif_res or tem_apto) and row["macro_setor"] in {"Serviços/Escritórios", "Beleza/Estética"}:
                is_mei = True
                sinal = "Provável MEI Residencial"
            else:
                # Comércio de rua/varejo/alimentação formalmente ativo na RFB, mas sem qualquer rastro digital ou físico
                is_zumbi = True
                sinal = "Provável CNPJ Zumbi (Sem rastro Maps/OSM/CNEFE)"

            razao_final = row["razao_social"]
            fantasia_final = row["nome_fantasia"]
            anon_flag = False
            if aplicar_lgpd:
                razao_final, fantasia_final, anon_flag = anonimizar_lgpd_mei(
                    razao_final, fantasia_final, is_mei, row["cnae_principal"]
                )

            return pd.Series({
                "provavel_mei_residencial": is_mei,
                "provavel_cnpj_zumbi": is_zumbi,
                "score_confianca_ativa": min(100, score),
                "tipo_sinalizacao": sinal,
                "razao_social": razao_final,
                "nome_fantasia": fantasia_final,
                "anonimizado_lgpd": anon_flag,
            })

        av = gdf_com.apply(_avaliar_empresa, axis=1)
        for col in av.columns:
            gdf_com[col] = av[col]

        gdf_com["id_comercio"] = [f"COM-{i+1:05d}" for i in range(len(gdf_com))]
        gdf_com["fontes_str"] = gdf_com["fontes"].apply(lambda x: " + ".join(x))

        com_tot = gdf_com[gdf_com["id_edificacao"] != ""].groupby("id_edificacao").size().to_dict()
        com_fis = (
            gdf_com[(gdf_com["id_edificacao"] != "") & (~gdf_com["provavel_mei_residencial"]) & (~gdf_com["provavel_cnpj_zumbi"])]
            .groupby("id_edificacao")
            .size()
            .to_dict()
        )
        buildings["total_comercios_ativos"] = buildings["id_edificacao"].map(com_tot).fillna(0).astype(int)
        buildings["comercios_fachada"] = buildings["id_edificacao"].map(com_fis).fillna(0).astype(int)
    else:
        buildings["total_comercios_ativos"] = 0
        buildings["comercios_fachada"] = 0

    def _refinar_edificacao(row) -> pd.Series:
        unid = int(row["unidades_residenciais"])
        com_fis = int(row["comercios_fachada"])
        com_tot = int(row["total_comercios_ativos"])
        area = float(row["area_m2"])
        tag = str(row["osm_building_tag"]).lower()
        altura = row["altura_m"]
        pav = row["pavimentos"]
        fonte_alt = row["fonte_altura"]

        if pd.isna(altura) or altura is None:
            total_unid = unid + com_fis
            if total_unid >= 4:
                unid_por_andar = max(1, min(8, int(round(area / AREA_MEDIA_APTO_M2))))
                pav = max(2, int(math.ceil(total_unid / unid_por_andar)))
                altura = round(pav * PE_DIREITO_PADRAO_M, 1)
                fonte_alt = "Inferência CNEFE/CNPJ"
            elif tag == "apartments":
                pav, altura, fonte_alt = 6, round(6 * PE_DIREITO_PADRAO_M, 1), "Inferência tag OSM"
            elif tag in {"commercial", "retail", "office", "hospital", "school"}:
                pav = 2 if area > 350 else 1
                altura, fonte_alt = round(pav * 3.8, 1), "Inferência comercial"
            else:
                pav = 2 if area >= 140 else 1
                altura, fonte_alt = round(pav * PE_DIREITO_PADRAO_M, 1), "Padrão construtivo"

        pav = int(pav or max(1, round(float(altura) / PE_DIREITO_PADRAO_M)))

        if unid > 0 and com_fis > 0:
            uso_solo = "uso_misto"
            tipologia = "Edifício Uso Misto" if (unid >= 3 or pav >= 3) else "Sobrado Uso Misto"
        elif unid >= 3 or (tag == "apartments" and com_fis == 0):
            uso_solo, tipologia = "residencial_vertical", "Edifício Vertical"
        elif unid in (1, 2) or tag in {"house", "residential", "detached", "semidetached_house"}:
            uso_solo = "residencial_unifamiliar"
            tipologia = "Sobrado" if (pav >= 2 or float(altura) >= 5.5) else "Casa Térrea"
        elif com_fis > 0 or com_tot > 0 or tag in {"commercial", "retail", "office", "supermarket"}:
            uso_solo = "comercial"
            tipologia = "Edifício Comercial" if pav >= 3 else "Comercial Térreo/Sobrado"
        elif tag in {"school", "hospital", "church", "public", "civic", "university"}:
            uso_solo, tipologia = "institucional", "Institucional / Equipamento Urbano"
        else:
            uso_solo = "residencial_unifamiliar"
            tipologia = "Sobrado" if pav >= 2 else "Casa Térrea"

        faixa_dens = (
            "nao_residencial" if unid == 0 else
            "unifamiliar" if unid <= 2 else
            "vertical_baixa" if unid <= 20 else
            "vertical_media" if unid <= 60 else
            "vertical_alta"
        )

        endereco = row["endereco_cnefe"] or row["endereco_osm"] or row["via_adjacente"] or "Endereço não identificado"
        cep = row["cep_cnefe"] or row["cep_osm"] or ""
        cent = row.geometry.centroid
        bairro = cep_no_recorte(cep) or inferir_bairro_por_coord(cent.y, cent.x)

        renda_med = row.get("renda_domiciliar_media_brl")
        if pd.isna(renda_med) or not renda_med:
            fator_padrao = 1.18 if unid >= 40 else (1.06 if uso_solo == "uso_misto" else 0.96)
            renda_med = round(RENDA_FALLBACK_BAIRRO.get(bairro, 10500.0) * fator_padrao, 2)

        potencial_consumo = round(unid * float(renda_med) * PROPENSÃO_CONSUMO_LOCAL, 2)

        return pd.Series({
            "altura_m": round(float(altura), 1),
            "pavimentos": pav,
            "fonte_altura": fonte_alt,
            "uso_solo": uso_solo,
            "tipologia": tipologia,
            "faixa_densidade": faixa_dens,
            "populacao_estimada": round(unid * FATOR_MORADORES_POR_UNIDADE, 1),
            "renda_domiciliar_media_brl": float(renda_med),
            "potencial_consumo_mensal_brl": potencial_consumo,
            "endereco": endereco,
            "cep": cep,
            "bairro": bairro,
            "lat": round(cent.y, 6),
            "lon": round(cent.x, 6),
            "google_maps_url": gerar_link_google_maps(cent.y, cent.x, query=f"{endereco}, {bairro}, Santo André - SP"),
        })

    refinado = buildings.apply(_refinar_edificacao, axis=1)
    for col in refinado.columns:
        buildings[col] = refinado[col]

    alt_map = dict(zip(buildings["id_edificacao"], buildings["altura_m"]))
    if not gdf_com.empty:
        gdf_com["altura_base_m"] = gdf_com["id_edificacao"].map(alt_map).fillna(4.0).round(1)

    return buildings, gdf_com


# ---------------------------------------------------------------------------
# PASSO 5: EXPORTAÇÃO OTIMIZADA PARA WEB (GeoJSON + PRONTO PARA PMTILES)
# ---------------------------------------------------------------------------

def exportar_geojsons(
    buildings: gpd.GeoDataFrame,
    comercios: gpd.GeoDataFrame,
    mobilidade: gpd.GeoDataFrame,
    edges: gpd.GeoDataFrame,
    output_dir: Path,
) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)

    cols_edif = [
        "id_edificacao", "osm_id", "nome_edificio", "endereco", "bairro", "cep",
        "uso_solo", "tipologia", "faixa_densidade", "altura_m", "pavimentos",
        "fonte_altura", "area_m2", "unidades_residenciais", "populacao_estimada",
        "renda_domiciliar_media_brl", "potencial_consumo_mensal_brl", "cd_setor_ibge",
        "total_comercios_ativos", "comercios_fachada", "elevacao_m",
        "declividade_via_pct", "classe_relevo", "via_adjacente",
        "lat", "lon", "google_maps_url", "geometry",
    ]
    edif_out = buildings[[c for c in cols_edif if c in buildings.columns]].copy()
    edif_out["geometry"] = edif_out["geometry"].apply(lambda g: arredondar_geometria(g, 6))
    edif_out.to_file(output_dir / "edificacoes_3d.geojson", driver="GeoJSON")

    cols_com = [
        "id_comercio", "id_edificacao", "cnpj", "nome_fantasia", "razao_social",
        "cnae_principal", "macro_setor", "endereco", "bairro", "cep",
        "provavel_mei_residencial", "provavel_cnpj_zumbi", "score_confianca_ativa",
        "anonimizado_lgpd", "tipo_sinalizacao", "fontes_str",
        "google_place_id", "google_rating", "google_reviews", "google_status",
        "horario_funcionamento", "telefone", "google_maps_url",
        "altura_base_m", "lat", "lon", "geometry",
    ]
    if not comercios.empty:
        com_out = comercios[[c for c in cols_com if c in comercios.columns]].copy()
        com_out["geometry"] = com_out["geometry"].apply(lambda g: arredondar_geometria(g, 6))
    else:
        com_out = gpd.GeoDataFrame(columns=cols_com, geometry="geometry", crs=CRS_WGS84)
    com_out.to_file(output_dir / "comercios_ativos.geojson", driver="GeoJSON")

    if not mobilidade.empty:
        mobilidade["geometry"] = mobilidade["geometry"].apply(lambda g: arredondar_geometria(g, 6))
        mobilidade.to_file(output_dir / "atratores_mobilidade.geojson", driver="GeoJSON")

    if not edges.empty:
        cols_e = ["nome_via", "length", "declividade_pct", "elevacao_media_m", "tempo_tobler_s", "classe_relevo", "geometry"]
        e_out = edges[[c for c in cols_e if c in edges.columns]].to_crs(CRS_WGS84).copy()
        e_out["geometry"] = e_out["geometry"].apply(lambda g: arredondar_geometria(g, 6))
        e_out.to_file(output_dir / "rede_viaria_relevo.geojson", driver="GeoJSON")

    logger.info("5/5 Exportação concluída em %s (%d edificações, %d comércios).", output_dir, len(edif_out), len(com_out))


def executar_pipeline(args: argparse.Namespace) -> None:
    cache_dir = args.output_dir / ".cache_etl"
    gmaps = GoogleMapsClient(
        api_key=args.google_maps_api_key,
        cache_dir=cache_dir,
        enable_solar_dsm=args.enable_solar_dsm,
    )

    buildings, edges, mobilidade = extrair_edificacoes_vias_e_mobilidade_osm(BBOX, gmaps)
    gdf_res, gdf_cnefe_com = carregar_cnefe_2022(args.cnefe_csv, BBOX)
    buildings = cruzar_cnefe_com_edificacoes(buildings, gdf_res)
    buildings = cruzar_setores_censitarios_renda(buildings, args.setores_ibge, args.renda_ibge_csv)

    cnefe_lookup: Dict[str, Tuple[float, float]] = {}
    for gdf_src in (gdf_res, gdf_cnefe_com):
        if gdf_src.empty:
            continue
        cep_col = "cep_cnefe" if "cep_cnefe" in gdf_src.columns else "cep_limpo"
        for row in gdf_src.itertuples(index=False):
            cep = getattr(row, cep_col, "")
            end = str(getattr(row, "endereco_cnefe", ""))
            num_m = re.search(r",\s*(\d+)", end)
            if cep and num_m:
                cnefe_lookup[f"{cep}|{num_m.group(1)}"] = (float(row.lat), float(row.lon))
            if cep and cep not in cnefe_lookup:
                cnefe_lookup[cep] = (float(row.lat), float(row.lon))

    gdf_cnpj = carregar_cnpjs_ativos(args.rfb_estab_dir, args.rfb_emp_dir, cnefe_lookup, gmaps)
    gdf_gmaps = gmaps.varrer_comercios_bbox(BBOX)
    gdf_osm = extrair_pois_osm(BBOX)

    buildings, gdf_com = fundir_e_enriquecer_comercios(
        gdf_cnpj=gdf_cnpj,
        gdf_gmaps=gdf_gmaps,
        gdf_osm=gdf_osm,
        gdf_cnefe_com=gdf_cnefe_com,
        buildings=buildings,
        aplicar_lgpd=not args.desativar_lgpd,
    )

    exportar_geojsons(buildings, gdf_com, mobilidade, edges, args.output_dir)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="ETL Geoespacial 3D v2.0 — Vila Assunção & Jardim Bela Vista")
    parser.add_argument("--cnefe-csv", type=Path, default=None, help="CSV do CNEFE 2022 (IBGE 3547809)")
    parser.add_argument("--setores-ibge", type=Path, default=None, help="Shapefile/GPKG de Setores Censitários IBGE 2022")
    parser.add_argument("--renda-ibge-csv", type=Path, default=None, help="CSV de rendimento domiciliar médio por setor IBGE")
    parser.add_argument("--rfb-estab-dir", type=Path, default=None, help="Diretório CSV Estabelecimentos RFB")
    parser.add_argument("--rfb-emp-dir", type=Path, default=None, help="Diretório CSV Empresas RFB")
    parser.add_argument("--output-dir", type=Path, default=Path("."), help="Diretório de saída dos GeoJSONs")
    parser.add_argument("--google-maps-api-key", type=str, default=os.getenv("GOOGLE_MAPS_API_KEY", ""))
    parser.add_argument("--enable-solar-dsm", action="store_true", help="Habilita consulta Google Solar API DSM para alturas")
    parser.add_argument("--desativar-lgpd", action="store_true", help="Desativa anonimização automática de MEIs (uso interno)")
    return parser.parse_args()


if __name__ == "__main__":
    executar_pipeline(parse_args())
