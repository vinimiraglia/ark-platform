# Atlas 3D Urbano — Vila Assunção & Jardim Bela Vista (Santo André - SP)

Plataforma geoespacial 3D completa com estética **Apple Maps (Detailed City Experience)** para mapear edificações residenciais e estabelecimentos comerciais ativos de **Vila Assunção** e **Jardim Bela Vista** (Santo André - SP · IBGE `3547809`).

- **Bounding Box:** Sul `-23.6765` | Oeste `-46.5445` | Norte `-23.6585` | Leste `-46.5265`
- **Faixas de CEP:** Vila Assunção (`09020-170` a `09030-710`) · Jardim Bela Vista (`09040-020` a `09041-456`)

---

## Arquivos do Projeto

| Arquivo | Função |
|---|---|
| `etl_mvp_gratuito.py` | **ETL Real Custo Zero (stdlib):** extrai edificações, POIs e mobilidade da API oficial do **OpenStreetMap**, relevo real **NASA SRTM 30m** (OpenTopoData) e microdados oficiais **IBGE CNEFE 2022 (`3547809_SANTO_ANDRE.zip`)**, gerando os GeoJSONs reais sem chaves pagas. |
| `etl_santo_andre.py` | **ETL Completo v2.0 (geopandas / osmnx):** adiciona cruzamento completo com **Receita Federal (CNPJ)**, **Google Places API (New)**, **Google Solar DSM**, **Setores Censitários IBGE**, `rapidfuzz`, detecção de **CNPJs Zumbis** e **LGPD**. |
| `baixar_bases_publicas.py` | Utilitário gratuito para download automático de CNEFE 2022, Setores Censitários SP e lote mensal de CNPJs da Receita Federal. |
| `index.html` | **Visualizador Web 3D Estilo Apple Maps (Dia / Noite / Satélite / Google):** MapLibre GL JS v4 + Deck.gl v8.9 com **Terreno 3D real**, **Hexágonos de Oportunidade White Space + ROI (R$/m²)**, **★ Dossiê Executivo Top 5 (CSV + PDF)**, **Isócronas Tobler (5/10/15 min)**, **Comparador A × B × C**, **Mobilidade**, **CNPJs Zumbis** e **LGPD**. |
| `server.py` | **Backend Proxy FastAPI + SQLite TTL Cache:** serve o frontend/GeoJSONs, calcula isócronas de Tobler em `/api/isochrone` e encapsula chaves Google Maps / ORS com cache de 30 dias. |
| `build_pmtiles.sh` | Pipeline `tippecanoe` para empacotar em `santo_andre_3d.pmtiles` (escala municipal / Grande ABC). |
| `Dockerfile` / `render.yaml` | Deploy gratuito em container ou Render Free Tier. |
| `.github/workflows/etl_mensal_santo_andre.yml` | Atualização mensal automatizada no GitHub Actions. |

---

## Execução Rápida (MVP 100% Gratuito)

```bash
# 1. Gerar GeoJSONs reais (OSM + NASA SRTM 30m + IBGE CNEFE 2022) — zero custo
python3 etl_mvp_gratuito.py

# 2. Subir o servidor FastAPI + Visualizador 3D Apple Maps
uvicorn server:app --host 127.0.0.1 --port 8080
```
