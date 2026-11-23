#!/usr/bin/env python3
"""
baixar_bases_publicas.py — Download 100% Gratuito das Bases Oficiais (MVP)
==========================================================================
Baixa automaticamente (sem chaves pagas) os arquivos oficiais necessários
para alimentar `etl_santo_andre.py`:
  1. IBGE CNEFE 2022 — Município de Santo André (3547809)
  2. IBGE Malha de Setores Censitários 2022 — Estado de SP (35)
  3. Receita Federal — Índice de arquivos públicos de CNPJ (Estabelecimentos/Empresas)

Uso:
  python3 baixar_bases_publicas.py --dest ./dados
"""

from __future__ import annotations

import argparse
import re
import sys
import urllib.request
import zipfile
from pathlib import Path

CNEFE_SA_URLS = [
    "https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/Municipio/35_SP/3547809_SANTO_ANDRE.zip",
    "https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/UF/35_SP.zip",
]

SETORES_SP_URL = (
    "https://geoftp.ibge.gov.br/organizacao_do_territorio/malhas_territoriais/"
    "malhas_de_setores_censitarios__divisoes_intramunicipais/censo_2022/setores/gpkg/UF/SP_setores_CD2022.zip"
)

RFB_CNPJ_INDEX = "https://arquivos.receitafederal.gov.br/dados/cnpj/dados_abertos_cnpj/"


def baixar_arquivo(url: str, destino: Path) -> bool:
    destino.parent.mkdir(parents=True, exist_ok=True)
    if destino.exists() and destino.stat().st_size > 1024:
        print(f"[OK] Já existe: {destino} ({destino.stat().st_size / 1e6:.1f} MB)")
        return True

    print(f"[↓] Baixando {url} ...")
    req = urllib.request.Request(url, headers={"User-Agent": "SantoAndre3DGIS/2.0"})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            total = int(resp.headers.get("Content-Length") or 0)
            baixado = 0
            with open(destino, "wb") as out:
                while True:
                    chunk = resp.read(256 * 1024)
                    if not chunk:
                        break
                    out.write(chunk)
                    baixado += len(chunk)
                    if total:
                        pct = baixado / total * 100
                        sys.stdout.write(f"\r    {baixado / 1e6:.1f} / {total / 1e6:.1f} MB ({pct:.1f}%)")
                        sys.stdout.flush()
            print(f"\n[OK] Salvo em {destino}")
            return True
    except Exception as exc:
        print(f"\n[!] Falha ao baixar {url}: {exc}")
        if destino.exists():
            destino.unlink(missing_ok=True)
        return False


def extrair_zip(zip_path: Path, target_dir: Path) -> None:
    print(f"[⚙] Extraindo {zip_path.name} -> {target_dir}")
    target_dir.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "r") as zf:
        zf.extractall(target_dir)


def listar_ultimo_lote_rfb() -> str:
    try:
        req = urllib.request.Request(RFB_CNPJ_INDEX, headers={"User-Agent": "SantoAndre3DGIS/2.0"})
        with urllib.request.urlopen(req, timeout=20) as r:
            html = r.read().decode("utf-8", "ignore")
        meses = sorted(set(re.findall(r'href="(20\d{2}-\d{2}/)"', html)))
        return RFB_CNPJ_INDEX + meses[-1] if meses else RFB_CNPJ_INDEX
    except Exception:
        return RFB_CNPJ_INDEX


def main() -> None:
    parser = argparse.ArgumentParser(description="Baixa bases públicas gratuitas (IBGE CNEFE 2022 + Setores + RFB)")
    parser.add_argument("--dest", type=Path, default=Path("./dados"))
    parser.add_argument("--incluir-setores", action="store_true", help="Baixa também a malha de Setores Censitários SP (~200 MB)")
    args = parser.parse_args()

    # 1. CNEFE 2022 Santo André
    cnefe_ok = False
    for url in CNEFE_SA_URLS:
        zip_dest = args.dest / Path(url).name
        if baixar_arquivo(url, zip_dest):
            extrair_zip(zip_dest, args.dest / "cnefe")
            cnefe_ok = True
            break
    if not cnefe_ok:
        print("[!] Baixe manualmente o CNEFE 2022 de Santo André (3547809) em: https://www.ibge.gov.br/estatisticas/sociais/populacao/38734-cadastro-nacional-de-enderecos-para-fins-estatisticos.html")

    # 2. Setores Censitários SP (opcional)
    if args.incluir_setores:
        z_set = args.dest / "SP_setores_CD2022.zip"
        if baixar_arquivo(SETORES_SP_URL, z_set):
            extrair_zip(z_set, args.dest / "setores_ibge")

    # 3. Receita Federal CNPJ (orientação do lote mais recente)
    lote_url = listar_ultimo_lote_rfb()
    print("\n=== Base Pública de CNPJs (Receita Federal — Gratuita) ===")
    print(f"Lote mais recente detectado: {lote_url}")
    print("Baixe os arquivos Estabelecimentos0..9.zip e Empresas0..9.zip para ./dados/rfb_estabelecimentos e ./dados/rfb_empresas.")


if __name__ == "__main__":
    main()
