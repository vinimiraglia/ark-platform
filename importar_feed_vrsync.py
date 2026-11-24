#!/usr/bin/env python3
"""
Importador Oficial de Feeds XML CanalPro / VRSync (VivaReal · ZAP · Kenlo · Imoview · Vista)
===========================================================================================
Lê feeds XML padrão VRSync de imobiliárias parceiras de Santo André (Apriori, Elite,
De Paula, Guaíra, Pantera, Nacional, Gold ABC, Proativa, Lopes, etc.), filtra imóveis
de venda em Santo André, normaliza bairros/estágios/preços e gera JSON pronto para
integração no Atlas 3D (`atualizar_base_imobiliaria.py --vrsync-json ...`).

Uso:
  python3 importar_feed_vrsync.py --input exemplo_feed_vrsync_santo_andre.xml
  python3 importar_feed_vrsync.py --url https://imobiliaria.com.br/feed/vrsync.xml --apply
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import unicodedata
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any, Dict, List, Optional

ROOT = Path(__file__).resolve().parent
DEFAULT_OUT = ROOT / "dados" / "vrsync_importados.json"

BAIRRO_ALIASES: Dict[str, str] = {
    "vila assuncao": "vila-assuncao",
    "assuncao": "vila-assuncao",
    "bairro jardim": "jardim",
    "jardim": "jardim",
    "campestre": "campestre",
    "jardim campestre": "campestre",
    "centro": "centro",
    "vila bastos": "vila-bastos",
    "vila alice": "vila-bastos",
    "vila gilda": "vila-gilda",
    "jardim bela vista": "jardim-bela-vista",
    "bela vista": "jardim-bela-vista",
    "paraiso": "paraiso",
    "vila santa teresa": "paraiso",
    "casa branca": "casa-branca",
    "parque das nacoes": "parque-das-nacoes",
    "vila floresta": "vila-floresta",
    "vila curuca": "vila-curuca",
    "parque jacatuba": "parque-jacatuba",
    "santa terezinha": "santa-terezinha",
    "santa teresinha": "santa-terezinha",
    "vila palmares": "vila-palmares",
    "vila valparaiso": "vila-valparaiso",
    "valparaiso": "vila-valparaiso",
    "vila scarpelli": "vila-scarpelli",
    "vila principe de gales": "vila-scarpelli",
    "vila guiomar": "vila-guiomar",
    "vila lea": "vila-guiomar",
    "jardim stella": "jardim-stella",
    "vila eldizia": "jardim-stella",
    "vila humaita": "vila-humaita",
    "vila homero thon": "vila-homero-thon",
    "homero thon": "vila-homero-thon",
    "vila metalurgica": "vila-metalurgica",
    "tamanduatei": "vila-metalurgica",
    "vila camilopolis": "vila-camilopolis",
    "camilopolis": "vila-camilopolis",
    "utinga": "vila-camilopolis",
    "vila pires": "vila-pires",
    "parque joao ramalho": "parque-joao-ramalho",
    "parque oratorio": "parque-oratorio",
    "parque novo oratorio": "parque-novo-oratorio",
    "jardim cristiane": "jardim-cristiane",
    "jardim do estadio": "jardim-do-estadio",
    "vila linda": "vila-linda",
    "jardim vila rica": "vila-linda",
    "vila alzira": "vila-alzira",
    "vila luzita": "jardim-santo-andre",
    "jardim santo andre": "jardim-santo-andre",
    "parque erasmo assuncao": "parque-erasmo-assuncao",
    "cidade sao jorge": "cidade-sao-jorge",
    "jardim alvorada": "jardim-alvorada",
    "vila helena": "vila-helena",
    "parque marajoara": "parque-marajoara",
}


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]+", " ", s.lower())).strip()


def strip_ns(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def find_text(elem: Optional[ET.Element], *names: str) -> str:
    if elem is None:
        return ""
    wanted = {n.lower() for n in names}
    for child in elem.iter():
        if strip_ns(child.tag).lower() in wanted and child.text and child.text.strip():
            return child.text.strip()
    return ""


def parse_number(raw: str) -> float:
    if not raw:
        return 0.0
    cleaned = re.sub(r"[^\d.,-]", "", raw)
    if "," in cleaned and "." in cleaned:
        cleaned = cleaned.replace(".", "").replace(",", ".")
    elif "," in cleaned:
        cleaned = cleaned.replace(",", ".")
    try:
        return float(cleaned)
    except ValueError:
        return 0.0


def map_bairro_slug(neighborhood: str) -> str:
    n = norm(neighborhood)
    if n in BAIRRO_ALIASES:
        return BAIRRO_ALIASES[n]
    for k, slug in BAIRRO_ALIASES.items():
        if k in n or n in k:
            return slug
    return "centro"


def infer_stage(listing: ET.Element, title: str, desc: str) -> str:
    raw = norm(" ".join([
        find_text(listing, "DevelopmentLevel", "ConstructionStatus", "Status", "Stage"),
        title,
        desc[:240],
    ]))
    if any(k in raw for k in ["lancamento", "na planta", "breve lancamento", "off plan", "pre lancamento"]):
        return "lancamento"
    if any(k in raw for k in ["em construcao", "em obras", "under construction", "obras avancadas"]):
        return "em_obras"
    return "pronto"


def parse_vrsync_xml(xml_bytes: bytes, city_filter: str = "santo andre", agency_override: str = "") -> List[Dict[str, Any]]:
    root = ET.fromstring(xml_bytes)
    header_provider = find_text(root, "Provider", "Publisher", "CompanyName")
    city_target = norm(city_filter)

    listings_out: List[Dict[str, Any]] = []
    seen = set()

    for node in root.iter():
        if strip_ns(node.tag).lower() != "listing":
            continue

        tx = norm(find_text(node, "TransactionType"))
        if tx and ("rent" in tx or "alug" in tx) and "sale" not in tx and "vend" not in tx:
            continue

        loc = None
        details = None
        contact = None
        media = None
        for ch in list(node):
            t = strip_ns(ch.tag).lower()
            if t == "location":
                loc = ch
            elif t == "details":
                details = ch
            elif t == "contactinfo":
                contact = ch
            elif t == "media":
                media = ch

        loc_el = loc if loc is not None else node
        det_el = details if details is not None else node

        city = norm(find_text(loc_el, "City"))
        if city_target and city and city_target not in city:
            continue

        preco = int(round(parse_number(find_text(det_el, "ListPrice", "Price"))))
        if preco < 60000:
            continue

        m2 = int(round(parse_number(find_text(det_el, "LivingArea", "UsableArea", "LotArea")) or 65))
        dorms = max(1, int(round(parse_number(find_text(det_el, "Bedrooms")) or 2)))
        suites = max(0, int(round(parse_number(find_text(det_el, "Suites")) or 0)))
        vagas = max(0, int(round(parse_number(find_text(det_el, "Garage", "ParkingSpaces")) or 1)))
        cond = int(round(parse_number(find_text(det_el, "PropertyAdministrationFee", "CondoFee")) or round(m2 * 10.2)))
        iptu_ano = int(round(parse_number(find_text(det_el, "YearlyTax", "IPTU")) or round(m2 * 28)))

        neighborhood = find_text(loc_el, "Neighborhood", "Zone")
        slug = map_bairro_slug(neighborhood)
        street = find_text(loc_el, "Address", "Street")
        num = find_text(loc_el, "StreetNumber", "Number")
        endereco = f"{street}, {num}".strip(", ").upper() if street else f"{neighborhood.upper()}, SANTO ANDRE"

        lat = parse_number(find_text(loc_el, "Latitude"))
        lon = parse_number(find_text(loc_el, "Longitude"))
        if not (-23.80 <= lat <= -23.55 and -46.62 <= lon <= -46.40):
            lat, lon = 0.0, 0.0

        title = find_text(node, "Title")
        desc = find_text(det_el, "Description")
        condo_name = find_text(det_el, "BuildingName", "CondominiumName") or title or endereco
        condo_name = re.sub(r"\s+", " ", condo_name).strip()[:64]
        agency = agency_override or find_text(contact, "Name") or header_provider or "Imobiliária Parceira VRSync"
        url = find_text(node, "DetailViewUrl", "Url")
        listing_id = find_text(node, "ListingID", "Code")
        estagio = infer_stage(node, title, desc)

        fotos: List[str] = []
        if media is not None:
            for item in media.iter():
                if strip_ns(item.tag).lower() == "item" and item.text and item.text.strip().startswith("http"):
                    fotos.append(item.text.strip())
                    if len(fotos) >= 3:
                        break

        dedup_key = (slug, norm(condo_name), m2, preco)
        if dedup_key in seen:
            continue
        seen.add(dedup_key)

        listings_out.append({
            "id": listing_id or f"vrsync-{len(listings_out)+1}",
            "slug": slug,
            "bairro": neighborhood or slug,
            "nome": condo_name,
            "construtora": agency,
            "endereco": endereco,
            "estagio": estagio,
            "lat": lat or None,
            "lon": lon or None,
            "m2": max(18, m2),
            "dorms": dorms,
            "suites": suites,
            "vagas": vagas,
            "preco": preco,
            "cond": cond,
            "iptu_m2": max(15, round(iptu_ano / max(1, m2))),
            "fonte": f"VRSync · {agency[:24]}",
            "destaque": (title[:58] if title and title != condo_name else f"{m2} m² · {dorms} dorms · Feed XML"),
            "url": url,
            "foto": fotos[0] if fotos else "",
        })

    return listings_out


def load_xml_source(path_or_url: str) -> bytes:
    if path_or_url.startswith(("http://", "https://")):
        req = urllib.request.Request(path_or_url, headers={"User-Agent": "SantoAndre3DGIS-VRSync/1.0"})
        with urllib.request.urlopen(req, timeout=25) as resp:
            return resp.read()
    return Path(path_or_url).read_bytes()


def main() -> None:
    ap = argparse.ArgumentParser(description="Importador de feeds XML CanalPro/VRSync para o Atlas 3D Santo André")
    ap.add_argument("--input", "-i", nargs="*", default=[], help="Arquivo(s) ou pasta(s) contendo XMLs VRSync")
    ap.add_argument("--url", "-u", nargs="*", default=[], help="URL(s) de feeds XML VRSync/CanalPro")
    ap.add_argument("--agency", default="", help="Sobrescrever nome da imobiliária de origem")
    ap.add_argument("--cidade", default="Santo André", help="Filtro de cidade (padrão: Santo André)")
    ap.add_argument("--output", "-o", default=str(DEFAULT_OUT), help="JSON de saída normalizado")
    ap.add_argument("--apply", action="store_true", help="Aplicar imediatamente na base 3D (index.html + vila_assuncao_3d.html)")
    args = ap.parse_args()

    sources: List[str] = []
    for p_str in args.input:
        p = Path(p_str)
        if p.is_dir():
            sources.extend(str(f) for f in sorted(p.glob("*.xml")))
        elif p.exists():
            sources.append(str(p))
    sources.extend(args.url)

    if not sources:
        print("Nenhuma fonte XML informada (use --input arquivo.xml ou --url https://...).", file=sys.stderr)
        sys.exit(1)

    all_items: List[Dict[str, Any]] = []
    for src in sources:
        try:
            xml_bytes = load_xml_source(src)
            parsed = parse_vrsync_xml(xml_bytes, city_filter=args.cidade, agency_override=args.agency)
            print(f"[VRSync] {src}: {len(parsed)} imóvel(is) de venda em {args.cidade}")
            all_items.extend(parsed)
        except Exception as exc:
            print(f"[VRSync] Erro ao processar {src}: {exc}", file=sys.stderr)

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps({"fonte": "CanalPro/VRSync", "total": len(all_items), "imoveis": all_items}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[VRSync] Salvo em {out_path} ({len(all_items)} registros)")

    if args.apply and all_items:
        cmd = [sys.executable, str(ROOT / "atualizar_base_imobiliaria.py"), "--vrsync-json", str(out_path), "--sync-mirror"]
        subprocess.run(cmd, check=True)


if __name__ == "__main__":
    main()
