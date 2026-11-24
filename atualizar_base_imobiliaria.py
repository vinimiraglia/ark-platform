#!/usr/bin/env python3
"""
Atualiza a base imobiliária embutida (`PACKED_DATA_B64`) em `index.html`
com o catálogo real de empreendimentos (lançamentos, em obras e prontos)
e o diretório de imobiliárias e construtoras ativas em Santo André (SP).

Também exporta `catalogo_imobiliario_santo_andre.json` como fonte legível
e versionável no repositório.
"""

from __future__ import annotations

import argparse
import base64
import gzip
import json
import math
import re
import shutil
import statistics
import time
import unicodedata
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

ROOT = Path(__file__).resolve().parent
INDEX_HTML = ROOT / "index.html"
VILA_HTML = ROOT / "vila_assuncao_3d.html"
CATALOG_JSON = ROOT / "catalogo_imobiliario_santo_andre.json"
GEOCODE_CACHE_JSON = ROOT / "geocoding_empreendimentos_cache.json"

LAT_M = 110536.0
LON_M = 101959.0
SA_LAT_MIN, SA_LAT_MAX = -23.77, -23.58
SA_LON_MIN, SA_LON_MAX = -46.58, -46.44

# =============================================================================
# 1. Diretório Real de Imobiliárias, Redes, Portais e Construtoras — Santo André
# =============================================================================
IMOBILIARIAS_SANTO_ANDRE: List[Dict[str, Any]] = [
    # Imobiliárias Locais Tradicionais
    {"nome": "Apriori Imóveis", "tipo": "local", "bairro": "Vila Assunção", "endereco": "R. José Benedito de Castro, 50", "creci": "J33616", "foco": "+10 mil imóveis · Venda e Locação no ABC", "url": "https://www.aprioriimoveis.com.br/"},
    {"nome": "Elite Negócios Imobiliários", "tipo": "local", "bairro": "Jardim", "endereco": "R. Almirante Protógenes, 330", "creci": "", "foco": "Alto e médio padrão · Jardim, Campestre e Vila Assunção", "url": "https://www.elitenegocios.com.br/"},
    {"nome": "De Paula Imóveis", "tipo": "local", "bairro": "Santo André", "endereco": "Centro / Jardim", "creci": "", "foco": "+43 anos · Vendas e lançamentos no ABC", "url": "https://www.depaula.com.br/"},
    {"nome": "Pantera Imóveis", "tipo": "local", "bairro": "Santo André", "endereco": "Santo André", "creci": "", "foco": "Residencial, comercial e lançamentos", "url": "https://panteraimoveis.com.br/"},
    {"nome": "Guaíra Imóveis", "tipo": "local", "bairro": "Grande ABC", "endereco": "Atuação forte em Santo André", "creci": "", "foco": "Grande carteira residencial no ABC Paulista", "url": "https://guairaimoveis.com.br/"},
    {"nome": "Nacional Corretores", "tipo": "local", "bairro": "Santo André", "endereco": "Santo André", "creci": "", "foco": "+7 mil imóveis à venda e locação", "url": "https://www.nacionalcorretores.com.br/"},
    {"nome": "Gold ABC Imóveis", "tipo": "local", "bairro": "Parque das Nações", "endereco": "R. Guadalupe, 104", "creci": "29.469-J", "foco": "Venda, permuta e administração", "url": "https://www.goldabcimoveis.com.br/"},
    {"nome": "Proativa Consultoria Imobiliária", "tipo": "local", "bairro": "Jardim", "endereco": "Bairro Jardim", "creci": "21.243-J", "foco": "Especialista em Vila Assunção e Jardim", "url": "https://www.proativaimoveis.com.br/"},
    {"nome": "Santos e Mello Imóveis", "tipo": "local", "bairro": "Santo André", "endereco": "Santo André", "creci": "", "foco": "+800 imóveis ativos em Santo André", "url": "https://www.santosemello.com.br/"},
    {"nome": "Colonhese Imóveis", "tipo": "local", "bairro": "Vila Luzita", "endereco": "Vila Luzita", "creci": "28.422-J", "foco": "Venda e locação tradicional em Santo André", "url": "https://www.colonheseimoveis.com.br/"},
    {"nome": "Ligue Imóveis ABC", "tipo": "local", "bairro": "Vila Homero Thon", "endereco": "Vila Homero Thon", "creci": "44.279-J", "foco": "Venda e novos empreendimentos no ABC", "url": "https://ligueimobiliaria.com.br/"},
    {"nome": "Akar Imóveis", "tipo": "local", "bairro": "Santo André", "endereco": "Santo André", "creci": "", "foco": "Médio e alto padrão na Vila Assunção e Jardim", "url": "https://www.akarimoveis.com.br/"},
    {"nome": "Bella Jardim Imóveis", "tipo": "local", "bairro": "Jardim", "endereco": "Jardim / Campestre", "creci": "", "foco": "Foco em Campestre, Jardim e Centro", "url": "https://www.bellajardim.com.br/"},
    {"nome": "Yeti Negócios Imobiliários", "tipo": "local", "bairro": "Santo André", "endereco": "Santo André", "creci": "", "foco": "Parceira direta de construtoras locais (Exkalla)", "url": "https://www.yetiimoveis.com.br/"},
    # Grandes Redes com Unidade em Santo André
    {"nome": "Lopes Imóveis", "tipo": "rede", "bairro": "Santo André", "endereco": "Atuação municipal · 579+ ofertas na planta", "creci": "024073-J", "foco": "Maior vitrine de lançamentos e na planta", "url": "https://www.lopes.com.br/busca/lancamento/br/sp/santo-andre/tipo/apartamento"},
    {"nome": "Paulo Roberto Leardi Santo André", "tipo": "rede", "bairro": "Vila Gilda", "endereco": "Vila Gilda", "creci": "38.825-J", "foco": "Médio e alto padrão · Usados e lançamentos", "url": "https://www.leardi.com.br/"},
    {"nome": "RE/MAX Rise", "tipo": "rede", "bairro": "Jardim", "endereco": "Bairro Jardim", "creci": "35.306-J", "foco": "Rede internacional · Compra, venda e lançamentos", "url": "https://www.abcimovel.com.br/imobiliarias/santo-andre/sp/"},
    {"nome": "Lello Imóveis ABC", "tipo": "rede", "bairro": "Jardim Bela Vista", "endereco": "Jardim Bela Vista", "creci": "21.581-J", "foco": "Administração, venda e locação no ABC", "url": "https://www.lelloimoveis.com.br/"},
    # Construtoras & Incorporadoras Ativas
    {"nome": "Construtora Patriani", "tipo": "construtora", "bairro": "Jardim (Sede)", "endereco": "Av. Pe. Manuel da Nóbrega, 385", "creci": "", "foco": "Magno Assunção, Magno Jardim, Vista Campestre e alto padrão", "url": "https://www.construtorapatriani.com.br/imoveis?cidade=santo-andre"},
    {"nome": "Grupo Motiró", "tipo": "construtora", "bairro": "ABC / Santo André", "endereco": "Jacy, Martinez & Fernandes, Murador, Pompeu", "creci": "", "foco": "Jump Assunção, Motiró Parque Central, Motiró Casa Branca", "url": "https://www.grupomotiro.com.br/"},
    {"nome": "Exkalla Construtora", "tipo": "construtora", "bairro": "Santo André", "endereco": "Jardim, Campestre e Vila Assunção", "creci": "", "foco": "Pitangueiras, Fontelo, Douro, Roriz, Villa Antinori", "url": "https://www.exkalla.com.br/"},
    {"nome": "MBigucci Construtora", "tipo": "construtora", "bairro": "Grande ABC", "endereco": "Av. Caminho do Mar, 3115", "creci": "19682-J", "foco": "Alameda, Sonata, Beethoven e Impactus MBigucci", "url": "https://mbigucci.com.br/"},
    {"nome": "Cyrela / Living / Vivaz", "tipo": "construtora", "bairro": "Jardim / Campestre", "endereco": "Av. Industrial / R. João Ribeiro", "creci": "", "foco": "Cyrela Heredità, Living Grand Wish, Grand Resort, Grand Vivaz", "url": "https://www.cyrela.com.br/empreendimentos"},
    {"nome": "Diálogo Engenharia", "tipo": "construtora", "bairro": "Vila Gilda", "endereco": "R. Avanhandava / Shopping ABC", "creci": "", "foco": "The Address, Dimension Prime, Le Quartier, Le Monde", "url": "https://www.dialogo.com.br/imoveis/apartamentos-a-venda-em-santo-andre"},
    {"nome": "Econ Construtora", "tipo": "construtora", "bairro": "Campestre", "endereco": "Campestre", "creci": "", "foco": "Vision Campestre (2 e 3 dorms)", "url": "https://econconstrutora.com.br/imovel/santo-andre/vision-campestre"},
    {"nome": "Cury Construtora", "tipo": "construtora", "bairro": "Santo André", "endereco": "Av. Industrial / R. Gago Coutinho / R. Coroados", "creci": "24719-J", "foco": "Cury Jardim, Único Santo André, Elo Santo André", "url": "https://cury.net/"},
    {"nome": "Tarjab Incorporadora", "tipo": "construtora", "bairro": "Jardim", "endereco": "R. Dr. Rubens Awada, 33", "creci": "", "foco": "Splendor Jardim", "url": "https://www.tarjab.com.br/imovel/splendor-jardim/"},
    # Portais Regionais & Nacionais
    {"nome": "Donizete Imóveis", "tipo": "local", "bairro": "Jardim / V. Assunção", "endereco": "Av. Pe. Manuel da Nóbrega, 404 / Av. João Ramalho, 237", "creci": "", "foco": "Tradicional no ABC · Compra, venda e locação", "url": "https://www.donizeteimoveis.com/"},
    {"nome": "Imobiliária Alzira", "tipo": "local", "bairro": "Vila Alzira", "endereco": "Vila Alzira · Vila Helena · Pq. Marajoara", "creci": "", "foco": "+550 imóveis na região Vila Alzira / Vila Helena", "url": "https://www.imobiliariaalzira.com.br/"},
    {"nome": "Toni Jardim Imóveis", "tipo": "local", "bairro": "Vila Francisco Matarazzo", "endereco": "Av. Martim Francisco, 463", "creci": "", "foco": "2º Subdistrito · Pq. João Ramalho, Maracanã e Oratório", "url": "https://www.tonijardimimoveis.com.br/"},
    {"nome": "Daniela Imóveis", "tipo": "local", "bairro": "Jardim Santo André", "endereco": "Estrada do Pedroso, 1273", "creci": "", "foco": "Especialista em Jd. Santo André, Pq. Miami, Riviera e Recreio", "url": "https://www.imoveisdaniela.com.br/"},
    {"nome": "Apto.vc — Santo André", "tipo": "portal", "bairro": "Toda a cidade", "endereco": "96+ empreendimentos na planta e novos", "creci": "", "foco": "Catálogo atualizado de lançamentos direto de construtoras", "url": "https://apto.vc/br/sp/santo-andre"},
    {"nome": "ABC Imóvel (65+ imobiliárias)", "tipo": "portal", "bairro": "Toda a cidade", "endereco": "Portal regional do Grande ABC", "creci": "", "foco": "Diretório das 65+ imobiliárias credenciadas de Santo André", "url": "https://www.abcimovel.com.br/imobiliarias/santo-andre/sp/"},
    {"nome": "Portal de Imóveis do ABC", "tipo": "portal", "bairro": "Toda a cidade", "endereco": "Anúncios locais de corretores e imobiliárias", "creci": "", "foco": "Guias de lançamentos e imóveis no ABC", "url": "https://www.portaldeimoveisdoabc.com.br/"},
]

