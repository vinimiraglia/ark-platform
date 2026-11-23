#!/usr/bin/env python3
"""
Módulo de Zoneamento (LUOPS Santo André — Lei 9.924/2016 & PD 10.996/2026),
Viabilidade Imobiliária (CA, TO, VGV, Outorga Onerosa) e Benchmark Multi-Bairro IBGE 2022.
========================================================================================
Enriquece `edificacoes_3d.geojson` com parâmetros construtivos de Santo André e gera
`dados/benchmark_bairros_ibge2022.json` comparando Vila Assunção, Jardim Bela Vista e Bairro Jardim.
"""

from __future__ import annotations

import csv
import io
import json
import math
import unicodedata
import zipfile
from pathlib import Path
from typing import Any, Dict, List

BASE_DIR = Path(__file__).resolve().parent
DADOS_DIR = BASE_DIR / "dados"


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "")
    return "".join(c for c in s if not unicodedata.combining(c)).upper()


ARTERIAL_KEYS = (
    "PEREIRA BARRETO", "JOAO RAMALHO", "PORTUGAL", "CARIJOS",
    "CORONEL ALFREDO FLAQUER", "ALFREDO FLAQUER", "CORONEL FERNANDO PRESTES",
    "FERNANDO PRESTES", "CORONEL ORTIZ", "DOZE DE OUTUBRO",
)
SAUDE_COLETORA_KEYS = (
    "RAMIRO COLLEONI", "VALDEMAR MATTEI", "ANTONIO ALVARO",
    "CAMINHO DO PILAR", "ALBERTO DE BENEDETTI", "RANGEL PESTANA", "PRACA ASSUNCAO",
)


def classify_zoning_santo_andre(props: Dict[str, Any]) -> Dict[str, Any]:
    """Classifica o lote conforme Macrozona Urbana (ZQU) e hierarquia viária de Santo André."""
    addr_norm = _norm((props.get("via_adjacente") or "") + " " + (props.get("endereco") or ""))
    lat = float(props.get("lat") or -23.674)
    lon = float(props.get("lon") or -46.526)

    if any(k in addr_norm for k in ARTERIAL_KEYS):
        zona = "ZQU · Eixo Arterial"
        ca_bas, ca_max, to_max, gab_max, fp = 1.5, 4.0, 0.75, 24, 0.30
    elif any(k in addr_norm for k in SAUDE_COLETORA_KEYS) or (-23.6725 <= lat <= -23.6675 and -46.5305 <= lon <= -46.5255):
        zona = "ZQU · Polo Saúde / Coletora"
        ca_bas, ca_max, to_max, gab_max, fp = 1.5, 3.0, 0.70, 18, 0.28
    elif lon >= -46.5238 and -23.6765 <= lat <= -23.6710:
        zona = "ZQU · Entorno Parque Central"
        ca_bas, ca_max, to_max, gab_max, fp = 1.0, 2.5, 0.65, 15, 0.25
    else:
        zona = "ZQU · Miolo Residencial"
        ca_bas, ca_max, to_max, gab_max, fp = 1.0, 2.0, 0.65, 12, 0.25

    area_proj = max(45.0, float(props.get("area_m2") or 120.0))
    # Estima área do terreno a partir da projeção ocupada (assumindo TO típica de ~55% no tecido existente)
    area_terreno = round(area_proj / 0.55, 1)
    pavs = max(1, int(props.get("pavimentos") or round(float(props.get("altura_m") or 6.4) / 3.2)))
    area_constr_atual = round(area_proj * pavs, 1)
    ca_atual = round(area_constr_atual / max(1.0, area_terreno), 2)

    potencial_total_m2 = round(area_terreno * ca_max, 1)
    potencial_rem_m2 = round(max(0.0, potencial_total_m2 - area_constr_atual), 1)

    # Preço médio de venda estimado (R$/m² privativo) calibrado pela renda oficial V06004 do setor IBGE
    renda = float(props.get("renda_domiciliar_media_brl") or 7960.0)
    renda_norm = min(1.0, max(0.0, (renda - 4600.0) / 10000.0))
    valor_m2_venda = round(7600.0 + renda_norm * 4300.0 + (450.0 if "Eixo" in zona or "Parque" in zona else 0.0), 0)

    # VGV potencial bruto caso o lote seja reincorporado até CA Máximo (eficiência privativa 0.78)
    vgv_potencial = round(potencial_total_m2 * 0.78 * valor_m2_venda, 0)
    # Outorga Onerosa estimada (área acima do CA básico * valor venal terreno ref. R$ 2.400/m² * Fp)
    area_outorga = max(0.0, area_terreno * (ca_max - ca_bas))
    outorga_est = round(area_outorga * 2400.0 * fp, 0)

    ratio_uso = ca_atual / ca_max
    if ratio_uso < 0.35 and area_terreno >= 280:
        status_aprov = "Subutilizado · Alto Potencial"
    elif ratio_uso < 0.65:
        status_aprov = "Aproveitamento Moderado"
    else:
        status_aprov = "Consolidado"

    return {
        "zona_luos": zona,
        "lei_ref": "LUOPS Santo André (Lei 9.924/2016 + PD 10.996/2026)",
        "ca_basico": ca_bas,
        "ca_maximo": ca_max,
        "taxa_ocupacao_max": to_max,
        "gabarito_max_pav": gab_max,
        "area_terreno_est_m2": area_terreno,
        "ca_atual_est": ca_atual,
        "potencial_construtivo_m2": potencial_total_m2,
        "potencial_remanescente_m2": potencial_rem_m2,
        "valor_m2_venda_est_brl": valor_m2_venda,
        "vgv_potencial_brl": vgv_potencial,
        "outorga_onerosa_est_brl": outorga_est,
        "status_aproveitamento": status_aprov,
    }


