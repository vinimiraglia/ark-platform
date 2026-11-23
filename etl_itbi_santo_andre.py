#!/usr/bin/env python3
"""
etl_itbi_santo_andre.py — Importador Oficial de ITBI (Resposta e-SIC Santo André)
=================================================================================
Processa a planilha `.csv` ou `.xlsx` de transações imobiliárias com recolhimento
de ITBI obtida via e-SIC (Lei de Acesso à Informação) da Prefeitura de Santo André,
cruza cada escritura paga com as edificações 3D reais da Vila Assunção
(`edificacoes_3d.geojson`) por logradouro + número e gera:

  - `dados/itbi_vila_assuncao.json`:
      - histórico real de escrituras por edificação (`id_edificacao`)
      - mediana real escriturada (`R$/m²`) por ano e por prédio
      - resumo estatístico do bairro para exibição imediata no mapa 3D

Uso:
  python3 etl_itbi_santo_andre.py --input caminho/itbi_santo_andre.csv
  python3 etl_itbi_santo_andre.py --input caminho/itbi_santo_andre.xlsx --bairro "Vila Assunção"
  python3 etl_itbi_santo_andre.py --self-test
"""

from __future__ import annotations

import argparse
import csv
import datetime
import json
import re
import statistics
import unicodedata
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "dados"
DATA_DIR.mkdir(exist_ok=True)

EDIFICACOES_PATH = BASE_DIR / "edificacoes_3d.geojson"
OUT_ITBI_PATH = DATA_DIR / "itbi_vila_assuncao.json"

NS = {
    "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
}

STREET_PREFIX_RE = re.compile(r"^(r\.?|rua|av\.?|avenida|al\.?|alameda|p[cç]a\.?|praca|trav\.?|travessa|estr\.?|estrada|largo|lg\.?)\s+", re.I)


def norm_str(s: Any) -> str:
    txt = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode("ascii")
    txt = re.sub(r"[^a-z0-9 ]", " ", txt.lower())
    return re.sub(r"\s+", " ", txt).strip()


def norm_street(s: Any) -> str:
    n = norm_str(s)
    n = STREET_PREFIX_RE.sub("", n).strip()
    return n


def parse_street_and_number(addr: str) -> Tuple[str, Optional[int]]:
    raw = str(addr or "").strip()
    m = re.search(r"[,\s]+(\d{1,5})\b", raw)
    num = int(m.group(1)) if m else None
    street = raw[: m.start()] if m else raw
    return norm_street(street), num


def parse_brl_number(val: Any) -> Optional[float]:
    if val is None:
        return None
    s = str(val).strip()
    if not s or s in ("-", ".", "NA", "N/A"):
        return None
    s = re.sub(r"[R$\s]", "", s)
    # Formato brasileiro 1.234.567,89 vs 1234567.89
    if "," in s and "." in s:
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif "," in s:
        s = s.replace(",", ".")
    try:
        v = float(s)
        return v if v > 0 else None
    except Exception:
        return None


def parse_date_iso(val: Any) -> Optional[str]:
    if val is None:
        return None
    s = str(val).strip()
    if not s:
        return None
    # Serial Excel
    if re.fullmatch(r"\d{5}(\.\d+)?", s):
        serial = int(float(s))
        if 35000 <= serial <= 55000:
            dt = datetime.date(1899, 12, 30) + datetime.timedelta(days=serial)
            return dt.isoformat()
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y", "%Y/%m/%d", "%m/%Y", "%Y-%m"):
        try:
            dt = datetime.datetime.strptime(s[:10], fmt)
            return dt.strftime("%Y-%m-%d")
        except Exception:
            pass
    m = re.search(r"(20\d{2})", s)
    return f"{m.group(1)}-01-01" if m else None


