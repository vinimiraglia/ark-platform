#!/usr/bin/env python3
"""
etl_fipezap_santo_andre.py — Série Histórica Oficial FipeZAP (Santo André & ABC)
================================================================================
Extrai diretamente da planilha oficial `fipezap-serieshistoricas.xlsx` (Fipe/ZAP)
a série histórica mensal completa de **Venda Residencial (R$/m²)**, **Locação
Residencial (R$/m²)** e **Rental Yield (% a.a.)** para:
  - Santo André (série mensal completa)
  - São Caetano do Sul, São Bernardo do Campo e São Paulo (comparativo ABC/Capital)

Uso:
  python3 etl_fipezap_santo_andre.py            # lê cache local (ou baixa se faltar)
  python3 etl_fipezap_santo_andre.py --download # força atualização direta da Fipe
"""

from __future__ import annotations

import argparse
import datetime
import json
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "dados"
DATA_DIR.mkdir(exist_ok=True)

XLSX_URL = "https://downloads.fipe.org.br/indices/fipezap/fipezap-serieshistoricas.xlsx"
XLSX_PATH = DATA_DIR / "fipezap-serieshistoricas.xlsx"
OUT_JSON_PATH = DATA_DIR / "fipezap_santo_andre.json"

NS = {
    "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}


def excel_serial_to_ym(val: str) -> Optional[str]:
    try:
        serial = int(float(val))
        if serial < 30000 or serial > 60000:
            return None
        dt = datetime.date(1899, 12, 30) + datetime.timedelta(days=serial)
        return f"{dt.year:04d}-{dt.month:02d}"
    except Exception:
        return None


def parse_float(val: Optional[str]) -> Optional[float]:
    if val is None or val in ("", ".", "-", "NA"):
        return None
    try:
        return float(val)
    except Exception:
        return None


def extract_city_series(z: zipfile.ZipFile, sst: List[str], sheet_path: str) -> List[Dict[str, Any]]:
    root = ET.fromstring(z.read(sheet_path))
    series: List[Dict[str, Any]] = []
    for row in root.findall(".//m:sheetData/m:row", NS):
        rn = int(row.attrib.get("r", "0"))
        if rn < 5:
            continue
        cells: Dict[str, str] = {}
        for c in row.findall("m:c", NS):
            col = "".join(ch for ch in c.attrib["r"] if ch.isalpha())
            t = c.attrib.get("t", "")
            v = c.find("m:v", NS)
            if v is None or v.text is None:
                continue
            cells[col] = sst[int(v.text)] if t == "s" else v.text

        ym = excel_serial_to_ym(cells.get("B", ""))
        if not ym:
            continue
        venda_m2 = parse_float(cells.get("R"))
        venda_12m = parse_float(cells.get("M"))
        alug_m2 = parse_float(cells.get("AL"))
        alug_12m = parse_float(cells.get("AG"))
        yield_m = parse_float(cells.get("AQ"))

        if venda_m2 is None and alug_m2 is None:
            continue

        yield_aa = None
        if yield_m is not None:
            # Converte taxa mensalizada para anualizada (mesma convenção FipeZAP)
            yield_aa = round((((1.0 + yield_m) ** 12) - 1.0) * 100.0, 2)
        elif venda_m2 and alug_m2:
            yield_aa = round((alug_m2 * 12.0 / venda_m2) * 100.0, 2)

        series.append({
            "ym": ym,
            "venda_m2": round(venda_m2, 2) if venda_m2 is not None else None,
            "venda_12m_pct": round(venda_12m * 100.0, 2) if venda_12m is not None else None,
            "aluguel_m2": round(alug_m2, 2) if alug_m2 is not None else None,
            "aluguel_12m_pct": round(alug_12m * 100.0, 2) if alug_12m is not None else None,
            "yield_aa_pct": yield_aa,
        })
    return series


def run(download: bool = False) -> Dict[str, Any]:
    if download or not XLSX_PATH.exists():
        print(f"Baixando série oficial FipeZAP: {XLSX_URL}")
        req = urllib.request.Request(XLSX_URL, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as resp:
            XLSX_PATH.write_bytes(resp.read())

    with zipfile.ZipFile(XLSX_PATH) as z:
        sst: List[str] = []
        if "xl/sharedStrings.xml" in z.namelist():
            sroot = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in sroot.findall("m:si", NS):
                sst.append("".join(t.text or "" for t in si.findall(".//m:t", NS)))

        wb = ET.fromstring(z.read("xl/workbook.xml"))
        rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        rmap = {r.attrib["Id"]: r.attrib["Target"] for r in rels}
        sheet_map: Dict[str, str] = {}
        for s in wb.findall(".//m:sheet", NS):
            rid = s.attrib["{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"]
            sheet_map[s.attrib["name"]] = "xl/" + rmap[rid].lstrip("/")

        sa_series = extract_city_series(z, sst, sheet_map["Santo André"])

        # Comparativo mais recente ABC + Capital SP
        abc_compare = []
        for city in ["Santo André", "São Bernardo do Campo", "São Caetano do Sul", "São Paulo"]:
            if city not in sheet_map:
                continue
            cs = extract_city_series(z, sst, sheet_map[city])
            if not cs:
                continue
            last = cs[-1]
            # Variação 36m (3 anos) se existir
            prev36 = cs[-37] if len(cs) >= 37 else cs[0]
            var36 = (
                round(((last["venda_m2"] / prev36["venda_m2"]) - 1.0) * 100.0, 1)
                if last["venda_m2"] and prev36["venda_m2"]
                else None
            )
            abc_compare.append({
                "cidade": city,
                "ref_mes": last["ym"],
                "venda_m2": last["venda_m2"],
                "venda_12m_pct": last["venda_12m_pct"],
                "venda_36m_pct": var36,
                "aluguel_m2": last["aluguel_m2"],
                "aluguel_12m_pct": last["aluguel_12m_pct"],
                "yield_aa_pct": last["yield_aa_pct"],
            })

    # Calcula acumulados de Santo André (1 ano, 3 anos, 5 anos)
    last = sa_series[-1]
    def calc_delta(months_back: int, field: str) -> Optional[float]:
        idx = len(sa_series) - 1 - months_back
        if idx < 0:
            return None
        v0 = sa_series[idx].get(field)
        v1 = last.get(field)
        if not v0 or not v1:
            return None
        return round(((v1 / v0) - 1.0) * 100.0, 1)

    payload = {
        "fonte": "Índice FipeZAP (Fipe / Grupo OLX — Série Histórica Oficial)",
        "url_oficial": "https://www.fipe.org.br/pt-br/indices/fipezap/",
        "cidade": "Santo André - SP",
        "primeiro_mes": sa_series[0]["ym"],
        "ultimo_mes": last["ym"],
        "total_meses": len(sa_series),
        "ultimo": last,
        "acumulados_venda_pct": {
            "12m": last["venda_12m_pct"],
            "36m": calc_delta(36, "venda_m2"),
            "60m": calc_delta(60, "venda_m2"),
        },
        "acumulados_aluguel_pct": {
            "12m": last["aluguel_12m_pct"],
            "36m": calc_delta(36, "aluguel_m2"),
            "60m": calc_delta(60, "aluguel_m2"),
        },
        "comparativo_abc": abc_compare,
        "serie_mensal": sa_series,
    }

    OUT_JSON_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({
        "status": "ok",
        "periodo": f"{payload['primeiro_mes']} .. {payload['ultimo_mes']} ({payload['total_meses']} meses)",
        "ultimo": last,
        "acumulados_venda_pct": payload["acumulados_venda_pct"],
        "acumulados_aluguel_pct": payload["acumulados_aluguel_pct"],
        "comparativo_abc": abc_compare,
    }, ensure_ascii=False, indent=2))
    return payload


if __name__ == "__main__":
    p = argparse.ArgumentParser(description="Extrai série histórica oficial FipeZAP para Santo André")
    p.add_argument("--download", action="store_true", help="Força novo download da planilha Fipe")
    args = p.parse_args()
    run(download=args.download)
