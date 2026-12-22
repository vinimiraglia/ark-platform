# Santo André 3D — Inteligência Urbana & Imobiliária (53 Bairros · Apple Maps 3D DCE)

Plataforma geoespacial e imobiliária 3D interativa para **Santo André inteira (SP · IBGE `3547809`)**, com design inspirado no **Apple Maps 3D (Detailed City Experience)** e navegação hierárquica em camadas (`Cidade → Bairro → Imóvel / Estabelecimento`).

---

## Principais Funcionalidades

### 1. Navegação 3D em Camadas (`53 Bairros Oficiais IBGE 2022`)
- **Camada 1 — Visão Cidade (Santo André Inteira):**
  - Mapa 3D de todos os **53 bairros oficiais do Censo IBGE 2022 / CNEFE** (`594.428` moradores e `256.754` domicílios), corredor hídrico do **Rio Tamanduateí**, eixos arteriais e âncoras municipais (Grand Plaza Shopping, Atrium Shopping, Shopping ABC, Parque Celso Daniel, Parque Central, SESC, Sabina, Hospitais, Estações CPTM e UFABC).
  - **6 estilos e lentes 3D:** `Mapa Apple 3D` (padrão), `Preço m²`, `● À Venda`, `Renda IBGE`, `Score` e `População`.
  - **Drill-down em 1 clique:** clicar em qualquer bairro no mapa 3D ou na lista lateral desce suavemente para a maquete 3D daquele bairro.
- **Camada 2 — Visão Bairro 3D:**
  - *Vila Assunção* em modo **3D HD** (`2.166` edificações OSM+CNEFE, `542` vias completas com meio-fio branco, `59` áreas verdes, Lago do Parque Central, `40` âncoras verificadas e `22` condomínios com apartamentos à venda).
  - Demais **52 bairros** com edifícios verticais, residências e vias reais do CNEFE/OSM, parques arborizados e condomínios à venda.
  - Carros e pedestres 3D animados nas ruas e parques, sombras solares em tempo real (GPU Shadow Mapping 2048²) e alternância **Dia / Noite**.

### 2. Design Apple Maps 3D (Detailed City Experience)
- **Arquitetura em Calcário & Sandstone:** Edifícios em paleta quente de marfim, arenito e travertino (`#F2EAE0`, `#EBE0D3`, `#E3D8CB`) com **coroas/áticos escalonados** no topo das torres verticais.
- **Parques Vibrantes, Árvores 3D Volumétricas & Água Azul-Ciano:** Gramados em verde vivo (`#8EDE68`), árvores 3D multi-esféricas nos parques e avenidas, lagos e rios em azul-ciano (`#65C7F4`) e horizonte azul-celeste (`#DCEAF7`).
- **Barra Ark:** Marca à esquerda, cidade e bairro no centro, busca e filtros à direita com ícones Reicon Outline.
- **Marcadores de locais:** Ilustrações Reicon 3D com contornos na cor de cada categoria. Os mesmos ícones aparecem nos filtros, nos resultados de busca e nas fichas.

### 3. Prédios Residenciais & Catálogo `"● À Venda"` (`179 Condomínios · 419 Unidades`)
- **Destaques à venda:** Prédios com gradiente azul e setas 3D clicáveis acima das coberturas. O filtro **`À venda`** concentra essas oportunidades no mapa.
- **Ficha do Condomínio & Aba `● À Venda (N)`:** Nome do condomínio, padrão, ano, pavimentos, taxa de condomínio/IPTU, itens de lazer, lista de apartamentos disponíveis (preço, R$/m² vs. FipeZAP da quadra, área, dormitórios/suítes/vagas), simulação em 1 clique no **Dossiê do Corretor (PDF)** e links para VivaReal e QuintoAndar.

### 4. Perfis Públicos do Google Maps (`732 Estabelecimentos`)
- Ficha completa com banner arquitetônico, status de funcionamento, nota em estrelas e número de avaliações verificadas, horário de funcionamento, telefone, tags de serviços e atalhos diretos para **Fotos & Avaliações** e **Como Chegar** no Google Maps.

---

## Arquivos Principais

| Arquivo | Função |
|---|---|
| `dashboard_insights.html` | **Painel da Ark.** É o arquivo a editar; `index.html` é a cópia publicada, gerada por `scripts/sync_pages.py`. |
| `assets/ark-regras.js` | **Regras com data e fonte:** crédito, juros, ITBI, IR e escolha de comparáveis. Revise aqui quando uma regra mudar. |
| `ark_seguranca.py` / `base_3d.py` | Proteções do servidor / leitura e gravação da base do mapa 3D. |
| `tests/` | `node --test tests/*.test.js` e `python3 -m unittest discover -s tests`. |
| `vila_assuncao_3d.html` | **Aplicação 3D Autossuficiente (WebGL2 + 2D HUD):** contém todo o motor gráfico 3D; a base dos 53 bairros de Santo André fica em `assets/data/base-3d-vila.js` (carregada à parte, com cache próprio) — abre diretamente no navegador ou via FastAPI. |
| `map-base.html` | HTML de origem que o preview usa para aplicar as atualizações de interface sobre a base dos 53 bairros. |
| `scripts/externalize_3d_base.py` | Tira a base do mapa 3D de dentro do HTML (`assets/data/base-3d-*.js`) e atualiza o `?v=` das páginas quando a base muda. |
| `etl_santo_andre_cidade.py` | **ETL Municipal Completo (53 Bairros):** processa Censo IBGE 2022, CNEFE completo (`3547809_SANTO_ANDRE.zip`), OpenStreetMap, FipeZAP e perfis Google Maps, gerando `dados/santo_andre_cidade.json`. |
| `etl_residencial_vila_assuncao.py` | **ETL HD Vila Assunção:** gera a malha 3D de alta definição da Vila Assunção (`2.166` lotes, `40` âncoras Google Maps e `22` condomínios à venda). |
| `etl_seguranca_bairros.py` | Ocorrências da SSP-SP por bairro e por mil moradores, a partir de `fontes/seguranca_*`. |
| `etl_fipezap_santo_andre.py` | Série histórica mensal oficial FipeZAP de Santo André (2011–2026) — Venda, Locação e Yield. |
| `server.py` | **Backend FastAPI + SQLite Cache:** serve a plataforma em `/` e `/santo-andre-3d`, além das APIs `/api/santo-andre-cidade`, `/api/residencial` e `/api/fipezap`. |

---

## Execução

```bash
# 1. (Opcional) Regerar a base consolidada dos 53 bairros de Santo André
python3 etl_residencial_vila_assuncao.py
python3 etl_santo_andre_cidade.py

# 2. Iniciar o servidor FastAPI
uvicorn server:app --host 127.0.0.1 --port 8080
```

## Preço do m² por bairro

`etl_precos_bairros.py` grava o preço pedido de cada bairro com a origem e o número de anúncios. Os dados são de [A Corrida dos Bairros, Minuto Jaraguá](https://acorridadosbairros.com.br) (CC BY 4.0). Onde não há apartamentos suficientes, vale a mediana de casas (`fontes/precos_bairros_complemento.csv` traz o que falta na fonte principal) e, em último caso, o anúncio do catálogo. São preços de oferta, não de venda fechada.