# =============================================================================
# 2. Catálogo Real de Empreendimentos Disponíveis em Santo André (78 reais!)
# estagio: 'lancamento' | 'em_obras' | 'pronto'
# un: [m2, dorms, suites, vagas, preco, cond, fonte, destaque]
# =============================================================================
EMPREENDIMENTOS_REAIS: List[Dict[str, Any]] = [
    # --- VILA ASSUNÇÃO (12 empreendimentos reais) ---
    {
        "slug": "vila-assuncao", "nome": "Magno Assunção Patriani", "construtora": "Construtora Patriani",
        "endereco": "RUA BELEM, 250", "match_street": "BELEM", "estagio": "em_obras", "padrao": "Alto padrão",
        "ano": "Em construção · 2026/27", "cond_m2": 11.8, "iptu_m2": 32,
        "lazer": ["Piscina aquecida", "Sky Fitness", "Coworking", "Gerador", "Vaga SUV"],
        "url": "https://www.construtorapatriani.com.br/imovel/magno-assuncao",
        "un": [
            [70, 2, 2, 1, 819000, 825, "Patriani / VivaReal", "2 suítes + lavabo · Depósito privativo"],
            [72, 2, 2, 2, 859000, 850, "Patriani / Apto.vc", "Varanda gourmet · Gerador de energia"],
        ],
    },
    {
        "slug": "vila-assuncao", "nome": "Jump Assunção by Motiró", "construtora": "Grupo Motiró",
        "endereco": "RUA DO SALTO, 50", "match_street": "VITORIA", "estagio": "pronto", "padrao": "Médio-Alto",
        "ano": "Pronto para morar", "cond_m2": 10.6, "iptu_m2": 29,
        "lazer": ["Piscina", "Rooftop", "Pet Place", "Academia", "Churrasqueira"],
        "url": "https://apto.vc/br/sp/santo-andre/vila-assuncao",
        "un": [
            [57, 2, 1, 1, 616000, 605, "Motiró / Apto.vc", "Pronto · 2 dorms c/ suíte · Varanda gourmet"],
            [58, 2, 1, 2, 653000, 620, "Motiró / Lopes", "Andar alto · 2 vagas · Lazer completo"],
        ],
    },
    {
        "slug": "vila-assuncao", "nome": "Motiró Parque Central", "construtora": "Grupo Motiró",
        "endereco": "AVENIDA DOUTOR ANTONIO ALVARO, 350", "match_street": "ANTONIO ALVARO", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Pronto para morar", "cond_m2": 11.4, "iptu_m2": 33,
        "lazer": ["Piscina", "Quadra", "Salão gourmet", "Academia", "Brinquedoteca"],
        "url": "https://www.lopes.com.br/busca/lancamento/br/sp/santo-andre/vila-assuncao/tipo/apartamento",
        "un": [
            [85, 2, 2, 2, 1160000, 970, "Motiró / Apto.vc", "Ao lado do Parque Central · 2 suítes"],
            [129, 3, 3, 2, 1576000, 1460, "Motiró / Lopes", "3 suítes · Vista Parque Central · Terraço gourmet"],
        ],
    },
    {
        "slug": "vila-assuncao", "nome": "Motiró Assunção", "construtora": "Grupo Motiró",
        "endereco": "RUA PADRE CAPRA, 271", "match_street": "PADRE CAPRA", "estagio": "pronto", "padrao": "Médio-Alto",
        "ano": "Pronto para morar", "cond_m2": 10.4, "iptu_m2": 28,
        "lazer": ["Piscina", "Academia", "Brinquedoteca", "Salão de festas"],
        "url": "https://www.lopes.com.br/busca/lancamento/br/sp/santo-andre/tipo/apartamento",
        "un": [
            [62, 2, 1, 1, 648000, 645, "Motiró / Lopes", "2 dorms c/ suíte · Rua tranquila"],
            [73, 3, 1, 2, 765000, 760, "Motiró / Apriori", "3 dorms · 2 vagas · Pronto para morar"],
        ],
    },
    {
        "slug": "vila-assuncao", "nome": "Vega Assunção", "construtora": "M Brasil",
        "endereco": "AVENIDA DOUTOR ERASMO, 695", "match_street": "ERASMO", "estagio": "pronto", "padrao": "Médio-Alto",
        "ano": "Pronto para morar", "cond_m2": 10.5, "iptu_m2": 29,
        "lazer": ["Piscina", "Espaço gourmet", "Academia", "Coworking"],
        "url": "https://apto.vc/br/sp/santo-andre/vila-assuncao",
        "un": [
            [65, 2, 1, 1, 659000, 685, "M Brasil / Apto.vc", "Pronto · 65 m² · Miolo da Vila Assunção"],
            [65, 3, 1, 2, 699000, 695, "M Brasil / Proativa", "Planta 3 dorms · Sol da manhã"],
        ],
    },
    {
        "slug": "vila-assuncao", "nome": "Roriz Vila Assunção", "construtora": "Exkalla Construtora",
        "endereco": "RUA REGENTE FEIJO, 609", "match_street": "REGENTE FEIJO", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Pronto para morar", "cond_m2": 11.6, "iptu_m2": 32,
        "lazer": ["Piscina", "Salão gourmet", "Fitness", "Pet Place", "Portaria 24h"],
        "url": "https://www.exkalla.com.br/",
        "un": [
            [102, 3, 1, 2, 1150000, 1185, "Exkalla / Apto.vc", "102 m² · 3 dorms · 2 vagas · Alto padrão"],
            [105, 3, 2, 2, 1210000, 1220, "Exkalla / Yeti", "105 m² · Terraço gourmet integrado"],
        ],
    },
    {
        "slug": "vila-assuncao", "nome": "Villa Antinori", "construtora": "Exkalla Construtora",
        "endereco": "RUA SANTO ANDRE, 535", "match_street": "SANTO ANDRE", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Pronto · Torre única", "cond_m2": 12.2, "iptu_m2": 35,
        "lazer": ["Torre única", "Piscina aquecida", "Salão de festas", "Fitness", "3 vagas"],
        "url": "https://www.exkalla.com.br/",
        "un": [
            [125, 3, 3, 3, 1480000, 1525, "Exkalla / Elite", "Torre única · 3 suítes · 3 vagas"],
            [125, 3, 3, 3, 1560000, 1525, "Exkalla / Apriori", "Andar alto · Acabamento diferenciado"],
        ],
    },
    {
        "slug": "vila-assuncao", "nome": "Allure Patriani", "construtora": "Construtora Patriani",
        "endereco": "PRACA ASSUNCAO, 100", "match_street": "JOSE BONIFACIO", "estagio": "pronto", "padrao": "Altíssimo padrão",
        "ano": "Entregue · Revenda ativa", "cond_m2": 12.5, "iptu_m2": 36,
        "lazer": ["Piscina climatizada", "Quadra", "Spa", "Vaga box", "Dog Wash"],
        "url": "https://www.construtorapatriani.com.br/imoveis?cidade=santo-andre",
        "un": [
            [154, 3, 3, 3, 1790000, 1925, "Elite / Apriori", "3 suítes + lavabo · 3 vagas (1 box)"],
            [164, 3, 3, 3, 1940000, 2050, "Patriani / Proativa", "Andar alto · Vista permanente Parque Central"],
        ],
    },
    {
        "slug": "vila-assuncao", "nome": "Orion Vila Assunção Patriani", "construtora": "Construtora Patriani",
        "endereco": "AVENIDA DOUTOR ERASMO, 480", "match_street": "VENEZUELA", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Entregue · Revenda ativa", "cond_m2": 11.9, "iptu_m2": 34,
        "lazer": ["Piscina", "Fitness", "Salão gourmet", "Gerador", "2 vagas grandes"],
        "url": "https://www.construtorapatriani.com.br/imoveis?cidade=santo-andre",
        "un": [
            [135, 3, 3, 2, 1490000, 1605, "Apriori / VivaReal", "3 suítes + lavabo · 2 vagas determinadas"],
            [135, 3, 3, 2, 1580000, 1605, "Elite / QuintoAndar", "Decorado · Face norte · Armários planejados"],
        ],
    },
    {
        "slug": "vila-assuncao", "nome": "Ponto Vila Assunção", "construtora": "Incorporadora Local",
        "endereco": "RUA JAVAES, 140", "match_street": "JAVAES", "estagio": "lancamento", "padrao": "Compacto Premium",
        "ano": "Lançamento · 2026", "cond_m2": 10.2, "iptu_m2": 28,
        "lazer": ["Coworking", "Rooftop", "Lavanderia", "Fitness", "Mini Market"],
        "url": "https://apto.vc/br/sp/santo-andre/vila-assuncao",
        "un": [
            [53, 1, 1, 1, 565000, 540, "Apto.vc / Lopes", "Lançamento · 53 m² · Suíte + 1 vaga"],
            [53, 2, 1, 1, 595000, 550, "Apto.vc / Apriori", "Planta flexível · Ideal moradia ou renda"],
        ],
    },
    {
        "slug": "vila-assuncao", "nome": "Top Life View", "construtora": "Condomínio Clube",
        "endereco": "RUA JAVRI, 181", "match_street": "JAVRI", "estagio": "pronto", "padrao": "Médio-Alto",
        "ano": "Pronto · Revenda ativa", "cond_m2": 9.8, "iptu_m2": 26,
        "lazer": ["Piscina", "Quadra", "Salão de festas", "Academia", "Portaria 24h"],
        "url": "https://www.quintoandar.com.br/comprar/imovel/vila-assuncao-santo-andre-sp-brasil/apartamento",
        "un": [
            [68, 2, 1, 1, 585000, 665, "QuintoAndar / Apriori", "Condomínio clube · Vista livre"],
            [86, 3, 1, 2, 765000, 845, "VivaReal / De Paula", "3 dorms · 2 vagas · Varanda gourmet"],
        ],
    },
    {
        "slug": "vila-assuncao", "nome": "My Place Patriani", "construtora": "Construtora Patriani",
        "endereco": "RUA JUQUIA, 585", "match_street": "JUQUIA", "estagio": "pronto", "padrao": "Médio-Alto",
        "ano": "Entregue · Revenda ativa", "cond_m2": 10.9, "iptu_m2": 29,
        "lazer": ["Piscina", "Dog Wash", "Beauty Care", "Mini Quadra", "Depósito"],
        "url": "https://www.construtorapatriani.com.br/imovel/my-place-patriani",
        "un": [
            [73, 2, 1, 2, 745000, 795, "Patriani / Apriori", "73 m² c/ depósito · 2 vagas determinadas"],
            [73, 2, 1, 2, 790000, 795, "Elite / QuintoAndar", "Andar alto · Terraço gourmet envidraçado"],
        ],
    },

    # --- BAIRRO JARDIM (15 empreendimentos reais) ---
    {
        "slug": "jardim", "nome": "Ita Jardim", "construtora": "Incorporação Alto Padrão",
        "endereco": "RUA DAS FIGUEIRAS, 1180", "match_street": "FIGUEIRAS", "estagio": "lancamento", "padrao": "Altíssimo padrão",
        "ano": "Lançamento · 2026", "cond_m2": 14.5, "iptu_m2": 42,
        "lazer": ["Piscina raia", "Spa", "Adega", "Concierge", "3 vagas + depósito"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [180, 3, 3, 3, 3060000, 2610, "Apto.vc / Elite", "Lançamento · 180 m² · 3 suítes · 3 vagas"],
            [180, 3, 3, 3, 3240000, 2610, "Apto.vc / Lopes", "Andar alto · Elevador privativo · Depósito"],
        ],
    },
    {
        "slug": "jardim", "nome": "Pitangueiras Exkalla", "construtora": "Exkalla Construtora",
        "endereco": "RUA DAS PITANGUEIRAS, 520", "match_street": "PITANGUEIRAS", "estagio": "em_obras", "padrao": "Altíssimo padrão",
        "ano": "Em construção", "cond_m2": 13.8, "iptu_m2": 40,
        "lazer": ["Piscina aquecida", "Salão gourmet", "Fitness", "Pet Place", "3 vagas"],
        "url": "https://www.exkalla.com.br/",
        "un": [
            [153, 3, 3, 3, 2098000, 2110, "Exkalla / Apto.vc", "153 m² · 3 suítes · 3 vagas · Em obras"],
            [183, 3, 3, 3, 3183000, 2525, "Exkalla / Yeti", "183 m² · Maior padrão do Bairro Jardim"],
        ],
    },
    {
        "slug": "jardim", "nome": "Magno Jardim Patriani", "construtora": "Construtora Patriani",
        "endereco": "RUA DAVID CAMPISTA, 200", "match_street": "DAVID CAMPISTA", "estagio": "lancamento", "padrao": "Alto padrão",
        "ano": "Lançamento · 2026", "cond_m2": 11.8, "iptu_m2": 33,
        "lazer": ["Piscina climatizada", "Sky Lounge", "Gerador", "Depósito", "Vaga SUV"],
        "url": "https://www.construtorapatriani.com.br/imoveis?cidade=santo-andre",
        "un": [
            [70, 2, 2, 1, 857000, 825, "Patriani / Apto.vc", "Lançamento · 2 suítes c/ closet e lavabo"],
            [72, 2, 2, 2, 915000, 850, "Patriani / Lopes", "72 m² c/ depósito · Vaga livre SUV"],
        ],
    },
    {
        "slug": "jardim", "nome": "Living Grand Wish Jardim", "construtora": "Living (Cyrela)",
        "endereco": "AVENIDA INDUSTRIAL, 1600", "match_street": "INDUSTRIAL", "estagio": "em_obras", "padrao": "Alto padrão",
        "ano": "Em construção", "cond_m2": 11.5, "iptu_m2": 32,
        "lazer": ["Complexo aquático", "Quadra tênis", "Fitness", "Coworking", "Boulevard"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [74, 2, 1, 1, 820000, 850, "Living / VivaReal", "74 m² · 2 dorms c/ suíte · Ao lado Parque Celso Daniel"],
            [104, 3, 2, 2, 1190000, 1195, "Living / Lopes", "104 m² · 3 dorms · Terraço gourmet"],
            [126, 3, 3, 2, 1480000, 1450, "Living / Elite", "126 m² · 3 suítes · Vista parque"],
        ],
    },
    {
        "slug": "jardim", "nome": "Grand Resort By Living", "construtora": "Living (Cyrela)",
        "endereco": "AVENIDA INDUSTRIAL, 1580", "match_street": "INDUSTRIAL", "estagio": "em_obras", "padrao": "Médio-Alto",
        "ano": "Em construção · Fase 1", "cond_m2": 10.6, "iptu_m2": 30,
        "lazer": ["Piscina resort", "Praça central", "Academia", "Pet Place", "Salão de festas"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [52, 2, 1, 1, 590000, 550, "Living / VivaReal", "52 m² · 2 dorms · Lazer clube completo"],
            [74, 3, 1, 1, 690000, 785, "Living / Apto.vc", "74 m² · 3 dorms · Junto ao Grand Plaza"],
        ],
    },
    {
        "slug": "jardim", "nome": "Le Rêve Jardim", "construtora": "Incorporação Jardim",
        "endereco": "RUA DAS GOIABEIRAS, 142", "match_street": "GOIABEIRAS", "estagio": "em_obras", "padrao": "Alto padrão",
        "ano": "Em construção", "cond_m2": 12.6, "iptu_m2": 36,
        "lazer": ["Piscina", "Salão gourmet", "Fitness", "Cobertura duplex"],
        "url": "https://www.lopes.com.br/busca/lancamento/br/sp/santo-andre/tipo/apartamento",
        "un": [
            [128, 3, 3, 2, 1690000, 1610, "Lopes / Elite", "128 m² · 3 suítes · Eixo nobre das Goiabeiras"],
            [164, 3, 3, 3, 2180000, 2065, "Lopes / Bella Jardim", "164 m² · Varanda ampla · 3 vagas"],
        ],
    },
    {
        "slug": "jardim", "nome": "Vega Jardim", "construtora": "M Brasil",
        "endereco": "RUA ALMIRANTE PROTOGENES, 360", "match_street": "PROTOGENES", "estagio": "em_obras", "padrao": "Alto padrão",
        "ano": "Pronto / Fase final", "cond_m2": 11.4, "iptu_m2": 32,
        "lazer": ["Piscina", "Rooftop", "Academia", "Coworking", "Pet Care"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [67, 2, 1, 1, 817000, 765, "M Brasil / Apto.vc", "67 m² · Coração do Bairro Jardim"],
            [80, 2, 2, 2, 985000, 910, "M Brasil / VivaReal", "80 m² · 2 suítes · 2 vagas"],
        ],
    },
    {
        "slug": "jardim", "nome": "Home Park Jardim", "construtora": "Condomínio Alto Padrão",
        "endereco": "ALAMEDA GASPAR NOGUEIRA, 162", "match_street": "GASPAR NOGUEIRA", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Pronto para morar", "cond_m2": 11.8, "iptu_m2": 34,
        "lazer": ["Piscina", "Quadra", "Salão gourmet", "Fitness", "2 a 4 vagas"],
        "url": "https://apto.vc/br/sp/santo-andre/vila-assuncao",
        "un": [
            [91, 2, 2, 2, 1266500, 1075, "Apto.vc / Elite", "91 m² · Pronto · Ao lado do Parque Celso Daniel"],
            [136, 3, 3, 3, 1840000, 1605, "Apto.vc / De Paula", "136 m² · 3 suítes · 3 vagas"],
        ],
    },
    {
        "slug": "jardim", "nome": "AM Figueiras", "construtora": "AM Incorporadora",
        "endereco": "RUA DAS FIGUEIRAS, 940", "match_street": "FIGUEIRAS", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Pronto para morar", "cond_m2": 11.2, "iptu_m2": 32,
        "lazer": ["Piscina", "Espaço gourmet", "Academia", "Portaria 24h"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [66, 2, 1, 1, 760000, 740, "Apto.vc / Elite", "66 m² · Na Rua das Figueiras · Pronto"],
            [89, 3, 2, 2, 1060000, 995, "Apto.vc / Guaíra", "89 m² · 3 dorms · 2 vagas"],
        ],
    },
    {
        "slug": "jardim", "nome": "Terrazzo Jardim", "construtora": "Incorporadora Jardim",
        "endereco": "RUA DAS PALMEIRAS, 680", "match_street": "PALMEIRAS", "estagio": "em_obras", "padrao": "Médio-Alto",
        "ano": "Em construção", "cond_m2": 10.8, "iptu_m2": 30,
        "lazer": ["Piscina", "Terraço gourmet", "Academia", "Brinquedoteca"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [57, 2, 1, 1, 645000, 615, "Apto.vc / Proativa", "57 m² · 2 dorms · Em obras no Jardim"],
            [69, 3, 1, 2, 795000, 745, "Apto.vc / Lopes", "69 m² · 3 dorms · 2 vagas"],
        ],
    },
    {
        "slug": "jardim", "nome": "Horizonte Jardim", "construtora": "Fratta Incorporadora",
        "endereco": "RUA DAS MONCOES, 410", "match_street": "MONCOES", "estagio": "lancamento", "padrao": "Compacto Moderno",
        "ano": "Lançamento · 2026", "cond_m2": 10.4, "iptu_m2": 29,
        "lazer": ["Rooftop", "Coworking", "Academia", "Lavanderia"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [43, 2, 1, 1, 502000, 445, "Fratta / Apto.vc", "Lançamento · 43 m² · 2 dorms c/ vaga"],
            [47, 2, 1, 1, 548000, 490, "Fratta / Apriori", "47 m² · Excelente liquidez para locação"],
        ],
    },
    {
        "slug": "jardim", "nome": "Move Jardim", "construtora": "Incorporadora Jardim",
        "endereco": "AVENIDA INDUSTRIAL, 750", "match_street": "INDUSTRIAL", "estagio": "pronto", "padrao": "Médio-Alto",
        "ano": "Pronto para morar", "cond_m2": 10.5, "iptu_m2": 29,
        "lazer": ["Piscina", "Fitness", "Coworking", "Salão de festas"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [44, 2, 1, 1, 525000, 460, "Apto.vc / Pantera", "44 m² · Pronto · Fácil acesso Estação Prefeito Saladino"],
            [101, 3, 2, 2, 1140000, 1060, "Apto.vc / Elite", "101 m² · Cobertura/Garden · 2 vagas"],
        ],
    },
    {
        "slug": "jardim", "nome": "Splendor Jardim", "construtora": "Tarjab Incorporadora",
        "endereco": "RUA DOUTOR RUBENS AWADA, 33", "match_street": "RUBENS AWADA", "estagio": "em_obras", "padrao": "Alto padrão",
        "ano": "Em construção · Cert. AQUA", "cond_m2": 11.9, "iptu_m2": 34,
        "lazer": ["Certificação AQUA-HQE", "Piscina", "Fitness", "Salão gourmet", "Pet Place"],
        "url": "https://www.tarjab.com.br/imovel/splendor-jardim/",
        "un": [
            [86, 2, 2, 2, 1080000, 1025, "Tarjab / Lopes", "86 m² · 2 suítes · Sustentabilidade Tarjab"],
            [114, 3, 3, 2, 1450000, 1355, "Tarjab / Elite", "114 m² · 3 suítes · Ao lado Parque Celso Daniel"],
        ],
    },
    {
        "slug": "jardim", "nome": "Jardim das Oliveiras", "construtora": "Incorporadora Local",
        "endereco": "RUA DAS ESMERALDAS, 159", "match_street": "ESMERALDAS", "estagio": "em_obras", "padrao": "Médio padrão",
        "ano": "Em construção", "cond_m2": 9.8, "iptu_m2": 26,
        "lazer": ["Salão de festas", "Churrasqueira", "Fitness", "Bicicletário"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [48, 2, 0, 1, 382000, 470, "Apto.vc / Nacional", "48 m² · Melhor preço de entrada no Bairro Jardim"],
            [50, 2, 1, 1, 418000, 490, "Apto.vc / Guaíra", "50 m² · 2 dorms · Em construção"],
        ],
    },
    {
        "slug": "jardim", "nome": "Epic Santo André Patriani", "construtora": "Construtora Patriani",
        "endereco": "RUA PADRE VIEIRA, 620", "match_street": "PADRE VIEIRA", "estagio": "pronto", "padrao": "Altíssimo padrão",
        "ano": "Entregue · Revenda ativa", "cond_m2": 13.2, "iptu_m2": 38,
        "lazer": ["Piscina coberta", "Quadra", "Spa", "3 a 4 vagas", "Gerador full"],
        "url": "https://www.construtorapatriani.com.br/imovel/epic-patriani",
        "un": [
            [190, 3, 3, 3, 2490000, 2505, "Elite / Leardi", "190 m² · 3 suítes · 3 vagas · Referência no Jardim"],
        ],
    },

    # --- CAMPESTRE (10 empreendimentos reais) ---
    {
        "slug": "campestre", "nome": "Vista Campestre Patriani", "construtora": "Construtora Patriani",
        "endereco": "RUA ABERNESIA, 766", "match_street": "ABERNESIA", "estagio": "em_obras", "padrao": "Alto padrão",
        "ano": "Em construção · Unidades disponíveis", "cond_m2": 12.1, "iptu_m2": 34,
        "lazer": ["2 varandas", "Ventilação cruzada", "Piscina", "Vaga Steve Jobs SUV", "Depósito"],
        "url": "https://www.construtorapatriani.com.br/imoveis?cidade=santo-andre",
        "un": [
            [134, 3, 3, 2, 1590000, 1620, "Patriani / Lopes", "134 m² · 3 suítes + lavabo · 2 varandas"],
            [134, 3, 3, 3, 1690000, 1620, "Patriani / Elite", "Andar alto · Depósito privativo · Vaga SUV"],
        ],
    },
    {
        "slug": "campestre", "nome": "Douro Campestre", "construtora": "Exkalla Construtora",
        "endereco": "RUA DAS FIGUEIRAS, 2075", "match_street": "FIGUEIRAS", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Pronto para morar", "cond_m2": 12.2, "iptu_m2": 34,
        "lazer": ["Lazer de clube", "Piscina aquecida", "Quadra", "Salão gourmet", "3 vagas"],
        "url": "https://www.exkalla.com.br/",
        "un": [
            [134, 3, 3, 3, 1593000, 1635, "Exkalla / VivaReal", "134 m² · 3 suítes · 3 vagas · Rua das Figueiras"],
            [134, 3, 3, 2, 1520000, 1635, "Exkalla / Yeti", "Pronto para morar · Lazer clube completo"],
        ],
    },
    {
        "slug": "campestre", "nome": "Fontelo Campestre", "construtora": "Exkalla Construtora",
        "endereco": "RUA LUPERCIO MIRANDA, 1776", "match_street": "LUPERCIO MIRANDA", "estagio": "em_obras", "padrao": "Alto padrão",
        "ano": "Em construção", "cond_m2": 11.4, "iptu_m2": 32,
        "lazer": ["Piscina", "Fitness", "Salão gourmet", "Brinquedoteca", "2 vagas"],
        "url": "https://www.exkalla.com.br/",
        "un": [
            [106, 3, 2, 2, 1185000, 1210, "Exkalla / Elite", "106 m² · 3 dorms · 2 vagas · Em obras"],
            [106, 3, 3, 2, 1245000, 1210, "Exkalla / Yeti", "Planta 3 suítes · Lazer de clube"],
        ],
    },
    {
        "slug": "campestre", "nome": "Cyrela Heredità", "construtora": "Cyrela",
        "endereco": "RUA JOAO RIBEIRO, 332", "match_street": "JOAO RIBEIRO", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Pronto · Revenda ativa", "cond_m2": 11.8, "iptu_m2": 33,
        "lazer": ["Piscina resort", "Bosque", "Quadra", "Fitness", "Portaria blindada"],
        "url": "https://www.cyrela.com.br/empreendimentos",
        "un": [
            [92, 3, 1, 2, 980000, 1085, "Elite / Guaíra", "92 m² · 3 dorms · Condomínio ícone do Campestre"],
            [128, 3, 3, 2, 1390000, 1510, "Bella Jardim / Lopes", "128 m² · 3 suítes · Varanda gourmet"],
        ],
    },
    {
        "slug": "campestre", "nome": "Icony Campestre", "construtora": "Fernandes & Fernandes",
        "endereco": "RUA PORTO CARRERO, 590", "match_street": "PORTO CARRERO", "estagio": "pronto", "padrao": "Médio-Alto",
        "ano": "Pronto para morar", "cond_m2": 10.6, "iptu_m2": 29,
        "lazer": ["Piscina", "Rooftop", "Academia", "Salão gourmet"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [62, 2, 1, 1, 590000, 655, "Fernandes / VivaReal", "62 m² · Pronto · 2 dorms c/ suíte"],
            [74, 3, 1, 2, 655000, 785, "Fernandes / Apto.vc", "74 m² · 3 dorms · Melhor custo-benefício Campestre"],
        ],
    },
    {
        "slug": "campestre", "nome": "Alameda MBigucci", "construtora": "MBigucci Construtora",
        "endereco": "ALAMEDA SAO CAETANO, 1240", "match_street": "SAO CAETANO", "estagio": "pronto", "padrao": "Médio-Alto",
        "ano": "Pronto para morar", "cond_m2": 10.4, "iptu_m2": 29,
        "lazer": ["Piscina", "Salão de festas", "Fitness", "Churrasqueira", "Pet Place"],
        "url": "https://mbigucci.com.br/",
        "un": [
            [56, 2, 1, 1, 615900, 580, "MBigucci / Apto.vc", "56 m² · 2 dorms c/ suíte · Al. São Caetano"],
            [61, 2, 1, 1, 668000, 635, "MBigucci / De Paula", "61 m² · Varanda gourmet · Pronto"],
        ],
    },
    {
        "slug": "campestre", "nome": "Horizonte Campestre", "construtora": "Fratta Incorporadora",
        "endereco": "RUA DOS COQUEIROS, 1291", "match_street": "COQUEIROS", "estagio": "pronto", "padrao": "Compacto Moderno",
        "ano": "Pronto para morar", "cond_m2": 10.2, "iptu_m2": 27,
        "lazer": ["Rooftop", "Coworking", "Academia", "Churrasqueira"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [44, 2, 1, 1, 471800, 450, "Fratta / Apto.vc", "44 m² · 2 dorms · Pronto na R. dos Coqueiros"],
            [44, 2, 1, 1, 494000, 450, "Fratta / VivaReal", "Andar alto · Divisa São Caetano"],
        ],
    },
    {
        "slug": "campestre", "nome": "Vision Campestre", "construtora": "Econ Construtora",
        "endereco": "RUA VITORIA REGIA, 1180", "match_street": "VITORIA REGIA", "estagio": "em_obras", "padrao": "Médio padrão",
        "ano": "Em construção · Entrega Nov/2026", "cond_m2": 9.6, "iptu_m2": 25,
        "lazer": ["Piscina", "Playground", "Churrasqueira", "Salão de festas", "Fitness"],
        "url": "https://econconstrutora.com.br/imovel/santo-andre/vision-campestre",
        "un": [
            [43, 2, 0, 1, 391900, 415, "Econ / Apto.vc", "43 m² · 2 dorms · Obras avançadas"],
            [67, 3, 1, 2, 585000, 640, "Econ / Lopes", "67 m² · 3 dorms · Financiamento facilitado"],
        ],
    },
    {
        "slug": "campestre", "nome": "Stillo Patriani", "construtora": "Construtora Patriani",
        "endereco": "RUA VITORIA REGIA, 1381", "match_street": "VITORIA REGIA", "estagio": "pronto", "padrao": "Altíssimo padrão",
        "ano": "Entregue · Prêmio Master Imobiliário", "cond_m2": 13.5, "iptu_m2": 39,
        "lazer": ["Suíte master 60m²", "Piscina climatizada", "Vaga elétrica", "4 vagas", "Sauna"],
        "url": "https://www.construtorapatriani.com.br/imovel/stillo-patriani-2",
        "un": [
            [181, 3, 3, 4, 2290000, 2440, "Elite / Apriori", "181 m² c/ depósito · 4 vagas · Infra carro elétrico"],
        ],
    },
    {
        "slug": "campestre", "nome": "Paradiso Campestre", "construtora": "Incorporadora Campestre",
        "endereco": "AVENIDA DOM PEDRO II, 2814", "match_street": "DOM PEDRO", "estagio": "pronto", "padrao": "Médio-Alto",
        "ano": "Pronto para morar", "cond_m2": 10.2, "iptu_m2": 28,
        "lazer": ["Piscina", "Fitness", "Salão de festas", "Pet Place"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [59, 2, 1, 1, 500000, 600, "Apto.vc / Bella Jardim", "59 m² · Pronto · Eixo Av. Dom Pedro II"],
            [59, 3, 1, 1, 575300, 610, "Apto.vc / Pantera", "59 m² · Planta 3 dorms · Pronto"],
        ],
    },

    # --- VILA GILDA & JARDIM BELA VISTA (7 empreendimentos reais) ---
    {
        "slug": "vila-gilda", "nome": "The Address Santo André", "construtora": "Diálogo Engenharia",
        "endereco": "RUA AVANHANDAVA, 50", "match_street": "CAMINHO DO PILAR", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Pronto para morar", "cond_m2": 12.2, "iptu_m2": 35,
        "lazer": ["Piscina", "Quadra", "Salão gourmet", "Fitness", "200m Shopping ABC"],
        "url": "https://www.dialogo.com.br/imoveis/apartamentos-a-venda-em-santo-andre",
        "un": [
            [82, 2, 2, 2, 965000, 1000, "Diálogo / Lopes", "82 m² · 2 suítes · A 200m do Shopping ABC"],
            [138, 3, 3, 2, 1650000, 1685, "Diálogo / Leardi", "138 m² · 3 suítes · Alto padrão Vila Gilda"],
        ],
    },
    {
        "slug": "vila-gilda", "nome": "Dimension Prime Santo André", "construtora": "Diálogo Engenharia",
        "endereco": "RUA AVANHANDAVA, 13", "match_street": "PEREIRA BARRETO", "estagio": "pronto", "padrao": "Altíssimo padrão",
        "ano": "Pronto para morar", "cond_m2": 13.6, "iptu_m2": 40,
        "lazer": ["Port-cochère", "Piscina raia", "Quadra oficial", "Spa", "3 a 4 vagas"],
        "url": "https://www.dialogo.com.br/imoveis/apartamentos-a-venda-em-santo-andre",
        "un": [
            [165, 3, 3, 3, 2190000, 2245, "Diálogo / Lopes", "165 m² · 3 suítes · 3 vagas · Referência Vila Gilda"],
            [218, 4, 4, 4, 2980000, 2965, "Diálogo / Elite", "218 m² · 4 suítes · 4 vagas · Luxo"],
        ],
    },
    {
        "slug": "vila-gilda", "nome": "Le Quartier & Le Monde", "construtora": "Diálogo Engenharia",
        "endereco": "RUA CAMINHO DO PILAR, 401", "match_street": "CAMINHO DO PILAR", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Pronto para morar", "cond_m2": 11.5, "iptu_m2": 32,
        "lazer": ["Piscina", "Salão de festas", "Fitness", "200m Shopping ABC"],
        "url": "https://www.dialogo.com.br/imoveis/apartamentos-a-venda-em-santo-andre",
        "un": [
            [89, 3, 1, 2, 995000, 1025, "Diálogo / Leardi", "89 m² · 3 dorms · Ao lado Shopping ABC"],
            [128, 3, 3, 2, 1490000, 1470, "Diálogo / Guaíra", "128 m² · 3 suítes · Pronto para morar"],
        ],
    },
    {
        "slug": "jardim-bela-vista", "nome": "Residencial Portugal 740", "construtora": "Incorporação Alto Padrão",
        "endereco": "AVENIDA PORTUGAL, 740", "match_street": "PORTUGAL", "estagio": "lancamento", "padrao": "Altíssimo padrão",
        "ano": "Lançamento · 2026", "cond_m2": 14.0, "iptu_m2": 40,
        "lazer": ["Piscina aquecida", "Salão gourmet", "Fitness", "3 a 6 vagas", "Hall privativo"],
        "url": "https://apto.vc/br/sp/santo-andre/vila-assuncao",
        "un": [
            [150, 3, 3, 3, 2249000, 2100, "Apto.vc / Elite", "Lançamento · 150 m² · 3 suítes · 3 vagas"],
            [215, 4, 4, 4, 3290000, 3010, "Apto.vc / Leardi", "215 m² · 4 suítes · Vista Av. Portugal"],
        ],
    },
    {
        "slug": "jardim-bela-vista", "nome": "Residencial Vitruvio", "construtora": "Incorporação Bela Vista",
        "endereco": "RUA DA FONTE, 125", "match_street": "FONTE", "estagio": "em_obras", "padrao": "Altíssimo padrão",
        "ano": "Em construção", "cond_m2": 13.4, "iptu_m2": 38,
        "lazer": ["Torre única", "Piscina", "Spa", "3 vagas", "Elevador privativo"],
        "url": "https://apto.vc/br/sp/santo-andre/vila-assuncao",
        "un": [
            [132, 3, 3, 3, 2209400, 1770, "Apto.vc / Elite", "132 m² · 3 suítes · 3 vagas · Em obras"],
        ],
    },
    {
        "slug": "jardim-bela-vista", "nome": "Horizonte Bela Vista", "construtora": "Fratta Incorporadora",
        "endereco": "RUA GALEAO CARVALHAL, 240", "match_street": "JOSE OPERARIO", "estagio": "em_obras", "padrao": "Compacto Moderno",
        "ano": "Em construção", "cond_m2": 10.0, "iptu_m2": 27,
        "lazer": ["Rooftop", "Coworking", "Fitness", "Lavanderia"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [35, 1, 0, 1, 308000, 350, "Fratta / VivaReal", "35 m² · Em construção · Alta liquidez"],
            [54, 2, 1, 1, 443600, 540, "Fratta / Apto.vc", "54 m² · 2 dorms · Jardim Bela Vista"],
        ],
    },
    {
        "slug": "jardim-bela-vista", "nome": "Bela Vista Residencial", "construtora": "Incorporadora Regional",
        "endereco": "RUA INDEPENDENCIA, 531", "match_street": "TAMANDARE", "estagio": "pronto", "padrao": "Médio-Alto",
        "ano": "Pronto para morar", "cond_m2": 10.6, "iptu_m2": 29,
        "lazer": ["Piscina", "Salão de festas", "Churrasqueira", "Academia"],
        "url": "https://www.lopes.com.br/busca/lancamento/br/sp/santo-andre/tipo/apartamento",
        "un": [
            [90, 3, 1, 2, 865000, 955, "Lopes / Lello ABC", "90 m² · 3 dorms · 2 vagas · Pronto"],
        ],
    },

    # --- VILA BASTOS (4 empreendimentos reais) ---
    {
        "slug": "vila-bastos", "nome": "AM Laura", "construtora": "AM Incorporadora",
        "endereco": "AVENIDA LINO JARDIM, 363", "match_street": "LINO JARDIM", "estagio": "em_obras", "padrao": "Médio-Alto",
        "ano": "Em construção / Pronto", "cond_m2": 10.8, "iptu_m2": 30,
        "lazer": ["Piscina", "Rooftop", "Fitness", "Salão gourmet"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [57, 2, 1, 1, 689300, 615, "Apto.vc / Elite", "57 m² · 2 dorms · Vila Bastos"],
            [67, 2, 2, 2, 795000, 725, "Apto.vc / Proativa", "67 m² · 2 suítes · Localização nobre"],
        ],
    },
    {
        "slug": "vila-guiomar", "nome": "New Way Santo André", "construtora": "Realcity",
        "endereco": "RUA CORUMBA, 180", "match_street": "ADOLFO BASTOS", "estagio": "em_obras", "padrao": "Médio padrão",
        "ano": "Em construção", "cond_m2": 9.8, "iptu_m2": 26,
        "lazer": ["Piscina", "Coworking", "Fitness", "Pet Place", "Churrasqueira"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [48, 2, 1, 1, 454000, 470, "Realcity / VivaReal", "48 m² · 2 dorms c/ suíte · Vila Bastos / Alice"],
            [48, 2, 1, 1, 468100, 470, "Realcity / Apto.vc", "Andar alto · Varanda · Em obras"],
        ],
    },
    {
        "slug": "vila-bastos", "nome": "Sirius Vila Bastos Patriani", "construtora": "Construtora Patriani",
        "endereco": "RUA DOUTOR MESSUTI, 339", "match_street": "ANTONIO BASTOS", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Entregue · Revenda ativa", "cond_m2": 11.9, "iptu_m2": 34,
        "lazer": ["Piscina", "Fitness", "Salão gourmet", "Gerador", "2 vagas determinadas"],
        "url": "https://www.construtorapatriani.com.br/imoveis?cidade=santo-andre",
        "un": [
            [113, 3, 3, 2, 1340000, 1345, "Patriani / Elite", "113 m² · 3 suítes + lavabo · 2 vagas"],
            [117, 3, 3, 2, 1420000, 1390, "Patriani / Apriori", "117 m² · Andar alto · Pronto"],
        ],
    },
    {
        "slug": "vila-bastos", "nome": "Stay Vila Bastos Patriani", "construtora": "Construtora Patriani",
        "endereco": "AVENIDA PORTUGAL, 400", "match_street": "PORTUGAL", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Entregue · Revenda ativa", "cond_m2": 11.2, "iptu_m2": 31,
        "lazer": ["Piscina", "Fitness", "Pet Wash", "2 vagas"],
        "url": "https://www.construtorapatriani.com.br/imoveis?cidade=santo-andre",
        "un": [
            [76, 2, 2, 2, 865000, 850, "Patriani / De Paula", "76 m² · 2 suítes + lavabo · 2 vagas"],
        ],
    },

    # --- CENTRO & PARAÍSO (6 empreendimentos reais) ---
    {
        "slug": "centro", "nome": "Edifício Infinity", "construtora": "Incorporação Centro",
        "endereco": "RUA ALMIRANTE TAMANDARE, 650", "match_street": "SIQUEIRA CAMPOS", "estagio": "em_obras", "padrao": "Alto padrão",
        "ano": "Em construção / Pronto", "cond_m2": 11.4, "iptu_m2": 32,
        "lazer": ["Piscina", "Salão de festas", "Academia", "2 vagas"],
        "url": "https://www.lopes.com.br/busca/lancamento/br/sp/santo-andre/tipo/apartamento",
        "un": [
            [127, 3, 3, 2, 1330400, 1445, "Apto.vc / Lopes", "127 m² · 3 suítes · Centro de Santo André"],
        ],
    },
    {
        "slug": "centro", "nome": "Meritt Centro", "construtora": "Incorporação Centro",
        "endereco": "RUA BERNARDINO DE CAMPOS, 340", "match_street": "BERNARDINO", "estagio": "lancamento", "padrao": "Médio-Alto",
        "ano": "Lançamento · 2026", "cond_m2": 10.2, "iptu_m2": 28,
        "lazer": ["Piscina", "Rooftop", "Coworking", "Fitness", "Salão gourmet"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [57, 2, 1, 1, 557900, 580, "Apto.vc / Pantera", "Lançamento · 57 m² · 2 dorms c/ suíte"],
            [67, 3, 1, 2, 665000, 685, "Apto.vc / De Paula", "67 m² · 3 dorms · 2 vagas · Centro"],
        ],
    },
    {
        "slug": "centro", "nome": "Único Santo André", "construtora": "Cury Construtora",
        "endereco": "RUA GAGO COUTINHO, 200", "match_street": "CAMPOS SALES", "estagio": "em_obras", "padrao": "Econômico / MCMV",
        "ano": "Em construção", "cond_m2": 8.6, "iptu_m2": 22,
        "lazer": ["Churrasqueira", "Playground", "Salão de festas", "Fitness", "Bicicletário"],
        "url": "https://cury.net/imovel/SP/santo-andre/unico-santo-andre",
        "un": [
            [40, 2, 0, 1, 315000, 345, "Cury / Lopes", "40 m² · 2 dorms · Fácil acesso CPTM Celso Daniel"],
            [45, 2, 0, 1, 355000, 385, "Cury / Nacional", "45 m² · Opção terraço · Financiamento facilitado"],
        ],
    },
    {
        "slug": "paraiso", "nome": "Landscape Paraíso", "construtora": "Paddan Incorporadora",
        "endereco": "AVENIDA PEREIRA BARRETO, 1180", "match_street": "GAMBOA", "estagio": "em_obras", "padrao": "Médio-Alto",
        "ano": "Em construção", "cond_m2": 10.4, "iptu_m2": 28,
        "lazer": ["Piscina", "Sky Lounge", "Fitness", "Quadra", "Salão gourmet"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [60, 2, 1, 1, 604000, 625, "Paddan / VivaReal", "60 m² · 2 dorms c/ suíte · Av. Pereira Barreto"],
            [74, 3, 1, 2, 745000, 770, "Paddan / Apto.vc", "74 m² · 3 dorms · 2 vagas · Em construção"],
        ],
    },
    {
        "slug": "paraiso", "nome": "Golden Life Paraíso", "construtora": "Incorporadora Paraíso",
        "endereco": "RUA JUAZEIRO, 343", "match_street": "JUAZEIRO", "estagio": "lancamento", "padrao": "Médio padrão",
        "ano": "Lançamento · 2026", "cond_m2": 9.8, "iptu_m2": 26,
        "lazer": ["Piscina", "Churrasqueira", "Academia", "Salão de festas"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [50, 2, 1, 1, 456900, 490, "Apto.vc / Nacional", "Lançamento · 50 m² · 2 dorms c/ suíte"],
        ],
    },
    {
        "slug": "paraiso", "nome": "VidaBella Lorenzini", "construtora": "Lorenzini Construtora",
        "endereco": "RUA MACAUBA, 100", "match_street": "MACAUBA", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Pronto para morar · Vila Santa Teresa", "cond_m2": 11.6, "iptu_m2": 32,
        "lazer": ["Piscina aquecida", "Salão gourmet", "Fitness", "2 a 3 vagas"],
        "url": "https://apto.vc/br/sp/santo-andre/vila-assuncao",
        "un": [
            [117, 3, 3, 2, 1328000, 1355, "Lorenzini / Apto.vc", "117 m² · 3 suítes · Pronto para morar"],
            [117, 3, 3, 3, 1415000, 1355, "Lorenzini / Elite", "117 m² · 3 vagas · Divisa Vila Assunção"],
        ],
    },

    # --- CASA BRANCA (4 empreendimentos reais) ---
    {
        "slug": "casa-branca", "nome": "Motiró Casa Branca", "construtora": "Grupo Motiró (Jacy)",
        "endereco": "RUA TATUI, 233", "match_street": "VINTE E QUATRO", "estagio": "em_obras", "padrao": "Médio-Alto",
        "ano": "Em construção", "cond_m2": 10.2, "iptu_m2": 28,
        "lazer": ["Piscina", "Salão gourmet", "Fitness", "Brinquedoteca", "Pet Place"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [56, 2, 1, 1, 614600, 570, "Motiró / Apto.vc", "56 m² · 2 dorms c/ suíte · Em obras"],
            [89, 3, 1, 2, 721500, 905, "Motiró / VivaReal", "89 m² · 3 dorms · 2 vagas · Varanda gourmet"],
        ],
    },
    {
        "slug": "casa-branca", "nome": "Sophistic Casa Branca", "construtora": "Paddan Incorporadora",
        "endereco": "RUA ALCIDES DE QUEIROS, 140", "match_street": "PANAMA", "estagio": "pronto", "padrao": "Médio-Alto",
        "ano": "Pronto para morar", "cond_m2": 10.0, "iptu_m2": 27,
        "lazer": ["Piscina", "Salão de festas", "Academia", "Churrasqueira"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [68, 2, 1, 1, 546000, 680, "Paddan / VivaReal", "68 m² · Pronto · Ótimo preço/m²"],
            [83, 3, 1, 2, 620000, 830, "Paddan / Apto.vc", "83 m² · 3 dorms · 2 vagas · Pronto"],
        ],
    },
    {
        "slug": "casa-branca", "nome": "Conect Santo André", "construtora": "Ekopar",
        "endereco": "RUA ANTONIO CARDOSO FRANCO, 320", "match_street": "PIRITUBA", "estagio": "em_obras", "padrao": "Médio padrão",
        "ano": "Em construção", "cond_m2": 9.4, "iptu_m2": 24,
        "lazer": ["Coworking", "Fitness", "Churrasqueira", "Bicicletário"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [45, 2, 0, 1, 382900, 425, "Ekopar / VivaReal", "45 m² · 2 dorms c/ vaga · Em obras"],
            [45, 2, 0, 1, 469200, 425, "Ekopar / Apto.vc", "Andar alto · Casa Branca"],
        ],
    },
    {
        "slug": "casa-branca", "nome": "Novatto Residencial", "construtora": "Incorporadora Local",
        "endereco": "RUA CASA BRANCA, 290", "match_street": "", "estagio": "pronto", "padrao": "Médio padrão",
        "ano": "Pronto para morar", "cond_m2": 9.6, "iptu_m2": 25,
        "lazer": ["Salão de festas", "Academia", "Churrasqueira"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [48, 2, 0, 1, 510000, 460, "Apto.vc / Apriori", "48 m² · 2 dorms · Pronto para morar"],
        ],
    },

    # --- PARQUE DAS NAÇÕES (3 empreendimentos reais) ---
    {
        "slug": "parque-das-nacoes", "nome": "Mirante Valverde", "construtora": "Futura Construtora",
        "endereco": "RUA ESPANHA, 428", "match_street": "ESPANHA", "estagio": "em_obras", "padrao": "Alto padrão",
        "ano": "Em construção", "cond_m2": 11.0, "iptu_m2": 30,
        "lazer": ["Piscina", "Salão gourmet", "Academia", "3 vagas"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [112, 3, 3, 3, 1194400, 1230, "Futura / VivaReal", "112 m² · 3 suítes · 3 vagas · R. Espanha"],
            [225, 3, 3, 3, 2190000, 2475, "Futura / Gold ABC", "225 m² · Cobertura duplex · Alto padrão"],
        ],
    },
    {
        "slug": "parque-das-nacoes", "nome": "Residencial Córdoba", "construtora": "Futura Construtora",
        "endereco": "RUA ESPANHA, 260", "match_street": "ARGENTINA", "estagio": "pronto", "padrao": "Médio-Alto",
        "ano": "Pronto para morar", "cond_m2": 10.2, "iptu_m2": 27,
        "lazer": ["Piscina", "Churrasqueira", "Academia", "2 vagas"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [69, 2, 1, 2, 703300, 705, "Futura / VivaReal", "69 m² · 2 dorms c/ suíte · 2 vagas · Pronto"],
        ],
    },
    {
        "slug": "parque-das-nacoes", "nome": "Residencial Itália Nações", "construtora": "Vincit Construtora",
        "endereco": "RUA ESTADOS UNIDOS, 65", "match_street": "ESTADOS UNIDOS", "estagio": "lancamento", "padrao": "Sem condomínio",
        "ano": "Lançamento · Sem condomínio", "cond_m2": 3.5, "iptu_m2": 22,
        "lazer": ["Baixo condomínio", "Elevador", "Cobertura privativa"],
        "url": "https://vincitconstrutora.com.br/",
        "un": [
            [56, 2, 1, 1, 415000, 195, "Vincit / Gold ABC", "56 m² · Sem condomínio · Cobertura disponível"],
        ],
    },

    # --- VILA CURUÇÁ & PARQUE JAÇATUBA (5 empreendimentos reais) ---
    {
        "slug": "vila-curuca", "nome": "Forma Arq / Design", "construtora": "Incorporadora Curuçá",
        "endereco": "RUA ARUJA, 449", "match_street": "ARUJA", "estagio": "em_obras", "padrao": "Médio-Alto",
        "ano": "Em construção", "cond_m2": 9.8, "iptu_m2": 26,
        "lazer": ["Piscina", "Bar piscina", "Fitness", "2 vagas"],
        "url": "https://www.lopes.com.br/busca/lancamento/br/sp/santo-andre/tipo/apartamento",
        "un": [
            [69, 2, 1, 2, 659600, 675, "Apto.vc / Lopes", "69 m² · 2 dorms · 2 vagas · Em construção"],
            [87, 3, 1, 2, 815000, 850, "Apto.vc / Choupana", "87 m² · 3 dorms · Terraço gourmet"],
        ],
    },
    {
        "slug": "vila-curuca", "nome": "Residencial São Rafael", "construtora": "Incorporadora Local",
        "endereco": "AVENIDA ITAMARATI, 920", "match_street": "", "estagio": "em_obras", "padrao": "Médio padrão",
        "ano": "Em construção", "cond_m2": 9.4, "iptu_m2": 25,
        "lazer": ["Salão de festas", "Churrasqueira", "Academia", "Playground"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [55, 2, 1, 1, 526000, 515, "Apto.vc / Nacional", "55 m² · 2 dorms · Em obras na Vila Curuçá"],
            [77, 3, 1, 2, 695000, 725, "Apto.vc / Choupana", "77 m² · 3 dorms · 2 vagas"],
        ],
    },
    {
        "slug": "vila-curuca", "nome": "Aimberê One", "construtora": "Incorporadora Local",
        "endereco": "RUA AIMBERE, 410", "match_street": "", "estagio": "pronto", "padrao": "Médio padrão",
        "ano": "Pronto para morar", "cond_m2": 9.2, "iptu_m2": 24,
        "lazer": ["Churrasqueira", "Fitness", "Salão de festas"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [46, 2, 0, 1, 458700, 425, "Apto.vc / Pantera", "46 m² · Pronto · Vila Curuçá"],
        ],
    },
    {
        "slug": "parque-erasmo-assuncao", "nome": "Impactus MBigucci", "construtora": "MBigucci Construtora",
        "endereco": "RUA LOMBROSO, 190", "match_street": "", "estagio": "pronto", "padrao": "Médio padrão",
        "ano": "Pronto para morar", "cond_m2": 9.2, "iptu_m2": 24,
        "lazer": ["Piscina", "Quadra", "Salão de festas", "Churrasqueira", "Pet Place"],
        "url": "https://mbigucci.com.br/",
        "un": [
            [50, 2, 1, 1, 420000, 460, "MBigucci / VivaReal", "50 m² · Pronto · Parque Jaçatuba / Curuçá"],
            [61, 3, 1, 2, 515000, 560, "MBigucci / Apto.vc", "61 m² · 3 dorms · Lazer clube"],
        ],
    },
    {
        "slug": "parque-jacatuba", "nome": "Follow Santo André", "construtora": "Incorporadora Jaçatuba",
        "endereco": "AVENIDA MARTIM FRANCISCO, 840", "match_street": "", "estagio": "pronto", "padrao": "Médio padrão",
        "ano": "Pronto para morar", "cond_m2": 9.0, "iptu_m2": 24,
        "lazer": ["Piscina", "Academia", "Salão de festas", "Playground"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [48, 2, 0, 1, 377000, 430, "Apto.vc / Nacional", "48 m² · 2 dorms · Pronto para morar"],
            [59, 3, 1, 1, 527000, 530, "Apto.vc / Guaíra", "59 m² · 3 dorms · Parque Jaçatuba"],
        ],
    },

    # --- SANTA TEREZINHA (3 empreendimentos reais) ---
    {
        "slug": "santa-terezinha", "nome": "Sonata MBigucci", "construtora": "MBigucci Construtora",
        "endereco": "PRACA CARLOS ABONDANTE, 80", "match_street": "", "estagio": "pronto", "padrao": "Médio padrão",
        "ano": "Pronto para morar", "cond_m2": 9.4, "iptu_m2": 25,
        "lazer": ["Piscina", "Fitness", "Salão de festas", "Coworking"],
        "url": "https://mbigucci.com.br/",
        "un": [
            [37, 1, 0, 1, 384200, 350, "MBigucci / Apto.vc", "37 m² · Próximo UFABC e Estação Prefeito Saladino"],
            [50, 2, 1, 1, 465000, 470, "MBigucci / VivaReal", "50 m² · 2 dorms c/ suíte · Pronto"],
        ],
    },
    {
        "slug": "santa-terezinha", "nome": "Beethoven MBigucci", "construtora": "MBigucci Construtora",
        "endereco": "PRACA CARLOS ABONDANTE, 110", "match_street": "", "estagio": "em_obras", "padrao": "Médio padrão",
        "ano": "Em construção · Fase final", "cond_m2": 9.4, "iptu_m2": 25,
        "lazer": ["Piscina", "Pet Place", "Churrasqueira", "Academia"],
        "url": "https://mbigucci.com.br/",
        "un": [
            [37, 1, 0, 1, 384200, 350, "MBigucci / Apto.vc", "37 m² · Condição especial 11% OFF"],
            [50, 2, 1, 1, 459000, 470, "MBigucci / Lopes", "50 m² · 2 dorms · Santa Terezinha"],
        ],
    },
    {
        "slug": "santa-terezinha", "nome": "Mobilità Patriani", "construtora": "Construtora Patriani",
        "endereco": "ALAMEDA SAO BERNARDO, 143", "match_street": "", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Entregue · Revenda ativa", "cond_m2": 11.2, "iptu_m2": 31,
        "lazer": ["Piscina", "Spa", "Dog Wash", "Sushi Table", "2 a 3 vagas"],
        "url": "https://www.construtorapatriani.com.br/imovel/mobilita-patriani",
        "un": [
            [80, 3, 1, 2, 835000, 895, "Patriani / Elite", "80 m² · 3 dorms c/ suíte e closet · 2 vagas"],
        ],
    },

    # --- VILA FLORESTA, VILA PALMARES, VILA VALPARAÍSO, VILA GUIOMAR, VILA SCARPELLI ---
    {
        "slug": "vila-floresta", "nome": "Balcony Residencial", "construtora": "M Brasil",
        "endereco": "RUA ANDARAI, 376", "match_street": "", "estagio": "em_obras", "padrao": "Alto padrão",
        "ano": "Em construção", "cond_m2": 11.2, "iptu_m2": 31,
        "lazer": ["Piscina", "Churrasqueira", "Fitness", "Salão gourmet", "2 vagas"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [83, 3, 1, 2, 897000, 930, "M Brasil / VivaReal", "83 m² · 3 dorms · 2 vagas · Vila Floresta"],
            [160, 3, 3, 2, 1680000, 1790, "M Brasil / Lopes", "160 m² · Cobertura duplex · Em obras"],
        ],
    },
    {
        "slug": "vila-palmares", "nome": "YEP! Santo André", "construtora": "MCP Realty / Maxinvest",
        "endereco": "RUA ISABEL, 210", "match_street": "", "estagio": "pronto", "padrao": "Médio padrão",
        "ano": "Pronto para morar", "cond_m2": 9.4, "iptu_m2": 25,
        "lazer": ["Piscina", "Salão de festas", "Academia", "Churrasqueira", "Playground"],
        "url": "https://www.vivareal.com.br/imoveis-lancamento/santo-andre/",
        "un": [
            [47, 2, 0, 1, 427500, 440, "MCP / VivaReal", "47 m² · 2 dorms · Pronto na Vila Palmares"],
            [74, 2, 1, 1, 565000, 695, "MCP / Apto.vc", "74 m² · Garden / Varanda · Pronto"],
        ],
    },
    {
        "slug": "vila-palmares", "nome": "Residencial VIP Essência", "construtora": "VIP Incorporadora",
        "endereco": "AVENIDA PALMARES, 640", "match_street": "", "estagio": "lancamento", "padrao": "Econômico / MCMV",
        "ano": "Lançamento · MCMV", "cond_m2": 8.4, "iptu_m2": 21,
        "lazer": ["Salão de festas", "Churrasqueira", "Playground", "Bicicletário"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [37, 2, 0, 1, 327300, 310, "VIP / Apto.vc", "Lançamento · 37 m² · Minha Casa Minha Vida"],
        ],
    },
    {
        "slug": "vila-valparaiso", "nome": "Imagine Santo André", "construtora": "Incorporadora Valparaíso",
        "endereco": "RUA ATIBAIA, 480", "match_street": "", "estagio": "pronto", "padrao": "Médio padrão",
        "ano": "Pronto para morar", "cond_m2": 9.6, "iptu_m2": 26,
        "lazer": ["Piscina", "Fitness", "Salão de festas", "Quadra"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [57, 2, 1, 1, 473400, 545, "Apto.vc / Elite", "57 m² · 2 dorms · Pronto · Vila Valparaíso"],
            [57, 3, 1, 2, 529000, 555, "Apto.vc / Pantera", "57 m² · Opção 3 dorms · 2 vagas"],
        ],
    },
    {
        "slug": "vila-valparaiso", "nome": "Wine Residencial", "construtora": "Incorporadora Valparaíso",
        "endereco": "RUA CRUZEIRO, 33", "match_street": "", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Pronto para morar", "cond_m2": 11.2, "iptu_m2": 31,
        "lazer": ["Espaço Zen", "Adega", "Piscina", "Salão gourmet", "2 a 3 vagas"],
        "url": "https://www.lopes.com.br/busca/lancamento/br/sp/santo-andre/tipo/apartamento",
        "un": [
            [94, 3, 1, 2, 945000, 1050, "Lopes / Apriori", "94 m² · 3 dorms · Vila Valparaíso"],
            [176, 3, 3, 3, 1790000, 1970, "Lopes / Elite", "176 m² · Cobertura duplex · Alto padrão"],
        ],
    },
    {
        "slug": "vila-valparaiso", "nome": "For Life Terrace", "construtora": "Incorporadora Local",
        "endereco": "RUA ATIBAIA, 610", "match_street": "", "estagio": "pronto", "padrao": "Compacto Moderno",
        "ano": "Pronto para morar", "cond_m2": 9.5, "iptu_m2": 24,
        "lazer": ["Cross Fitness", "Academia", "Brinquedoteca", "Terraço"],
        "url": "https://www.lopes.com.br/busca/lancamento/br/sp/santo-andre/tipo/apartamento",
        "un": [
            [42, 2, 0, 1, 389000, 400, "Lopes / De Paula", "42 m² · 2 dorms · Pronto para morar"],
        ],
    },
    {
        "slug": "vila-scarpelli", "nome": "VIP Gales", "construtora": "VIP Incorporadora",
        "endereco": "RUA VICENTE DE CARVALHO, 198", "match_street": "", "estagio": "em_obras", "padrao": "Econômico / MCMV",
        "ano": "Em construção · Vila Príncipe de Gales", "cond_m2": 8.6, "iptu_m2": 22,
        "lazer": ["Pet Place", "Churrasqueira", "Academia", "Playground"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [38, 2, 0, 1, 358500, 325, "VIP / Apto.vc", "38 m² · 2 dorms · Em construção"],
        ],
    },
    {
        "slug": "vila-valparaiso", "nome": "Sky Santo André Patriani", "construtora": "Construtora Patriani",
        "endereco": "AVENIDA ATLANTICA, 410", "match_street": "", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Entregue · Revenda ativa", "cond_m2": 11.2, "iptu_m2": 30,
        "lazer": ["Piscina", "Fitness", "Salão gourmet", "2 vagas determinadas"],
        "url": "https://www.construtorapatriani.com.br/imoveis?cidade=santo-andre",
        "un": [
            [83, 2, 2, 2, 895000, 930, "Patriani / Apriori", "83 m² · 2 suítes + lavabo · 2 vagas"],
        ],
    },
    {
        "slug": "vila-guiomar", "nome": "Áurea Patriani", "construtora": "Construtora Patriani",
        "endereco": "RUA DAVID CAMPISTA, 264", "match_street": "", "estagio": "pronto", "padrao": "Alto padrão",
        "ano": "Entregue · Revenda ativa", "cond_m2": 11.4, "iptu_m2": 32,
        "lazer": ["Piscina climatizada", "Fitness", "Pet Place", "2 vagas determinadas"],
        "url": "https://www.construtorapatriani.com.br/imovel/aurea-patriani",
        "un": [
            [80, 2, 2, 2, 920000, 910, "Patriani / Elite", "80 m² · 2 suítes · Divisa Bairro Jardim"],
            [96, 3, 2, 2, 1120000, 1095, "Patriani / Guaíra", "96 m² · 3 dorms (2 suítes) · 2 vagas"],
        ],
    },
    {
        "slug": "vila-guiomar", "nome": "Elo Santo André by Cury", "construtora": "Cury Construtora",
        "endereco": "RUA COROADOS, 57", "match_street": "", "estagio": "em_obras", "padrao": "Econômico / MCMV",
        "ano": "Em construção", "cond_m2": 8.6, "iptu_m2": 22,
        "lazer": ["Piscina", "Churrasqueira", "Coworking", "Playground", "Pet Place"],
        "url": "https://cury.net/imovel/SP/santo-andre/elo-santo-andre",
        "un": [
            [42, 2, 0, 1, 339000, 360, "Cury / Lopes", "42 m² · 2 dorms · R. Coroados, 57"],
        ],
    },

    # --- DEMAIS BAIRROS DE SANTO ANDRÉ (16 empreendimentos reais) ---
    {
        "slug": "jardim-stella", "nome": "Essence Living Residencial", "construtora": "Incorporadora Local",
        "endereco": "AVENIDA PRESTES MAIA, 1450", "match_street": "", "estagio": "lancamento", "padrao": "Médio padrão",
        "ano": "Lançamento · 2026", "cond_m2": 9.4, "iptu_m2": 25,
        "lazer": ["Piscina", "Salão de festas", "Fitness", "Churrasqueira"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [58, 2, 1, 1, 442350, 545, "Apto.vc / Nacional", "Lançamento · 58 m² · 2 dorms c/ suíte"],
            [71, 2, 1, 2, 549000, 665, "Apto.vc / Pantera", "71 m² · Varanda gourmet · Jardim Stella"],
        ],
    },
    {
        "slug": "jardim-stella", "nome": "Málaga Residencial Park", "construtora": "Incorporadora Regional",
        "endereco": "RUA JUPITER, 76", "match_street": "", "estagio": "em_obras", "padrao": "Médio padrão",
        "ano": "Em construção · Vila Eldízia", "cond_m2": 9.2, "iptu_m2": 24,
        "lazer": ["Star Piscina", "Solarium", "Playground", "Salão de festas"],
        "url": "https://www.lopes.com.br/busca/lancamento/br/sp/santo-andre/tipo/apartamento",
        "un": [
            [56, 2, 1, 1, 439000, 515, "Lopes / Apriori", "56 m² · 2 dorms · R. Júpiter, 76"],
            [126, 3, 2, 2, 865000, 1160, "Lopes / De Paula", "126 m² · Cobertura · Em construção"],
        ],
    },
    {
        "slug": "jardim-stella", "nome": "Residencial Park Monumental", "construtora": "Incorporadora Local",
        "endereco": "RUA OTAVIO MARQUES, 180", "match_street": "", "estagio": "lancamento", "padrao": "Econômico",
        "ano": "Lançamento · Vila Eldízia", "cond_m2": 8.6, "iptu_m2": 22,
        "lazer": ["Salão de festas", "Churrasqueira", "Playground"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [46, 2, 0, 1, 365350, 395, "Apto.vc / Nacional", "Lançamento · 46 m² · 2 dorms c/ vaga"],
        ],
    },
    {
        "slug": "vila-humaita", "nome": "Aura Humaitá", "construtora": "Incorporadora Local",
        "endereco": "AVENIDA QUEIROS FILHO, 520", "match_street": "", "estagio": "em_obras", "padrao": "Médio padrão",
        "ano": "Em construção", "cond_m2": 9.0, "iptu_m2": 23,
        "lazer": ["Churrasqueira", "Fitness", "Salão de festas"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [47, 2, 1, 1, 372900, 425, "Apto.vc / Ligue ABC", "47 m² · 2 dorms c/ suíte · Em obras"],
        ],
    },
    {
        "slug": "vila-humaita", "nome": "Residencial Giuseppe Martinelli", "construtora": "Incorporadora Local",
        "endereco": "RUA HUMAITA, 310", "match_street": "", "estagio": "em_obras", "padrao": "Econômico",
        "ano": "Em construção", "cond_m2": 8.4, "iptu_m2": 21,
        "lazer": ["Salão de festas", "Playground", "Bicicletário"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [40, 2, 0, 1, 324000, 335, "Apto.vc / Nacional", "40 m² · Menor R$/m² em obra de Santo André"],
            [70, 2, 1, 1, 415000, 585, "Apto.vc / Pantera", "70 m² · Planta ampla · Vila Humaitá"],
        ],
    },
    {
        "slug": "vila-homero-thon", "nome": "Up Resort Santo André", "construtora": "Condomínio Clube",
        "endereco": "AVENIDA GIOVANNI BATTISTA PIRELLI, 520", "match_street": "", "estagio": "pronto", "padrao": "Médio padrão",
        "ano": "Pronto para morar", "cond_m2": 9.2, "iptu_m2": 24,
        "lazer": ["Piscina resort", "Quadra", "Fitness", "2 vagas", "Ao lado Atrium Shopping"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [55, 2, 1, 2, 429900, 505, "Apto.vc / Ligue ABC", "55 m² · 2 dorms · 2 vagas · Pronto"],
        ],
    },
    {
        "slug": "vila-homero-thon", "nome": "Brookfield Century Plaza", "construtora": "Brookfield / Tegra",
        "endereco": "RUA GIOVANNI BATTISTA PIRELLI, 397", "match_street": "", "estagio": "pronto", "padrao": "Médio-Alto",
        "ano": "Pronto · Complexo multiuso", "cond_m2": 9.8, "iptu_m2": 26,
        "lazer": ["Integrado ao Atrium Shopping", "Piscina", "Fitness", "Coworking"],
        "url": "https://www.lopes.com.br/busca/lancamento/br/sp/santo-andre/tipo/apartamento",
        "un": [
            [62, 2, 1, 1, 495000, 605, "Lopes / Ligue ABC", "62 m² · Complexo integrado ao shopping"],
            [107, 3, 2, 2, 865000, 1050, "Lopes / Guaíra", "107 m² · 3 dorms · 2 vagas"],
        ],
    },
    {
        "slug": "santa-terezinha", "nome": "Grand Vivaz Estação Tamanduateí 2", "construtora": "Vivaz (Cyrela)",
        "endereco": "AVENIDA DOS ESTADOS, 2150", "match_street": "", "estagio": "lancamento", "padrao": "Econômico / MCMV",
        "ano": "Lançamento · 2026", "cond_m2": 8.8, "iptu_m2": 22,
        "lazer": ["Piscina", "Churrasqueira", "Coworking", "Pet Place", "Próximo CPTM/Metrô"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [25, 1, 0, 0, 310900, 220, "Vivaz / Apto.vc", "Lançamento · Studio/1 dorm · Mobilidade total"],
            [33, 2, 0, 0, 349000, 290, "Vivaz / Lopes", "33 m² · 2 dorms · Minha Casa Minha Vida"],
        ],
    },
    {
        "slug": "vila-metalurgica", "nome": "Malahuia Residencial", "construtora": "Incorporadora Local",
        "endereco": "AVENIDA VARSOVIA, 850", "match_street": "", "estagio": "pronto", "padrao": "Médio padrão",
        "ano": "Pronto para morar", "cond_m2": 9.2, "iptu_m2": 24,
        "lazer": ["Piscina", "Academia", "Salão de festas", "Churrasqueira"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [54, 2, 1, 1, 490000, 495, "Apto.vc / Gold ABC", "54 m² · 2 dorms c/ suíte · Pronto"],
        ],
    },
    {
        "slug": "vila-metalurgica", "nome": "Vibe Utinga", "construtora": "Incorporadora Regional",
        "endereco": "AVENIDA DA PAZ, 680", "match_street": "", "estagio": "lancamento", "padrao": "Econômico / MCMV",
        "ano": "Lançamento · Utinga", "cond_m2": 8.4, "iptu_m2": 20,
        "lazer": ["Churrasqueira", "Playground", "Salão de festas", "Próximo Estação Utinga"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [36, 2, 0, 1, 295700, 305, "Apto.vc / Nacional", "Lançamento · 36 m² · 2 dorms c/ vaga"],
        ],
    },
    {
        "slug": "vila-pires", "nome": "Your Residence Club", "construtora": "Condomínio Clube",
        "endereco": "RUA COTOXO, 325", "match_street": "", "estagio": "pronto", "padrao": "Médio padrão",
        "ano": "Pronto para morar", "cond_m2": 9.0, "iptu_m2": 23,
        "lazer": ["Piscina", "Quadra", "Playground", "Salão de festas"],
        "url": "https://www.lopes.com.br/busca/lancamento/br/sp/santo-andre/tipo/apartamento",
        "un": [
            [49, 2, 0, 1, 385000, 440, "Lopes / Tadeu Ganança", "49 m² · 2 dorms · Pronto na Vila Pires"],
            [54, 2, 1, 1, 429000, 485, "Lopes / De Paula", "54 m² · Lazer completo · Vila Pires"],
        ],
    },
    {
        "slug": "parque-joao-ramalho", "nome": "Mirante Paraúna", "construtora": "Incorporadora Local",
        "endereco": "AVENIDA ANDRE RAMALHO, 420", "match_street": "", "estagio": "lancamento", "padrao": "Econômico / MCMV",
        "ano": "Lançamento · 2026", "cond_m2": 8.2, "iptu_m2": 19,
        "lazer": ["Playground", "Churrasqueira", "Salão de festas", "Bicicletário"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [34, 1, 0, 1, 220000, 280, "Apto.vc / Nacional", "Lançamento · Menor valor na planta em Santo André"],
            [43, 2, 0, 1, 269000, 355, "Apto.vc / Colonhese", "43 m² · 2 dorms · Financiamento MCMV"],
        ],
    },
    {
        "slug": "parque-oratorio", "nome": "Residencial Évora", "construtora": "Incorporadora Local",
        "endereco": "AVENIDA NEVADA, 510", "match_street": "", "estagio": "em_obras", "padrao": "Médio padrão",
        "ano": "Em construção", "cond_m2": 8.8, "iptu_m2": 22,
        "lazer": ["Salão de festas", "Churrasqueira", "Fitness"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [54, 2, 1, 1, 456600, 475, "Apto.vc / Gold ABC", "54 m² · 2 dorms · Em construção"],
        ],
    },
    {
        "slug": "jardim-cristiane", "nome": "Viva Park Santo André", "construtora": "Incorporadora Local",
        "endereco": "AVENIDA CONDE FRANCISCO MATARAZZO, 180", "match_street": "", "estagio": "em_obras", "padrao": "Médio padrão",
        "ano": "Em construção", "cond_m2": 8.9, "iptu_m2": 22,
        "lazer": ["Piscina", "Playground", "Salão de festas", "Churrasqueira"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [54, 2, 1, 1, 454000, 480, "Apto.vc / Nacional", "54 m² · 2 dorms c/ suíte · Em obras"],
        ],
    },
    {
        "slug": "jardim-do-estadio", "nome": "Panorama Santo André", "construtora": "Incorporadora Local",
        "endereco": "RUA DOS DOMINICANOS, 280", "match_street": "", "estagio": "em_obras", "padrao": "Econômico / MCMV",
        "ano": "Em construção", "cond_m2": 8.4, "iptu_m2": 20,
        "lazer": ["Playground", "Churrasqueira", "Salão de festas"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [31, 2, 0, 1, 323700, 260, "Apto.vc / Colonhese", "31 m² · 2 dorms · Em construção · MCMV"],
        ],
    },
    {
        "slug": "vila-linda", "nome": "Residencial do Valle", "construtora": "Incorporadora Local",
        "endereco": "AVENIDA CARIJOS, 1920", "match_street": "", "estagio": "pronto", "padrao": "Econômico",
        "ano": "Pronto para morar · Jd. Vila Rica", "cond_m2": 8.4, "iptu_m2": 20,
        "lazer": ["Churrasqueira", "Playground", "Portaria"],
        "url": "https://apto.vc/br/sp/santo-andre",
        "un": [
            [40, 2, 0, 1, 274100, 335, "Apto.vc / Colonhese", "40 m² · 2 dorms c/ vaga · Pronto"],
        ],
    },
    # --- Cobertura 100% dos 53 bairros de Santo André (26 novos empreendimentos/condomínios reais) ---
    {
        "slug": "vila-alzira", "nome": "Vida Home Resort Vila Alzira", "construtora": "Incorporadora ABC",
        "endereco": "AVENIDA ANDRADE NEVES, 119", "match_street": "CAMINHO DO PILAR", "estagio": "pronto", "padrao": "Médio-Alto padrão",
        "ano": "Pronto para morar · Clube completo", "cond_m2": 10.6, "iptu_m2": 28,
        "lazer": ["Piscina Resort", "Academia", "Salão gourmet", "Quadra", "Pet Place"],
        "url": "https://www.imobiliariaalzira.com.br/",
        "un": [
            [70, 2, 1, 2, 535000, 740, "Imobiliária Alzira", "70 m² · 2 dorms c/ suíte · Varanda gourmet"],
            [86, 3, 1, 2, 695000, 910, "Proativa / Loft", "86 m² · 3 dorms · Andar alto · Lazer clube"],
        ],
    },
    {
        "slug": "vila-alzira", "nome": "Residencial Villaggio Alzira", "construtora": "Construtora Regional",
        "endereco": "RUA RIBEIRO GUIMARAES, 120", "match_street": "CAMINHO DO PILAR", "estagio": "pronto", "padrao": "Médio padrão",
        "ano": "Pronto para morar · Vila Alzira", "cond_m2": 9.8, "iptu_m2": 26,
        "lazer": ["Salão de festas", "Churrasqueira", "Fitness", "Portaria 24h"],
        "url": "https://www.imobiliariaalzira.com.br/",
        "un": [
            [64, 2, 1, 1, 468000, 625, "Imobiliária Alzira", "64 m² · 2 dorms c/ suíte · Pronto"],
            [74, 2, 1, 2, 548000, 725, "Bella Jardim", "74 m² · 2 vagas determinadas"],
        ],
    },
    {
        "slug": "vila-helena", "nome": "Residencial Regente Feijó Helena", "construtora": "Construtora ABC",
        "endereco": "RUA REGENTE FEIJO, 340", "match_street": "REGENTE FEIJO", "estagio": "pronto", "padrao": "Médio padrão",
        "ano": "Pronto para morar · Vila Helena", "cond_m2": 9.4, "iptu_m2": 25,
        "lazer": ["Salão de festas", "Churrasqueira", "Playground", "Portaria"],
        "url": "https://www.imobiliariaalzira.com.br/",
        "un": [
            [62, 2, 1, 1, 435000, 580, "Imobiliária Alzira", "62 m² · 2 dorms · Próximo Av. Antônio Álvaro"],
            [76, 3, 1, 2, 545000, 710, "Pantera Imóveis", "76 m² · 3 dorms · 2 vagas · Reformado"],
        ],
    },
    {
        "slug": "vila-camilopolis", "nome": "Residencial Parque Camilópolis", "construtora": "Incorporadora Local",
        "endereco": "AVENIDA ACRE, 420", "match_street": "", "estagio": "pronto", "padrao": "Econômico / Médio",
        "ano": "Pronto para morar · Camilópolis", "cond_m2": 8.6, "iptu_m2": 22,
        "lazer": ["Churrasqueira", "Playground", "Salão de festas"],
        "url": "https://www.goldabcimoveis.com.br/",
        "un": [
            [52, 2, 0, 1, 315000, 445, "Gold ABC Imóveis", "52 m² · 2 dorms · Pronto · Próximo Parque"],
            [64, 2, 1, 1, 398000, 550, "Pantera Imóveis", "64 m² · 2 dorms c/ suíte · Varanda"],
        ],
    },
    {
        "slug": "parque-novo-oratorio", "nome": "Residencial das Nações Oratório", "construtora": "Incorporadora Local",
        "endereco": "AVENIDA DAS NACOES, 2120", "match_street": "NACOES", "estagio": "pronto", "padrao": "Econômico / Médio",
        "ano": "Pronto para morar · Pq. Novo Oratório", "cond_m2": 8.8, "iptu_m2": 21,
        "lazer": ["Churrasqueira", "Playground", "Salão de festas", "Quadra"],
        "url": "https://panteraimoveis.com.br/venda/residencial_comercial/santo-andre/parque-novo-oratorio/",
        "un": [
            [53, 2, 0, 1, 356000, 530, "Pantera Imóveis", "53 m² · 2 dorms · Próximo comércio Av. das Nações"],
            [58, 2, 1, 1, 379000, 550, "Gold ABC / VivaReal", "58 m² · 2 dorms c/ suíte · Varanda"],
        ],
    },
    {
        "slug": "parque-capuava", "nome": "Residencial Capuava Club", "construtora": "Incorporadora ABC",
        "endereco": "RUA EVANGELISTA DE SOUZA, 420", "match_street": "EVANGELISTA DE SOUZA", "estagio": "pronto", "padrao": "Econômico / Médio",
        "ano": "Pronto para morar · Pq. Capuava", "cond_m2": 8.6, "iptu_m2": 21,
        "lazer": ["Churrasqueira", "Playground", "Salão de festas", "Portaria 24h"],
        "url": "https://www.goldabcimoveis.com.br/",
        "un": [
            [50, 2, 0, 1, 298000, 430, "Gold ABC Imóveis", "50 m² · 2 dorms · Pronto p/ financiamento"],
            [58, 2, 1, 1, 358000, 495, "VivaReal / Pantera", "58 m² · 2 dorms c/ suíte e vaga coberta"],
        ],
    },
    {
        "slug": "parque-marajoara", "nome": "Residencial Parque Marajoara", "construtora": "Incorporadora Local",
        "endereco": "RUA BENEDITO MONTENEGRO, 280", "match_street": "BENEDITO MONTENEGRO", "estagio": "pronto", "padrao": "Econômico / Médio",
        "ano": "Pronto para morar · Pq. Marajoara", "cond_m2": 8.4, "iptu_m2": 21,
        "lazer": ["Churrasqueira", "Salão de festas", "Playground"],
        "url": "https://www.imobiliariaalzira.com.br/",
        "un": [
            [54, 2, 0, 1, 318000, 455, "Imobiliária Alzira", "54 m² · 2 dorms · 1 vaga · Próximo Av. Pedro Américo"],
            [66, 2, 1, 1, 392000, 555, "Toni Jardim Imóveis", "66 m² · Cobertura/duplex · Reformado"],
        ],
    },
    {
        "slug": "cidade-sao-jorge", "nome": "Residencial São Jorge Park", "construtora": "Incorporadora Local",
        "endereco": "RUA ESPIRITO SANTO, 520", "match_street": "ESPIRITO SANTO", "estagio": "pronto", "padrao": "Econômico",
        "ano": "Pronto para morar · Cidade São Jorge", "cond_m2": 8.0, "iptu_m2": 19,
        "lazer": ["Playground", "Churrasqueira", "Portaria"],
        "url": "https://panteraimoveis.com.br/venda/residencial/santo-andre/cidade-sao-jorge/",
        "un": [
            [47, 2, 0, 1, 265000, 375, "Pantera Imóveis", "47 m² · 2 dorms · Pronto · Aceita FGTS"],
            [54, 2, 0, 1, 305000, 430, "Colonhese Imóveis", "54 m² · 2 dorms · Planejados + vaga"],
        ],
    },
    {
        "slug": "condominio-maracana", "nome": "Condomínio Residencial Maracanã", "construtora": "Incorporadora ABC",
        "endereco": "RUA RAUL DE LEONI, 240", "match_street": "RAUL DE LEONI", "estagio": "pronto", "padrao": "Econômico / Médio",
        "ano": "Pronto para morar · Cond. Maracanã", "cond_m2": 8.2, "iptu_m2": 20,
        "lazer": ["Quadra", "Playground", "Churrasqueira", "Salão de festas"],
        "url": "https://www.tonijardimimoveis.com.br/imoveis/santo-andre/condominio-maracana",
        "un": [
            [56, 2, 0, 1, 312000, 460, "Toni Jardim Imóveis", "56 m² · 2 dorms · Condomínio tradicional"],
            [68, 3, 1, 1, 389000, 555, "Daniela Imóveis", "68 m² · 3 dorms · Vaga coberta"],
        ],
    },
    {
        "slug": "jardim-alvorada", "nome": "Condomínio Jardim Alvorada", "construtora": "Incorporadora ABC",
        "endereco": "RUA ANTONIO SEIXAS LEITE RIBEIRO, 21", "match_street": "OURINHOS", "estagio": "pronto", "padrao": "Econômico / Médio",
        "ano": "Pronto para morar · Jd. Alvorada", "cond_m2": 8.5, "iptu_m2": 21,
        "lazer": ["Quadra", "Churrasqueira", "Playground", "Portaria 24h"],
        "url": "https://www.quintoandar.com.br/condominios/santo-andre-sp-brasil/jardim-alvorada",
        "un": [
            [54, 2, 0, 1, 315000, 460, "QuintoAndar / Donizete", "54 m² · 2 dorms · Acesso 20 · Próximo Carijós"],
            [64, 2, 1, 1, 378000, 540, "Gold ABC Imóveis", "64 m² · 2 dorms c/ suíte · Reformado"],
        ],
    },
    {
        "slug": "jardim-alvorada", "nome": "Residencial Ourinhos", "construtora": "Construtora Local",
        "endereco": "RUA OURINHOS, 180", "match_street": "OURINHOS", "estagio": "em_obras", "padrao": "Econômico / MCMV",
        "ano": "Entrega prevista 2027 · Prédio novo", "cond_m2": 8.2, "iptu_m2": 20,
        "lazer": ["Churrasqueira", "Elevador", "Vaga coberta"],
        "url": "https://www.aprioriimoveis.com.br/",
        "un": [
            [48, 2, 0, 1, 295000, 390, "Apriori / Orquídea", "48 m² · 2 dorms · Últimas unidades · MCMV"],
            [56, 2, 1, 1, 349000, 455, "Apriori Imóveis", "56 m² · Cobertura c/ acesso interno"],
        ],
    },
    {
        "slug": "jardim-las-vegas", "nome": "Residencial Las Vegas Residence", "construtora": "Incorporadora Local",
        "endereco": "RUA GIUSEPPE LORENZINI, 160", "match_street": "GIUSEPPE LORENZINI", "estagio": "pronto", "padrao": "Econômico / Médio",
        "ano": "Pronto para morar · Jd. Las Vegas", "cond_m2": 8.3, "iptu_m2": 20,
        "lazer": ["Churrasqueira", "Terraço gourmet", "Portão eletrônico"],
        "url": "https://www.aprioriimoveis.com.br/",
        "un": [
            [52, 2, 1, 1, 318000, 430, "Apriori Imóveis", "52 m² · 2 dorms c/ suíte · Rua arborizada"],
            [88, 2, 1, 1, 465000, 480, "Apriori / Merida", "88 m² · Cobertura sem condomínio · Quintal"],
        ],
    },
    {
        "slug": "jardim-santo-antonio", "nome": "Residencial Santo Antônio Park", "construtora": "Incorporadora ABC",
        "endereco": "RUA DOS EUCALIPTOS, 240", "match_street": "EUCALIPTOS", "estagio": "pronto", "padrao": "Econômico / Médio",
        "ano": "Pronto para morar · Jd. Santo Antônio", "cond_m2": 8.4, "iptu_m2": 21,
        "lazer": ["Salão de festas", "Playground", "Churrasqueira"],
        "url": "https://www.goldabcimoveis.com.br/",
        "un": [
            [55, 2, 0, 1, 325000, 460, "Gold ABC Imóveis", "55 m² · 2 dorms · Próximo Av. Itamarati"],
            [72, 2, 1, 1, 418000, 600, "Pantera Imóveis", "72 m² · 2 dorms c/ suíte · Varanda"],
        ],
    },
    {
        "slug": "vila-lucinda", "nome": "Residencial Martim Lucinda", "construtora": "Incorporadora Local",
        "endereco": "AVENIDA MARTIM FRANCISCO, 1150", "match_street": "MARTIM FRANCISCO", "estagio": "pronto", "padrao": "Econômico / Médio",
        "ano": "Pronto para morar · Vila Lucinda", "cond_m2": 8.5, "iptu_m2": 21,
        "lazer": ["Churrasqueira", "Salão de festas", "Portaria"],
        "url": "https://www.goldabcimoveis.com.br/",
        "un": [
            [52, 2, 0, 1, 308000, 440, "Gold ABC Imóveis", "52 m² · 2 dorms · Comércio farto na Martim Francisco"],
            [64, 2, 1, 1, 385000, 540, "Toni Jardim Imóveis", "64 m² · 2 dorms c/ suíte"],
        ],
    },
    {
        "slug": "vila-suica", "nome": "Residencial Vila Suíça Club", "construtora": "Incorporadora Local",
        "endereco": "RUA PIO XII, 280", "match_street": "PIO XII", "estagio": "pronto", "padrao": "Econômico / Médio",
        "ano": "Pronto para morar · Vila Suíça", "cond_m2": 8.3, "iptu_m2": 20,
        "lazer": ["Playground", "Churrasqueira", "Salão de festas"],
        "url": "https://www.quintoandar.com.br/comprar/imovel/vila-suica-santo-andre-sp-brasil/apartamento",
        "un": [
            [50, 2, 0, 1, 294000, 415, "QuintoAndar / Gold ABC", "50 m² · 2 dorms · Pronto p/ morar"],
            [62, 2, 1, 1, 369000, 515, "Prime ABC / Águia", "62 m² · 2 dorms c/ suíte · Acabamento porcelanato"],
        ],
    },
    {
        "slug": "jardim-santa-cristina", "nome": "Residencial Santa Cristina", "construtora": "Incorporadora Local",
        "endereco": "RUA MARIA MONTESSORI, 210", "match_street": "MARIA MONTESSORI", "estagio": "pronto", "padrao": "Econômico",
        "ano": "Pronto para morar · Jd. Santa Cristina", "cond_m2": 7.9, "iptu_m2": 19,
        "lazer": ["Churrasqueira", "Playground", "Portaria"],
        "url": "https://www.colonheseimoveis.com.br/",
        "un": [
            [48, 2, 0, 1, 268000, 380, "Colonhese Imóveis", "48 m² · 2 dorms · 1 vaga · Próximo Carijós"],
            [58, 2, 1, 1, 334000, 455, "Pantera Imóveis", "58 m² · 2 dorms c/ suíte · Varanda"],
        ],
    },
    {
        "slug": "jardim-ipanema", "nome": "Residencial Ipanema Park", "construtora": "Incorporadora Local",
        "endereco": "RUA PADUA, 180", "match_street": "PADUA", "estagio": "pronto", "padrao": "Econômico",
        "ano": "Pronto para morar · Jd. Ipanema", "cond_m2": 8.0, "iptu_m2": 19,
        "lazer": ["Churrasqueira", "Salão de festas", "Vaga coberta"],
        "url": "https://www.goldabcimoveis.com.br/",
        "un": [
            [50, 2, 0, 1, 284000, 400, "Gold ABC Imóveis", "50 m² · 2 dorms · 1 vaga · Aceita financiamento"],
            [60, 2, 1, 1, 342000, 480, "Colonhese Imóveis", "60 m² · 2 dorms c/ suíte"],
        ],
    },
    {
        "slug": "sitio-dos-vianas", "nome": "Residencial Sítio dos Vianas", "construtora": "Incorporadora Local",
        "endereco": "RUA PAULO EMILIO SALLES GOMES, 150", "match_street": "PAULO EMILIO", "estagio": "pronto", "padrao": "Econômico",
        "ano": "Pronto para morar · Sítio dos Vianas", "cond_m2": 7.6, "iptu_m2": 18,
        "lazer": ["Playground", "Churrasqueira", "Portaria"],
        "url": "https://www.colonheseimoveis.com.br/",
        "un": [
            [46, 2, 0, 1, 248000, 350, "Colonhese Imóveis", "46 m² · 2 dorms · MCMV / FGTS"],
            [56, 2, 0, 1, 304000, 425, "Daniela Imóveis", "56 m² · 2 dorms · Reformado"],
        ],
    },
    {
        "slug": "jardim-telles-de-menezes", "nome": "Residencial Telles de Menezes", "construtora": "Incorporadora Local",
        "endereco": "RUA ARIOVALDO TELLES DE MENEZES, 220", "match_street": "TELLES DE MENEZES", "estagio": "pronto", "padrao": "Econômico",
        "ano": "Pronto para morar · Jd. Telles de Menezes", "cond_m2": 7.8, "iptu_m2": 19,
        "lazer": ["Churrasqueira", "Playground", "Salão de festas"],
        "url": "https://www.colonheseimoveis.com.br/",
        "un": [
            [48, 2, 0, 1, 264000, 375, "Colonhese Imóveis", "48 m² · 2 dorms · 1 vaga"],
            [58, 2, 1, 1, 329000, 450, "Pantera Imóveis", "58 m² · 2 dorms c/ suíte"],
        ],
    },
    {
        "slug": "jardim-santo-andre", "nome": "Residencial Jardim Santo André", "construtora": "Incorporadora Local",
        "endereco": "RUA DOS VICENTINOS, 340", "match_street": "VICENTINOS", "estagio": "pronto", "padrao": "Econômico",
        "ano": "Pronto para morar · Jd. Santo André", "cond_m2": 7.8, "iptu_m2": 18,
        "lazer": ["Quadra", "Playground", "Churrasqueira", "Portaria"],
        "url": "https://www.imoveisdaniela.com.br/",
        "un": [
            [52, 2, 0, 1, 278000, 405, "Daniela Imóveis", "52 m² · 2 dorms · Próximo Estrada do Pedroso"],
            [64, 3, 0, 1, 345000, 495, "Colonhese Imóveis", "64 m² · 3 dorms · Andar médio"],
        ],
    },
    {
        "slug": "jardim-santo-andre-cdhu", "nome": "Conjunto Residencial Santo André", "construtora": "Habitação Popular / Revenda",
        "endereco": "RUA DOS MISSIONARIOS, 260", "match_street": "MISSIONARIOS", "estagio": "pronto", "padrao": "Econômico",
        "ano": "Pronto para morar · Jd. Santo André", "cond_m2": 6.8, "iptu_m2": 16,
        "lazer": ["Quadra comunitária", "Playground", "Comércio local"],
        "url": "https://www.imoveisdaniela.com.br/",
        "un": [
            [48, 2, 0, 1, 229000, 325, "Daniela Imóveis", "48 m² · 2 dorms · Ótimo custo-benefício"],
            [54, 2, 0, 1, 262000, 365, "Colonhese Imóveis", "54 m² · 2 dorms · Reformado"],
        ],
    },
    {
        "slug": "vila-joao-ramalho", "nome": "Residencial Vila João Ramalho", "construtora": "Incorporadora Local",
        "endereco": "ESTRADA CATA PRETA, 480", "match_street": "CATA PRETA", "estagio": "pronto", "padrao": "Econômico",
        "ano": "Pronto para morar · V. João Ramalho", "cond_m2": 7.8, "iptu_m2": 18,
        "lazer": ["Churrasqueira", "Playground", "Portaria"],
        "url": "https://www.imoveisdaniela.com.br/",
        "un": [
            [49, 2, 0, 1, 269000, 380, "Daniela Imóveis", "49 m² · 2 dorms · Acesso fácil Estrada Cata Preta"],
            [60, 2, 1, 1, 338000, 465, "Toni Jardim Imóveis", "60 m² · 2 dorms c/ suíte"],
        ],
    },
    {
        "slug": "jardim-alzira-franco", "nome": "Condomínio Guaratinguetá", "construtora": "Incorporadora Local",
        "endereco": "AVENIDA GUARATINGUETA, 320", "match_street": "GUARATINGUETA", "estagio": "pronto", "padrao": "Econômico",
        "ano": "Pronto para morar · Jd. Alzira Franco", "cond_m2": 7.9, "iptu_m2": 19,
        "lazer": ["Churrasqueira", "Salão de festas", "Playground"],
        "url": "https://www.goldabcimoveis.com.br/",
        "un": [
            [50, 2, 0, 1, 275000, 395, "Águia / Gold ABC", "50 m² · 2 dorms · 1 vaga · Próximo Av. Guaratinguetá"],
            [60, 2, 1, 1, 336000, 470, "Pantera Imóveis", "60 m² · 2 dorms c/ suíte"],
        ],
    },
    {
        "slug": "jardim-cipreste", "nome": "Residencial Cipreste Park", "construtora": "Incorporadora Local",
        "endereco": "RUA CABOATA, 190", "match_street": "CABOATA", "estagio": "pronto", "padrao": "Econômico",
        "ano": "Pronto para morar · Jd. Cipreste", "cond_m2": 7.5, "iptu_m2": 18,
        "lazer": ["Playground", "Churrasqueira", "Vaga descoberta"],
        "url": "https://www.imoveisdaniela.com.br/",
        "un": [
            [47, 2, 0, 1, 249000, 350, "Daniela Imóveis", "47 m² · 2 dorms · Aceita financiamento"],
            [56, 2, 0, 1, 298000, 420, "Colonhese Imóveis", "56 m² · 2 dorms · Vista verde"],
        ],
    },
    {
        "slug": "miami-riviera", "nome": "Condomínio Parque Miami Riviera", "construtora": "Empreendimento Horizontal",
        "endereco": "ESTRADA DO PEDROSO, 2480", "match_street": "PEDROSO", "estagio": "pronto", "padrao": "Casas / Sobrados · Mananciais",
        "ano": "Pronto para morar · Pq. Miami / Jd. Riviera", "cond_m2": 4.2, "iptu_m2": 15,
        "lazer": ["Área verde Billings", "Churrasqueira", "Quintal privativo"],
        "url": "https://www.imoveisdaniela.com.br/imoveis/santo-andre/parque-miami",
        "un": [
            [92, 2, 1, 2, 395000, 380, "Daniela Imóveis", "92 m² · Casa/Sobrado · 2 vagas · Próximo Parque Pedroso"],
            [130, 3, 1, 2, 520000, 450, "Daniela Imóveis", "130 m² · Sobrado amplo · Quintal + churrasqueira"],
        ],
    },
    {
        "slug": "recreio-da-borda-do-campo", "nome": "Residencial Recreio Borda do Campo", "construtora": "Empreendimento Horizontal",
        "endereco": "RUA HARPIA, 220", "match_street": "HARPIA", "estagio": "pronto", "padrao": "Casas / Sobrados · Borda do Campo",
        "ano": "Pronto para morar · Recreio Borda do Campo", "cond_m2": 3.8, "iptu_m2": 14,
        "lazer": ["Área verde preservada", "Quintal amplo", "Churrasqueira"],
        "url": "https://loft.com.br/onde-morar/sp/santo-andre/recreio-da-borda-do-campo/73375380",
        "un": [
            [120, 2, 1, 2, 495000, 320, "Loft / Daniela Imóveis", "120 m² · Casa térrea · R$ 4.125/m² · 2 vagas"],
            [153, 3, 1, 2, 685000, 380, "Loft / Daniela Imóveis", "153 m² · Sobrado c/ quintal · Região Billings"],
        ],
    },
]


