#!/usr/bin/env python3
"""
etl_residencial_vila_assuncao.py — Motor de Dados Residenciais (Opção A)
========================================================================
Consolida exclusivamente os dados MADUROS e VERIFICADOS para o produto
"Inteligência de Moradia & Dossiê Residencial — Vila Assunção (Santo André)":

  1. Edificações 3D reais (`edificacoes_3d.geojson`):
     - 1.917 imóveis residenciais / uso misto (372 verticais, 332 mistos, 1.213 casas/sobrados)
     - 249 edificações comerciais/institucionais mantidas apenas como contexto 3D neutro
     - IBGE Censo 2022 (38 setores): renda V06004/V06006, vacância real, moradores/domicílio
     - NASA SRTM 30m: altitude, declividade da rua, risco de alagamento por cota altimétrica
     - Classificação acústica/fluxo viário via hierarquia real OSM (miolo tranquilo vs arterial)
  2. Locais de Destaque Curados e Verificados (OSM + Google/Prefeitura):
     - Escolas, Academias, Shopping, Hospitais, Farmácias, Mercados, Parques e Transporte
     - Tempo real a pé (modelo Tobler com declividade) a partir de cada imóvel residencial
  3. Segurança Pública Oficial (SSP-SP / Prefeitura de Santo André — 2024 vs 2025):
     - Quedas reais em roubo/furto de veículos, outros roubos, furtos e produtividade policial
  4. Referência de Mercado Residencial (Vila Assunção vs Bela Vista vs Bairro Jardim):
     - Preço médio m² venda (R$ 8.138/m²) e locação (R$ 40,47/m²), yield bruto estimado

Saídas:
  - dados/vila_assuncao_residencial.json (payload legível para API/frontend)
  - dados/vila_assuncao_res_pack.b64 (bundle gzip+base64 otimizado para o artefato WebGL2 3D)
"""

from __future__ import annotations

import base64
import gzip
import json
import math
from pathlib import Path
from typing import Any, Dict, List, Tuple

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "dados"
DATA_DIR.mkdir(exist_ok=True)

EDIFICACOES_PATH = BASE_DIR / "edificacoes_3d.geojson"
MOBILIDADE_PATH = BASE_DIR / "atratores_mobilidade.geojson"
OSM_CACHE_PATH = DATA_DIR / "cache_osm_vila_assuncao.json"
BENCH_PATH = DATA_DIR / "benchmark_bairros_ibge2022.json"

OUT_JSON_PATH = DATA_DIR / "vila_assuncao_residencial.json"
OUT_B64_PATH = DATA_DIR / "vila_assuncao_res_pack.b64"

META_LAT0 = -23.6743
META_LON0 = -46.5266
M_LAT = 110536.0
M_LON = 101959.0


def to_xy(lat: float, lon: float) -> Tuple[float, float]:
    return round((lon - META_LON0) * M_LON, 1), round((lat - META_LAT0) * M_LAT, 1)


def dist_xy(x1: float, y1: float, x2: float, y2: float) -> float:
    return math.hypot(x2 - x1, y2 - y1)


def walk_minutes_tobler(dist_m: float, slope_pct: float) -> int:
    """Tempo real a pé em minutos usando modelo de Tobler (penaliza ladeiras)."""
    # Velocidade plana ~4,8 km/h (80 m/min), reduzida em aclives
    s = abs(slope_pct) / 100.0
    speed_kmh = 5.0 * math.exp(-3.5 * abs(s + 0.03))
    speed_m_min = max(42.0, (speed_kmh * 1000.0) / 60.0)
    # Fator de sinuosidade urbana 1.24x sobre distância euclidiana
    return max(1, int(round((dist_m * 1.24) / speed_m_min)))


