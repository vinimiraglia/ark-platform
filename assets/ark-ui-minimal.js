/* ============ ARK v9.0 MODULAR UI — MARKED.DEV EDITORIAL DATA SYSTEM + BLUE GLOBE HOME ============ */

let arkHomeCityFilter = '';
let arkSelectedCriterionId = 'preco';

function filterBfcmHomeCardsByCity(cityName) {
  arkHomeCityFilter = (cityName || '').trim();
  const bar = document.getElementById('ark-home-filter-bar');
  const lbl = document.getElementById('ark-home-filter-label');
  if (bar && lbl) {
    if (arkHomeCityFilter) {
      lbl.textContent = arkHomeCityFilter;
      bar.classList.add('is-active');
    } else {
      bar.classList.remove('is-active');
    }
  }
  renderBfcmQuickPicks();
}

function renderBfcmQuickPicks() {
  const track = document.getElementById('ark-home-cards-track');
  if (!track || !DATA || !Array.isArray(DATA.emps)) return;

  let resolved = [];
  if (arkHomeCityFilter) {
    const needle = arkHomeCityFilter.toLowerCase();
    resolved = DATA.emps
      .map((emp, idx) => ({ emp, idx }))
      .filter(({ emp }) => ((emp.cidade || 'Santo André').toLowerCase().includes(needle)))
      .slice(0, 12);
  } else {
    const baseItems = (typeof NETFLIX_HOME_RAILS !== 'undefined' && NETFLIX_HOME_RAILS[0]) ? NETFLIX_HOME_RAILS[0].items : [];
    resolved = baseItems
      .map(it => (typeof findCatalogEmp === 'function' ? findCatalogEmp(it.match) : null))
      .filter(Boolean)
      .slice(0, 10);
  }

  if (!resolved.length) {
    resolved = DATA.emps.slice(0, 8).map((emp, idx) => ({ emp, idx }));
  }

  track.innerHTML = resolved.map(({ emp, idx }) => {
    const photos = typeof getPropertyPhotos === 'function' ? getPropertyPhotos(emp) : [];
    const cover = photos[0] || null;
    const cleanName = (emp.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
    const areaTxt = emp.m2Min ? `${emp.m2Min} m²` : '';
    const pm2Txt = emp.pm2 ? `${fmtK(emp.pm2)}/m²` : '';
    return `
      <button type="button" class="bfcm-prop-card"
        onmouseenter="highlightBfcmBeacon(${idx})"
        onmouseleave="highlightBfcmBeacon(-1)"
        onclick="openFeaturedProperty(${idx})">
        ${cover ? `<img src="${cover.src}" data-orig-src="${cover.origSrc || cover.src}" onerror="arkImgFallback(this)" alt="${cleanName}" loading="lazy" />` : ''}
        <div class="bfcm-prop-card-grad"></div>
        ${pm2Txt ? `<span class="bfcm-prop-card-badge">${pm2Txt}</span>` : ''}
        <div class="bfcm-prop-card-body">
          <span class="bfcm-prop-card-name">${cleanName}</span>
          <div class="bfcm-prop-card-specs">
            <span>${areaTxt}</span>
            <span>·</span>
            <span>${fmtBRL(emp.preco)}</span>
          </div>
        </div>
      </button>
    `;
  }).join('');
}

function scrollBfcmHomeCards(dir) {
  const el = document.getElementById('ark-home-cards-track');
  if (!el) return;
  el.scrollBy({ left: dir * Math.max(240, Math.round(el.clientWidth * 0.65)), behavior: 'smooth' });
}

function highlightBfcmBeacon(empIdx) {
  if (typeof bfcmMap !== 'undefined') bfcmMap.highlightedEmpIdx = empIdx;
}

function toggleStageMoreMenu(ev) {
  if (ev) ev.stopPropagation();
  document.getElementById('stage-more-menu')?.classList.toggle('hidden');
}

function closeStageMoreMenu() {
  document.getElementById('stage-more-menu')?.classList.add('hidden');
}

document.addEventListener('click', (ev) => {
  const m = document.getElementById('stage-more-menu');
  if (m && !m.classList.contains('hidden') && !ev.target.closest('#stage-more-menu') && !ev.target.closest('#stage-more-menu-btn')) {
    m.classList.add('hidden');
  }
});

// marked.dev signature `/` keyboard shortcut to focus search / URL input
document.addEventListener('keydown', (ev) => {
  if (ev.key !== '/' || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const tag = (document.activeElement?.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (state.activeView === 'home') {
    const inp = document.getElementById('url-intake-input');
    if (inp) { ev.preventDefault(); inp.focus(); }
  } else if (state.activeView === 'stage') {
    const inp = document.getElementById('stage-quick-url-input') || document.getElementById('stage-cmp-url-input');
    if (inp) { ev.preventDefault(); inp.focus(); }
  }
});

function handleStageQuickUrlSubmit(inp) {
  const val = (inp?.value || '').trim();
  if (!val) return;
  const homeInp = document.getElementById('url-intake-input');
  if (homeInp) homeInp.value = val;
  if (inp) inp.value = '';
  if (typeof handleBfcmOmniSubmit === 'function') handleBfcmOmniSubmit();
}

function handleStagePrimaryCta() {
  if (state.stageTab === 'proposta') {
    if (typeof copyDynamicProposal === 'function') copyDynamicProposal();
    else showToast('Proposta copiada!');
  } else if (state.stageTab === 'visita') {
    if (typeof exportCleanDossierPDF === 'function') exportCleanDossierPDF();
  } else {
    setStageTab('proposta');
  }
}

function syncStageFooterCta() {
  const btn = document.getElementById('stage-footer-cta');
  if (!btn) return;
  if (state.stageTab === 'proposta') btn.textContent = 'Copiar proposta';
  else if (state.stageTab === 'visita') btn.textContent = 'Exportar PDF';
  else btn.textContent = 'Simular proposta';
}

function selectArkCriterion(id) {
  arkSelectedCriterionId = id;
  if (state.activeView === 'stage' && state.drawerEmp && state.stageTab === 'dots') {
    const body = document.getElementById('stage-left-body');
    if (body) renderVercelBfcmInsights(body, state.drawerEmp);
  }
}

/* --- TAB 1: RESUMO (MARKED.DEV BENTO 2 + 3 + MASTER-DETAIL CRITERIA RAIL) --- */
function renderVercelBfcmInsights(container, empObj) {
  if (!container || !empObj) return;
  const b = getBairro(empObj.slug);
  const a = computeDotsAnalysis(empObj, b);
  const dPct = empObj.delta || 0;
  const dSign = dPct > 0 ? '+' : '';
  const yieldTxt = (a.yieldEst || 4.8).toFixed(1).replace('.', ',');
  const scoreTxt = (a.lead?.score || 7.5).toFixed(1).replace('.', ',');
  const projScoreTxt = Math.min(9.6, (a.lead?.score || 7.5) + 0.9).toFixed(1).replace('.', ',');
  const targetSavePct = empObj.preco > 0 ? Math.max(0, Math.round(((empObj.preco - a.neg.anchorOffer) / empObj.preco) * 100)) : 6;
  const aluguelMesEst = Math.round((empObj.preco * ((a.yieldEst || 4.8) / 100)) / 12);

  // Sync two-tone marked.dev hero verdict line & audit badge
  const verdictLine = document.getElementById('stage-prop-verdict-line');
  if (verdictLine) {
    verdictLine.textContent = targetSavePct > 0
      ? `Alvo justo em ${fmtBRL(a.neg.anchorOffer)} — ${targetSavePct}% abaixo do pedido.`
      : `Pedido alinhado ao preço justo de ${fmtBRL(a.neg.anchorOffer)}.`;
  }
  const auditBadge = document.getElementById('stage-audit-badge-text');
  if (auditBadge) {
    auditBadge.textContent = `Auditado · ${a.confidence.pct}% dados reais & ITBI`;
  }
  const sfSub = document.getElementById('sf-sub');
  if (sfSub) sfSub.textContent = `Baseado em ${a.confidence.pct}% de dados reais e escritura ITBI da região`;
  syncStageFooterCta();

  // Compute positions for quiet price-range track
  const minP = Math.min(a.neg.openOffer, a.fairValue.fairMin, empObj.preco) * 0.96;
  const maxP = Math.max(empObj.preco, a.fairValue.fairMax, a.neg.anchorOffer) * 1.03;
  const span = Math.max(1, maxP - minP);
  const pos = (v) => Math.max(4, Math.min(96, Math.round(((v - minP) / span) * 100)));
  const posFairMin = pos(a.fairValue.fairMin);
  const posFairMax = Math.max(posFairMin + 10, pos(a.fairValue.fairMax));
  const posTarget = pos(a.neg.anchorOffer);
  const posAsk = pos(empObj.preco);

  const alerts = (a.signals?.alerts || []).slice(0, 3);
  const positives = (a.signals?.positives || []).slice(0, 2);

  const criteria = [
    {
      id: 'preco',
      label: 'Preço & Valor Justo',
      score: a.fin.score,
      headline: targetSavePct > 0
        ? `Margem real de negociação em torno de ${targetSavePct}%.`
        : 'Preço pedido dentro da faixa justa auditada.',
      summary: `Anunciado em ${fmtBRL(empObj.pm2)}/m² (${dSign}${dPct.toFixed(1).replace('.', ',')}% vs média de ${fmtBRL(empObj.regMed || b.pm2)}/m²). Faixa justa calculada entre ${fmtK(a.fairValue.fairMin)} e ${fmtK(a.fairValue.fairMax)}.`,
      bullets: [
        `Preço pedido: ${fmtBRL(empObj.preco)} (${empObj.m2Min} m²)`,
        `Abertura sugerida: ${fmtBRL(a.neg.openOffer)}`,
        `Alvo realista de fechamento: ${fmtBRL(a.neg.anchorOffer)}`
      ]
    },
    {
      id: 'loc',
      label: 'Localização & Walk Score',
      score: a.geo.score,
      headline: a.walk.score >= 75 ? 'Entorno consolidado com boa oferta de serviços a pé.' : 'Localização residencial com acesso estruturado.',
      summary: `Walk Score ${a.walk.score}/100 em ${empObj.bairro}, ${empObj.cidade || 'Santo André'}. Referência de mercado cruzada com ${a.liq.compsBairro} comparáveis no bairro.`,
      bullets: [
        `Endereço: ${empObj.end || empObj.bairro}`,
        `Walk Score: ${a.walk.score}/100`,
        `Referência de região: ${fmtBRL(empObj.regMed || b.pm2)}/m²`
      ]
    },
    {
      id: 'obra',
      label: 'Arquitetura & Obra',
      score: a.arq.score,
      headline: a.arq.reformaTotal > 0 ? `Reserve ~${fmtK(a.arq.reformaTotal)} para acabamento ou adequação.` : 'Unidade sem capex imediato relevante.',
      summary: `Estágio atual: ${estLabel(empObj.est)}${empObj.ent ? ' (' + empObj.ent + ')' : ''}. Considere o custo de adequação dentro do caixa inicial antes da oferta.`,
      bullets: [
        `Estágio: ${estLabel(empObj.est)}`,
        `Capex estimado: ${a.arq.reformaTotal > 0 ? fmtBRL(a.arq.reformaTotal) : 'R$ 0 (pronto)'}`,
        `Incorporadora / origem: ${empObj.const || 'Anúncio verificado'}`
      ]
    },
    {
      id: 'cond',
      label: 'Condomínio & IPTU',
      score: a.cnd.score,
      headline: `Custo fixo mensal estimado em ${fmtBRL(a.cnd.condMes + a.cnd.iptuMes)}.`,
      summary: `Condomínio em ${fmtBRL(a.cnd.condMes)}/mês somado a IPTU mensal de ${fmtBRL(a.cnd.iptuMes)}. Validar últimas atas e fundo de obras na visita.`,
      bullets: [
        `Condomínio mensal: ${fmtBRL(a.cnd.condMes)}`,
        `IPTU mensal estimado: ${fmtBRL(a.cnd.iptuMes)}`,
        `Impacto por m²: ${fmtBRL(Math.round(a.cnd.condMes / Math.max(18, empObj.m2Min || 60)))}/m²`
      ]
    },
    {
      id: 'liq',
      label: 'Liquidez de Mercado',
      score: a.liq.score,
      headline: `Velocidade de mercado: ${a.liq.speed}.`,
      summary: `Base auditada com ${a.liq.compsBairro} empreendimentos comparáveis na região de ${empObj.bairro}, permitindo ancoragem objetiva de valor.`,
      bullets: [
        `Absorção estimada: ${a.liq.speed}`,
        `Comparáveis no bairro: ${a.liq.compsBairro} imóveis`,
        `Tipologia de ${empObj.m2Min} m²`
      ]
    },
    {
      id: 'neg',
      label: 'Poder de Negociação',
      score: a.neg.score,
      headline: a.neg.args[0] || 'Ancoragem objetiva com comparáveis do bairro.',
      summary: a.neg.args[1] || 'Use a média de R$/m² e o custo total de aquisição (ITBI + acabamento) para sustentar a proposta.',
      bullets: a.neg.args.slice(0, 3)
    },
    {
      id: 'jur',
      label: 'Segurança Jurídica',
      score: a.jur.score,
      headline: `${empObj.const || 'Imóvel'} · validação documental padrão.`,
      summary: 'Antes de assinar, conferir matrícula atualizada (30 dias), certidões negativas dos vendedores, CND do condomínio e cronograma/incorporação.',
      bullets: [
        `Estágio: ${estLabel(empObj.est)}`,
        'Exigir matrícula atualizada e CND de débitos condominiais',
        'Validar garagem demarcada e área privativa real na escritura'
      ]
    },
    {
      id: 'short',
      label: 'Potencial Short-Stay',
      score: a.abnb.score,
      headline: `Diária estimada de ${fmtBRL(a.abnb.diariaEst)} ou aluguel de ${fmtBRL(aluguelMesEst)}/mês.`,
      summary: `Yield bruto anual estimado em ${yieldTxt}% a.a. Compare locação tradicional versus curta temporada após verificar a convenção condominial.`,
      bullets: [
        `Diária short-stay estimada: ${fmtBRL(a.abnb.diariaEst)}`,
        `Aluguel tradicional est.: ${fmtBRL(aluguelMesEst)}/mês`,
        `Yield bruto: ${yieldTxt}% a.a.`
      ]
    }
  ];

  const activeCrit = criteria.find(c => c.id === arkSelectedCriterionId) || criteria[0];
  arkSelectedCriterionId = activeCrit.id;

  container.innerHTML = `
    <div class="space-y-12">
      <!-- BENTO GRID 2 + 3 (marked.dev exact proportions) -->
      <section class="space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">

          <!-- Bento 1: Preço & Faixa Justa -->
          <div class="ark-bento p-6 flex flex-col justify-between gap-6">
            <div class="ark-bento-inner p-5 space-y-5">
              <div class="flex items-baseline justify-between gap-3 flex-wrap">
                <div>
                  <div class="text-[12px] text-[#7A7A82]">Alvo Ark</div>
                  <div class="text-[30px] font-medium tracking-[-0.03em] text-white tabular mt-0.5">${fmtBRL(a.neg.anchorOffer)}</div>
                </div>
                <div class="text-right">
                  <div class="text-[12px] text-[#7A7A82]">Pedido</div>
                  <div class="text-[15px] text-[#7A7A82] line-through tabular mt-0.5">${fmtBRL(empObj.preco)}</div>
                </div>
              </div>

              <!-- Quiet visual price track -->
              <div class="space-y-2">
                <div class="relative h-2 rounded-full bg-white/[0.06]">
                  <div class="absolute inset-y-0 rounded-full bg-[#52B2FF]/30" style="left:${posFairMin}%; right:${Math.max(4, 100 - posFairMax)}%;"></div>
                  <div class="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-[#52B2FF] shadow-[0_0_12px_rgba(82,178,255,0.85)]" style="left:calc(${posTarget}% - 6px);" title="Alvo Ark: ${fmtBRL(a.neg.anchorOffer)}"></div>
                  <div class="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white/55" style="left:calc(${posAsk}% - 5px);" title="Pedido: ${fmtBRL(empObj.preco)}"></div>
                </div>
                <div class="flex justify-between text-[12px] text-[#7A7A82] tabular">
                  <span>Abrir ${fmtK(a.neg.openOffer)}</span>
                  <span class="text-[#52B2FF] font-medium">Alvo ${fmtK(a.neg.anchorOffer)}</span>
                  <span>Pedido ${fmtK(empObj.preco)}</span>
                </div>
              </div>

              <div class="flex items-center justify-between pt-3 border-t border-white/[0.06] text-[12px] gap-2 flex-wrap">
                <span class="text-[#7A7A82]">Preço por m²</span>
                <span class="text-white tabular">${fmtBRL(empObj.pm2)}/m² <span class="${dPct <= 0 ? 'text-[#52B2FF]' : 'text-[#7A7A82]'}">(${dSign}${dPct.toFixed(1).replace('.', ',')}% vs bairro)</span></span>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between gap-2">
                <div class="text-[14px] font-medium text-white">${a.lead.verdict}</div>
                ${empObj._dataOrigin === 'url_estimated' ? `<button type="button" onclick="if(typeof openConfirmListingModal==='function') openConfirmListingModal(state.drawerEmp, { editing: true });" class="text-[12px] text-[#52B2FF] hover:underline cursor-pointer shrink-0">Ajustar valor/m²</button>` : ''}
              </div>
              <p class="text-[13px] text-[#7A7A82] mt-1 leading-relaxed">
                ${a.neg.args[0] || `Faixa justa estimada entre ${fmtK(a.fairValue.fairMin)} e ${fmtK(a.fairValue.fairMax)} frente à média da região.`}
              </p>
            </div>
          </div>

          <!-- Bento 2: Conta Real de Compra & Caixa -->
          <div class="ark-bento p-6 flex flex-col justify-between gap-6">
            <div class="ark-bento-inner p-5 divide-y divide-white/[0.06]">
              <div class="pb-3.5 flex items-baseline justify-between gap-2">
                <span class="text-[13px] text-[#7A7A82]">Caixa necessário hoje</span>
                <span class="text-[22px] font-medium text-white tabular">${fmtBRL(a.cash.totalCaixaHoje)}</span>
              </div>
              <div class="py-2.5 flex justify-between text-[13px]">
                <span class="text-[#7A7A82]">Entrada líquida (${state.simEntradaPct || 20}%)</span>
                <span class="text-[#E5E5EA] tabular">${fmtBRL(a.cash.entradaLiquida)}</span>
              </div>
              <div class="py-2.5 flex justify-between text-[13px]">
                <span class="text-[#7A7A82]">ITBI + escritura e registro</span>
                <span class="text-[#E5E5EA] tabular">${fmtBRL(a.cash.cartorioTotal)}</span>
              </div>
              <div class="py-2.5 flex justify-between text-[13px]">
                <span class="text-[#7A7A82]">Obra / acabamento estimado</span>
                <span class="text-[#E5E5EA] tabular">${fmtBRL(a.arq.reformaTotal)}</span>
              </div>
              <div class="pt-3 flex justify-between text-[13px]">
                <span class="text-[#7A7A82]">Condomínio + IPTU mensal</span>
                <span class="text-[#52B2FF] font-medium tabular">${fmtBRL(a.cnd.condMes + a.cnd.iptuMes)}/mês</span>
              </div>
            </div>

            <div>
              <div class="text-[14px] font-medium text-white">Conta real de compra</div>
              <p class="text-[13px] text-[#7A7A82] mt-1 leading-relaxed">
                Desembolso inicial completo somando entrada, custos cartorários e reserva de reforma antes da entrega das chaves.
              </p>
            </div>
          </div>
        </div>

        <!-- Bottom 3 compact Bento Cards -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div class="ark-bento p-6 space-y-5">
            <div class="flex items-center justify-between">
              <div class="px-2.5 py-1 rounded-lg bg-[#52B2FF]/15 text-[#52B2FF] text-[15px] font-semibold tabular">${scoreTxt}</div>
              <span class="text-[12px] text-[#7A7A82]">de 10</span>
            </div>
            <div>
              <div class="text-[14px] font-medium text-white">Nota Ark consolidada</div>
              <p class="text-[13px] text-[#7A7A82] mt-1 leading-relaxed">
                Sobe para <span class="text-[#52B2FF] tabular">${projScoreTxt}/10</span> se fechado próximo ao alvo de ${fmtK(a.neg.anchorOffer)}.
              </p>
            </div>
          </div>

          <div class="ark-bento p-6 space-y-5">
            <div class="flex items-center justify-between gap-2">
              <div class="text-[22px] font-medium tracking-[-0.02em] text-white tabular">${yieldTxt}% <span class="text-[13px] text-[#7A7A82] font-normal">a.a.</span></div>
              <span class="text-[12px] text-[#52B2FF] tabular">${fmtBRL(aluguelMesEst)}/mês</span>
            </div>
            <div>
              <div class="text-[14px] font-medium text-white">Yield bruto estimado</div>
              <p class="text-[13px] text-[#7A7A82] mt-1 leading-relaxed">
                Locação estimada com base em ${a.liq.compsBairro} comparáveis auditados em ${empObj.bairro}.
              </p>
            </div>
          </div>

          <div class="ark-bento p-6 space-y-5">
            <div class="flex items-center justify-between gap-2">
              <div class="text-[22px] font-medium tracking-[-0.02em] text-white tabular">${a.walk.score} <span class="text-[13px] text-[#7A7A82] font-normal">/ 100</span></div>
              <span class="text-[12px] text-[#7A7A82] truncate">${a.liq.speed}</span>
            </div>
            <div>
              <div class="text-[14px] font-medium text-white">Walk Score &amp; liquidez</div>
              <p class="text-[13px] text-[#7A7A82] mt-1 leading-relaxed">
                ${empObj.end || empObj.bairro} — serviços essenciais e demanda ativa para ${empObj.m2Min} m².
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- MASTER-DETAIL CRITERIA RAIL ("Browse by what moves" from marked.dev) -->
      <section class="space-y-5">
        <h2 class="text-[24px] sm:text-[28px] font-medium tracking-[-0.022em] leading-[1.14]">
          <span class="block text-white">Auditoria por critério.</span>
          <span class="block text-[#7A7A82]">Preço, localização, obra, custos e risco — sem ruído.</span>
        </h2>

        <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div class="md:col-span-4 space-y-1">
            ${criteria.map(c => `
              <button type="button" class="ark-rail-item ${c.id === activeCrit.id ? 'is-active' : ''}" onclick="selectArkCriterion('${c.id}')">
                <span class="truncate">${c.label}</span>
                <span class="tabular text-[12px] shrink-0 ${c.id === activeCrit.id ? 'text-[#52B2FF]' : 'text-[#5A5A62]'}">${c.score.toFixed(1).replace('.', ',')}</span>
              </button>
            `).join('')}
          </div>

          <div class="md:col-span-8 ark-bento p-6 sm:p-7 min-h-[296px] flex flex-col justify-between gap-6">
            <div class="space-y-4">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[12px] text-[#52B2FF] font-medium">${activeCrit.label}</span>
                <span class="text-[13px] text-[#7A7A82] tabular">Nota <strong class="text-white font-medium">${activeCrit.score.toFixed(1).replace('.', ',')}</strong> / 10</span>
              </div>
              <div class="text-[20px] font-medium text-white tracking-[-0.02em] leading-snug">${activeCrit.headline}</div>
              <p class="text-[13.5px] text-[#8E8E96] leading-relaxed">${activeCrit.summary}</p>
              <div class="pt-3 border-t border-white/[0.06] space-y-2">
                ${activeCrit.bullets.map(bt => `
                  <div class="flex items-start gap-2.5 text-[13px] text-[#D4D4DC]">
                    <span class="w-1.5 h-1.5 rounded-full bg-[#52B2FF] mt-1.5 shrink-0"></span>
                    <span>${bt}</span>
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="flex items-center justify-between gap-3 pt-4 border-t border-white/[0.06] text-[12px] text-[#7A7A82] flex-wrap">
              <span>Baseado em ${a.confidence.pct}% de dados reais e escritura ITBI</span>
              <button type="button" onclick="setStageTab('proposta')" class="text-white hover:text-[#52B2FF] transition cursor-pointer font-medium">Usar na proposta →</button>
            </div>
          </div>
        </div>
      </section>

      ${(alerts.length || positives.length) ? `
        <!-- SINAIS & RISCOS (compact 2-col marked.dev bento) -->
        <section class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${alerts.length ? `
            <div class="ark-bento p-6 space-y-3">
              <div class="text-[12px] font-medium text-[#7A7A82]">Pontos de atenção</div>
              <div class="space-y-2.5">
                ${alerts.map(al => `
                  <div class="flex items-start gap-2.5 text-[13px]">
                    <span class="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0"></span>
                    <div><span class="text-white font-medium">${al.title}:</span> <span class="text-[#8E8E96]">${al.detail}</span></div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
          ${positives.length ? `
            <div class="ark-bento p-6 space-y-3">
              <div class="text-[12px] font-medium text-[#7A7A82]">Sinais favoráveis</div>
              <div class="space-y-2.5">
                ${positives.map(po => `
                  <div class="flex items-start gap-2.5 text-[13px]">
                    <span class="w-1.5 h-1.5 rounded-full bg-[#52B2FF] mt-1.5 shrink-0"></span>
                    <div><span class="text-white font-medium">${po.title}:</span> <span class="text-[#8E8E96]">${po.detail}</span></div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </section>
      ` : ''}
    </div>
  `;
}

/* --- TAB 2: PROPOSTA (MARKED.DEV 2-COLUMN BENTO SIMULATOR) --- */
function syncPropostaPresetPills(discPct) {
  document.querySelectorAll('[data-offer-preset]').forEach(btn => {
    btn.classList.toggle('is-active', Number(btn.getAttribute('data-offer-preset')) === Number(discPct));
  });
}

function renderStagePropostaTab(body) {
  const e = state.drawerEmp, b = getBairro(e.slug), a = computeDotsAnalysis(e, b);
  const openPct = Math.round((a.neg.openDisc || 0.09) * 100);
  const alvoPct = Math.max(3, Math.round(openPct * 0.6));
  const tetoPct = Math.max(2, Math.round(openPct * 0.35));
  if (typeof state.offerDiscountPct !== 'number') state.offerDiscountPct = alvoPct;
  stayline.offerDiscountPct = state.offerDiscountPct;

  body.innerHTML = `
    <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
      <div class="md:col-span-7 ark-bento p-6 space-y-6">
        <div class="flex items-baseline justify-between gap-3 flex-wrap">
          <div>
            <div class="text-[12px] text-[#7A7A82]">Valor da proposta</div>
            <div id="prop-offer-val" class="text-[34px] font-medium tracking-[-0.03em] text-white tabular mt-0.5">${fmtBRL(a.neg.anchorOffer)}</div>
            <div id="prop-save-direct" class="text-[13px] font-medium text-[#52B2FF] mt-1"></div>
          </div>
          <div class="text-right">
            <div class="text-[12px] text-[#7A7A82]">Nova nota Ark</div>
            <div class="flex items-baseline justify-end gap-2 mt-1">
              <span id="prop-new-score" class="text-[22px] font-medium text-white tabular"></span>
              <span id="prop-score-diff" class="text-[11.5px] font-medium px-2 py-0.5 rounded-full bg-[#52B2FF]/15 text-[#52B2FF] tabular"></span>
            </div>
          </div>
        </div>

        <div class="space-y-3 pt-2">
          <div class="flex items-center justify-between text-[13px]">
            <span class="text-[#7A7A82]">Desconto sobre o anunciado</span>
            <strong id="prop-disc-badge" class="text-white font-medium tabular"></strong>
          </div>
          <input id="offer-disc-slider" type="range" min="-2" max="20" step="1" value="${state.offerDiscountPct}"
            oninput="onOfferSliderChange(this.value); syncPropostaPresetPills(this.value);" class="ark-clean-slider" />
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            <button type="button" data-offer-preset="${openPct}" onclick="setOfferPreset(${openPct}); syncPropostaPresetPills(${openPct});" class="ark-preset-pill">Abrir -${openPct}%</button>
            <button type="button" data-offer-preset="${alvoPct}" onclick="setOfferPreset(${alvoPct}); syncPropostaPresetPills(${alvoPct});" class="ark-preset-pill">Alvo -${alvoPct}%</button>
            <button type="button" data-offer-preset="${tetoPct}" onclick="setOfferPreset(${tetoPct}); syncPropostaPresetPills(${tetoPct});" class="ark-preset-pill">Teto -${tetoPct}%</button>
            <button type="button" data-offer-preset="0" onclick="setOfferPreset(0); syncPropostaPresetPills(0);" class="ark-preset-pill">Pedido 0%</button>
          </div>
        </div>

        <div class="ark-bento-inner p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.06]">
          <div class="sm:pr-3">
            <div class="text-[12px] text-[#7A7A82]">Novo preço / m²</div>
            <div id="prop-new-pm2" class="text-[15px] font-medium text-white mt-0.5 tabular"></div>
            <div id="prop-new-delta" class="text-[11.5px] text-[#52B2FF] tabular mt-0.5"></div>
          </div>
          <div class="pt-3 sm:pt-0 sm:px-3">
            <div class="text-[12px] text-[#7A7A82]">Custo mensal</div>
            <div id="prop-total-mes" class="text-[15px] font-medium text-white mt-0.5 tabular"></div>
            <div class="text-[11.5px] text-[#7A7A82] mt-0.5">Parc. <span id="prop-new-parc" class="text-[#D4D4DC] tabular"></span></div>
          </div>
          <div class="pt-3 sm:pt-0 sm:pl-3">
            <div class="text-[12px] text-[#7A7A82]">Juros poupados (${state.simPrazoAnos}a)</div>
            <div id="prop-int-saved" class="text-[15px] font-medium text-[#52B2FF] mt-0.5 tabular"></div>
            <div id="prop-new-verdict" class="text-[11.5px] text-[#7A7A82] mt-0.5 truncate"></div>
          </div>
        </div>

        <div class="pt-4 border-t border-white/[0.06] space-y-2.5">
          <div class="text-[12px] font-medium text-[#7A7A82]">Argumentos para a negociação</div>
          <ul class="space-y-2 text-[13px] text-[#D4D4DC]">
            ${a.neg.args.slice(0, 3).map((arg, i) => `
              <li class="flex items-start gap-2.5">
                <span class="w-5 h-5 rounded-full bg-white/[0.06] text-[#52B2FF] text-[11px] font-medium flex items-center justify-center shrink-0 mt-0.5 tabular">${i + 1}</span>
                <span class="leading-relaxed">${arg}</span>
              </li>`).join('')}
          </ul>
        </div>
      </div>

      <div class="md:col-span-5 ark-bento p-6 flex flex-col justify-between gap-4">
        <div class="space-y-3">
          <div class="flex items-center justify-between">
            <span class="text-[14px] font-medium text-white">Mensagem para WhatsApp</span>
            <span class="text-[12px] text-[#7A7A82]">Editável</span>
          </div>
          <textarea id="prop-wa-preview" rows="8" class="w-full bg-[#070709] border border-white/[0.08] focus:border-[#52B2FF]/60 rounded-xl p-3.5 text-[13px] text-[#E5E5EA] leading-relaxed outline-none transition"></textarea>
        </div>
        <button type="button" onclick="copyDynamicProposal()" class="ark-pill-white w-full py-2.5 text-[13px]">
          Copiar proposta para WhatsApp
        </button>
      </div>
    </div>
  `;
  updateOfferSimulatorDOM();
  syncPropostaPresetPills(state.offerDiscountPct);
  syncStageFooterCta();
}

/* --- TAB 3: COMPARAR (MARKED.DEV CLEAN COMPARISON TABLE) --- */
function renderStageCompareTab(body) {
  const e0 = state.drawerEmp;
  if (!state.stageCompareEmps || !state.stageCompareEmps.length || state.stageCompareEmps[0] !== e0) {
    state.stageCompareEmps = [e0, ...(state.stageCompareEmps || []).filter(x => x && x !== e0)].slice(0, 3);
  }
  const list = state.stageCompareEmps;
  const analyzed = list.map(e => {
    const b = getBairro(e.slug);
    const a = computeDotsAnalysis(e, b);
    const parc = calcPriceInstallment(e.preco, state.simEntradaPct, state.simPrazoAnos, state.simJurosAa);
    const custoMesTotal = Math.round(parc + a.cnd.custoFixoMes);
    const valorScore = a.lead.score * 0.65 + (10 - Math.max(-10, Math.min(20, e.delta)) * 0.15) * 0.35;
    return { e, b, a, parc, custoMesTotal, valorScore };
  });
  const winner = analyzed.length >= 2 ? [...analyzed].sort((x, y) => y.valorScore - x.valorScore)[0] : null;
  const quickPeers = [
    ...sessionAnalyzedIds.map(k => DATA.emps.find(x => (x.qa && x.qa.id === k) || x.nome === k)),
    ...DATA.emps.filter(x => x.slug === e0.slug && x !== e0).slice(0, 4)
  ].filter((x, i, arr) => x && !list.includes(x) && arr.indexOf(x) === i).slice(0, 4);

  const metricRow = (label, vals, bestMode) => {
    const nums = vals.map(v => v.num);
    const bestNum = bestMode === 'min' ? Math.min(...nums) : bestMode === 'max' ? Math.max(...nums) : null;
    return `
      <tr class="border-b border-white/[0.05] last:border-0">
        <td class="py-3.5 px-5 text-[#7A7A82] whitespace-nowrap">${label}</td>
        ${vals.map(v => {
          const isWin = bestNum !== null && list.length >= 2 && v.num === bestNum;
          return `<td class="py-3.5 px-5 text-right tabular ${isWin ? 'font-medium text-[#52B2FF]' : 'text-[#E5E5EA]'}">${v.txt}</td>`;
        }).join('')}
      </tr>`;
  };

  body.innerHTML = `
    <div class="space-y-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="ark-cmp-input-wrap flex-1 max-w-lg">
          <input id="stage-cmp-url-input" type="url" placeholder="Cole outra URL para comparar lado a lado..."
            onkeydown="if(event.key==='Enter') addCompareUrlFromInput()"
            class="flex-1 text-[13px] text-white placeholder:text-[#6E6E76] outline-none min-w-0 bg-transparent" />
          <button type="button" onclick="addCompareUrlFromInput()" class="ark-pill-white px-4 py-1.5 text-[12px] shrink-0">
            + Adicionar
          </button>
        </div>

        ${quickPeers.length && list.length < 3 ? `
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[12px] text-[#7A7A82] mr-1">Vizinhos:</span>
            ${quickPeers.map(p => {
              const idx = DATA.emps.indexOf(p);
              const nm = (p.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
              return `<button type="button" onclick="addCompareEmpObject(DATA.emps[${idx}])" class="ark-pill-dark px-3 py-1.5 text-[12px]">+ ${nm.slice(0, 22)}</button>`;
            }).join('')}
          </div>` : ''}
      </div>

      ${winner ? `
        <div class="ark-bento p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div class="text-[12px] text-[#52B2FF] font-medium">Melhor relação valor × preço</div>
            <div class="text-[16px] font-medium text-white mt-0.5">${(winner.e.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '').trim()} (${winner.a.lead.score.toFixed(1).replace('.', ',')}/10)</div>
          </div>
          <div class="text-[13px] text-[#8E8E96] tabular">${fmtBRL(winner.e.pm2)}/m² · custo real ${fmtBRL(winner.custoMesTotal)}/mês · yield ${winner.a.yieldEst.toFixed(1).replace('.', ',')}%</div>
        </div>` : `
        <div class="ark-bento p-5 text-[13px] text-[#8E8E96]">
          Adicione um 2º imóvel acima (por URL ou clicando em um vizinho) para comparar preço, custo mensal e nota Ark lado a lado.
        </div>`}

      <div class="ark-bento overflow-x-auto">
        <table class="w-full text-left text-[13px] border-collapse">
          <thead>
            <tr class="border-b border-white/[0.08]">
              <th class="py-4 px-5 font-normal text-[#7A7A82]">Métrica</th>
              ${analyzed.map((it, idx) => `
                <th class="py-4 px-5 text-right font-medium text-white min-w-[160px]">
                  <div class="inline-flex items-center justify-end gap-2">
                    <span class="truncate max-w-[180px]">${(it.e.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '').trim()}</span>
                    ${idx > 0 ? `<button type="button" onclick="removeCompareAt(${idx})" class="text-[11px] text-[#7A7A82] hover:text-white cursor-pointer" title="Remover">✕</button>` : ''}
                  </div>
                  <div class="text-[11.5px] font-normal text-[#7A7A82] mt-0.5 tabular">${it.e.m2Min} m² · ${it.e.bairro}</div>
                </th>
              `).join('')}
            </tr>
          </thead>
          <tbody>
            ${metricRow('Preço pedido', analyzed.map(x => ({ num: x.e.preco, txt: fmtK(x.e.preco) })), 'min')}
            ${metricRow('Alvo Ark', analyzed.map(x => ({ num: x.a.neg.anchorOffer, txt: fmtK(x.a.neg.anchorOffer) })), 'min')}
            ${metricRow('Preço / m²', analyzed.map(x => ({ num: x.e.pm2, txt: fmtBRL(x.e.pm2) })), 'min')}
            ${metricRow('Custo mensal*', analyzed.map(x => ({ num: x.custoMesTotal, txt: fmtBRL(x.custoMesTotal) })), 'min')}
            ${metricRow('Cond. + IPTU', analyzed.map(x => ({ num: x.a.cnd.custoFixoMes, txt: fmtBRL(x.a.cnd.custoFixoMes) })), 'min')}
            ${metricRow('Yield bruto', analyzed.map(x => ({ num: x.a.yieldEst, txt: x.a.yieldEst.toFixed(1).replace('.', ',') + '%' })), 'max')}
            ${metricRow('Nota Ark', analyzed.map(x => ({ num: x.a.lead.score, txt: x.a.lead.score.toFixed(1).replace('.', ',') + ' / 10' })), 'max')}
          </tbody>
        </table>
      </div>
      <div class="text-[12px] text-[#7A7A82]">*Parcela estimada (${state.simEntradaPct}% entrada, ${state.simPrazoAnos}a) + condomínio + IPTU.</div>
    </div>
  `;
  syncStageFooterCta();
}

/* --- TAB 4: VISITA & CHECKLIST (MARKED.DEV DARK BENTO) --- */
function renderStageVisitaTab(body) {
  const e = state.drawerEmp, b = getBairro(e.slug), a = computeDotsAnalysis(e, b);
  const propKey = (e.qa && e.qa.id) || e.nome;
  const checks = getDynamicVisitChecklist(e, b, a);
  const store = loadVisitStorage();
  const doneCnt = checks.filter(it => store[propKey + ':' + it.k]).length;
  const pct = Math.round((doneCnt / Math.max(1, checks.length)) * 100);
  const savedNote = store['note:' + propKey] || '';

  body.innerHTML = `
    <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
      <div class="md:col-span-7 ark-bento p-6 space-y-4">
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="text-[12px] text-[#7A7A82]">Checklist presencial</div>
            <div class="text-[18px] font-medium text-white mt-0.5 tabular">${doneCnt} de ${checks.length} itens verificados</div>
          </div>
          <span class="text-[12px] text-[#52B2FF] tabular">${pct}%</span>
        </div>
        <div class="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
          <div class="h-full bg-[#52B2FF] transition-all duration-200" style="width:${pct}%"></div>
        </div>

        <div class="space-y-2 pt-1">
          ${checks.map(it => {
            const ck = propKey + ':' + it.k;
            const done = !!store[ck];
            return `
              <label class="ark-visit-row ${done ? 'is-done' : ''}">
                <input type="checkbox" ${done ? 'checked' : ''} onchange="toggleVisitCheck('${ck.replace(/'/g, "\\'")}')" class="sr-only" />
                <span class="ark-visit-check ${done ? 'is-checked' : ''}" aria-hidden="true">${done ? '✓' : ''}</span>
                <div class="min-w-0">
                  <div class="text-[11px] uppercase tracking-wider text-[#7A7A82]">${it.cat}</div>
                  <div class="text-[13px] ${done ? 'line-through text-[#6E6E76]' : 'text-[#E5E5EA]'} leading-snug mt-0.5">${it.lbl}</div>
                </div>
              </label>
            `;
          }).join('')}
        </div>
      </div>

      <div class="md:col-span-5 ark-bento p-6 space-y-4">
        <div class="space-y-2">
          <div class="text-[14px] font-medium text-white">Anotações da visita</div>
          <p class="text-[12.5px] text-[#7A7A82]">Ficam salvas automaticamente neste navegador e entram no PDF.</p>
          <textarea rows="6" placeholder="Ex.: andar silencioso, sol da manhã na sala, garagem livre..."
            oninput="saveVisitNote('${propKey.replace(/'/g, "\\'")}', this.value)"
            class="w-full bg-[#070709] border border-white/[0.08] focus:border-[#52B2FF]/60 rounded-xl p-3.5 text-[13px] text-[#E5E5EA] outline-none transition">${savedNote.replace(/</g, '&lt;')}</textarea>
        </div>
        <button type="button" onclick="exportCleanDossierPDF()" class="ark-pill-white w-full py-2.5 text-[13px]">
          Exportar dossiê PDF
        </button>
      </div>
    </div>
  `;
  syncStageFooterCta();
}