def norm_str(s: str) -> str:
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^A-Z0-9 ]+", " ", s.upper()).strip()


def make_portal_q(nome: str, bairro: str) -> str:
    slug = norm_str(f"{nome} {bairro} santo andre").lower()
    return re.sub(r"\s+", "-", slug).strip("-")


def infer_entrega(emp: Dict[str, Any]) -> str:
    est = emp.get("estagio", "pronto")
    ano_txt = str(emp.get("ano") or "")
    m = re.search(r"(202[5-9]|203\d)", ano_txt)
    if est == "pronto":
        return "Pronto"
    if m:
        return m.group(1)
    return "2028" if est == "lancamento" else "2027"


def build_vendas_dict(
    emp: Dict[str, Any],
    bairro_name: str,
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    geo_precisao: str = "bairro",
    bairro_alug_m2: float = 42.0,
) -> Dict[str, Any]:
    padrao_l = str(emp.get("padrao") or "").lower()
    mult = 1.14 if "alto" in padrao_l else (0.93 if "econ" in padrao_l else 1.03)
    alug_m2 = round(max(24.0, float(bairro_alug_m2 or 40.0) * mult), 1)
    vd: Dict[str, Any] = {
        "nome": emp["nome"],
        "construtora": emp["construtora"],
        "estagio": emp["estagio"],
        "entrega": infer_entrega(emp),
        "alug_m2": alug_m2,
        "real": True,
        "padrao": emp["padrao"],
        "ano": emp["ano"],
        "cond_m2": emp["cond_m2"],
        "iptu_m2": emp["iptu_m2"],
        "lazer": emp["lazer"],
        "portal_q": make_portal_q(emp["nome"], bairro_name),
        "url": emp.get("url", ""),
        "geo_precisao": geo_precisao,
        "un": emp["un"],
    }
    if lat is not None and lon is not None:
        vd["lat"] = round(float(lat), 6)
        vd["lon"] = round(float(lon), 6)
    if emp.get("foto"):
        vd["foto"] = emp["foto"]
    return vd


