"""Segurança por bairro com ocorrências registradas na SSP-SP.

As contagens por bairro ficam em fontes/seguranca_bairros_santo_andre.csv e os totais da cidade em
fontes/seguranca_cidade_santo_andre.json, sempre com período e fonte. Para atualizar, troque os dois
arquivos e rode este script.

Grava em cada bairro:
  regN      ocorrências registradas no período
  regMil    ocorrências por mil moradores (Censo 2022)
  regPos    posição na cidade (1 = menos ocorrências por morador)
  seg       60 a 90 conforme a posição; só entra na conta da nota do entorno, não é exibido

Bairros com muito comércio, como o Centro, têm mais registros de quem não mora ali.
"""

from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any, Dict

import base_3d

ROOT = Path(__file__).resolve().parent
BAIRROS_PATH = ROOT / "fontes" / "seguranca_bairros_santo_andre.csv"
CIDADE_PATH = ROOT / "fontes" / "seguranca_cidade_santo_andre.json"


def aplicar(dados: Dict[str, Any]) -> None:
    linhas = {r["bairro_base"]: r for r in csv.DictReader(BAIRROS_PATH.open(encoding="utf-8"))}
    bairros = dados["bairros"]
    faltam = [b["name"] for b in bairros if b["name"] not in linhas]
    if faltam:
        raise RuntimeError(f"Sem ocorrências para: {', '.join(faltam)}. Complete {BAIRROS_PATH.name}.")

    # Bairros que a fonte não separa do mesmo jeito que a base dividem a contagem e a população
    pop: Dict[str, int] = {}
    for b in bairros:
        grupo = linhas[b["name"]]["bairros_da_fonte"]
        pop[grupo] = pop.get(grupo, 0) + int(b["pop"])
    for b in bairros:
        r = linhas[b["name"]]
        b["regN"] = int(r["ocorrencias"])
        b["regMil"] = round(b["regN"] / pop[r["bairros_da_fonte"]] * 1000, 1)

    total = len(bairros)
    for b in bairros:
        b["regPos"] = 1 + sum(1 for o in bairros if o["regMil"] < b["regMil"])
        seg = round(90 - 30 * (b["regPos"] - 1) / (total - 1))
        # A nota do bairro já inclui a segurança com peso 0,25 (etl_santo_andre_cidade.py)
        b["score"] = round(b["score"] + (seg - b["seg"]) * 0.25)
        b["seg"] = seg
        b.pop("dp", None)

    dados["safety"] = json.loads(CIDADE_PATH.read_text(encoding="utf-8"))
    dados.pop("safety_dps", None)
    dados.setdefault("city", {})["ssp_periodo"] = dados["safety"]["bairros_periodo"]


def main() -> None:
    dados = base_3d.ler_base()
    if dados is None:
        raise RuntimeError("Base do mapa 3D não encontrada")
    aplicar(dados)
    base_3d.gravar_base(dados)
    print(f"Segurança: {len(dados['bairros'])} bairros, {dados['safety']['bairros_periodo']}.")


if __name__ == "__main__":
    main()
