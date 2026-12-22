# Performance: minifica os JS/CSS próprios de assets/ antes de copiar para a imagem final.
# Os arquivos do repositório continuam legíveis; só a cópia servida pelo servidor é minificada.
FROM node:22-slim AS assets
WORKDIR /build
COPY assets/ ./assets/
RUN for f in assets/ark-*.js assets/ark-v8.css; do \
      npx --yes esbuild@0.28.2 "$f" --minify --log-level=warning --outfile="$f.min" && mv "$f.min" "$f"; \
    done

FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr tesseract-ocr-por poppler-utils \
    && rm -rf /var/lib/apt/lists/*

COPY server.py ark_leitor.py ark_seguranca.py base_3d.py build_insights_data.py etl_ocr_prefeitura.py etl_zoneamento_viabilidade.py dashboard_insights.html index.html map-base.html vila_assuncao_3d.html maquete_threejs.html manifest.webmanifest sw.js ./
COPY geocoding_empreendimentos_cache.json catalogo_imobiliario_santo_andre.json *.geojson* ./
COPY --from=assets /build/assets/ ./assets/

RUN pip install --no-cache-dir fastapi uvicorn pillow

ENV PORT=8080
# Render, Railway e Cloud Run ficam atrás de um proxy: o IP do visitante vem no X-Forwarded-For
ENV ARK_PROXY_HOPS=1
EXPOSE 8080

CMD ["sh", "-c", "uvicorn server:app --host 0.0.0.0 --port ${PORT:-8080}"]