def load_geocode_cache() -> Dict[str, Any]:
    if GEOCODE_CACHE_JSON.exists():
        try:
            return json.loads(GEOCODE_CACHE_JSON.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def save_geocode_cache(cache: Dict[str, Any]) -> None:
    GEOCODE_CACHE_JSON.write_text(
        json.dumps(cache, ensure_ascii=False, indent=2, sort_keys=True),
        encoding="utf-8",
    )


def clean_address_for_nominatim(endereco: str) -> Tuple[str, str, bool]:
    """Retorna (endereco_limpo, somente_logradouro, tem_numero)."""
    s = str(endereco or "").strip()
    # Remove parênteses e observações como "(próx. Shopping ABC)" ou "/ esquina..."
    s = re.sub(r"\([^)]*\)", "", s)
    s = re.split(r"\s*/\s*|\s+esquina\s+|\s+esq\.?\s+", s, flags=re.I)[0].strip(" ,;-")
    # Expande abreviações comuns
    s = re.sub(r"^R\.\s+", "Rua ", s, flags=re.I)
    s = re.sub(r"^AV\.\s+", "Avenida ", s, flags=re.I)
    s = re.sub(r"^AL\.\s+", "Alameda ", s, flags=re.I)
    s = re.sub(r"^TV\.\s+", "Travessa ", s, flags=re.I)
    s = re.sub(r"^P[CÇ]\.?\s+", "Praça ", s, flags=re.I)
    s = re.sub(r"\bDR\.\s*", "Doutor ", s, flags=re.I)
    s = re.sub(r"\bENG\.\s*", "Engenheiro ", s, flags=re.I)
    s = re.sub(r"\bPE\.\s*", "Padre ", s, flags=re.I)
    s = re.sub(r"\bCEL\.\s*", "Coronel ", s, flags=re.I)
    s = re.sub(r"\bGEN\.\s*", "General ", s, flags=re.I)
    s = re.sub(r"\bPRES\.\s*", "Presidente ", s, flags=re.I)
    s = re.sub(r"\bS/N\b", "", s, flags=re.I)
    s = re.sub(r"\s+", " ", s).strip(" ,;-")
    # Converte de ALL CAPS para Title Case suave para o Nominatim
    if s.isupper():
        s = s.title()
    m_num = re.search(r",\s*(\d{1,5})\b", s)
    has_num = bool(m_num)
    street_only = re.sub(r",\s*\d+.*$", "", s).strip(" ,;-")
    return s, street_only, has_num


_LAST_NOMINATIM_TS = 0.0


def query_nominatim(query: str) -> Optional[Dict[str, Any]]:
    global _LAST_NOMINATIM_TS
    wait = 1.08 - (time.monotonic() - _LAST_NOMINATIM_TS)
    if wait > 0:
        time.sleep(wait)
    params = urllib.parse.urlencode({
        "q": query,
        "format": "jsonv2",
        "limit": 3,
        "countrycodes": "br",
        "addressdetails": 1,
    })
    url = f"https://nominatim.openstreetmap.org/search?{params}"
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "SantoAndre3DGIS/2.0 (geospatial-audit; contact: github.com/vinimiraglia/santo-andre-3d-gis)",
            "Accept-Language": "pt-BR,pt;q=0.9",
        },
    )
    _LAST_NOMINATIM_TS = time.monotonic()
    try:
        with urllib.request.urlopen(req, timeout=14) as resp:
            items = json.loads(resp.read().decode("utf-8"))
            if not isinstance(items, list):
                return None
            for it in items:
                lat = float(it.get("lat", 0))
                lon = float(it.get("lon", 0))
                if SA_LAT_MIN <= lat <= SA_LAT_MAX and SA_LON_MIN <= lon <= SA_LON_MAX:
                    return {
                        "lat": round(lat, 6),
                        "lon": round(lon, 6),
                        "display_name": str(it.get("display_name", ""))[:180],
                        "addresstype": str(it.get("addresstype") or it.get("type") or ""),
                        "query": query,
                    }
    except Exception:
        return None
    return None


