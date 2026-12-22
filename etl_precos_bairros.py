#!/usr/bin/env python3
"""Atualiza o preço do metro quadrado dos bairros de Santo André com medianas de anúncios.

Fonte principal: A Corrida dos Bairros, Minuto Jaraguá (https://acorridadosbairros.com.br), CC BY 4.0.
São preços pedidos, não de venda fechada. Ordem de escolha para cada bairro:
  1. mediana de apartamentos no próprio bairro;
  2. mediana de casas, quando não há apartamentos suficientes;
  3. preço do único anúncio do catálogo.
O tipo e a quantidade de anúncios ficam gravados junto do preço e aparecem na tela.

Uso:
  python3 etl_precos_bairros.py            # usa fontes/precos_bairros_santo_andre.csv
  python3 etl_precos_bairros.py --baixar   # baixa a edição mais recente antes
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import math
import re
import statistics
import unicodedata
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional

import base_3d

ROOT = Path(__file__).resolve().parent
CSV_URL = "https://acorridadosbairros.com.br/sp/santo-andre/dados.csv"
CSV_PATH = ROOT / "fontes" / "precos_bairros_santo_andre.csv"
COMPLEMENTO_PATH = ROOT / "fontes" / "precos_bairros_complemento.csv"
FIPEZAP_PATH = ROOT / "dados" / "fipezap_santo_andre.json"
CATALOGO_PATH = ROOT / "catalogo_imobiliario_santo_andre.json"
FONTE = "A Corrida dos Bairros, Minuto Jaraguá"

# Bairros da Ark que aparecem com outro nome na fonte
NOMES = {
    "jardim-santo-andre-cdhu": ["jardim-santo-andre"],
    "jardim-telles-de-menezes": ["jardim-telles-de-menezes", "jardim-teles-de-menezes"],
    "recreio-da-borda-do-campo": ["cidade-recreio-da-borda-do-campo"],
    "miami-riviera": ["parque-miami", "jardim-riviera"],
}


def slug(texto: str) -> str:
    s = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode("ascii").lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def baixar() -> None:
    req = urllib.request.Request(CSV_URL, headers={"User-Agent": "ark-platform-etl"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        texto = resp.read().decode("utf-8-sig")
    linhas = [r for r in csv.DictReader(io.StringIO(texto)) if r.get("tipo") in ("apartamento", "casa")]
    bairros = {r["bairro"] for r in linhas if r["tipo"] == "apartamento" and r["modo"] == "venda"}
    if len(bairros) < 60:
        raise RuntimeError(f"A fonte de preços veio incompleta ({len(bairros)} bairros). O arquivo atual foi mantido.")
    campos = ["cidade", "bairro", "tipo", "modo", "mediana_rs_m2", "p25", "p75", "n_anuncios", "coleta"]
    with CSV_PATH.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, campos, extrasaction="ignore", lineterminator="\n")
        w.writeheader()
        w.writerows(linhas)


def carregar() -> Dict[tuple, Dict[str, Any]]:
    """(bairro, tipo, modo) -> linha. O complemento só entra onde a fonte principal não tem dado."""
    tabela: Dict[tuple, Dict[str, Any]] = {}
    for caminho in (CSV_PATH, COMPLEMENTO_PATH):
        for r in csv.DictReader(caminho.open(encoding="utf-8")):
            tabela.setdefault((slug(r["bairro"]), r["tipo"], r["modo"]), {
                "valor": float(r["mediana_rs_m2"]), "p25": float(r["p25"]), "p75": float(r["p75"]),
                "n": int(r["n_anuncios"]), "coleta": r["coleta"], "fonte": r.get("fonte") or FONTE,
            })
    return tabela


def _linha(tabela: Dict[tuple, Dict[str, Any]], bairro: str, tipo: str, modo: str) -> Optional[Dict[str, Any]]:
    achadas = [tabela[(n, tipo, modo)] for n in NOMES.get(bairro, [bairro]) if (n, tipo, modo) in tabela]
    return max(achadas, key=lambda r: r["n"]) if achadas else None


def atualizar_fipezap(dados: Dict[str, Any]) -> None:
    """Copia a série oficial (etl_fipezap_santo_andre.py). Nunca cria mês que a Fipe não publicou."""
    fz = dados.setdefault("fipezap", {})
    if FIPEZAP_PATH.exists():
        of = json.loads(FIPEZAP_PATH.read_text(encoding="utf-8"))
        fz.update({
            "fonte": of["fonte"], "ultimo_mes": of["ultimo_mes"], "ultimo": of["ultimo"],
            "acum_venda": of["acumulados_venda_pct"], "acum_aluguel": of["acumulados_aluguel_pct"],
            "abc": of["comparativo_abc"],
            "serie": [[m["ym"], m["venda_m2"], m["aluguel_m2"], m["yield_aa_pct"]] for m in of["serie_mensal"]],
        })
    ultimo = fz.get("ultimo") or {}
    if ultimo:
        fz["serie"] = [m for m in fz.get("serie", []) if m[0] <= ultimo["ym"]]
        fz.update({"atualizado_em": ultimo["ym"], "preco_m2_atual": round(ultimo["venda_m2"]), "aluguel_m2_atual": ultimo["aluguel_m2"]})
        dados.setdefault("city", {})["fipezap_mes"] = ultimo["ym"]


def aplicar(dados: Dict[str, Any], tabela: Dict[tuple, Dict[str, Any]], catalogo: List[Dict[str, Any]]) -> Dict[str, int]:
    bairros = dados["bairros"]
    ultimo = (dados.get("fipezap") or {}).get("ultimo") or {}
    rendimento_aa = float(ultimo.get("yield_aa_pct") or 6.0) / 100.0
    contagem = {"apartamento": 0, "casa": 0, "anuncio": 0}
    ref_antiga = {b["slug"]: float(b.get("precoRefM2") or b["precoM2"]) for b in bairros}

    for b in bairros:
        tipo, r = "apartamento", _linha(tabela, b["slug"], "apartamento", "venda")
        if r is None:
            tipo, r = "casa", _linha(tabela, b["slug"], "casa", "venda")
        if r is None:
            precos = [float(e["pm2Med"]) for e in catalogo if e.get("slug") == b["slug"] and e.get("pm2Med")]
            if not precos:
                raise RuntimeError(f"Sem preço para {b['name']}. Inclua uma fonte em {COMPLEMENTO_PATH.name}.")
            tipo = "anuncio"
            r = {"valor": statistics.median(precos), "p25": None, "p75": None, "n": len(precos), "coleta": "", "fonte": "Catálogo Ark"}
        contagem[tipo] += 1
        b["precoM2"] = round(r["valor"])
        b["precoTipo"], b["precoN"], b["precoFonte"], b["precoMes"] = tipo, r["n"], r["fonte"], r["coleta"]
        b["precoP25"] = round(r["p25"]) if r["p25"] else None
        b["precoP75"] = round(r["p75"]) if r["p75"] else None

    # Referência para comparar apartamentos: onde só há preço de casas, usa os 3 bairros mais próximos
    com_apto = [b for b in bairros if b["precoTipo"] == "apartamento"]
    for b in bairros:
        if b["precoTipo"] == "casa":
            perto = sorted(com_apto, key=lambda o: math.hypot(o["cx"] - b["cx"], o["cy"] - b["cy"]))[:3]
            b["precoRefM2"] = round(statistics.mean(o["precoM2"] for o in perto))
        else:
            b["precoRefM2"] = b["precoM2"]
        alug = _linha(tabela, b["slug"], "apartamento", "aluguel")
        b["alugM2"] = round(alug["valor"] if alug else b["precoRefM2"] * rendimento_aa / 12, 1)
        b["alugN"] = alug["n"] if alug else 0

        # O valor estimado de cada prédio do mapa acompanha o preço do bairro
        fator = b["precoRefM2"] / ref_antiga[b["slug"]]
        det = (dados.get("details") or {}).get(b["slug"]) or {}
        chave, ip = ("b", 18) if det.get("hd") else ("bc", 10)
        for linha in det.get(chave) or []:
            linha[ip] = int(round(linha[ip] * fator / 50.0) * 50)
            linha[ip + 1] = round(linha[ip] * b["alugM2"] / b["precoRefM2"], 1)

    if ultimo.get("venda_m2"):
        dados.setdefault("market", {}).update({
            "fonte": f"Índice FipeZAP {ultimo['ym']}",
            "venda_m2_medio_brl": round(ultimo["venda_m2"]),
            "aluguel_m2_medio_brl": ultimo["aluguel_m2"],
            "yield_anual_est_pct": ultimo["yield_aa_pct"],
        })
    return contagem


def main() -> None:
    ap = argparse.ArgumentParser(description="Atualiza o preço do m² dos bairros com medianas de anúncios.")
    ap.add_argument("--baixar", action="store_true", help="Baixa a edição mais recente da fonte")
    args = ap.parse_args()
    if args.baixar:
        baixar()
    dados = base_3d.ler_base()
    if dados is None:
        raise RuntimeError("Base do mapa 3D não encontrada")
    catalogo = json.loads(CATALOGO_PATH.read_text(encoding="utf-8"))["empreendimentos"]
    atualizar_fipezap(dados)
    contagem = aplicar(dados, carregar(), catalogo)
    base_3d.gravar_base(dados)
    print(f"Preço por bairro: {contagem['apartamento']} por apartamentos, {contagem['casa']} por casas, {contagem['anuncio']} por anúncio do catálogo.")


if __name__ == "__main__":
    main()