def read_tabular_file(path: Path) -> List[Dict[str, Any]]:
    ext = path.suffix.lower()
    if ext == ".csv":
        raw_bytes = path.read_bytes()
        for enc in ("utf-8-sig", "utf-8", "latin-1", "cp1252"):
            try:
                text = raw_bytes.decode(enc)
                break
            except UnicodeDecodeError:
                continue
        else:
            text = raw_bytes.decode("latin-1", errors="ignore")
        delim = ";" if text.splitlines()[0].count(";") >= text.splitlines()[0].count(",") else ","
        return list(csv.DictReader(text.splitlines(), delimiter=delim))

    if ext == ".xlsx":
        with zipfile.ZipFile(path) as z:
            sst: List[str] = []
            if "xl/sharedStrings.xml" in z.namelist():
                sroot = ET.fromstring(z.read("xl/sharedStrings.xml"))
                for si in sroot.findall("m:si", NS):
                    sst.append("".join(t.text or "" for t in si.findall(".//m:t", NS)))
            sheets = sorted(n for n in z.namelist() if re.match(r"xl/worksheets/sheet\d+\.xml$", n))
            rows_out: List[Dict[str, Any]] = []
            for sp in sheets:
                root = ET.fromstring(z.read(sp))
                headers: Dict[str, str] = {}
                for row in root.findall(".//m:sheetData/m:row", NS):
                    cells: Dict[str, str] = {}
                    for c in row.findall("m:c", NS):
                        col = "".join(ch for ch in c.attrib["r"] if ch.isalpha())
                        t = c.attrib.get("t", "")
                        v = c.find("m:v", NS)
                        if v is None or v.text is None:
                            continue
                        cells[col] = sst[int(v.text)] if t == "s" else v.text
                    if not cells:
                        continue
                    if not headers:
                        joined = norm_str(" ".join(cells.values()))
                        if any(k in joined for k in ("logradouro", "endereco", "valor", "itbi", "area")):
                            headers = cells
                        continue
                    rec = {headers[col]: val for col, val in cells.items() if col in headers}
                    if rec:
                        rows_out.append(rec)
            return rows_out

    raise ValueError(f"Formato não suportado: {ext}. Use .csv ou .xlsx")


def pick_col(row_norm: Dict[str, Any], candidates: Tuple[str, ...]) -> Any:
    for c in candidates:
        for k, v in row_norm.items():
            if c in k and str(v or "").strip():
                return v
    return None


def load_building_matcher() -> Dict[str, List[Dict[str, Any]]]:
    fc = json.loads(EDIFICACOES_PATH.read_text(encoding="utf-8"))
    by_street: Dict[str, List[Dict[str, Any]]] = {}
    for f in fc.get("features", []):
        p = f.get("properties") or {}
        st, num = parse_street_and_number(p.get("endereco") or p.get("nome_edificio") or "")
        if not st:
            continue
        by_street.setdefault(st, []).append({
            "id": p.get("id_edificacao", ""),
            "addr": p.get("endereco", ""),
            "num": num,
            "lat": p.get("lat"),
            "lon": p.get("lon"),
        })
    return by_street


def match_building(street: str, num: Optional[int], by_street: Dict[str, List[Dict[str, Any]]]) -> Optional[Dict[str, Any]]:
    if not street:
        return None
    candidates = by_street.get(street)
    if not candidates:
        # Tenta substring quando o logradouro tem título abreviado (ex: "dr erasmo" vs "doutor erasmo")
        st_tokens = [t for t in street.split() if len(t) >= 4]
        if st_tokens:
            for k, lst in by_street.items():
                if all(t in k for t in st_tokens[-2:]):
                    candidates = lst
                    break
    if not candidates:
        return None
    if num is not None:
        numbered = [c for c in candidates if c["num"] is not None]
        if numbered:
            numbered.sort(key=lambda c: abs(c["num"] - num))
            if abs(numbered[0]["num"] - num) <= 60:
                return numbered[0]
    return candidates[0]