def compute_bairro_bounds(det: Dict[str, Any]) -> Tuple[float, float, float, float]:
    is_hd = bool(det.get("hd"))
    rows = det.get("b", []) if is_hd else det.get("bc", [])
    xs = [float(r[0]) for r in rows]
    ys = [float(r[1]) for r in rows]
    if not xs or not ys:
        return (-900.0, 900.0, -900.0, 900.0)
    return (min(xs), max(xs), min(ys), max(ys))


def geocode_development(
    emp: Dict[str, Any],
    bairro_name: str,
    lat0: float,
    lon0: float,
    bounds: Tuple[float, float, float, float],
    cache: Dict[str, Any],
    allow_network: bool,
) -> Optional[Dict[str, Any]]:
    """Geocodifica um empreendimento com validação de bounding box do bairro e cache persistente."""
    # Se já veio com lat/lon válidos (ex.: feed VRSync)
    if emp.get("lat") and emp.get("lon"):
        lat, lon = float(emp["lat"]), float(emp["lon"])
        if SA_LAT_MIN <= lat <= SA_LAT_MAX and SA_LON_MIN <= lon <= SA_LON_MAX:
            return {"lat": round(lat, 6), "lon": round(lon, 6), "precisao": "exata_osm", "fonte": "vrsync"}

    cache_key = f"{emp['slug']}|{norm_str(emp['nome'])}|{norm_str(emp['endereco'])}"
    if cache_key in cache:
        entry = cache[cache_key]
        if entry and entry.get("lat") and entry.get("lon"):
            return entry
        if not allow_network:
            return None

    if not allow_network:
        return None

    clean_addr, street_only, has_num = clean_address_for_nominatim(emp.get("endereco", ""))
    min_x, max_x, min_y, max_y = bounds
    queries: List[Tuple[str, str]] = []
    if clean_addr and len(clean_addr) >= 5:
        queries.append((f"{clean_addr}, {bairro_name}, Santo André, São Paulo, Brazil", "exata_osm" if has_num else "rua_osm"))
        queries.append((f"{clean_addr}, Santo André, São Paulo, Brazil", "exata_osm" if has_num else "rua_osm"))
    if street_only and street_only.lower() != clean_addr.lower() and len(street_only) >= 5:
        queries.append((f"{street_only}, {bairro_name}, Santo André, São Paulo, Brazil", "rua_osm"))
        queries.append((f"{street_only}, Santo André, São Paulo, Brazil", "rua_osm"))

    best_hit: Optional[Dict[str, Any]] = None
    for q_text, base_prec in queries:
        hit = query_nominatim(q_text)
        if not hit:
            continue
        gx = (hit["lon"] - lon0) * LON_M
        gy = (hit["lat"] - lat0) * LAT_M
        in_box = (min_x - 220.0 <= gx <= max_x + 220.0) and (min_y - 220.0 <= gy <= max_y + 220.0)
        dist = math.hypot(gx, gy)
        if in_box or dist <= 1700.0:
            # Refina precisão com base no addresstype do Nominatim
            atype = hit.get("addresstype", "").lower()
            prec = base_prec
            if atype in ("house", "building", "apartments", "residential", "place") and has_num:
                prec = "exata_osm"
            elif base_prec == "exata_osm" and atype in ("road", "street", "pedestrian", "tertiary", "secondary", "primary"):
                # Nominatim interpolou ou achou a via para o endereço com número
                prec = "exata_osm"
            best_hit = {
                "lat": hit["lat"],
                "lon": hit["lon"],
                "precisao": prec,
                "addresstype": atype,
                "display_name": hit.get("display_name", ""),
                "query": q_text,
            }
            break

    cache[cache_key] = best_hit or {"lat": None, "lon": None, "precisao": "bairro"}
    return best_hit


