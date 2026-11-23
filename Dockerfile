FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr tesseract-ocr-por poppler-utils \
    && rm -rf /var/lib/apt/lists/*

COPY server.py etl_ocr_prefeitura.py etl_zoneamento_viabilidade.py index.html maquete_threejs.html manifest.webmanifest sw.js ./
COPY *.geojson* ./
COPY dados/benchmark_bairros_ibge2022.json ./dados/

RUN pip install --no-cache-dir fastapi uvicorn

EXPOSE 8080

CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8080"]