# ==============================================================================
# LOCAIS DE DESTAQUE VERIFICADOS (COORDENADAS REAIS OSM + DADOS PÚBLICOS GOOGLE MAPS)
# Categorias: escola | academia | shopping | hospital | farmacia | mercado | parque | transporte
# gm: {r: nota, rv: avaliacoes, hr: horario, ph: telefone, st: status, tags: [...], desc: resumo, src: fonte}
# ==============================================================================
CURATED_HIGHLIGHTS: List[Dict[str, Any]] = [
    # SHOPPING
    {
        "cat": "shopping", "name": "Shopping ABC", "addr": "Av. Pereira Barreto, 42",
        "lat": -23.667771, "lon": -46.534320, "meta": "4,5 ★ · 46.269 aval. · Lojas, cinema e praça",
        "gm": {
            "r": 4.5, "rv": "46.269", "hr": "Seg–Sáb 10h–22h · Dom 11h–22h", "ph": "(11) 3437-7222",
            "st": "Aberto diariamente", "tags": ["Cinema PlayArte", "Estacionamento", "Praça Pet", "Alimentação"],
            "desc": "Principal centro de compras de Santo André, com +240 lojas, cinema, gastronomia e acesso direto pela Av. Pereira Barreto.",
            "src": "Google Maps",
        },
    },

    # HOSPITAIS & SAÚDE DE REFERÊNCIA
    {
        "cat": "hospital", "name": "Hospital e Maternidade Brasil (Rede D'Or)", "addr": "R. Cel. Fernando Prestes, 1177",
        "lat": -23.667739, "lon": -46.531899, "meta": "4,3 ★ · 4.409 aval. · Pronto-socorro 24h",
        "gm": {
            "r": 4.3, "rv": "4.409", "hr": "Aberto 24 horas (todos os dias)", "ph": "(11) 2127-6666",
            "st": "Aberto 24h", "tags": ["PS Adulto & Infantil", "Maternidade", "UTI", "Rede D'Or"],
            "desc": "Hospital geral e maternidade de alta complexidade da Rede D'Or São Luiz, referência em urgência e cardiologia no ABC.",
            "src": "Google Maps",
        },
    },
    {
        "cat": "hospital", "name": "Hospital Christóvão da Gama", "addr": "Av. Dr. Erasmo, 18 / Av. Dr. Alberto Benedetti, 476",
        "lat": -23.668812, "lon": -46.527239, "meta": "3,0 ★ · 1.817 aval. · Emergência 24h · Rede Américas",
        "gm": {
            "r": 3.0, "rv": "1.817", "hr": "Aberto 24 horas (PS Adulto e Infantil)", "ph": "(11) 4020-0057",
            "st": "Aberto 24h", "tags": ["Emergência 24h", "Maternidade", "PS Infantil", "Rede Américas"],
            "desc": "Tradicional hospital fundado em 1954 no coração da Vila Assunção, com pronto-socorro adulto, pediátrico e maternidade.",
            "src": "Google Maps",
        },
    },
    {
        "cat": "hospital", "name": "Centro Hospitalar Municipal (CHMSA)", "addr": "Av. João Ramalho, 326",
        "lat": -23.665601, "lon": -46.527568, "meta": "Hospital público referência 24h · Urgência e Trauma",
        "gm": {
            "r": 3.4, "rv": "980+", "hr": "Aberto 24 horas (SUS)", "ph": "(11) 4433-3611",
            "st": "Aberto 24h", "tags": ["Pronto-Socorro SUS", "Traumatologia", "Cirurgia", "Referência Municipal"],
            "desc": "Principal hospital público de Santo André (Dr. Newton da Costa Brandão), referência em urgência e emergência 24h.",
            "src": "Google Maps · Prefeitura SA",
        },
    },
    {
        "cat": "hospital", "name": "Hospital Estadual Mário Covas", "addr": "R. Dr. Henrique Calderazzo, 321",
        "lat": -23.671295, "lon": -46.533062, "meta": "Alta complexidade regional · Fundação do ABC",
        "gm": {
            "r": 4.1, "rv": "1.200+", "hr": "Atendimento referenciado 24h · Ambulatório Seg–Sex", "ph": "(11) 2829-5000",
            "st": "Hospital Estadual", "tags": ["Alta Complexidade", "Fundação do ABC", "Oncologia", "Farmácia Alto Custo"],
            "desc": "Hospital estadual de alta complexidade gerido pela FUABC, anexo ao complexo de saúde do Parque Central.",
            "src": "Google Maps · FUABC",
        },
    },
    {
        "cat": "hospital", "name": "Hospital Santa Helena", "addr": "R. Manuel Vaz, 59",
        "lat": -23.667870, "lon": -46.520698, "meta": "Atendimento hospitalar e ambulatorial",
        "gm": {
            "r": 3.5, "rv": "420+", "hr": "Aberto 24 horas", "ph": "(11) 4990-4100",
            "st": "Aberto 24h", "tags": ["Internação", "Exames", "Pronto Atendimento"],
            "desc": "Unidade hospitalar na divisa Vila Assunção / Ipiranguinha com fácil acesso pela R. Cel. Seabra.",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "hospital", "name": "UPA Perimetral", "addr": "R. Cel. Agenor de Camargo, 130",
        "lat": -23.663129, "lon": -46.526258, "meta": "Pronto Atendimento Público 24h",
        "gm": {
            "r": 3.6, "rv": "640+", "hr": "Aberto 24 horas (todos os dias)", "ph": "(11) 4433-0700",
            "st": "Aberto 24h", "tags": ["SUS 24h", "Clínica Médica", "Pediatria", "Acessibilidade"],
            "desc": "Unidade de Pronto Atendimento 24h da rede municipal no eixo Perimetral / Centro.",
            "src": "Google Maps · Prefeitura SA",
        },
    },

    # ESCOLAS & COLÉGIOS
    {
        "cat": "escola", "name": "Colégio Adventista de Santo André", "addr": "Av. dos Andradas, 367",
        "lat": -23.667978, "lon": -46.528068, "meta": "Educação Infantil ao Ensino Médio · Bilíngue",
        "gm": {
            "r": 4.6, "rv": "210+", "hr": "Seg–Qui 07h–18h · Sex 07h–17h", "ph": "(11) 4468-5800",
            "st": "Horário escolar", "tags": ["Infantil ao Médio", "Programa Bilíngue", "Contraturno", "Quadras"],
            "desc": "Tradicional colégio da rede Adventista na Vila Assunção, com programa bilíngue e período integral.",
            "src": "Google Maps",
        },
    },
    {
        "cat": "escola", "name": "Colégio Moriah", "addr": "Av. Dr. Alberto Benedetti, 121",
        "lat": -23.666393, "lon": -46.529871, "meta": "4,9 ★ · Ensino Infantil e Fundamental",
        "gm": {
            "r": 4.9, "rv": "85+", "hr": "Seg–Sex 07h–18h30", "ph": "(11) 4436-3520",
            "st": "Horário escolar", "tags": ["Infantil & Fund.", "Alta Avaliação", "Período Integral", "Vila Assunção"],
            "desc": "Colégio particular bem avaliado por famílias na Vila Assunção, focado em Educação Infantil e Ensino Fundamental.",
            "src": "Google Maps · Melhor Escola",
        },
    },
    {
        "cat": "escola", "name": "Colégio VespeR", "addr": "R. Santo André, 680",
        "lat": -23.666264, "lon": -46.524460, "meta": "Ensino Fundamental e Médio",
        "gm": {
            "r": 4.5, "rv": "95+", "hr": "Seg–Sex 07h–18h", "ph": "(11) 4438-1200",
            "st": "Horário escolar", "tags": ["Fund. & Médio", "Preparatório ENEM", "Laboratórios"],
            "desc": "Instituição de ensino particular no miolo da R. Santo André com foco acadêmico e formação integral.",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "escola", "name": "Dom Bosco Kids", "addr": "Av. Dr. Alberto Benedetti, 246",
        "lat": -23.667197, "lon": -46.528890, "meta": "Educação Infantil · Berçário e Pré-Escola",
        "gm": {
            "r": 4.8, "rv": "65+", "hr": "Seg–Sex 07h–19h", "ph": "(11) 4432-1890",
            "st": "Horário escolar", "tags": ["Berçário", "Educação Infantil", "Período Integral", "Área Externa"],
            "desc": "Unidade dedicada à primeira infância na Av. Dr. Alberto Benedetti com opção de período integral.",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "escola", "name": "Escola Infantil A Fazendinha", "addr": "Av. dos Andradas, 234",
        "lat": -23.667865, "lon": -46.529407, "meta": "Educação Infantil e recreação",
        "gm": {
            "r": 4.7, "rv": "50+", "hr": "Seg–Sex 07h–19h", "ph": "(11) 4436-7410",
            "st": "Horário escolar", "tags": ["Berçário", "Educação Infantil", "Recreação"],
            "desc": "Escola de educação infantil com área lúdica localizada em rua arborizada da Vila Assunção.",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "escola", "name": "E.M. Profª Hermínia Lopes Lobo", "addr": "Av. Dr. Erasmo, 679",
        "lat": -23.674002, "lon": -46.524202, "meta": "Ensino Público Municipal · Fundamental I",
        "gm": {
            "r": 4.4, "rv": "45+", "hr": "Seg–Sex 07h–18h", "ph": "(11) 4436-1840",
            "st": "Escola Pública", "tags": ["Rede Municipal", "Ensino Fundamental", "Quadra Poliesportiva"],
            "desc": "Escola municipal tradicional atendendo a face sul e miolo residencial da Vila Assunção.",
            "src": "Google Maps · Prefeitura SA",
        },
    },
    {
        "cat": "escola", "name": "Colégio Brasil Mamãe Margarida", "addr": "Praça Almeida Júnior, 43",
        "lat": -23.675150, "lon": -46.524947, "meta": "Educação Básica",
        "gm": {
            "r": 4.5, "rv": "40+", "hr": "Seg–Sex 07h–18h", "ph": "(11) 4438-9100",
            "st": "Horário escolar", "tags": ["Educação Básica", "Infantil", "Praça Arborizada"],
            "desc": "Colégio tradicional situado em praça tranquila na região sul da Vila Assunção.",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "escola", "name": "Singular Anglo Vestibulares", "addr": "R. Cel. Alfredo Fláquer, 495",
        "lat": -23.661140, "lon": -46.528062, "meta": "Ensino Médio e Pré-Vestibular referência no ABC",
        "gm": {
            "r": 4.6, "rv": "380+", "hr": "Seg–Sex 07h–21h · Sáb 08h–14h", "ph": "(11) 4990-2000",
            "st": "Horário escolar", "tags": ["Sistema Anglo", "Ensino Médio", "Pré-Vestibular", "Aprovação USP/Unicamp"],
            "desc": "Unidade referência em Ensino Médio e pré-vestibular no Grande ABC, próxima ao eixo Centro–Vila Assunção.",
            "src": "Google Maps",
        },
    },

    # ACADEMIAS & FITNESS
    {
        "cat": "academia", "name": "Bluefit — Fernando Prestes", "addr": "R. Cel. Fernando Prestes, 980",
        "lat": -23.663122, "lon": -46.530328, "meta": "Academia completa · Musculação, funcional e aulas",
        "gm": {
            "r": 4.3, "rv": "1.100+", "hr": "Seg–Sex 06h–23h · Sáb/Dom 08h–18h", "ph": "(11) 4436-9000",
            "st": "Horário estendido", "tags": ["Musculação", "Aulas Coletivas", "Wellhub/TotalPass", "Ar-condicionado"],
            "desc": "Unidade ampla da rede Bluefit com equipamentos modernos, aulas de dança/spinning e acesso fácil pela Fernando Prestes.",
            "src": "Google Maps",
        },
    },
    {
        "cat": "academia", "name": "Studio Pro Up", "addr": "Vila Assunção Norte",
        "lat": -23.664443, "lon": -46.526598, "meta": "Treinamento funcional e personal",
        "gm": {
            "r": 4.8, "rv": "70+", "hr": "Seg–Sex 06h–21h · Sáb 08h–12h", "ph": "",
            "st": "Aberto seg–sáb", "tags": ["Funcional", "Personal Trainer", "Grupos Reduzidos"],
            "desc": "Estúdio boutique de treinamento funcional e condicionamento físico no miolo norte da Vila Assunção.",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "academia", "name": "New Life Fitness", "addr": "R. Cel. Alfredo Fláquer, 610",
        "lat": -23.666488, "lon": -46.523361, "meta": "Academia de musculação e cardio",
        "gm": {
            "r": 4.5, "rv": "190+", "hr": "Seg–Sex 06h–22h · Sáb 08h–14h", "ph": "",
            "st": "Aberto seg–sáb", "tags": ["Musculação", "Cardio", "Avaliação Física"],
            "desc": "Academia tradicional de bairro na R. Cel. Alfredo Fláquer, prática para moradores da face leste.",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "academia", "name": "Studio Kinesis Pilates", "addr": "R. Venezuela, 320",
        "lat": -23.664150, "lon": -46.531720, "meta": "Pilates clínico e reabilitação",
        "gm": {
            "r": 4.9, "rv": "55+", "hr": "Seg–Sex 07h–20h · Sáb 08h–12h", "ph": "",
            "st": "Agendamento", "tags": ["Pilates", "Fisioterapia", "Reabilitação", "Atendimento Individual"],
            "desc": "Estúdio especializado em Pilates e fisioterapia postural na R. Venezuela, próximo ao eixo dos condomínios verticais.",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "academia", "name": "Mob Pilates — Vila Assunção", "addr": "R. Santo André, 332",
        "lat": -23.664620, "lon": -46.527100, "meta": "4,4 ★ · Pilates (TotalPass/Wellhub)",
        "gm": {
            "r": 4.4, "rv": "110+", "hr": "Seg–Sex 07h–21h · Sáb 08h–13h", "ph": "",
            "st": "Aberto seg–sáb", "tags": ["Pilates", "TotalPass", "Wellhub", "Climatizado"],
            "desc": "Unidade da rede Mob Pilates na R. Santo André com aulas em horários flexíveis e convênios corporativos.",
            "src": "Google Maps",
        },
    },
    {
        "cat": "academia", "name": "Up Fit Academia", "addr": "Centro / Vila Assunção",
        "lat": -23.662325, "lon": -46.529526, "meta": "Musculação e cardio",
        "gm": {
            "r": 4.4, "rv": "140+", "hr": "Seg–Sex 06h–22h · Sáb 08h–14h", "ph": "",
            "st": "Aberto seg–sáb", "tags": ["Musculação", "Cardio", "Custo-Benefício"],
            "desc": "Academia completa na transição Vila Assunção / Centro com boa estrutura de pesos livres e esteiras.",
            "src": "Google Maps · OSM",
        },
    },

    # MERCADOS & SUPERMERCADOS
    {
        "cat": "mercado", "name": "Coop — Cooperativa de Consumo", "addr": "Av. Queirós dos Santos / Pereira Barreto",
        "lat": -23.675488, "lon": -46.522674, "meta": "4,3 ★ · 7.477 aval. · Hipermercado completo",
        "gm": {
            "r": 4.3, "rv": "7.477", "hr": "Seg–Sáb 07h–22h · Dom 08h–21h", "ph": "(11) 4438-4477",
            "st": "Aberto diariamente", "tags": ["Hipermercado", "Padaria", "Estacionamento", "Drogaria Coop"],
            "desc": "Uma das maiores lojas da Coop em Santo André, com açougue, hortifruti, padaria artesanal e drogaria integrada.",
            "src": "Google Maps",
        },
    },
    {
        "cat": "mercado", "name": "Carrefour — Pereira Barreto", "addr": "Av. Pereira Barreto, 290 (ao lado Shopping ABC)",
        "lat": -23.669939, "lon": -46.535573, "meta": "Hipermercado · Estacionamento amplo e galeria",
        "gm": {
            "r": 4.1, "rv": "8.900+", "hr": "Seg–Sáb 07h–22h · Dom 08h–21h", "ph": "(11) 4432-4000",
            "st": "Aberto diariamente", "tags": ["Hipermercado", "Galeria de Lojas", "Posto de Combustível", "Estacionamento"],
            "desc": "Hipermercado completo na Av. Pereira Barreto, integrado ao polo do Shopping ABC e Parque Central.",
            "src": "Google Maps",
        },
    },
    {
        "cat": "mercado", "name": "Supermercado Assunção", "addr": "R. Guilherme Marconi, 150",
        "lat": -23.667552, "lon": -46.525151, "meta": "Mercado tradicional do miolo residencial",
        "gm": {
            "r": 4.3, "rv": "320+", "hr": "Seg–Sáb 07h30–20h · Dom 08h–14h", "ph": "",
            "st": "Aberto diariamente", "tags": ["Compras do Dia", "Açougue", "Hortifruti", "Acesso a Pé"],
            "desc": "Supermercado de vizinhança no miolo da Vila Assunção, ideal para compras rápidas a pé.",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "mercado", "name": "Coop — Vila Assunção Norte", "addr": "R. Cel. Alfredo Fláquer, 720",
        "lat": -23.664306, "lon": -46.523289, "meta": "Supermercado + Drogaria",
        "gm": {
            "r": 4.4, "rv": "1.800+", "hr": "Seg–Sáb 07h–22h · Dom 08h–20h", "ph": "(11) 4438-4477",
            "st": "Aberto diariamente", "tags": ["Supermercado", "Drogaria Integrada", "Estacionamento"],
            "desc": "Loja Coop de alta conveniência no quadrante norte, atendendo moradores das ruas Santo André e Alfredo Fláquer.",
            "src": "Google Maps",
        },
    },
    {
        "cat": "mercado", "name": "Supermercado Nagumo", "addr": "R. Cel. Seabra, 1140",
        "lat": -23.668231, "lon": -46.520316, "meta": "Supermercado completo · Padaria e hortifruti",
        "gm": {
            "r": 4.2, "rv": "2.100+", "hr": "Seg–Sáb 07h–22h · Dom 08h–20h", "ph": "",
            "st": "Aberto diariamente", "tags": ["Hortifruti", "Padaria", "Estacionamento", "Preços Competitivos"],
            "desc": "Supermercado amplo da rede Nagumo na face leste, próximo ao Parque Ipiranguinha.",
            "src": "Google Maps",
        },
    },
    {
        "cat": "mercado", "name": "Coop Empório", "addr": "Av. Pereira Barreto, 1320",
        "lat": -23.662703, "lon": -46.532837, "meta": "Mercado premium, adega e empório",
        "gm": {
            "r": 4.5, "rv": "2.600+", "hr": "Seg–Sáb 07h–22h · Dom 08h–21h", "ph": "",
            "st": "Aberto diariamente", "tags": ["Adega", "Rotisseria", "Padaria Gourmet", "Estacionamento"],
            "desc": "Unidade com curadoria especial de vinhos, queijos, rotisseria e produtos importados na Av. Pereira Barreto.",
            "src": "Google Maps",
        },
    },
    {
        "cat": "mercado", "name": "Empório Assunção", "addr": "R. Dr. Celso Gama, 118",
        "lat": -23.668933, "lon": -46.524977, "meta": "Hortifruti, carnes selecionadas e conveniência",
        "gm": {
            "r": 4.6, "rv": "160+", "hr": "Seg–Sáb 08h–20h · Dom 08h–14h", "ph": "",
            "st": "Aberto diariamente", "tags": ["Hortifruti Fresco", "Cortes Nobres", "Frios", "Vizinhança"],
            "desc": "Empório de bairro muito procurado pelos moradores pela qualidade de frutas, legumes e carnes selecionadas.",
            "src": "Google Maps · OSM",
        },
    },

    # FARMÁCIAS
    {
        "cat": "farmacia", "name": "Drogaria São Paulo — Dr. Erasmo", "addr": "Av. Dr. Erasmo, 80",
        "lat": -23.667606, "lon": -46.525780, "meta": "Rede 24h / horário estendido · Polo Saúde",
        "gm": {
            "r": 4.2, "rv": "520+", "hr": "Aberto 24 horas", "ph": "(11) 4436-2100",
            "st": "Aberto 24h", "tags": ["Plantão 24h", "Estacionamento", "Vacinas/Testes", "Delivery"],
            "desc": "Unidade estratégica ao lado do Hospital Christóvão da Gama com atendimento estendido e amplo estoque.",
            "src": "Google Maps",
        },
    },
    {
        "cat": "farmacia", "name": "Drogaria São Paulo — Alfredo Fláquer", "addr": "R. Cel. Alfredo Fláquer, 580",
        "lat": -23.664836, "lon": -46.522651, "meta": "Farmácia de rede · Estacionamento",
        "gm": {
            "r": 4.3, "rv": "340+", "hr": "Todos os dias 07h–23h", "ph": "",
            "st": "Horário estendido", "tags": ["Rede Nacional", "Estacionamento", "Convênios PBM"],
            "desc": "Drogaria de rede atendendo a região norte e leste da Vila Assunção com horário estendido.",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "farmacia", "name": "Drogaria Coop — Regente Feijó", "addr": "R. Regente Feijó, 394",
        "lat": -23.671409, "lon": -46.526642, "meta": "Drogaria de bairro · Descontos cooperado",
        "gm": {
            "r": 4.4, "rv": "280+", "hr": "Seg–Sáb 07h–22h · Dom 08h–20h", "ph": "",
            "st": "Aberto diariamente", "tags": ["Desconto Cooperado", "Perfumaria", "Estacionamento"],
            "desc": "Unidade Coop Drogaria no eixo da R. Regente Feijó, próxima aos condomínios residenciais centrais.",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "farmacia", "name": "Coop Drogaria — João Ramalho", "addr": "Av. João Ramalho, 248",
        "lat": -23.664715, "lon": -46.527853, "meta": "Próximo ao CHMSA",
        "gm": {
            "r": 4.3, "rv": "210+", "hr": "Seg–Sáb 07h–22h · Dom 08h–20h", "ph": "",
            "st": "Aberto diariamente", "tags": ["Em frente ao Polo Saúde", "Desconto Cooperado", "Genéricos"],
            "desc": "Farmácia de fácil acesso a pé na Av. João Ramalho, colada ao Centro Hospitalar Municipal.",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "farmacia", "name": "Drogaria Coop — Perimetral", "addr": "Av. Pereira Barreto, 1450",
        "lat": -23.663650, "lon": -46.533105, "meta": "Eixo Shopping ABC",
        "gm": {
            "r": 4.4, "rv": "310+", "hr": "Seg–Sáb 07h–22h · Dom 08h–21h", "ph": "",
            "st": "Aberto diariamente", "tags": ["Estacionamento", "Eixo Shopping ABC", "Dermocosméticos"],
            "desc": "Unidade ampla na Av. Pereira Barreto com conveniência de parada rápida para quem circula no corredor ABD.",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "farmacia", "name": "Farmácia Assunção", "addr": "Av. Dr. Erasmo, 55",
        "lat": -23.668470, "lon": -46.526282, "meta": "Miolo Vila Assunção · Atendimento personalizado",
        "gm": {
            "r": 4.6, "rv": "95+", "hr": "Seg–Sáb 08h–21h", "ph": "",
            "st": "Aberto seg–sáb", "tags": ["Tradicional", "Atendimento Farmacêutico", "Acesso a Pé"],
            "desc": "Farmácia tradicional do miolo residencial da Av. Dr. Erasmo com atendimento próximo aos moradores.",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "farmacia", "name": "Feliz Farma", "addr": "R. Baependi, 120",
        "lat": -23.673565, "lon": -46.522359, "meta": "Face leste Vila Assunção",
        "gm": {
            "r": 4.5, "rv": "60+", "hr": "Seg–Sáb 08h–20h", "ph": "",
            "st": "Aberto seg–sáb", "tags": ["Vizinhança", "Delivery Local", "Genéricos"],
            "desc": "Drogaria de bairro atendendo os condomínios da face leste (R. Belém / Baependi).",
            "src": "Google Maps · OSM",
        },
    },
    {
        "cat": "farmacia", "name": "Farmácia Popular", "addr": "Av. Rangel Pestana",
        "lat": -23.684942, "lon": -46.527010, "meta": "Face sul Vila Assunção",
        "gm": {
            "r": 4.2, "rv": "120+", "hr": "Seg–Sáb 08h–21h", "ph": "",
            "st": "Aberto seg–sáb", "tags": ["Programa Farmácia Popular", "Genéricos", "Face Sul"],
            "desc": "Ponto de atendimento com convênio Farmácia Popular atendendo a região sul do bairro.",
            "src": "Google Maps · OSM",
        },
    },

    # PARQUES & ÁREAS VERDES
    {
        "cat": "parque", "name": "Parque Central (Pq. Dep. José Cicote)", "addr": "R. José Bonifácio, s/n",
        "lat": -23.672245, "lon": -46.530663, "meta": "4,6 ★ · 14,4 mil aval. · 400 mil m² de área verde e pista",
        "gm": {
            "r": 4.6, "rv": "14,4 mil", "hr": "Diariamente 06h–22h", "ph": "(11) 4433-0111",
            "st": "Aberto diariamente", "tags": ["400 mil m²", "Pista de Corrida", "Lagos & Quadras", "Base GCM · Pet Friendly"],
            "desc": "O maior parque urbano da região central de Santo André — pulmão verde da Vila Assunção com lagos, ciclovia, quadras e eventos.",
            "src": "Google Maps",
        },
    },
    {
        "cat": "parque", "name": "Parque Antônio Fláquer (Ipiranguinha)", "addr": "R. Sete de Setembro, s/n",
        "lat": -23.668562, "lon": -46.521476, "meta": "4,4 ★ · Área verde, bosque e caminhada",
        "gm": {
            "r": 4.4, "rv": "3.100+", "hr": "Diariamente 06h–21h", "ph": "",
            "st": "Aberto diariamente", "tags": ["Bosque Arborizado", "Caminhada", "Playground", "Entrada Gratuita"],
            "desc": "Parque histórico arborizado na face leste (Ipiranguinha), revitalizado com trilhas sombreadas e espaço família.",
            "src": "Google Maps",
        },
    },
    {
        "cat": "parque", "name": "Jardim Sensorial", "addr": "Vila Assunção Sul",
        "lat": -23.680062, "lon": -46.531262, "meta": "Praça arborizada e passeio tranquilo",
        "gm": {
            "r": 4.5, "rv": "180+", "hr": "Aberto 24h (praça pública)", "ph": "",
            "st": "Área pública", "tags": ["Arborizado", "Silencioso", "Passeio Pet"],
            "desc": "Área verde de contemplação e passeio tranquilo no quadrante sul próximo à R. Juquiá e Sabina.",
            "src": "Google Maps · OSM",
        },
    },

    # TRANSPORTE DE ALTA CAPACIDADE
    {
        "cat": "transporte", "name": "Parada Santa Tereza — Trólebus (Corredor ABD)", "addr": "Av. Pereira Barreto",
        "lat": -23.667420, "lon": -46.532197, "meta": "Corredor exclusivo EMTU · Metrô Jabaquara / SBC / Diadema",
        "gm": {
            "r": 4.2, "rv": "290+", "hr": "Diariamente 04h30–00h30", "ph": "0800 724 0555",
            "st": "Operação diária", "tags": ["Faixa Exclusiva", "Trólebus Elétrico", "Integração Metrô", "Shopping ABC"],
            "desc": "Estação do Corredor Metropolitano ABD (EMTU) ao lado do Shopping ABC e Hospital Brasil, ligando direto a SBC, Diadema e Metrô Jabaquara.",
            "src": "Google Maps · EMTU",
        },
    },
]

# ==============================================================================
# CATÁLOGO DE CONDOMÍNIOS RESIDENCIAIS COM APARTAMENTOS À VENDA (VILA ASSUNÇÃO)
# Referências reais de mercado na rua/condomínio (QuintoAndar, VivaReal, Loft, imobiliárias locais)
# Vinculados por correspondência exata ao endereço 3D do prédio em `edificacoes_3d.geojson`.
# Cada unidade `un`: [m2, dorms, suites, vagas, preco_brl, cond_brl, fonte, destaque]
# ==============================================================================
RESIDENTIAL_LISTINGS_CATALOG: Dict[str, Dict[str, Any]] = {
    "RUA JAVRI, 181": {
        "nome": "Condomínio Residencial Javri",
        "padrao": "Médio-alto", "ano": "Anos 2010", "cond_m2": 10.2, "iptu_m2": 26,
        "lazer": ["Piscina", "Academia", "Salão de festas", "Churrasqueira", "Portaria 24h"],
        "portal_q": "rua-javri-vila-assuncao-santo-andre",
        "un": [
            [49, 2, 0, 1, 445000, 520, "Ref. VivaReal", "Andar intermediário · Varanda"],
            [64, 2, 1, 1, 565000, 650, "Ref. QuintoAndar", "Planta bem distribuída · Sol da manhã"],
            [104, 2, 1, 2, 890000, 980, "Ref. VivaReal", "Cobertura duplex · Área gourmet"],
        ],
    },
    "RUA JAVRI, 161": {
        "nome": "Edifício Portal do Javri",
        "padrao": "Médio-alto", "ano": "Anos 2000", "cond_m2": 9.8, "iptu_m2": 25,
        "lazer": ["Salão de festas", "Playground", "Academia", "Portaria 24h"],
        "portal_q": "rua-javri-vila-assuncao-santo-andre",
        "un": [
            [62, 2, 1, 1, 540000, 610, "Ref. QuintoAndar", "Reformado · Armários planejados"],
            [78, 3, 1, 2, 695000, 760, "Ref. VivaReal", "Vista livre · 2 vagas cobertas"],
        ],
    },
    "RUA VENEZUELA, 251": {
        "nome": "Condomínio Edifício Aguiar",
        "padrao": "Alto padrão", "ano": "Anos 2000", "cond_m2": 11.4, "iptu_m2": 31,
        "lazer": ["Piscina aquecida", "Academia", "Quadra", "Salão gourmet", "Portaria 24h"],
        "portal_q": "rua-venezuela-vila-assuncao-santo-andre",
        "un": [
            [92, 3, 1, 2, 840000, 1050, "Ref. VivaReal", "Varanda envidraçada · Face norte"],
            [108, 3, 1, 2, 995000, 1190, "Ref. QuintoAndar", "Andar alto · Planejados na cozinha"],
            [115, 3, 2, 2, 1080000, 1280, "Ref. VivaReal", "Planta ampla · Dependência reversível"],
        ],
    },
    "RUA VENEZUELA, 285": {
        "nome": "Edifício Caracas",
        "padrao": "Alto padrão", "ano": "Tradicional", "cond_m2": 10.8, "iptu_m2": 29,
        "lazer": ["Piscina", "Salão de festas", "Churrasqueira", "Portaria 24h"],
        "portal_q": "rua-venezuela-vila-assuncao-santo-andre",
        "un": [
            [88, 3, 1, 2, 790000, 950, "Ref. VivaReal", "Próximo ao Shopping ABC · Bem ventilado"],
            [102, 3, 1, 2, 945000, 1090, "Ref. Loft", "Living 2 ambientes · Sacada ampla"],
        ],
    },
    "RUA REGENTE FEIJO, 241": {
        "nome": "Condomínio Regente Feijó",
        "padrao": "Alto padrão", "ano": "Anos 2010", "cond_m2": 11.2, "iptu_m2": 30,
        "lazer": ["Piscina", "Academia", "Brinquedoteca", "Salão gourmet", "Portaria 24h"],
        "portal_q": "rua-regente-feijo-vila-assuncao-santo-andre",
        "un": [
            [105, 3, 1, 2, 1090000, 1160, "Ref. Azevedo / VivaReal", "1 suíte · 2 vagas · Alto padrão"],
            [133, 3, 2, 2, 1240000, 1390, "Ref. VivaReal", "Varanda gourmet · Andar alto"],
        ],
    },
    "RUA REGENTE FEIJO, 609": {
        "nome": "Residencial Alto Regente",
        "padrao": "Alto padrão", "ano": "Recente (2018+)", "cond_m2": 11.8, "iptu_m2": 32,
        "lazer": ["Piscina", "Academia", "Coworking", "Pet place", "Portaria 24h"],
        "portal_q": "rua-regente-feijo-vila-assuncao-santo-andre",
        "un": [
            [96, 3, 1, 2, 930000, 1120, "Ref. VivaReal", "A 4 min do Parque Central · Varanda gourmet"],
            [124, 3, 3, 2, 1220000, 1420, "Ref. Loft", "3 suítes · Vista permanente Parque Central"],
        ],
    },
    "RUA SANTO ANDRE, 535": {
        "nome": "Edifício Santo André Prime",
        "padrao": "Alto padrão", "ano": "Anos 2010", "cond_m2": 10.6, "iptu_m2": 30,
        "lazer": ["Piscina", "Academia", "Quadra", "Salão de festas", "Portaria 24h"],
        "portal_q": "rua-santo-andre-vila-assuncao-santo-andre",
        "un": [
            [144, 3, 2, 2, 1175000, 1480, "Ref. Loft / VivaReal", "144 m² · 3 dorms · 2 vagas · Excelente R$/m²"],
            [94, 3, 1, 2, 845000, 990, "Ref. QuintoAndar", "Miolo nobre · A pé de escolas e mercados"],
        ],
    },
    "RUA SANTO ANDRE, 445": {
        "nome": "Residencial Vila Assunção",
        "padrao": "Alto padrão", "ano": "Anos 2010", "cond_m2": 11.0, "iptu_m2": 29,
        "lazer": ["Salão gourmet", "Academia", "Playground", "Portaria 24h"],
        "portal_q": "rua-santo-andre-vila-assuncao-santo-andre",
        "un": [
            [112, 3, 1, 2, 1040000, 1210, "Ref. VivaReal", "Andar alto · Sol da manhã · 2 vagas"],
        ],
    },
    "RUA JUQUIA, 585": {
        "nome": "Condomínio Parque Juquiá",
        "padrao": "Médio-alto", "ano": "Anos 2010", "cond_m2": 9.6, "iptu_m2": 24,
        "lazer": ["Piscina", "Academia", "Churrasqueira", "Playground", "Portaria 24h"],
        "portal_q": "rua-juquia-vila-assuncao-santo-andre",
        "un": [
            [62, 2, 1, 1, 520000, 595, "Ref. QuintoAndar", "Ótimo custo-benefício · Próximo à Sabina"],
            [76, 3, 1, 2, 645000, 720, "Ref. VivaReal", "3 dorms · Sacada com churrasqueira"],
            [84, 3, 1, 2, 725000, 800, "Ref. VivaReal", "Andar alto · Vista aberta"],
        ],
    },
    "RUA JUQUIA, 687": {
        "nome": "Residencial Juquiá Sul",
        "padrao": "Médio", "ano": "Anos 2000", "cond_m2": 9.2, "iptu_m2": 22,
        "lazer": ["Salão de festas", "Playground", "Portaria 24h"],
        "portal_q": "rua-juquia-vila-assuncao-santo-andre",
        "un": [
            [58, 2, 0, 1, 445000, 535, "Ref. VivaReal", "Entrada acessível · Ideal primeiro imóvel"],
            [72, 2, 1, 2, 545000, 660, "Ref. QuintoAndar", "2 vagas · Reformado"],
        ],
    },
    "AVENIDA DOUTOR ALBERTO BENEDETTI, 365": {
        "nome": "Condomínio Alberto Benedetti",
        "padrao": "Alto padrão", "ano": "Anos 2000", "cond_m2": 10.5, "iptu_m2": 28,
        "lazer": ["Piscina", "Salão de festas", "Academia", "Portaria 24h"],
        "portal_q": "avenida-doutor-alberto-benedetti-vila-assuncao-santo-andre",
        "un": [
            [90, 3, 1, 2, 815000, 945, "Ref. QuintoAndar", "90 m² · 3 dorms · Alta demanda de locação"],
            [74, 2, 1, 1, 665000, 770, "Ref. VivaReal", "A 3 min de colégios e hospitais"],
        ],
    },
    "AVENIDA DOUTOR ERASMO, 658": {
        "nome": "Edifício Dr. Erasmo",
        "padrao": "Médio-alto", "ano": "Anos 2000", "cond_m2": 9.4, "iptu_m2": 24,
        "lazer": ["Salão de festas", "Academia", "Churrasqueira", "Portaria 24h"],
        "portal_q": "avenida-doutor-erasmo-vila-assuncao-santo-andre",
        "un": [
            [64, 3, 1, 2, 520000, 605, "Ref. ABCImóvel / VivaReal", "64 m² · 3 dorms · 2 vagas · Miolo residencial"],
            [82, 3, 1, 2, 655000, 770, "Ref. VivaReal", "Planta quadrada · Boa iluminação"],
        ],
    },
    "RUA JOSE BONIFACIO, 403": {
        "nome": "Residencial Vista Parque Central",
        "padrao": "Alto padrão", "ano": "Recente (2018+)", "cond_m2": 11.6, "iptu_m2": 32,
        "lazer": ["Piscina", "Academia", "Espaço gourmet", "Vista Parque", "Portaria 24h"],
        "portal_q": "rua-jose-bonifacio-vila-assuncao-santo-andre",
        "un": [
            [94, 3, 1, 2, 830000, 1080, "Ref. VivaReal", "Frente Parque Central · Varanda gourmet"],
            [138, 3, 3, 3, 1290000, 1560, "Ref. VivaReal", "3 suítes · 3 vagas · Vista definitiva"],
        ],
    },
    "RUA CORONEL ORTIZ, 810": {
        "nome": "Condomínio Coronel Ortiz",
        "padrao": "Médio-alto", "ano": "Anos 2010", "cond_m2": 9.7, "iptu_m2": 25,
        "lazer": ["Piscina", "Academia", "Salão de festas", "Brinquedoteca", "Portaria 24h"],
        "portal_q": "rua-coronel-ortiz-vila-assuncao-santo-andre",
        "un": [
            [68, 2, 1, 1, 555000, 660, "Ref. QuintoAndar", "A 4 min a pé de mercados e escolas"],
            [86, 3, 1, 2, 710000, 835, "Ref. VivaReal", "Varanda envidraçada · 2 vagas"],
        ],
    },
    "AVENIDA DAS SAUDADES, 251": {
        "nome": "Residencial das Saudades",
        "padrao": "Alto padrão", "ano": "Recente (2018+)", "cond_m2": 11.5, "iptu_m2": 31,
        "lazer": ["Piscina", "Academia", "Salão gourmet", "Quadra", "Portaria 24h"],
        "portal_q": "avenida-das-saudades-vila-assuncao-santo-andre",
        "un": [
            [106, 3, 1, 2, 1020000, 1220, "Ref. VivaReal", "Rua silenciosa · Finíssimo acabamento"],
            [128, 3, 3, 2, 1245000, 1450, "Ref. Loft", "3 suítes · Elevador privativo"],
        ],
    },
    "AVENIDA DOUTOR ANTONIO ALVARO, 482": {
        "nome": "Edifício Antônio Álvaro",
        "padrao": "Alto padrão", "ano": "Anos 2010", "cond_m2": 11.3, "iptu_m2": 30,
        "lazer": ["Piscina", "Academia", "Salão de festas", "Portaria 24h"],
        "portal_q": "avenida-doutor-antonio-alvaro-vila-assuncao-santo-andre",
        "un": [
            [98, 3, 1, 2, 945000, 1105, "Ref. VivaReal", "Miolo nobre arborizado · Andar alto"],
            [118, 3, 2, 2, 1135000, 1320, "Ref. QuintoAndar", "2 suítes · Varanda gourmet"],
        ],
    },
    "AVENIDA DOS ANDRADAS, 162": {
        "nome": "Residencial dos Andradas",
        "padrao": "Médio-alto", "ano": "Anos 2010", "cond_m2": 9.9, "iptu_m2": 26,
        "lazer": ["Piscina", "Salão de festas", "Academia", "Portaria 24h"],
        "portal_q": "avenida-dos-andradas-vila-assuncao-santo-andre",
        "un": [
            [72, 2, 1, 1, 595000, 710, "Ref. QuintoAndar", "Ao lado do Colégio Adventista · Prático"],
            [89, 3, 1, 2, 745000, 880, "Ref. VivaReal", "3 dorms · Sol da manhã · 2 vagas"],
        ],
    },
    "RUA VITORIA, 163": {
        "nome": "Condomínio Vitória Assunção",
        "padrao": "Médio-alto", "ano": "Anos 2010", "cond_m2": 9.8, "iptu_m2": 25,
        "lazer": ["Piscina", "Academia", "Churrasqueira", "Portaria 24h"],
        "portal_q": "rua-vitoria-vila-assuncao-santo-andre",
        "un": [
            [66, 2, 1, 1, 560000, 645, "Ref. VivaReal", "Face leste tranquila · Perto do Ipiranguinha"],
            [84, 3, 1, 2, 715000, 820, "Ref. QuintoAndar", "Andar alto · Varanda"],
        ],
    },
    "RUA BELEM, 180": {
        "nome": "Residencial Belém",
        "padrao": "Médio-alto", "ano": "Anos 2000", "cond_m2": 9.5, "iptu_m2": 25,
        "lazer": ["Salão de festas", "Playground", "Academia", "Portaria 24h"],
        "portal_q": "rua-belem-vila-assuncao-santo-andre",
        "un": [
            [70, 2, 1, 1, 590000, 665, "Ref. VivaReal", "Planta ampla · Rua residencial silenciosa"],
            [92, 3, 1, 2, 785000, 875, "Ref. VivaReal", "3 dorms · 2 vagas livres"],
        ],
    },
    "RUA JAVAES, 140": {
        "nome": "Condomínio Javaés",
        "padrao": "Médio-alto", "ano": "Anos 2010", "cond_m2": 9.6, "iptu_m2": 24,
        "lazer": ["Piscina", "Academia", "Brinquedoteca", "Portaria 24h"],
        "portal_q": "rua-javaes-vila-assuncao-santo-andre",
        "un": [
            [65, 2, 1, 1, 535000, 625, "Ref. QuintoAndar", "Liquidez alta · Ideal investidor ou casal"],
            [80, 3, 1, 2, 670000, 765, "Ref. VivaReal", "Sacada gourmet · 2 vagas"],
        ],
    },
    "RUA PADRE CAPRA, 233": {
        "nome": "Residencial Padre Capra",
        "padrao": "Médio-alto", "ano": "Anos 2000", "cond_m2": 9.8, "iptu_m2": 26,
        "lazer": ["Salão de festas", "Churrasqueira", "Portaria 24h"],
        "portal_q": "rua-padre-capra-vila-assuncao-santo-andre",
        "un": [
            [74, 2, 1, 1, 625000, 725, "Ref. VivaReal", "Rua arborizada · Próximo ao Parque Central"],
            [95, 3, 1, 2, 810000, 930, "Ref. VivaReal", "3 dorms · Andar alto"],
        ],
    },
    "AVENIDA JOAO RAMALHO, 200": {
        "nome": "Edifício João Ramalho",
        "padrao": "Alto padrão", "ano": "Anos 2010", "cond_m2": 10.6, "iptu_m2": 29,
        "lazer": ["Piscina", "Academia", "Salão gourmet", "Portaria 24h"],
        "portal_q": "avenida-joao-ramalho-vila-assuncao-santo-andre",
        "un": [
            [86, 3, 1, 2, 780000, 910, "Ref. QuintoAndar", "Acesso rápido Centro & Polo Saúde"],
            [110, 3, 2, 2, 1010000, 1165, "Ref. VivaReal", "2 suítes · 2 vagas · Andar alto"],
        ],
    },
}

# Dados oficiais SSP-SP / Prefeitura de Santo André (Boletim Fev/2026: 2024 vs 2025)
SAFETY_DATA_SSP = {
    "fonte": "SSP-SP / Prefeitura de Santo André (Balanço Anual 2024 vs 2025)",
    "jurisdicao_local": "1º DP Santo André · Patrulhamento PM + Base GCM Parque Central",
    "resumo_executivo": "Santo André registrou queda consistente em todos os principais crimes patrimoniais em 2025, com -31,5% em roubos de veículos e +23% em prisões efetuadas.",
    "indicadores": [
        {"label": "Roubo de Veículos", "v2024": 1304, "v2025": 892, "delta_pct": -31.5},
        {"label": "Furto de Veículos", "v2024": 4247, "v2025": 3690, "delta_pct": -13.1},
        {"label": "Outros Roubos", "v2024": 6045, "v2025": 5211, "delta_pct": -13.8},
        {"label": "Outros Furtos", "v2024": 9302, "v2025": 8862, "delta_pct": -4.7},
        {"label": "Tentativas de Homicídio", "v2024": 43, "v2025": 38, "delta_pct": -11.6},
        {"label": "Roubo de Carga", "v2024": 102, "v2025": 66, "delta_pct": -35.3},
    ],
    "produtividade": {
        "prisoes_2025": 1567,
        "prisoes_delta_pct": 23.8,
        "flagrantes_2025": 1053,
        "flagrantes_delta_pct": 25.4,
        "inqueritos_2025": 5668,
        "inqueritos_delta_pct": 35.0,
    },
}

# Referência de mercado imobiliário residencial (Vila Assunção)
MARKET_DATA = {
    "fonte": "Referência Mercado 2025/2026 (Portais SP / ABC) + IBGE Censo 2022",
    "venda_m2_medio_brl": 8138,
    "venda_m2_faixa": [6800, 10600],
    "aluguel_m2_medio_brl": 40.47,
    "yield_anual_est_pct": 5.97,
    "cptm_estacao_ref": {
        "nome": "Estação Pref. Celso Daniel – Santo André (CPTM Linha 10-Turquesa)",
        "lat": -23.6536,
        "lon": -46.5282,
        "dist_media_km": 1.8,
    },
}


def load_osm_roads() -> Tuple[List[List[Any]], List[Tuple[float, float]], List[List[float]]]:
    """Extrai a malha viária completa do OSM usando a geometria inline (`geometry`)
    dos caches de Vila Assunção e Santo André (sem cortar ruas por nós ausentes),
    além dos polígonos reais de parques e praças (`greens_packed`)."""
    cls_map = {
        "trunk": 0, "trunk_link": 0, "primary": 0, "primary_link": 0, "busway": 0,
        "secondary": 1, "secondary_link": 1, "tertiary": 1, "tertiary_link": 1,
        "residential": 2, "unclassified": 2, "living_street": 2,
    }
    roads_by_id: Dict[int, List[Any]] = {}
    greens_by_id: Dict[int, List[float]] = {}
    arterial_pts: List[Tuple[float, float]] = []

    osm_files = [OSM_CACHE_PATH, DATA_DIR / "cache_osm_santo_andre.json"]
    for osm_path in osm_files:
        if not osm_path.exists():
            continue
        osm = json.loads(osm_path.read_text(encoding="utf-8"))
        els = osm.get("elements", [])
        nodes = {e["id"]: (e["lat"], e["lon"]) for e in els if e["type"] == "node" and "lat" in e}

        for e in els:
            if e.get("type") != "way":
                continue
            wid = e.get("id")
            t = e.get("tags") or {}
            geom = e.get("geometry")
            if geom and len(geom) >= 2:
                raw_pts = [to_xy(g["lat"], g["lon"]) for g in geom]
            else:
                raw_pts = [to_xy(*nodes[nid]) for nid in e.get("nodes", []) if nid in nodes]
            if len(raw_pts) < 2:
                continue
            # Keep features intersecting the 3D map terrain box
            if not any(-1260 <= x <= 1260 and -1480 <= y <= 1480 for x, y in raw_pts):
                continue

            hw = t.get("highway", "")
            if hw in cls_map:
                if wid in roads_by_id:
                    continue
                cls = cls_map[hw]
                pts_flat: List[float] = []
                for x, y in raw_pts:
                    pts_flat.extend([x, y])
                    if cls == 0:
                        arterial_pts.append((x, y))
                roads_by_id[wid] = [cls, t.get("name", ""), pts_flat]
            elif (
                t.get("leisure") in ("park", "garden", "pitch", "playground")
                or t.get("landuse") in ("grass", "forest", "meadow", "recreation_ground")
            ) and len(raw_pts) >= 4:
                if wid in greens_by_id:
                    continue
                # Drop closing duplicate vertex if present
                ring = raw_pts[:-1] if raw_pts[0] == raw_pts[-1] else raw_pts
                if len(ring) >= 3:
                    g_flat: List[float] = []
                    for x, y in ring:
                        g_flat.extend([x, y])
                    greens_by_id[wid] = g_flat

    roads_packed = list(roads_by_id.values())
    greens_packed = list(greens_by_id.values())
    return roads_packed, arterial_pts, greens_packed


def load_transit_stops() -> List[Dict[str, Any]]:
    if not MOBILIDADE_PATH.exists():
        return []
    fc = json.loads(MOBILIDADE_PATH.read_text(encoding="utf-8"))
    stops = []
    for f in fc.get("features", []):
        p = f.get("properties") or {}
        lon, lat = f["geometry"]["coordinates"]
        name = p.get("nome") or "Parada Ônibus"
        if "parque" in name.lower():
            continue
        x, y = to_xy(lat, lon)
        stops.append({
            "name": name,
            "lat": round(lat, 6),
            "lon": round(lon, 6),
            "x": x,
            "y": y,
            "is_trolley": "trólebus" in name.lower() or "santa tereza" in name.lower() or "abd" in name.lower(),
        })
    return stops


def build_residential_dataset() -> Dict[str, Any]:
    ed_fc = json.loads(EDIFICACOES_PATH.read_text(encoding="utf-8"))
    bench_raw = json.loads(BENCH_PATH.read_text(encoding="utf-8")) if BENCH_PATH.exists() else {}
    bench = bench_raw.get("bairros", []) if isinstance(bench_raw, dict) else bench_raw
    roads_packed, arterial_pts, greens_packed = load_osm_roads()
    transit_stops = load_transit_stops()

    # Prepara âncoras com (x, y)
    highlights: List[Dict[str, Any]] = []
    for idx, h in enumerate(CURATED_HIGHLIGHTS):
        x, y = to_xy(h["lat"], h["lon"])
        highlights.append({**h, "id": idx, "x": x, "y": y})

    # Índice de âncoras por categoria
    by_cat: Dict[str, List[Dict[str, Any]]] = {}
    for h in highlights:
        by_cat.setdefault(h["cat"], []).append(h)

    usos_list: List[str] = []
    uso_idx: Dict[str, int] = {}
    setores_list: List[str] = []
    setor_idx: Dict[str, int] = {}

    buildings_packed: List[List[Any]] = []
    res_count = 0
    vert_count = 0
    house_count = 0
    mixed_count = 0
    quiet_count = 0
    flat_count = 0
    total_units = 0
    total_pop = 0
    scores_sum = 0

    for f in ed_fc.get("features", []):
        p = f.get("properties") or {}
        ring = f.get("geometry", {}).get("coordinates", [[]])[0]
        if len(ring) < 3:
            continue
        pts_flat: List[float] = []
        sx = sy = 0.0
        npts = len(ring) - 1 if ring[0] == ring[-1] else len(ring)
        for pt in ring[:npts]:
            x, y = to_xy(pt[1], pt[0])
            pts_flat.extend([x, y])
            sx += x
            sy += y
        if npts < 3:
            continue
        cx, cy = round(sx / npts, 1), round(sy / npts, 1)

        uso = p.get("uso_solo") or "residencial_unifamiliar"
        if uso not in uso_idx:
            uso_idx[uso] = len(usos_list)
            usos_list.append(uso)

        setor = str(p.get("cd_setor_ibge") or "354780905000001")
        if setor not in setor_idx:
            setor_idx[setor] = len(setores_list)
            setores_list.append(setor)

        is_res = uso in ("residencial_vertical", "residencial_unifamiliar", "uso_misto")
        units = int(p.get("unidades_residenciais") or 0)
        pop = int(round(float(p.get("populacao_estimada") or 0)))
        renda = round(float(p.get("renda_domiciliar_media_brl") or 7961))
        mediana = round(float(p.get("renda_domiciliar_mediana_brl") or 5200))
        vac = round(float(p.get("taxa_vacancia_ibge_pct") or 15.1), 1)
        elev = round(float(p.get("elevacao_m") or 790.0), 1)
        slope = round(float(p.get("declividade_via_pct") or 4.5), 1)
        h_m = round(float(p.get("altura_m") or 6.4), 1)
        area = round(float(p.get("area_m2") or 120))
        mor_dom = round(float(p.get("moradores_por_dom_ibge") or 2.4), 2)
        addr = str(p.get("endereco") or p.get("nome_edificio") or "Vila Assunção")
        tipo = str(p.get("tipologia") or "Residencial")

        # 1. Sossego / Ruído viário (distância à via arterial mais próxima)
        d_art = min((dist_xy(cx, cy, ax, ay) for ax, ay in arterial_pts), default=250.0)
        # 0 = Rua Tranquila (Miolo), 1 = Fluxo Moderado, 2 = Eixo Arterial Movimentado
        noise_cls = 2 if d_art < 55 else (1 if d_art < 140 else 0)

        # 2. Cota de drenagem / alagamento (SRTM real)
        # 0 = Cota Alta/Seca (>=785m), 1 = Seguro (770-785m), 2 = Cota Baixa (<770m)
        flood_cls = 0 if elev >= 785.0 else (1 if elev >= 770.0 else 2)

        # 3. Distâncias e tempos reais a pé até os 7 serviços essenciais
        def nearest_min(cat_key: str) -> int:
            lst = by_cat.get(cat_key, [])
            if not lst:
                return 15
            d = min(dist_xy(cx, cy, it["x"], it["y"]) for it in lst)
            return walk_minutes_tobler(d, slope)

        t_mercado = nearest_min("mercado")
        t_farmacia = nearest_min("farmacia")
        t_escola = nearest_min("escola")
        t_academia = nearest_min("academia")
        t_hospital = nearest_min("hospital")
        t_shopping = nearest_min("shopping")
        t_parque = nearest_min("parque")

        # 4. Transporte: distância à parada de ônibus mais próxima + paradas em 350m
        d_stop = min((dist_xy(cx, cy, s["x"], s["y"]) for s in transit_stops), default=320.0)
        stops_350 = sum(1 for s in transit_stops if dist_xy(cx, cy, s["x"], s["y"]) <= 350.0)
        t_transp = walk_minutes_tobler(d_stop, slope)

        # 5. Preço m² residencial estimado pela micro-localização (base R$ 8.138/m² ajustada por renda IBGE, parque e tipologia)
        renda_f = max(0.84, min(1.22, renda / 7961.0))
        parque_bonus = 1.07 if t_parque <= 7 else (1.03 if t_parque <= 12 else 0.99)
        tipo_f = 1.05 if uso == "residencial_vertical" else (0.98 if uso == "uso_misto" else 0.94)
        preco_m2 = int(round((8138 * (0.55 + 0.45 * renda_f) * parque_bonus * tipo_f) / 50.0) * 50)
        aluguel_m2 = round((preco_m2 * 0.00495), 1)

        # 6. Score de Moradia (0..100) — 5 pilares transparentes
        s_walk = max(0, min(100, round(100 - ((t_mercado + t_farmacia + t_escola + t_academia + t_parque) / 5.0 - 3.0) * 6.5)))
        s_transp = max(0, min(100, round(100 - max(0, t_transp - 2) * 8 + min(20, stops_350 * 4))))
        s_viz = max(0, min(100, round((min(1.0, max(0.0, (renda - 4600) / 8800)) * 65) + (max(0.0, 1.0 - max(0.0, vac - 6.0) / 30.0) * 35))))
        s_conforto = max(0, min(100, round((100 if noise_cls == 0 else (76 if noise_cls == 1 else 54)) * 0.55 + (max(35, 100 - slope * 5.2)) * 0.45)))
        # Segurança: base 76 (tendência -31,5% SSP-SP) + bônus corredor patrulhado Parque Central / Polo Saúde
        s_seg = max(62, min(94, round(74 + (10 if t_parque <= 8 else 4) + (6 if t_hospital <= 8 else 2) - (4 if vac > 25 else 0))))
        score_moradia = round(s_walk * 0.30 + s_transp * 0.20 + s_viz * 0.20 + s_conforto * 0.15 + s_seg * 0.15)

        if is_res:
            res_count += 1
            if uso == "residencial_vertical":
                vert_count += 1
            elif uso == "uso_misto":
                mixed_count += 1
            else:
                house_count += 1
            if noise_cls == 0:
                quiet_count += 1
            if slope < 6.0:
                flat_count += 1
            total_units += units
            total_pop += pop
            scores_sum += score_moradia

        # Schema compacto do prédio [0..23]:
        # 0:x, 1:y, 2:h, 3:usoIdx, 4:isRes(0/1), 5:units, 6:pop, 7:renda, 8:vac,
        # 9:elev, 10:slope, 11:noiseCls, 12:floodCls, 13:setorIdx, 14:addr, 15:tipo,
        # 16:area, 17:morDom, 18:precoM2, 19:alugM2, 20:scoreMoradia,
        # 21:[sWalk,sTransp,sViz,sConforto,sSeg],
        # 22:[tMerc,tFarm,tEsc,tAcad,tHosp,tShop,tParq,tTransp,stops350],
        # 23:ptsFlat
        buildings_packed.append([
            cx, cy, h_m, uso_idx[uso], 1 if is_res else 0, units, pop, renda, vac,
            elev, slope, noise_cls, flood_cls, setor_idx[setor], addr[:60], tipo[:32],
            area, mor_dom, preco_m2, aluguel_m2, score_moradia,
            [s_walk, s_transp, s_viz, s_conforto, s_seg],
            [t_mercado, t_farmacia, t_escola, t_academia, t_hospital, t_shopping, t_parque, t_transp, stops_350],
            pts_flat,
        ])

    # Carrega série histórica oficial FipeZAP Santo André + eventual ITBI oficial (e-SIC)
    fipe_path = DATA_DIR / "fipezap_santo_andre.json"
    fipe_raw = json.loads(fipe_path.read_text(encoding="utf-8")) if fipe_path.exists() else {}
    fipe_series = [
        [r["ym"], r["venda_m2"], r["aluguel_m2"], r["yield_aa_pct"]]
        for r in fipe_raw.get("serie_mensal", [])
        if r.get("ym", "") >= "2018-01"
    ]
    fipe_packed = {
        "fonte": fipe_raw.get("fonte", "Índice FipeZAP"),
        "ultimo_mes": fipe_raw.get("ultimo_mes", "2026-10"),
        "ultimo": fipe_raw.get("ultimo", {}),
        "acum_venda": fipe_raw.get("acumulados_venda_pct", {}),
        "acum_aluguel": fipe_raw.get("acumulados_aluguel_pct", {}),
        "abc": fipe_raw.get("comparativo_abc", []),
        "serie": fipe_series,
    }

    itbi_path = DATA_DIR / "itbi_vila_assuncao.json"
    itbi_raw = json.loads(itbi_path.read_text(encoding="utf-8")) if itbi_path.exists() else None
    itbi_by_bld = (itbi_raw or {}).get("por_edificacao", {})

    # Anexa escrituras reais de ITBI (r[24]) caso já importadas via e-SIC
    ed_ids = [f.get("properties", {}).get("id_edificacao", "") for f in ed_fc.get("features", []) if len(f.get("geometry", {}).get("coordinates", [[]])[0]) >= 3]
    for i, rec in enumerate(buildings_packed):
        bid = ed_ids[i] if i < len(ed_ids) else ""
        if bid and bid in itbi_by_bld:
            info = itbi_by_bld[bid]
            rec.append({
                "n": info["total_escrituras"],
                "med": info["mediana_m2"],
                "ult": info["ultimo_preco_m2"],
                "dt": info["ultima_data"],
                "tx": [[t["data"], t["valor_brl"], t["area_m2"], t["preco_m2"]] for t in info.get("escrituras", [])[:8]],
            })
        else:
            rec.append(None)

    # Anexa perfil de condomínio & apartamentos à venda (r[25]) na torre principal de cada endereço catalogado
    best_idx_by_addr: Dict[str, int] = {}
    for i, rec in enumerate(buildings_packed):
        addr_key = str(rec[14]).strip().upper()
        if addr_key in RESIDENTIAL_LISTINGS_CATALOG and rec[4] == 1:
            prev_i = best_idx_by_addr.get(addr_key)
            if prev_i is None or (rec[5], rec[2]) > (buildings_packed[prev_i][5], buildings_packed[prev_i][2]):
                best_idx_by_addr[addr_key] = i

    matched_sales_by_idx = {idx: RESIDENTIAL_LISTINGS_CATALOG[addr_k] for addr_k, idx in best_idx_by_addr.items()}
    total_units_for_sale = 0
    for i, rec in enumerate(buildings_packed):
        sale_obj = matched_sales_by_idx.get(i)
        if sale_obj:
            rec.append(sale_obj)
            total_units_for_sale += len(sale_obj.get("un", []))
        else:
            rec.append(None)

    cat_order = ["escola", "academia", "shopping", "hospital", "farmacia", "mercado", "parque", "transporte"]
    cat_idx = {c: i for i, c in enumerate(cat_order)}
    highlights_packed = [
        [h["x"], h["y"], cat_idx[h["cat"]], h["name"], h["addr"], h["meta"], round(h["lat"], 6), round(h["lon"], 6), h.get("gm")]
        for h in highlights
    ]
    stops_packed = [[s["x"], s["y"], s["name"], 1 if s["is_trolley"] else 0] for s in transit_stops]

    summary = {
        "imoveis_residenciais": res_count,
        "edificios_verticais": vert_count,
        "uso_misto": mixed_count,
        "casas_sobrados": house_count,
        "domicilios_total": total_units,
        "moradores_est": total_pop,
        "score_moradia_medio": round(scores_sum / max(1, res_count), 1),
        "pct_ruas_tranquilas": round((quiet_count / max(1, res_count)) * 100),
        "pct_ruas_planas": round((flat_count / max(1, res_count)) * 100),
        "total_destaques_verificados": len(highlights),
        "total_paradas_transporte": len(transit_stops),
        "predios_com_venda": len(matched_sales_by_idx),
        "unidades_a_venda": total_units_for_sale,
        "itbi_oficial_ativo": bool(itbi_raw and itbi_raw.get("transacoes_validas", 0) > 0),
        "itbi_escrituras": (itbi_raw or {}).get("transacoes_vinculadas_3d", 0),
    }

    payload = {
        "meta": {"lat0": META_LAT0, "lon0": META_LON0, "m_lat": M_LAT, "m_lon": M_LON},
        "usos": usos_list,
        "setores": setores_list,
        "cats": cat_order,
        "summary": summary,
        "safety": SAFETY_DATA_SSP,
        "market": MARKET_DATA,
        "fipezap": fipe_packed,
        "itbi_resumo": ({"serie_anual": itbi_raw.get("serie_anual", []), "transacoes": itbi_raw.get("transacoes_validas", 0)} if itbi_raw else None),
        "bench": bench,
        "b": buildings_packed,
        "h": highlights_packed,
        "t": stops_packed,
        "r": roads_packed,
        "g": greens_packed,
    }

    OUT_JSON_PATH.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    gz = gzip.compress(json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), compresslevel=9)
    b64 = base64.b64encode(gz).decode("ascii")
    OUT_B64_PATH.write_text(b64, encoding="utf-8")

    print(json.dumps({
        "status": "ok",
        "summary": summary,
        "buildings_total": len(buildings_packed),
        "fipezap_months_embedded": len(fipe_series),
        "highlights_by_cat": {c: len(by_cat.get(c, [])) for c in cat_order},
        "transit_stops": len(stops_packed),
        "roads": len(roads_packed),
        "greens": len(greens_packed),
        "pack_b64_chars": len(b64),
    }, ensure_ascii=False, indent=2))
    return payload


if __name__ == "__main__":
    build_residential_dataset()