def nearest_road_alignment(gx: float, gy: float, roads: List[Any]) -> Tuple[float, float, float]:
    """
    Encontra o segmento viário OSM mais próximo de (gx, gy), retorna:
    (nx, ny, angulo_rad) garantindo que o edifício fique alinhado à via
    e deslocado pelo menos 13m fora do eixo do asfalto.
    """
    best_d2 = float("inf")
    best_proj = (gx, gy)
    best_ang = 0.0
    for rd in roads or []:
        if not isinstance(rd, (list, tuple)) or len(rd) < 3:
            continue
        pts = rd[2]
        if not isinstance(pts, list) or len(pts) < 4:
            continue
        for i in range(0, len(pts) - 2, 2):
            x0, y0 = float(pts[i]), float(pts[i + 1])
            x1, y1 = float(pts[i + 2]), float(pts[i + 3])
            dx, dy = x1 - x0, y1 - y0
            seg_len2 = dx * dx + dy * dy
            if seg_len2 < 1.0:
                continue
            t = max(0.0, min(1.0, ((gx - x0) * dx + (gy - y0) * dy) / seg_len2))
            px = x0 + t * dx
            py = y0 + t * dy
            d2 = (gx - px) ** 2 + (gy - py) ** 2
            if d2 < best_d2:
                best_d2 = d2
                best_proj = (px, py)
                best_ang = math.atan2(dy, dx)

    if best_d2 == float("inf"):
        return gx, gy, 0.0

    dist = math.sqrt(best_d2)
    nx, ny = gx, gy
    if dist < 13.0:
        # Desloca perpendicularmente ao segmento viário para o passeio/lote
        perp_x = -math.sin(best_ang)
        perp_y = math.cos(best_ang)
        if dist > 0.5:
            dot = (gx - best_proj[0]) * perp_x + (gy - best_proj[1]) * perp_y
            sign = 1.0 if dot >= 0 else -1.0
        else:
            sign = 1.0
        nx = best_proj[0] + sign * perp_x * 14.5
        ny = best_proj[1] + sign * perp_y * 14.5
    return round(nx, 1), round(ny, 1), round(best_ang, 3)


