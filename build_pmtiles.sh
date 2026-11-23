#!/usr/bin/env bash
# =============================================================================
# build_pmtiles.sh — Geração de Vector Tiles (PMTiles) para Escala Municipal/ABC
# =============================================================================
# Converte os GeoJSONs produzidos por `etl_santo_andre.py` em um único arquivo
# estático `santo_andre_3d.pmtiles` pronto para hospedagem em S3/Cloudflare R2
# e renderização a 60 FPS via Deck.gl MVTLayer / MapLibre PMTiles protocol.
#
# Pré-requisitos:
#   - tippecanoe (https://github.com/felt/tippecanoe)
#   - pmtiles CLI (opcional, caso tippecanoe não suporte saída .pmtiles direta)
# =============================================================================

set -euo pipefail

INPUT_DIR="${1:-.}"
OUT_FILE="${2:-${INPUT_DIR}/santo_andre_3d.pmtiles}"

if ! command -v tippecanoe >/dev/null 2>&1; then
  echo "Erro: 'tippecanoe' não encontrado no PATH."
  echo "Instale em Ubuntu/Debian via: sudo apt-get install tippecanoe (ou compile de https://github.com/felt/tippecanoe)"
  exit 1
fi

LAYERS=()
[[ -f "${INPUT_DIR}/edificacoes_3d.geojson" ]] && LAYERS+=("-L" "edificacoes:${INPUT_DIR}/edificacoes_3d.geojson")
[[ -f "${INPUT_DIR}/comercios_ativos.geojson" ]] && LAYERS+=("-L" "comercios:${INPUT_DIR}/comercios_ativos.geojson")
[[ -f "${INPUT_DIR}/atratores_mobilidade.geojson" ]] && LAYERS+=("-L" "mobilidade:${INPUT_DIR}/atratores_mobilidade.geojson")
[[ -f "${INPUT_DIR}/rede_viaria_relevo.geojson" ]] && LAYERS+=("-L" "relevo_vias:${INPUT_DIR}/rede_viaria_relevo.geojson")

if [[ ${#LAYERS[@]} -eq 0 ]]; then
  echo "Nenhum arquivo GeoJSON encontrado em ${INPUT_DIR}. Execute 'etl_santo_andre.py' primeiro."
  exit 1
fi

echo "Gerando Vector Tiles PMTiles em: ${OUT_FILE}"
tippecanoe \
  --output="${OUT_FILE}" \
  --force \
  --minimum-zoom=11 \
  --maximum-zoom=16 \
  --no-tile-compression=false \
  --detect-shared-borders \
  --simplification=4 \
  --drop-densest-as-needed \
  --extend-zooms-if-still-dropping \
  "${LAYERS[@]}"

echo "Concluído: $(ls -lh "${OUT_FILE}")"