def build_benchmark_bairros() -> List[Dict[str, Any]]:
    """Extrai benchmark oficial IBGE Censo 2022 para Vila Assunção, Jardim Bela Vista e Bairro Jardim."""
    basico_zip = DADOS_DIR / "Agregados_por_setores_basico_BR_20260520.zip"
    renda_zip = DADOS_DIR / "Agregados_por_setores_renda_responsavel_BR_20260508_csv.zip"
    if not basico_zip.exists() or not renda_zip.exists():
        return []

    renda_map: Dict[str, tuple] = {}
    with zipfile.ZipFile(renda_zip) as z:
        fn = [n for n in z.namelist() if n.endswith(".csv")][0]
        with z.open(fn) as f:
            r = csv.DictReader(io.TextIOWrapper(f, encoding="latin-1"), delimiter=";")
            for row in r:
                cd = row.get("CD_SETOR", "")
                if cd.startswith("3547809"):
                    try:
                        v4 = float((row.get("V06004") or "0").replace(",", "."))
                    except ValueError:
                        v4 = 0.0
                    try:
                        v6 = float((row.get("V06006") or "0").replace(",", "."))
                    except ValueError:
                        v6 = 0.0
                    renda_map[cd] = (v4, v6)

    target_codes = {
        "3547809032": {"nome": "Vila Assunção", "foco_ativo": True, "bbox": [-23.6860, -46.5332, -23.6632, -46.5198]},
        "3547809034": {"nome": "Jardim Bela Vista", "foco_ativo": False, "bbox": [-23.6750, -46.5445, -23.6585, -46.5315]},
        "3547809018": {"nome": "Bairro Jardim", "foco_ativo": False, "bbox": [-23.6590, -46.5470, -23.6420, -46.5290]},
    }
    acc: Dict[str, Dict[str, Any]] = {
        cd: {**meta, "cd_bairro": cd, "setores": 0, "populacao": 0, "domicilios": 0, "vagos": 0, "rendas": [], "medianas": []}
        for cd, meta in target_codes.items()
    }
    with zipfile.ZipFile(basico_zip) as z:
        fn = [n for n in z.namelist() if n.endswith(".csv")][0]
        with z.open(fn) as f:
            r = csv.DictReader(io.TextIOWrapper(f, encoding="latin-1"), delimiter=";")
            for row in r:
                cd_b = row.get("CD_BAIRRO", "")
                if cd_b in acc:
                    d = acc[cd_b]
                    d["setores"] += 1
                    d["populacao"] += int(float((row.get("v0001") or "0").replace(",", ".")))
                    d["domicilios"] += int(float((row.get("v0003") or "0").replace(",", ".")))
                    d["vagos"] += int(float((row.get("v0009") or "0").replace(",", ".")))
                    v4, v6 = renda_map.get(row.get("CD_SETOR", ""), (0.0, 0.0))
                    if v4 > 0:
                        d["rendas"].append(v4)
                    if v6 > 0:
                        d["medianas"].append(v6)

    out = []
    for cd, d in acc.items():
        avg_r = round(sum(d["rendas"]) / len(d["rendas"]), 2) if d["rendas"] else 0.0
        avg_m = round(sum(d["medianas"]) / len(d["medianas"]), 2) if d["medianas"] else 0.0
        vac = round((d["vagos"] / d["domicilios"] * 100.0), 1) if d["domicilios"] else 0.0
        dom_ocup = max(0, d["domicilios"] - d["vagos"])
        consumo_m = round(dom_ocup * avg_r * 0.42, 0)
        out.append({
            "cd_bairro": cd,
            "nome": d["nome"],
            "foco_ativo": d["foco_ativo"],
            "setores_ibge": d["setores"],
            "populacao_ibge": d["populacao"],
            "domicilios_ibge": d["domicilios"],
            "taxa_vacancia_pct": vac,
            "renda_media_v06004_brl": avg_r,
            "renda_mediana_v06006_brl": avg_m,
            "potencial_consumo_mensal_brl": consumo_m,
            "bbox": d["bbox"],
        })
    return out


def main() -> None:
    b_path = BASE_DIR / "edificacoes_3d.geojson"
    gj = json.loads(b_path.read_text(encoding="utf-8"))
    subutil_cnt = 0
    vgv_total = 0.0
    for f in gj.get("features", []):
        z = classify_zoning_santo_andre(f["properties"])
        f["properties"].update(z)
        if "Subutilizado" in z["status_aproveitamento"]:
            subutil_cnt += 1
            vgv_total += z["vgv_potencial_brl"]
    b_path.write_text(json.dumps(gj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    bench = build_benchmark_bairros()
    bench_path = DADOS_DIR / "benchmark_bairros_ibge2022.json"
    bench_path.write_text(json.dumps({"fonte": "IBGE Censo 2022 Oficial", "bairros": bench}, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"Enriquecidas {len(gj['features'])} edificacoes com Zoneamento LUOPS Santo Andre.")
    print(f"Lotes subutilizados de alto potencial na Vila Assuncao: {subutil_cnt} | VGV potencial somado: R$ {vgv_total/1e9:.2f} bi")
    for b in bench:
        print(f"  Benchmark {b['nome']}: {b['setores_ibge']} setores | Pop {b['populacao_ibge']} | Renda R$ {b['renda_media_v06004_brl']:,.0f} | Consumo R$ {b['potencial_consumo_mensal_brl']/1e6:.2f}M/mes")


if __name__ == "__main__":
    main()