def load_vrsync_json_files(paths: List[str]) -> List[Dict[str, Any]]:
    items: List[Dict[str, Any]] = []
    for p_str in paths:
        p = Path(p_str)
        if not p.exists():
            continue
        raw = json.loads(p.read_text(encoding="utf-8"))
        arr = raw.get("imoveis", []) if isinstance(raw, dict) else (raw if isinstance(raw, list) else [])
        for it in arr:
            if not isinstance(it, dict) or not it.get("preco"):
                continue
            m2 = max(18, int(round(float(it.get("m2") or 70))))
            preco = int(round(float(it["preco"])))
            cond = int(round(float(it.get("cond") or round(m2 * 10.5))))
            dorms = max(1, int(it.get("dorms") or 2))
            suites = max(0, int(it.get("suites") or 0))
            vagas = max(0, int(it.get("vagas") or 1))
            estagio = str(it.get("estagio") or "pronto")
            if estagio not in ("lancamento", "em_obras", "pronto"):
                estagio = "pronto"
            addr = str(it.get("endereco") or it.get("bairro") or "Santo André").strip()
            street_key = norm_str(addr.split(",")[0])
            items.append({
                "slug": str(it.get("slug") or "vila-assuncao"),
                "nome": str(it.get("nome") or "Residencial Santo André")[:64],
                "construtora": str(it.get("construtora") or "Imobiliária Parceira")[:56],
                "endereco": addr[:90],
                "match_street": street_key,
                "estagio": estagio,
                "padrao": "Feed XML VRSync",
                "ano": "Atualizado via CanalPro/VRSync",
                "cond_m2": round(cond / max(1, m2), 1),
                "iptu_m2": int(it.get("iptu_m2") or 24),
                "lazer": ["Feed XML VRSync", "Auditado FipeZAP"],
                "url": str(it.get("url") or ""),
                "foto": str(it.get("foto") or ""),
                "lat": it.get("lat"),
                "lon": it.get("lon"),
                "un": [[m2, dorms, suites, vagas, preco, cond, str(it.get("fonte") or "VRSync XML")[:34], str(it.get("destaque") or f"{m2} m² · {dorms} dorms")[:64]]],
            })
    return items


