# Ark API — Deploy em 1 Clique (Extração Real de URLs + Malha 3D OSM)

O frontend da Ark roda estaticamente no GitHub Pages (`https://vinimiraglia.github.io/ark-platform/`).
Para ativar a **extração real de preço, m², condomínio, IPTU e fotos de qualquer URL** (QuintoAndar, ZAP, VivaReal, Loft, Imovelweb) + cache SQLite + malha real `edificacoes_3d.geojson`:

## Opção 1 — Render (Gratuito / Blueprint pronto)
1. Acesse [render.com](https://render.com) → **New → Blueprint** e conecte `vinimiraglia/ark-platform`.
2. O Render detecta automaticamente o arquivo `render.yaml` + `Dockerfile`.
3. Ao concluir o deploy (ex.: `https://ark-platform-api.onrender.com`), teste `GET /health`.

## Opção 2 — Railway
1. Acesse [railway.app](https://railway.app) → **New Project → Deploy from GitHub repo** (`vinimiraglia/ark-platform`).
2. O Railway usa `railway.json` + `Dockerfile` automaticamente.

## Conectar o GitHub Pages à API publicada
Abra o site uma única vez passando `?api=`:

```
https://vinimiraglia.github.io/ark-platform/?api=https://SUA-API.onrender.com
```

O navegador salva essa URL em `localStorage` (`ark_api_url`) e todas as análises por URL e quadras 3D passam a usar extração real ao vivo automaticamente. Para voltar ao modo 100% estático, acesse `?api=off`.