def process_itbi_rows(rows: List[Dict[str, Any]], bairro_filter: str = "vila assuncao") -> Dict[str, Any]:
    by_street = load_building_matcher()
    bf = norm_str(bairro_filter)

    by_building: Dict[str, List[Dict[str, Any]]] = {}
    by_year: Dict[str, List[float]] = {}
    matched_count = 0
    total_valid = 0

    for row in rows:
        rn = {norm_str(k): v for k, v in row.items()}
        bairro = norm_str(pick_col(rn, ("bairro", "distrito", "localidade")))
        if bf and bairro and bf not in bairro:
            continue

        valor = parse_brl_number(pick_col(rn, ("valor transacao", "valor de transacao", "valor declarado", "valor venda", "base calculo", "base de calculo", "valor")))
        area = parse_brl_number(pick_col(rn, ("area construida", "area privativa", "area util", "area total", "area terreno", "area")))
        data_iso = parse_date_iso(pick_col(rn, ("data transacao", "data pagamento", "data fato", "data", "mes")))
        if not valor or not area or area < 15 or area > 5000:
            continue
        r_m2 = round(valor / area, 2)
        if r_m2 < 1200 or r_m2 > 40000:
            continue

        total_valid += 1
        year = (data_iso or "2025-01-01")[:4]
        by_year.setdefault(year, []).append(r_m2)

        logr = pick_col(rn, ("logradouro", "endereco", "rua"))
        num_raw = pick_col(rn, ("numero", "num", "nro"))
        if logr and num_raw:
            st, num = norm_street(logr), int(re.sub(r"\D", "", str(num_raw)) or 0) or None
        else:
            st, num = parse_street_and_number(str(logr or ""))

        bld = match_building(st, num, by_street)
        if bld:
            matched_count += 1
            by_building.setdefault(bld["id"], []).append({
                "data": data_iso or "",
                "ano": year,
                "valor_brl": round(valor, 2),
                "area_m2": round(area, 1),
                "preco_m2": r_m2,
                "tipo": str(pick_col(rn, ("tipologia", "uso", "natureza")) or "Compra e Venda")[:40],
                "sql": str(pick_col(rn, ("classificacao fiscal", "sql", "inscricao", "contribuinte")) or "")[:24],
            })

    # Agrega mediana real por ano e por edificação
    serie_anual = []
    for y in sorted(by_year.keys()):
        vals = by_year[y]
        serie_anual.append({
            "ano": y,
            "transacoes": len(vals),
            "mediana_m2": round(statistics.median(vals), 2),
            "media_m2": round(sum(vals) / len(vals), 2),
        })

    buildings_summary: Dict[str, Any] = {}
    for bid, txs in by_building.items():
        txs.sort(key=lambda x: x["data"], reverse=True)
        prices = [t["preco_m2"] for t in txs]
        buildings_summary[bid] = {
            "total_escrituras": len(txs),
            "mediana_m2": round(statistics.median(prices), 2),
            "ultimo_preco_m2": txs[0]["preco_m2"],
            "ultima_data": txs[0]["data"],
            "escrituras": txs[:25],
        }

    return {
        "fonte": "ITBI Oficial — Prefeitura Municipal de Santo André (via e-SIC / LAI)",
        "bairro": bairro_filter,
        "transacoes_validas": total_valid,
        "transacoes_vinculadas_3d": matched_count,
        "edificios_com_itbi": len(buildings_summary),
        "serie_anual": serie_anual,
        "por_edificacao": buildings_summary,
    }


def run_self_test() -> None:
    sample_rows = [
        {"Logradouro": "Rua Santo André", "Numero": "232", "Bairro": "Vila Assunção", "Valor Transacao": "R$ 680.000,00", "Area Construida": "82,5", "Data Pagamento": "15/08/2025", "Natureza": "Compra e Venda"},
        {"Logradouro": "Av. Doutor Erasmo", "Numero": "325", "Bairro": "Vila Assunção", "Valor Transacao": "R$ 520.000,00", "Area Construida": "68,0", "Data Pagamento": "10/03/2024", "Natureza": "Compra e Venda"},
        {"Logradouro": "Rua Venezuela", "Numero": "487", "Bairro": "Vila Assunção", "Valor Transacao": "R$ 910.000,00", "Area Construida": "104,0", "Data Pagamento": "22/09/2026", "Natureza": "Compra e Venda"},
    ]
    res = process_itbi_rows(sample_rows)
    assert res["transacoes_validas"] == 3, f"Expected 3 valid, got {res['transacoes_validas']}"
    assert res["transacoes_vinculadas_3d"] >= 2, f"Expected >=2 matched, got {res['transacoes_vinculadas_3d']}"
    print("SELF-TEST OK:", json.dumps({k: v for k, v in res.items() if k != "por_edificacao"}, ensure_ascii=False, indent=2))


def main() -> None:
    p = argparse.ArgumentParser(description="Importador ITBI oficial de Santo André (CSV/XLSX via e-SIC)")
    p.add_argument("--input", type=str, default="", help="Caminho do arquivo .csv ou .xlsx da Prefeitura")
    p.add_argument("--bairro", type=str, default="Vila Assunção", help="Filtro de bairro (vazio = todos)")
    p.add_argument("--self-test", action="store_true", help="Valida parser e casamento de endereços sem gravar produção")
    args = p.parse_args()

    if args.self_test:
        run_self_test()
        return

    if not args.input:
        raise SystemExit("Informe `--input arquivo.csv` (ou `--self-test` para testar o importador).")

    rows = read_tabular_file(Path(args.input))
    result = process_itbi_rows(rows, bairro_filter=args.bairro)
    OUT_ITBI_PATH.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: v for k, v in result.items() if k != "por_edificacao"}, ensure_ascii=False, indent=2))
    print(f"\nSalvo em {OUT_ITBI_PATH}. Rode `python3 etl_residencial_vila_assuncao.py` para atualizar o mapa 3D!")


if __name__ == "__main__":
    main()