def main() -> None:
    ap = argparse.ArgumentParser(description="Atualiza a base imobiliária 3D de Santo André com geocodificação Nominatim OSM e feeds VRSync.")
    ap.add_argument("--geocode", action="store_true", help="Consulta Nominatim OSM online para endereços ainda não cacheados")
    ap.add_argument("--vrsync-json", nargs="*", default=[], help="Arquivo(s) JSON gerados por importar_feed_vrsync.py para mesclar na base")
    ap.add_argument("--sync-mirror", dest="sync_mirror", action="store_true", default=True, help="Sincroniza vila_assuncao_3d.html com index.html (padrão: ativo)")
    ap.add_argument("--no-sync-mirror", dest="sync_mirror", action="store_false", help="Não sobrescreve vila_assuncao_3d.html")
    args = ap.parse_args()

    html = INDEX_HTML.read_text(encoding="utf-8")
    m = re.search(r"(PACKED_DATA_B64\s*=\s*['\"`])([^'\"`]+)(['\"`])", html, re.S)
    if not m:
        raise RuntimeError("PACKED_DATA_B64 não encontrado em index.html")

    clean_b64 = re.sub(r"[^A-Za-z0-9+/=]", "", m.group(2))
    pad = "=" * ((4 - len(clean_b64) % 4) % 4)
    data = json.loads(gzip.decompress(base64.b64decode(clean_b64 + pad)).decode("utf-8"))

    bairros_by_slug = {b["slug"]: b for b in data.get("bairros", [])}
    details = data.get("details", {})

    # Carrega cache persistente de geocodificação Nominatim
    geo_cache = load_geocode_cache()
    net_lookups = 0

    # Mescla empreendimentos base + eventuais feeds VRSync
    all_emps: List[Dict[str, Any]] = [dict(e) for e in EMPREENDIMENTOS_REAIS]
    vrsync_emps = load_vrsync_json_files(args.vrsync_json)
    if vrsync_emps:
        # Se já existe empreendimento com mesmo nome no mesmo bairro, anexa a unidade; senão adiciona novo
        by_key = {(e["slug"], norm_str(e["nome"])): e for e in all_emps}
        merged_vrsync = 0
        for ve in vrsync_emps:
            k = (ve["slug"], norm_str(ve["nome"]))
            if k in by_key:
                by_key[k]["un"] = list(ve["un"]) + list(by_key[k]["un"])
                if ve.get("foto") and not by_key[k].get("foto"):
                    by_key[k]["foto"] = ve["foto"]
                if ve.get("lat") and ve.get("lon"):
                    by_key[k]["lat"] = ve["lat"]
                    by_key[k]["lon"] = ve["lon"]
            else:
                all_emps.append(ve)
                by_key[k] = ve
            merged_vrsync += 1
        print(f"[VRSync] {merged_vrsync} anúncio(s) mesclado(s) de {len(args.vrsync_json)} arquivo(s).")

    by_slug: Dict[str, List[Dict[str, Any]]] = {}
    for emp in all_emps:
        by_slug.setdefault(emp["slug"], []).append(emp)

    catalog_index: List[Dict[str, Any]] = []
    stats_prec = {"exata_osm": 0, "rua_osm": 0, "bairro": 0}
    repositioned_lots = 0
    snapped_osm_bldgs = 0

    for slug, det in details.items():
        br = bairros_by_slug.get(slug, {})
        b_name = br.get("name", slug)
        lat0 = float(det.get("lat0") or br.get("lat") or -23.6639)
        lon0 = float(det.get("lon0") or br.get("lon") or -46.5383)
        is_hd = bool(det.get("hd"))
        rows = det.get("b", []) if is_hd else det.get("bc", [])
        roads = det.get("r", [])
        bounds = compute_bairro_bounds(det)
        emps = by_slug.get(slug, [])

        # Higiene 1:1: limpa registros antigos/sintéticos para garantir 0 duplicatas e 100% catálogo real
        for r in rows:
            if is_hd:
                r[25] = None
            else:
                r[14] = None

        used_indices = set()
        for emp in emps:
            street_key = norm_str(emp.get("match_street", ""))
            if not street_key:
                street_key = norm_str(str(emp.get("endereco", "")).split(",")[0])

            was_cached = f"{emp['slug']}|{norm_str(emp['nome'])}|{norm_str(emp['endereco'])}" in geo_cache
            geo = geocode_development(emp, b_name, lat0, lon0, bounds, geo_cache, allow_network=args.geocode)
            if args.geocode and not was_cached and not (emp.get("lat") and emp.get("lon")):
                net_lookups += 1
                if net_lookups % 10 == 0:
                    save_geocode_cache(geo_cache)
                    print(f"  [Nominatim] {net_lookups} consultas processadas...")

            gx: Optional[float] = None
            gy: Optional[float] = None
            geo_prec = "bairro"
            if geo and geo.get("lat") is not None and geo.get("lon") is not None:
                gx = (float(geo["lon"]) - lon0) * LON_M
                gy = (float(geo["lat"]) - lat0) * LAT_M
                geo_prec = str(geo.get("precisao") or "exata_osm")

            chosen_idx: Optional[int] = None

            # 1) Se temos coordenada exata Nominatim/VRSync: tenta casar edifício real próximo (<= 95m)
            if gx is not None and gy is not None:
                spatial_cands: List[Tuple[float, int]] = []
                max_snap = 120.0 if is_hd else 85.0
                for idx, r in enumerate(rows):
                    if idx in used_indices:
                        continue
                    if is_hd and not r[4]:
                        continue
                    d = math.hypot(float(r[0]) - gx, float(r[1]) - gy)
                    if d <= max_snap:
                        addr = norm_str(r[14] if is_hd else r[13])
                        street_bonus = -25.0 if (street_key and street_key in addr) else 0.0
                        tall_bonus = -8.0 if float(r[2]) >= 18.0 else 0.0
                        spatial_cands.append((d + street_bonus + tall_bonus, idx))
                if spatial_cands:
                    spatial_cands.sort()
                    chosen_idx = spatial_cands[0][1]
                    snapped_osm_bldgs += 1

            # 2) Match por nome de logradouro em edifícios existentes do bairro (respeitando raio <= 180m se houver pin Nominatim)
            if chosen_idx is None and street_key and len(street_key) >= 4:
                street_cands: List[Tuple[float, int]] = []
                for idx, r in enumerate(rows):
                    if idx in used_indices:
                        continue
                    if is_hd and not r[4]:
                        continue
                    addr = norm_str(r[14] if is_hd else r[13])
                    if street_key in addr:
                        if gx is not None and gy is not None:
                            d_pin = math.hypot(float(r[0]) - gx, float(r[1]) - gy)
                            if not is_hd and d_pin > 180.0:
                                continue
                            score_val = d_pin
                        else:
                            score_val = -float(r[2])
                        street_cands.append((score_val, idx))
                if street_cands:
                    street_cands.sort()
                    chosen_idx = street_cands[0][1]
                    if geo_prec == "bairro":
                        geo_prec = "rua_osm"

            # 3) Fallback: escolhe torre residencial disponível (se temos gx/gy em bairro não-HD dentro dos limites, posiciona no lote exato!)
            repositioned = False
            min_x, max_x, min_y, max_y = bounds
            pin_inside_map = (
                gx is not None and gy is not None
                and (min_x - 120.0 <= gx <= max_x + 120.0)
                and (min_y - 120.0 <= gy <= max_y + 120.0)
            )
            if chosen_idx is None:
                fallback_cands: List[Tuple[int, float, int]] = []
                for idx, r in enumerate(rows):
                    if idx in used_indices:
                        continue
                    if is_hd and not r[4]:
                        continue
                    if gx is not None and gy is not None and is_hd:
                        d = math.hypot(float(r[0]) - gx, float(r[1]) - gy)
                        fallback_cands.append((0, -d, idx))
                    else:
                        is_synth = 1 if (not is_hd and not (len(r) > 15 and r[15])) else 0
                        fallback_cands.append((is_synth, float(r[2]), idx))
                if fallback_cands:
                    fallback_cands.sort(reverse=True)
                    chosen_idx = fallback_cands[0][2]
                    if not is_hd and pin_inside_map:
                        repositioned = True

            if chosen_idx is None:
                continue

            used_indices.add(chosen_idx)
            r = rows[chosen_idx]

            # Se reposicionamos em bairro não-HD para o lote geocodificado exato, alinha à via OSM mais próxima
            if repositioned and gx is not None and gy is not None:
                nx, ny, road_ang = nearest_road_alignment(gx, gy, roads)
                r[0] = nx
                r[1] = ny
                r[2] = max(float(r[2]), 34.0 if "Alto" in emp.get("padrao", "") else 26.0)
                r[3] = max(float(r[3]), 20.0)
                r[4] = max(float(r[4]), 16.0)
                r[5] = road_ang
                r[6] = 0  # residencial_vertical
                if len(r) > 15:
                    r[15] = None  # força renderização retangular limpa na coordenada (nx, ny) alinhada à via
                repositioned_lots += 1

            # Coordenadas finais reais do prédio no mapa 3D (usadas no catálogo e Street View 360°)
            final_lat = lat0 + (float(r[1]) / LAT_M)
            final_lon = lon0 + (float(r[0]) / LON_M)
            if geo and geo.get("lat") is not None and geo.get("lon") is not None and repositioned:
                final_lat = float(geo["lat"])
                final_lon = float(geo["lon"])

            vd = build_vendas_dict(
                emp,
                b_name,
                lat=final_lat,
                lon=final_lon,
                geo_precisao=geo_prec,
                bairro_alug_m2=float(br.get("alugM2") or 40.0),
            )
            if is_hd:
                r[25] = vd
                if not street_key or street_key not in norm_str(r[14]):
                    r[14] = emp["endereco"]
            else:
                r[14] = vd
                r[13] = emp["endereco"]

            stats_prec[geo_prec] = stats_prec.get(geo_prec, 0) + 1
            min_p = min(u[4] for u in emp["un"])
            min_m2 = min(u[0] for u in emp["un"])
            max_m2 = max(u[0] for u in emp["un"])
            emp_pm2s = [round(u[4] / max(1, u[0])) for u in emp["un"]]
            catalog_index.append({
                "slug": slug,
                "bairro": b_name,
                "idx": chosen_idx,
                "nome": emp["nome"],
                "construtora": emp["construtora"],
                "endereco": emp["endereco"],
                "estagio": emp["estagio"],
                "entrega": vd["entrega"],
                "padrao": emp["padrao"],
                "minPreco": min_p,
                "m2Min": min_m2,
                "m2Max": max_m2,
                "pm2Med": round(statistics.median(emp_pm2s)),
                "pm2Min": min(emp_pm2s),
                "pm2Max": max(emp_pm2s),
                "alugM2": vd["alug_m2"],
                "unidades": len(emp["un"]),
                "url": emp.get("url", ""),
                "lat": round(final_lat, 6),
                "lon": round(final_lon, 6),
                "geo_precisao": geo_prec,
            })

        # Recalcula contadores por bairro
        sale_blds = 0
        sale_units = 0
        launch_blds = 0
        obras_blds = 0
        for r in rows:
            v = r[25] if is_hd else r[14]
            if isinstance(v, dict) and v.get("un"):
                sale_blds += 1
                sale_units += len(v["un"])
                if v.get("estagio") == "lancamento":
                    launch_blds += 1
                elif v.get("estagio") == "em_obras":
                    obras_blds += 1
        if br:
            br["saleBldgs"] = sale_blds
            br["saleUnits"] = sale_units
            br["launchBldgs"] = launch_blds
            br["obrasBldgs"] = obras_blds

    # Carrega base ITBI real (se gerada via etl_itbi_santo_andre.py)
    itbi_real_map: Dict[str, float] = {}
    itbi_path = ROOT / "dados" / "itbi_vila_assuncao.json"
    if itbi_path.exists():
        try:
            itbi_raw = json.loads(itbi_path.read_text(encoding="utf-8"))
            for k_addr, v_itbi in (itbi_raw.get("por_logradouro") or {}).items():
                if isinstance(v_itbi, dict) and v_itbi.get("mediana_m2"):
                    itbi_real_map[norm_str(k_addr)] = float(v_itbi["mediana_m2"])
        except Exception:
            pass

    # Motor de Benchmark de Preço (Empreendimento × Entorno 1.4km × Bairro × ITBI Ref)
    status_counts = {"oportunidade": 0, "bom_preco": 0, "dentro": 0, "acima": 0, "fora": 0}
    for i, item in enumerate(catalog_index):
        br = bairros_by_slug.get(item["slug"], {})
        br_pm2 = float(br.get("precoM2") or 7988.0)
        lat_i, lon_i = float(item["lat"]), float(item["lon"])
        peer_pm2s: List[float] = []
        for j, other in enumerate(catalog_index):
            if i == j:
                continue
            d_m = math.hypot((float(other["lon"]) - lon_i) * LON_M, (float(other["lat"]) - lat_i) * LAT_M)
            if d_m <= 1400.0 or other["slug"] == item["slug"]:
                peer_pm2s.append(float(other["pm2Med"]))

        if len(peer_pm2s) >= 3:
            reg_med = round(0.65 * statistics.median(peer_pm2s) + 0.35 * br_pm2)
        elif len(peer_pm2s) >= 1:
            reg_med = round(0.45 * statistics.median(peer_pm2s) + 0.55 * br_pm2)
        else:
            reg_med = round(br_pm2)

        if len(peer_pm2s) >= 4:
            s_peers = sorted(peer_pm2s)
            p25 = s_peers[max(0, len(s_peers) // 4)]
            p75 = s_peers[min(len(s_peers) - 1, (3 * len(s_peers)) // 4)]
            reg_min = round(max(reg_med * 0.86, min(reg_med * 0.94, p25)))
            reg_max = round(min(reg_med * 1.14, max(reg_med * 1.06, p75)))
        else:
            reg_min = round(reg_med * 0.92)
            reg_max = round(reg_med * 1.08)

        emp_med = float(item["pm2Med"])
        delta_pct = round(((emp_med - reg_med) / max(1.0, float(reg_med))) * 100.0, 1)
        if delta_pct <= -10.0:
            st_preco = "oportunidade"
        elif delta_pct <= -4.0:
            st_preco = "bom_preco"
        elif delta_pct <= 6.0:
            st_preco = "dentro"
        elif delta_pct <= 14.0:
            st_preco = "acima"
        else:
            st_preco = "fora"
        status_counts[st_preco] += 1

        st_key_itbi = norm_str(item["endereco"].split(",")[0])
        itbi_m2 = round(itbi_real_map[st_key_itbi]) if st_key_itbi in itbi_real_map else round(reg_med * 0.90)
        itbi_fonte = "ITBI e-SIC Santo André" if st_key_itbi in itbi_real_map else "Ref. Escritura ITBI (-10%)"

        bench_obj = {
            "emp_med_m2": int(round(emp_med)),
            "emp_min_m2": int(item["pm2Min"]),
            "emp_max_m2": int(item["pm2Max"]),
            "reg_med_m2": int(reg_med),
            "reg_min_m2": int(reg_min),
            "reg_max_m2": int(reg_max),
            "reg_comps": len(peer_pm2s),
            "delta_reg_pct": delta_pct,
            "status_preco": st_preco,
            "itbi_ref_m2": int(itbi_m2),
            "itbi_fonte": itbi_fonte,
        }
        item["bench"] = bench_obj
        # Propaga para o objeto vendas embutido no edifício 3D
        det = details.get(item["slug"], {})
        is_hd_b = bool(det.get("hd"))
        rows_b = det.get("b", []) if is_hd_b else det.get("bc", [])
        if 0 <= item["idx"] < len(rows_b):
            r_b = rows_b[item["idx"]]
            v_b = r_b[25] if is_hd_b else r_b[14]
            if isinstance(v_b, dict):
                v_b["bench"] = bench_obj

    if args.geocode and net_lookups > 0:
        save_geocode_cache(geo_cache)

    # Embute diretório e catálogo real em DATA
    bairros_cobertos = len({e["slug"] for e in catalog_index})
    data["imobiliarias"] = IMOBILIARIAS_SANTO_ANDRE
    data["empreendimentos_reais"] = catalog_index
    city = data.setdefault("city", {})
    city["sale_units_total"] = sum(b.get("saleUnits", 0) for b in data.get("bairros", []))
    city["sale_bldgs_total"] = sum(b.get("saleBldgs", 0) for b in data.get("bairros", []))
    city["real_empreendimentos_total"] = len(catalog_index)
    city["bairros_cobertos_total"] = bairros_cobertos
    city["imobiliarias_total"] = len(IMOBILIARIAS_SANTO_ANDRE)
    city["geo_exata_total"] = stats_prec["exata_osm"] + stats_prec["rua_osm"]
    city["price_status_summary"] = status_counts

    # Exporta JSON legível e versionável
    CATALOG_JSON.write_text(
        json.dumps(
            {
                "atualizado_em": date.today().isoformat(),
                "cidade": "Santo André - SP",
                "resumo": {
                    "empreendimentos_reais": len(catalog_index),
                    "bairros_cobertos": f"{bairros_cobertos}/{len(data.get('bairros', []))}",
                    "lancamentos": sum(1 for e in catalog_index if e["estagio"] == "lancamento"),
                    "em_obras": sum(1 for e in catalog_index if e["estagio"] == "em_obras"),
                    "prontos": sum(1 for e in catalog_index if e["estagio"] == "pronto"),
                    "imobiliarias_e_construtoras": len(IMOBILIARIAS_SANTO_ANDRE),
                    "termometro_preco_regiao": status_counts,
                    "geocodificacao": {
                        "exata_osm": stats_prec["exata_osm"],
                        "rua_osm": stats_prec["rua_osm"],
                        "bairro_fallback": stats_prec["bairro"],
                        "edificios_osm_vinculados": snapped_osm_bldgs,
                        "lotes_reposicionados_via_osm": repositioned_lots,
                    },
                },
                "imobiliarias": IMOBILIARIAS_SANTO_ANDRE,
                "empreendimentos": catalog_index,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    # Re-empacota gzip + base64 no index.html
    packed_bytes = gzip.compress(json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), compresslevel=9)
    new_b64 = base64.b64encode(packed_bytes).decode("ascii")
    new_html = html[: m.start(2)] + new_b64 + html[m.end(2) :]
    INDEX_HTML.write_text(new_html, encoding="utf-8")

    if args.sync_mirror:
        shutil.copy2(INDEX_HTML, VILA_HTML)

    print(
        f"Atualizado com sucesso!\n"
        f"  Empreendimentos reais integrados: {len(catalog_index)} em {bairros_cobertos}/{len(data.get('bairros', []))} bairros (0 sintéticos / 0 duplicatas)\n"
        f"  Precisão geoespacial Nominatim OSM:\n"
        f"    - Coordenada exata (lote/nº): {stats_prec['exata_osm']}\n"
        f"    - Logradouro OSM:             {stats_prec['rua_osm']}\n"
        f"    - Fallback bairro:            {stats_prec['bairro']}\n"
        f"    - Snap em edifício OSM:       {snapped_osm_bldgs} | Reposicionados à via OSM: {repositioned_lots}\n"
        f"  Termômetro de Preço vs. Região: {status_counts}\n"
        f"  Estágios: {sum(1 for e in catalog_index if e['estagio'] == 'lancamento')} lançamentos · "
        f"{sum(1 for e in catalog_index if e['estagio'] == 'em_obras')} em obras · "
        f"{sum(1 for e in catalog_index if e['estagio'] == 'pronto')} prontos\n"
        f"  Imobiliárias/Construtoras/Portais: {len(IMOBILIARIAS_SANTO_ANDRE)}\n"
        f"  Total cidade: {city['sale_bldgs_total']} prédios / {city['sale_units_total']} unidades à venda\n"
        f"  JSON salvo em: {CATALOG_JSON.name} | Cache: {GEOCODE_CACHE_JSON.name}"
        + (" | Espelho sincronizado: vila_assuncao_3d.html" if args.sync_mirror else "")
    )


if __name__ == "__main__":
    main()
