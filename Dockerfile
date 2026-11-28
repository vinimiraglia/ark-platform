FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr tesseract-ocr-por poppler-utils \
    && rm -rf /var/lib/apt/lists/*

COPY server.py build_insights_data.py etl_ocr_prefeitura.py etl_zoneamento_viabilidade.py dashboard_insights.html index.html vila_assuncao_3d.html maquete_threejs.html manifest.webmanifest sw.js ./
COPY geocoding_empreendimentos_cache.json catalogo_imobiliario_santo_andre.json *.geojson* ./
COPY assets/ ./assets/
COPY dados/ ./dados/

RUN pip install --no-cache-dir fastapi uvicorn pillow

ENV PORT=8080
EXPOSE 8080

CMD ["sh", "-c", "uvicorn server:app --host 0.0.0.0 --port ${PORT:-8080}"]
