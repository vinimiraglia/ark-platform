#!/usr/bin/env python3
"""
Motor OCR & Auditoria de Campo (Tesseract 5 LSTM — Português)
=============================================================
Integra o motor open-source `tesseract-ocr/tesseract` (Apache-2.0) ao pipeline
geoespacial da Vila Assunção (Santo André - SP), sem dependências externas pagas.

Recursos:
  1. OCR de Documentos Escaneados da Prefeitura / Imobiliárias (PDF ou Imagem):
     - Planta Genérica de Valores (PGV — R$/m²), Zoneamento (ZCOR/ZM/ZR/CA/TO),
       Diário Oficial (alvarás, habite-se, obras) e tabelas/prints de aluguel.
     - Geocodifica automaticamente contra o índice real de logradouros e
       edificações da Vila Assunção (`edificacoes_3d.geojson`).
  2. Auditoria de Campo ("Vistoria de Fachada" & Placas "Aluga-se / Vende-se"):
     - Extrator puro Python de GPS EXIF em fotos JPEG de celular.
     - Identifica status da placa (`ALUGA-SE`, `VENDE-SE`, `EM OBRAS`, `FACHADA`),
       telefones, metragem (m²), valor mensal (R$), R$/m² e CNPJ.
     - Cruza com os 1.200 estabelecimentos de `comercios_ativos.geojson` para
       sinalizar ponto vago disponível, fachada confirmada ou comércio novo.

Uso CLI:
  python3 etl_ocr_prefeitura.py --entrada foto.jpg --modo fachada
  python3 etl_ocr_prefeitura.py --entrada pgv_santo_andre.pdf --modo documento
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import math
import os
import re
import shutil
import struct
import subprocess
import tempfile
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent
VILA_ASSUNCAO_CENTER = (-23.6738, -46.5266)  # (lat, lon)


def _norm(txt: str) -> str:
    txt = unicodedata.normalize("NFKD", txt or "")
    txt = "".join(ch for ch in txt if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", txt).strip().upper()


def tesseract_info() -> Dict[str, Any]:
    """Retorna disponibilidade e versão instalada do Tesseract OCR + idioma `por`."""
    bin_path = shutil.which("tesseract")
    if not bin_path:
        return {"installed": False, "version": None, "has_por": False, "has_pdftoppm": bool(shutil.which("pdftoppm"))}
    try:
        v_out = subprocess.check_output([bin_path, "--version"], text=True, stderr=subprocess.STDOUT)
        ver_line = v_out.splitlines()[0].strip() if v_out else "tesseract"
        langs_out = subprocess.check_output([bin_path, "--list-langs"], text=True, stderr=subprocess.STDOUT)
        langs = {ln.strip() for ln in langs_out.splitlines() if ln.strip() and not ln.startswith("List of")}
        return {
            "installed": True,
            "version": ver_line,
            "has_por": "por" in langs,
            "langs": sorted(langs),
            "has_pdftoppm": bool(shutil.which("pdftoppm")),
        }
    except Exception as exc:
        return {"installed": False, "error": str(exc), "has_por": False, "has_pdftoppm": bool(shutil.which("pdftoppm"))}


# ---------------------------------------------------------------------------
# EXTRATOR PURO PYTHON DE GPS EXIF EM IMAGENS JPEG (ZERO PIP DEPS)
# ---------------------------------------------------------------------------

def extract_jpeg_gps(data: bytes) -> Optional[Tuple[float, float]]:
    """
    Lê coordenadas GPS (lat, lon) diretamente do segmento APP1 EXIF de um JPEG.
    Retorna `(lat, lon)` em graus decimais ou `None` se não houver geotag.
    """
    if len(data) < 12 or data[0:2] != b"\xff\xd8":
        return None
    pos = 2
    exif_bytes = None
    while pos + 4 <= len(data):
        if data[pos] != 0xFF:
            break
        marker = data[pos + 1]
        if marker in (0xDA, 0xD9):  # SOS / EOI
            break
        seg_len = struct.unpack(">H", data[pos + 2 : pos + 4])[0]
        seg_start = pos + 4
        seg_end = pos + 2 + seg_len
        if marker == 0xE1 and data[seg_start : seg_start + 6] == b"Exif\x00\x00":
            exif_bytes = data[seg_start + 6 : seg_end]
            break
        pos = seg_end

    if not exif_bytes or len(exif_bytes) < 8:
        return None

    endian = "<" if exif_bytes[0:2] == b"II" else ">" if exif_bytes[0:2] == b"MM" else None
    if not endian:
        return None

    def u16(off: int) -> int:
        return struct.unpack(endian + "H", exif_bytes[off : off + 2])[0]

    def u32(off: int) -> int:
        return struct.unpack(endian + "I", exif_bytes[off : off + 4])[0]

    def read_ifd(ifd_off: int) -> Dict[int, Tuple[int, int, int]]:
        tags: Dict[int, Tuple[int, int, int]] = {}
        if ifd_off + 2 > len(exif_bytes):
            return tags
        count = u16(ifd_off)
        for i in range(count):
            entry = ifd_off + 2 + i * 12
            if entry + 12 > len(exif_bytes):
                break
            tag_id = u16(entry)
            typ = u16(entry + 2)
            cnt = u32(entry + 4)
            val_off = entry + 8
            tags[tag_id] = (typ, cnt, val_off)
        return tags

    ifd0_off = u32(4)
    ifd0 = read_ifd(ifd0_off)
    if 0x8825 not in ifd0:  # GPSInfoIFDPointer
        return None
    gps_ifd_off = u32(ifd0[0x8825][2])
    gps = read_ifd(gps_ifd_off)

    def read_ascii(tag_id: int) -> str:
        if tag_id not in gps:
            return ""
        _, cnt, val_off = gps[tag_id]
        raw = exif_bytes[val_off : val_off + cnt] if cnt <= 4 else exif_bytes[u32(val_off) : u32(val_off) + cnt]
        return raw.split(b"\x00")[0].decode("ascii", errors="ignore").strip().upper()

    def read_dms(tag_id: int) -> Optional[float]:
        if tag_id not in gps:
            return None
        _, cnt, val_off = gps[tag_id]
        if cnt < 3:
            return None
        off = u32(val_off)
        vals = []
        for k in range(3):
            num = u32(off + k * 8)
            den = u32(off + k * 8 + 4) or 1
            vals.append(num / den)
        return vals[0] + vals[1] / 60.0 + vals[2] / 3600.0

    lat = read_dms(2)
    lon = read_dms(4)
    if lat is None or lon is None:
        return None
    if read_ascii(1) == "S":
        lat = -lat
    if read_ascii(3) == "W":
        lon = -lon
    if -90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0:
        return (round(lat, 6), round(lon, 6))
    return None


# ---------------------------------------------------------------------------
# EXECUÇÃO REAL DO TESSERACT 5 (CLI) + SUPORTE A PDF ESCANEADO
# ---------------------------------------------------------------------------

def run_tesseract_image(image_path: Path, psm: int = 6, lang: str = "por") -> Dict[str, Any]:
    """Executa `tesseract` com saída TSV para obter texto limpo + confiança média por palavra."""
    info = tesseract_info()
    if not info.get("installed"):
        raise RuntimeError("Tesseract OCR não instalado no sistema. Instale com `apt-get install tesseract-ocr tesseract-ocr-por`.")
    eff_lang = lang if (lang != "por" or info.get("has_por")) else "eng"
    cmd = ["tesseract", str(image_path), "stdout", "-l", eff_lang, "--oem", "1", "--psm", str(psm), "tsv"]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
    if res.returncode != 0:
        raise RuntimeError(f"Erro Tesseract ({res.returncode}): {res.stderr.strip()}")

    words: List[Dict[str, Any]] = []
    lines_map: Dict[Tuple[str, str, str], List[str]] = {}
    reader = csv.DictReader(io.StringIO(res.stdout), delimiter="\t")
    for row in reader:
        txt = (row.get("text") or "").strip()
        if not txt:
            continue
        try:
            conf = float(row.get("conf", -1))
        except ValueError:
            conf = -1.0
        if conf < 0:
            continue
        words.append({
            "text": txt,
            "conf": round(conf, 1),
            "left": int(row.get("left", 0) or 0),
            "top": int(row.get("top", 0) or 0),
        })
        key = (row.get("block_num", "0"), row.get("par_num", "0"), row.get("line_num", "0"))
        lines_map.setdefault(key, []).append(txt)

    lines = [" ".join(toks) for toks in lines_map.values()]
    full_text = "\n".join(lines).strip()
    mean_conf = round(sum(w["conf"] for w in words) / len(words), 1) if words else 0.0
    return {
        "text": full_text,
        "lines": lines,
        "word_count": len(words),
        "mean_confidence": mean_conf,
        "lang_used": eff_lang,
        "engine": info.get("version", "tesseract"),
    }


def run_ocr_bytes(file_bytes: bytes, filename: str, psm: int = 6) -> Dict[str, Any]:
    """Aceita imagem (PNG/JPG/TIFF/WEBP) ou PDF escaneado e retorna texto OCR + confiança."""
    ext = Path(filename or "upload.png").suffix.lower() or ".png"
    with tempfile.TemporaryDirectory(prefix="va_ocr_") as tmp:
        tmp_dir = Path(tmp)
        in_path = tmp_dir / f"input{ext}"
        in_path.write_bytes(file_bytes)

        if ext == ".pdf":
            pdftoppm = shutil.which("pdftoppm")
            if not pdftoppm:
                raise RuntimeError("`poppler-utils` (pdftoppm) não encontrado para rasterizar PDF escaneado.")
            out_prefix = tmp_dir / "page"
            subprocess.run([pdftoppm, "-png", "-r", "220", "-f", "1", "-l", "5", str(in_path), str(out_prefix)], check=True, capture_output=True, timeout=45)
            pages = sorted(tmp_dir.glob("page-*.png"))
            if not pages:
                raise RuntimeError("PDF não produziu páginas rasterizadas.")
            all_lines: List[str] = []
            confs: List[float] = []
            w_total = 0
            meta_eng = ""
            for p_img in pages:
                r = run_tesseract_image(p_img, psm=psm)
                all_lines.extend(r["lines"])
                if r["word_count"]:
                    confs.append(r["mean_confidence"])
                    w_total += r["word_count"]
                meta_eng = r["engine"]
            return {
                "text": "\n".join(all_lines).strip(),
                "lines": all_lines,
                "pages_processed": len(pages),
                "word_count": w_total,
                "mean_confidence": round(sum(confs) / len(confs), 1) if confs else 0.0,
                "engine": meta_eng,
            }

        res = run_tesseract_image(in_path, psm=psm)
        res["pages_processed"] = 1
        return res


# ---------------------------------------------------------------------------
# ÍNDICE GEOESPACIAL DA VILA ASSUNÇÃO (RUAS, PRÉDIOS E COMÉRCIOS REAIS)
# ---------------------------------------------------------------------------

class VilaAssuncaoGeoIndex:
    """Índice em memória carregado dos GeoJSONs reais da Vila Assunção para geocodificação OCR."""

    def __init__(self, base_dir: Path = BASE_DIR) -> None:
        self.base_dir = base_dir
        self.streets: Dict[str, Tuple[float, float, str]] = {}
        self.buildings: List[Dict[str, Any]] = []
        self.commerces: List[Dict[str, Any]] = []
        self._load()

    def _load(self) -> None:
        b_path = self.base_dir / "edificacoes_3d.geojson"
        if b_path.exists():
            data = json.loads(b_path.read_text(encoding="utf-8"))
            street_acc: Dict[str, List[Tuple[float, float, str]]] = {}
            for f in data.get("features", []):
                p = f.get("properties", {})
                lat, lon = p.get("lat"), p.get("lon")
                if lat is None or lon is None:
                    continue
                self.buildings.append(p)
                addr = p.get("via_adjacente") or p.get("endereco") or ""
                # Limpa número e parênteses para indexar nome do logradouro
                clean = re.sub(r",.*$", "", addr)
                clean = re.sub(r"\(.*?\)", "", clean).strip()
                clean = re.sub(r"\s+\d+[A-Za-z]?$", "", clean).strip()
                key = _norm(clean)
                if len(key) >= 6 and key not in ("VILA ASSUNCAO", "SANTO ANDRE"):
                    street_acc.setdefault(key, []).append((lat, lon, clean))
            for key, pts in street_acc.items():
                avg_lat = sum(x[0] for x in pts) / len(pts)
                avg_lon = sum(x[1] for x in pts) / len(pts)
                self.streets[key] = (round(avg_lat, 6), round(avg_lon, 6), pts[0][2])

        osm_path = self.base_dir / "dados" / "cache_osm_vila_assuncao.json"
        if osm_path.exists():
            try:
                osm = json.loads(osm_path.read_text(encoding="utf-8"))
                nodes = {e["id"]: (e["lat"], e["lon"]) for e in osm.get("elements", []) if e.get("type") == "node"}
                road_acc: Dict[str, List[Tuple[float, float, str]]] = {}
                for e in osm.get("elements", []):
                    if e.get("type") == "way":
                        name = (e.get("tags") or {}).get("name", "").strip()
                        if name and (e.get("tags") or {}).get("highway"):
                            pts = [nodes[n] for n in e.get("nodes", []) if n in nodes]
                            if pts:
                                mid = pts[len(pts) // 2]
                                road_acc.setdefault(_norm(name), []).append((mid[0], mid[1], name))
                for key, pts in road_acc.items():
                    if len(key) >= 6 and key not in self.streets:
                        self.streets[key] = (
                            round(sum(x[0] for x in pts) / len(pts), 6),
                            round(sum(x[1] for x in pts) / len(pts), 6),
                            pts[0][2],
                        )
            except Exception:
                pass

        c_path = self.base_dir / "comercios_ativos.geojson"
        if c_path.exists():
            data = json.loads(c_path.read_text(encoding="utf-8"))
            for f in data.get("features", []):
                p = f.get("properties", {})
                if p.get("lat") is not None and p.get("lon") is not None:
                    self.commerces.append(p)

    def match_street(self, text: str) -> Optional[Dict[str, Any]]:
        norm_txt = _norm(text)
        # Normaliza abreviações comuns em placas (AV. -> AVENIDA, R. -> RUA, CEL. -> CORONEL, DR. -> DOUTOR)
        expanded = re.sub(r"\bAV\.?\s+", "AVENIDA ", norm_txt)
        expanded = re.sub(r"\bR\.?\s+", "RUA ", expanded)
        expanded = re.sub(r"\bCEL\.?\s+", "CORONEL ", expanded)
        expanded = re.sub(r"\bDR\.?\s+", "DOUTOR ", expanded)
        keys_by_len = sorted(self.streets.keys(), key=len, reverse=True)
        # Passo 1: Match exato pelo nome completo do logradouro (prioritário)
        for key in keys_by_len:
            if key in norm_txt or key in expanded:
                lat, lon, label = self.streets[key]
                return {"logradouro": label, "lat": lat, "lon": lon}
        # Passo 2: Match sem prefixo (evitando nomes genéricos do próprio bairro)
        blocked_short = {"ASSUNCAO", "VILA ASSUNCAO", "SANTO ANDRE", "CENTRO", "PARQUE CENTRAL"}
        for key in keys_by_len:
            short_key = re.sub(r"^(AVENIDA|AV\.?|RUA|R\.?|PRACA|ALAMEDA|TRAVESSA|ESTRADA)\s+", "", key).strip()
            if len(short_key) >= 8 and short_key not in blocked_short:
                if short_key in norm_txt or short_key in expanded:
                    lat, lon, label = self.streets[key]
                    return {"logradouro": label, "lat": lat, "lon": lon}
        return None

    def nearest_context(self, lat: float, lon: float, radius_m: float = 75.0) -> Dict[str, Any]:
        cos_lat = math.cos(math.radians(lat))
        best_b = None
        best_bd = 1e9
        nearby_coms = []
        for b in self.buildings:
            d = math.hypot((b["lon"] - lon) * 111320 * cos_lat, (b["lat"] - lat) * 110540)
            if d < best_bd:
                best_bd = d
                best_b = b
        for c in self.commerces:
            d = math.hypot((c["lon"] - lon) * 111320 * cos_lat, (c["lat"] - lat) * 110540)
            if d <= radius_m:
                nearby_coms.append({"nome": c.get("nome_fantasia"), "macro_setor": c.get("macro_setor"), "dist_m": round(d, 1)})
        nearby_coms.sort(key=lambda x: x["dist_m"])
        return {
            "edificacao_proxima": {
                "id": best_b.get("id_edificacao"),
                "endereco": best_b.get("endereco"),
                "setor_ibge": best_b.get("cd_setor_ibge"),
                "renda_media_brl": best_b.get("renda_domiciliar_media_brl"),
                "dist_m": round(best_bd, 1),
            } if best_b and best_bd <= 120 else None,
            "comercios_proximos": nearby_coms[:5],
        }


_GEO_INDEX: Optional[VilaAssuncaoGeoIndex] = None


def get_geo_index() -> VilaAssuncaoGeoIndex:
    global _GEO_INDEX
    if _GEO_INDEX is None:
        _GEO_INDEX = VilaAssuncaoGeoIndex()
    return _GEO_INDEX


# ---------------------------------------------------------------------------
# PARSERS SEMÂNTICOS (FACHADA / ALUGA-SE / DOCUMENTOS PREFEITURA & IMÓVEIS)
# ---------------------------------------------------------------------------

RE_PHONE = re.compile(r"(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)?(?:9\d{4}|\d{4})[-\s.]?\d{4}")
RE_AREA = re.compile(r"(\d{2,5}(?:[.,]\d{1,2})?)\s*(?:m2|m²|metros?\s*quadrados?)", re.IGNORECASE)
RE_RENT_M2 = re.compile(r"R\$\s*(\d{2,4}(?:[.,]\d{1,2})?)\s*/\s*(?:m2|m²)", re.IGNORECASE)
RE_MONEY = re.compile(r"R\$\s*(\d{1,3}(?:\.\d{3})*(?:,\d{2})?|\d{3,6}(?:[.,]\d{2})?)", re.IGNORECASE)
RE_CEP = re.compile(r"\b(090[34]\d)[-\s]?(\d{3})\b")
RE_CNPJ = re.compile(r"\b\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2}\b")
RE_ZONING = re.compile(r"\b(ZCOR|ZM|ZR|ZEP|ZDE|ZEU|CA\s*[\d.,]+|TO\s*[\d.,]+%?)\b", re.IGNORECASE)


def _parse_br_float(raw: str) -> Optional[float]:
    s = raw.strip()
    if "," in s and "." in s:
        s = s.replace(".", "").replace(",", ".")
    elif "," in s:
        s = s.replace(",", ".")
    elif s.count(".") == 1 and len(s.split(".")[1]) == 3:
        s = s.replace(".", "")
    try:
        return float(s)
    except ValueError:
        return None


def parse_structured_fields(text: str) -> Dict[str, Any]:
    norm_txt = _norm(text)

    # Classificação de placa / status
    if any(k in norm_txt for k in ("ALUGA-SE", "ALUGA SE", "LOCACAO", "ALUGUEL", "DISPONIVEL PARA LOCACAO")):
        tipo_registro = "PONTO_VAGO_ALUGUEL"
        label_status = "Aluga-se (Ponto Disponível)"
    elif any(k in norm_txt for k in ("VENDE-SE", "VENDE SE", "A VENDA", "VENDA")):
        tipo_registro = "IMOVEL_VENDA"
        label_status = "Vende-se"
    elif any(k in norm_txt for k in ("BREVE LANCAMENTO", "EM OBRAS", "ALVARA", "HABITE-SE", "CONSTRUCAO")):
        tipo_registro = "OBRA_LANCAMENTO"
        label_status = "Obra / Alvará / Lançamento"
    else:
        tipo_registro = "FACHADA_COMERCIAL"
        label_status = "Fachada / Documento Comercial"

    phones = sorted(set(m.group(0).strip() for m in RE_PHONE.finditer(text)))[:4]
    ceps = sorted(set(f"{m.group(1)}-{m.group(2)}" for m in RE_CEP.finditer(text)))[:4]
    cnpjs = sorted(set(m.group(0) for m in RE_CNPJ.finditer(text)))[:4]
    zoning = sorted(set(m.group(1).upper() for m in RE_ZONING.finditer(norm_txt)))[:6]

    areas = [_parse_br_float(m.group(1)) for m in RE_AREA.finditer(text)]
    area_m2 = next((a for a in areas if a and 12 <= a <= 25000), None)

    rent_m2_direct = [_parse_br_float(m.group(1)) for m in RE_RENT_M2.finditer(text)]
    valor_m2 = next((v for v in rent_m2_direct if v and 15 <= v <= 1500), None)

    moneys = [_parse_br_float(m.group(1)) for m in RE_MONEY.finditer(text)]
    valor_total = next((v for v in moneys if v and v >= 800), None)

    if valor_m2 is None and valor_total and area_m2 and area_m2 > 0:
        cand = valor_total / area_m2
        if 15 <= cand <= 600:
            valor_m2 = round(cand, 2)

    return {
        "tipo_registro": tipo_registro,
        "status_label": label_status,
        "telefones": phones,
        "area_m2": round(area_m2, 1) if area_m2 else None,
        "valor_brl": round(valor_total, 2) if valor_total else None,
        "valor_m2_brl": round(valor_m2, 2) if valor_m2 else None,
        "ceps": ceps,
        "cnpjs": cnpjs,
        "zoneamento_tags": zoning,
    }


def analyze_fachada_bytes(
    file_bytes: bytes,
    filename: str = "fachada.jpg",
    lat: Optional[float] = None,
    lon: Optional[float] = None,
) -> Dict[str, Any]:
    """Pipeline completo de Vistoria de Campo: EXIF GPS + Tesseract OCR + Match Vila Assunção."""
    exif_gps = extract_jpeg_gps(file_bytes)
    ocr = run_ocr_bytes(file_bytes, filename, psm=6)
    fields = parse_structured_fields(ocr["text"])
    idx = get_geo_index()
    street_match = idx.match_street(ocr["text"])

    geo_source = "manual"
    final_lat, final_lon = lat, lon
    if final_lat is None or final_lon is None:
        if exif_gps:
            final_lat, final_lon = exif_gps
            geo_source = "exif_gps"
        elif street_match:
            final_lat, final_lon = street_match["lat"], street_match["lon"]
            geo_source = "logradouro_ocr"
        else:
            final_lat, final_lon = VILA_ASSUNCAO_CENTER
            geo_source = "centroide_vila_assuncao"

    context = idx.nearest_context(final_lat, final_lon)
    first_line = next((ln for ln in ocr["lines"] if len(ln.strip()) >= 4), fields["status_label"])

    feature = {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [round(final_lon, 6), round(final_lat, 6)]},
        "properties": {
            "id_vistoria": f"VIS-{int(datetime.now(timezone.utc).timestamp() * 1000) % 10_000_000}",
            "titulo": first_line[:80],
            "arquivo": Path(filename).name,
            "capturado_em": datetime.now(timezone.utc).isoformat(),
            "geo_fonte": geo_source,
            "logradouro_detectado": street_match["logradouro"] if street_match else "",
            "lat": round(final_lat, 6),
            "lon": round(final_lon, 6),
            "ocr_confianca_pct": ocr["mean_confidence"],
            "ocr_palavras": ocr["word_count"],
            "ocr_texto": ocr["text"],
            **fields,
            "edificacao_proxima": context["edificacao_proxima"],
            "comercios_proximos": context["comercios_proximos"],
        },
    }
    return {"ok": True, "ocr": ocr, "exif_gps": exif_gps, "feature": feature}


def analyze_documento_bytes(file_bytes: bytes, filename: str = "documento.pdf") -> Dict[str, Any]:
    """Pipeline OCR para documentos escaneados da Prefeitura / PGV / Zoneamento / Anúncios."""
    ocr = run_ocr_bytes(file_bytes, filename, psm=6)
    idx = get_geo_index()
    global_fields = parse_structured_fields(ocr["text"])

    # Extrai registros por linha ou bloco que contenham logradouro da Vila Assunção, CEP ou valor R$
    records: List[Dict[str, Any]] = []
    for line_no, line in enumerate(ocr["lines"], start=1):
        st = idx.match_street(line)
        lf = parse_structured_fields(line)
        if st or lf["ceps"] or lf["cnpjs"] or lf["valor_m2_brl"] or lf["zoneamento_tags"]:
            lat = st["lat"] if st else VILA_ASSUNCAO_CENTER[0]
            lon = st["lon"] if st else VILA_ASSUNCAO_CENTER[1]
            records.append({
                "linha": line_no,
                "texto": line,
                "logradouro": st["logradouro"] if st else "",
                "lat": lat,
                "lon": lon,
                **lf,
            })

    return {
        "ok": True,
        "arquivo": Path(filename).name,
        "ocr": ocr,
        "resumo": global_fields,
        "registros_vila_assuncao": records,
        "total_registros": len(records),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="ETL OCR (Tesseract 5) — Vila Assunção, Santo André")
    parser.add_argument("--entrada", required=True, help="Arquivo de imagem/PDF ou diretório de entrada")
    parser.add_argument("--modo", choices=["fachada", "documento"], default="fachada")
    parser.add_argument("--saida", default="", help="Arquivo GeoJSON/JSON de saída opcional")
    args = parser.parse_args()

    in_path = Path(args.entrada)
    targets = [in_path] if in_path.is_file() else sorted(
        p for p in in_path.rglob("*") if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp", ".pdf"}
    )
    if not targets:
        raise SystemExit(f"Nenhum arquivo suportado encontrado em {in_path}")

    if args.modo == "fachada":
        features = []
        for t in targets:
            res = analyze_fachada_bytes(t.read_bytes(), t.name)
            features.append(res["feature"])
            p = res["feature"]["properties"]
            print(f"[OCR Fachada] {t.name} -> {p['status_label']} | Conf: {p['ocr_confianca_pct']}% | R$/m²: {p['valor_m2_brl']} | Geo: {p['geo_fonte']}")
        out_obj = {"type": "FeatureCollection", "features": features}
    else:
        docs = []
        for t in targets:
            res = analyze_documento_bytes(t.read_bytes(), t.name)
            docs.append(res)
            print(f"[OCR Doc] {t.name} -> {res['total_registros']} registros Vila Assunção | Conf: {res['ocr']['mean_confidence']}%")
        out_obj = {"documentos": docs}

    if args.saida:
        Path(args.saida).write_text(json.dumps(out_obj, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Salvo em {args.saida}")


if __name__ == "__main__":
    main()
