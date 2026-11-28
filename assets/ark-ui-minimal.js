/* ============ ARK v8.0 MODULAR UI: UNIFIED MINIMALIST AIRBNB CARD (RESUMO · PROPOSTA · COMPARAR · VISITA) + HOME FILTER ============ */

let arkHomeCityFilter = '';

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
    return `
      <button type="button" class="bfcm-prop-card"
        onmouseenter="highlightBfcmBeacon(${idx})"
        onmouseleave="highlightBfcmBeacon(-1)"
        onclick="openFeaturedProperty(${idx})">
        ${cover ? `<img src="${cover.src}" data-orig-src="${cover.origSrc || cover.src}" onerror="arkImgFallback(this)" alt="${cleanName}" loading="lazy" />` : ''}
        <div class="bfcm-prop-card-grad"></div>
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
  if (state.stageTab === 'proposta') btn.textContent = 'Copiar proposta para WhatsApp';
  else if (state.stageTab === 'visita') btn.textContent = 'Exportar dossiê PDF';
  else btn.textContent = 'Simular proposta';
}

/* --- TAB 1: RESUMO (MINIMALIST AIRBNB WHITE CARD · 3 GROUPED PILLARS + ACCORDION) --- */
function renderVercelBfcmInsights(container, empObj) {
  if (!container || !empObj) return;
  const b = getBairro(empObj.slug);
  const a = computeDotsAnalysis(empObj, b);
  const dPct = empObj.delta || 0;
  const dSign = dPct > 0 ? '+' : '';
  const dColor = dPct <= 0 ? '#059669' : '#717171';
  const yieldTxt = (a.yieldEst || 4.8).toFixed(1).replace('.', ',');
  const scoreTxt = (a.lead?.score || 7.5).toFixed(1).replace('.', ',');
  const targetSavePct = empObj.preco > 0 ? Math.round(((empObj.preco - a.neg.anchorOffer) / empObj.preco) * 100) : 6;

  const pPrice = (a.fin.score + a.neg.score) / 2;
  const pLoc = (a.geo.score + a.liq.score) / 2;
  const pProp = (a.arq.score + a.cnd.score + a.jur.score) / 3;

  const pillars = [
    {
      k: 'Preço & Negociação',
      s: pPrice,
      note: `Faixa justa ${fmtK(a.fairValue.fairMin)}–${fmtK(a.fairValue.fairMax)} · abertura ${fmtK(a.neg.openOffer)}`
    },
    {
      k: 'Localização & Liquidez',
      s: pLoc,
      note: `Walk Score ${a.walk.score}/100 · ${a.liq.speed} (${a.liq.compsBairro} vizinhos)`
    },
    {
      k: 'Imóvel & Custos',
      s: pProp,
      note: `Cond. + IPTU ${fmtBRL(a.cnd.condMes + a.cnd.iptuMes)}/mês${a.arq.reformaTotal > 0 ? ' · obra est. ' + fmtK(a.arq.reformaTotal) : ' · pronto p/ morar'}`
    }
  ];

  const allDots = [
    { k: 'Preço & Valor Justo', s: a.fin.score, note: `${fmtBRL(empObj.pm2)}/m² · faixa ${fmtK(a.fairValue.fairMin)}–${fmtK(a.fairValue.fairMax)}` },
    { k: 'Localização & Walk Score', s: a.geo.score, note: `Walk Score ${a.walk.score}/100 · ${empObj.bairro}` },
    { k: 'Arquitetura & Obra', s: a.arq.score, note: a.arq.reformaTotal > 0 ? `Capex est. ${fmtK(a.arq.reformaTotal)}` : 'Sem capex imediato' },
    { k: 'Condomínio & IPTU', s: a.cnd.score, note: `${fmtBRL(a.cnd.condMes)}/mês + IPTU ${fmtBRL(a.cnd.iptuMes)}` },
    { k: 'Liquidez de Mercado', s: a.liq.score, note: `${a.liq.speed} · ${a.liq.compsBairro} comparáveis` },
    { k: 'Poder de Negociação', s: a.neg.score, note: `Abertura ${fmtBRL(a.neg.openOffer)}` },
    { k: 'Segurança Jurídica', s: a.jur.score, note: `${empObj.const || 'Incorporadora'} · ${estLabel(empObj.est)}` },
    { k: 'Potencial Short-Stay', s: a.abnb.score, note: `Diária est. ${fmtBRL(a.abnb.diariaEst)}` }
  ];

  const alerts = (a.signals?.alerts || []).slice(0, 3);
  const positives = (a.signals?.positives || []).slice(0, 2);

  const sfSub = document.getElementById('sf-sub');
  if (sfSub) sfSub.textContent = `Baseado em ${a.confidence.pct}% de dados reais e escritura ITBI da região`;
  syncStageFooterCta();

  container.innerHTML = `
    <div>
      <div class="flex items-baseline gap-2.5 flex-wrap">
        <span class="text-[20px] font-medium text-[#717171] line-through tabular tracking-[-0.02em]">${fmtBRL(empObj.preco)}</span>
        <span class="bfcm-insight-num underline decoration-[#222222] decoration-2 underline-offset-4">${fmtBRL(a.neg.anchorOffer)}</span>
        <span class="font-mono text-[11px] font-semibold text-[#059669] bg-[#ECFDF5] px-2 py-0.5 rounded-full">-${targetSavePct}% alvo</span>
      </div>
      <div class="flex items-center justify-between gap-2 text-[12.5px] text-[#717171] mt-1.5 flex-wrap">
        <span>${fmtBRL(empObj.pm2)}/m² · <span class="font-medium" style="color:${dColor}">${dSign}${dPct.toFixed(1).replace('.', ',')}% vs média da região</span></span>
        ${empObj._dataOrigin === 'url_estimated' ? `<button type="button" onclick="if(typeof openConfirmListingModal==='function') openConfirmListingModal(state.drawerEmp, { editing: true });" class="text-[11px] font-medium text-[#222222] underline underline-offset-2 hover:text-black cursor-pointer shrink-0">Ajustar valor/m²</button>` : ''}
      </div>

      <div class="ark-ab-box mt-4">
        <div class="grid grid-cols-2 divide-x divide-[#DDDDDD]">
          <div class="px-3.5 py-2.5">
            <div class="text-[9.5px] font-bold uppercase tracking-wider text-[#222222]">Nota Ark</div>
            <div class="text-[15px] font-medium text-[#222222] mt-0.5 tabular">${scoreTxt}<span class="text-[12px] text-[#717171]"> / 10</span></div>
          </div>
          <div class="px-3.5 py-2.5">
            <div class="text-[9.5px] font-bold uppercase tracking-wider text-[#222222]">Yield Bruto</div>
            <div class="text-[15px] font-medium text-[#222222] mt-0.5 tabular">${yieldTxt}% <span class="text-[12px] text-[#717171]">a.a.</span></div>
          </div>
        </div>
        <div class="border-t border-[#DDDDDD] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <div class="text-[9.5px] font-bold uppercase tracking-wider text-[#222222]">Caixa Necessário</div>
            <div class="text-[15px] font-medium text-[#222222] mt-0.5 tabular">${fmtK(a.cash.totalCaixaHoje)} <span class="text-[11.5px] font-normal text-[#717171]">entrada + ITBI + obra</span></div>
          </div>
        </div>
      </div>

      <div class="ark-ab-banner mt-3">
        <div class="text-[13px] font-semibold text-[#222222]">${a.lead.verdict}</div>
        <div class="text-[11.5px] text-[#717171] mt-0.5">${a.neg.args[0] || ''}</div>
      </div>
    </div>

    <div class="pt-3 border-t border-[#EBEBEB]">
      ${pillars.map(p => {
        const pct = Math.max(15, Math.min(100, Math.round(p.s * 10)));
        const barColor = p.s >= 8.0 ? '#222222' : (p.s >= 6.8 ? '#52525B' : '#D97706');
        return `
          <div class="bfcm-dot-row">
            <div class="flex items-baseline justify-between gap-2">
              <span class="text-[13px] font-medium text-[#222222]">${p.k}</span>
              <span class="font-mono text-[12.5px] font-semibold tabular" style="color:${barColor}">${p.s.toFixed(1).replace('.', ',')}</span>
            </div>
            <div class="text-[11.5px] text-[#717171] mt-0.5 truncate">${p.note}</div>
            <div class="bfcm-dot-bar-track">
              <div class="bfcm-dot-bar-fill" style="width:${pct}%; background:${barColor};"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>

    <details class="ark-ab-details">
      <summary>
        <span>Análise completa (8 critérios, riscos e custos)</span>
        <span class="ark-chev">▾</span>
      </summary>
      <div class="p-3.5 space-y-4 bg-white">
        <div class="divide-y divide-[#F2F2F2]">
          ${allDots.map(r => `
            <div class="py-2 flex items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="text-[12px] font-medium text-[#222222]">${r.k}</div>
                <div class="text-[11px] text-[#717171] truncate">${r.note}</div>
              </div>
              <span class="font-mono text-[12px] font-semibold text-[#222222] shrink-0 tabular">${r.s.toFixed(1).replace('.', ',')}</span>
            </div>
          `).join('')}
        </div>

        ${(alerts.length || positives.length) ? `
          <div class="pt-3 border-t border-[#EBEBEB] space-y-2">
            <div class="text-[10px] font-bold uppercase tracking-wider text-[#717171]">Pontos de Atenção</div>
            ${alerts.map(al => `
              <div class="flex items-start gap-2 text-[12px]">
                <span class="w-1.5 h-1.5 rounded-full bg-[#D97706] mt-1.5 shrink-0"></span>
                <div><span class="text-[#222222] font-medium">${al.title}:</span> <span class="text-[#717171]">${al.detail}</span></div>
              </div>
            `).join('')}
            ${positives.map(po => `
              <div class="flex items-start gap-2 text-[12px]">
                <span class="w-1.5 h-1.5 rounded-full bg-[#059669] mt-1.5 shrink-0"></span>
                <div><span class="text-[#222222] font-medium">${po.title}:</span> <span class="text-[#717171]">${po.detail}</span></div>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div class="pt-3 border-t border-[#EBEBEB]">
          <div class="text-[10px] font-bold uppercase tracking-wider text-[#717171] mb-1.5">Detalhamento do Caixa</div>
          <div class="divide-y divide-[#F2F2F2] font-mono text-[11.5px]">
            <div class="py-1.5 flex justify-between"><span class="text-[#717171]">Entrada líquida</span><span class="text-[#222222]">${fmtBRL(a.cash.entradaLiquida)}</span></div>
            <div class="py-1.5 flex justify-between"><span class="text-[#717171]">ITBI + cartório</span><span class="text-[#222222]">${fmtBRL(a.cash.cartorioTotal)}</span></div>
            <div class="py-1.5 flex justify-between"><span class="text-[#717171]">Reforma estimada</span><span class="text-[#222222]">${fmtBRL(a.arq.reformaTotal)}</span></div>
            <div class="py-2 flex justify-between font-semibold"><span class="text-[#222222]">Total hoje</span><span class="text-[#222222]">${fmtBRL(a.cash.totalCaixaHoje)}</span></div>
          </div>
        </div>
      </div>
    </details>
  `;
}

/* --- TAB 2: PROPOSTA (UNIFIED MINIMALIST AIRBNB WHITE CARD) --- */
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
    <div>
      <div class="flex items-baseline justify-between gap-2 flex-wrap">
        <div>
          <div class="text-[10px] font-bold uppercase tracking-wider text-[#717171]">Valor da proposta</div>
          <div id="prop-offer-val" class="bfcm-insight-num underline decoration-[#222222] decoration-2 underline-offset-4 mt-1">${fmtBRL(a.neg.anchorOffer)}</div>
        </div>
        <div class="text-right">
          <div class="text-[10px] font-bold uppercase tracking-wider text-[#717171]">Nova Nota</div>
          <div class="flex items-baseline justify-end gap-1.5 mt-1">
            <span id="prop-new-score" class="text-[20px] font-semibold text-[#222222] tabular"></span>
            <span id="prop-score-diff" class="font-mono text-[10.5px] font-semibold px-1.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#059669] tabular"></span>
          </div>
        </div>
      </div>
      <div id="prop-save-direct" class="text-[12.5px] font-medium text-[#059669] mt-1.5"></div>

      <!-- Clean Monochrome Slider + Presets -->
      <div class="mt-4 space-y-2.5">
        <div class="flex items-center justify-between text-[12px]">
          <span class="text-[#717171]">Desconto sobre o anunciado</span>
          <strong id="prop-disc-badge" class="font-mono text-[#222222] tabular"></strong>
        </div>
        <input id="offer-disc-slider" type="range" min="-2" max="20" step="1" value="${state.offerDiscountPct}"
          oninput="onOfferSliderChange(this.value); syncPropostaPresetPills(this.value);" class="ark-clean-slider" />
        <div class="grid grid-cols-4 gap-1.5 pt-0.5">
          <button type="button" data-offer-preset="${openPct}" onclick="setOfferPreset(${openPct}); syncPropostaPresetPills(${openPct});" class="ark-preset-pill">Abrir -${openPct}%</button>
          <button type="button" data-offer-preset="${alvoPct}" onclick="setOfferPreset(${alvoPct}); syncPropostaPresetPills(${alvoPct});" class="ark-preset-pill">Alvo -${alvoPct}%</button>
          <button type="button" data-offer-preset="${tetoPct}" onclick="setOfferPreset(${tetoPct}); syncPropostaPresetPills(${tetoPct});" class="ark-preset-pill">Teto -${tetoPct}%</button>
          <button type="button" data-offer-preset="0" onclick="setOfferPreset(0); syncPropostaPresetPills(0);" class="ark-preset-pill">0%</button>
        </div>
      </div>

      <!-- Segmented Airbnb Summary Box -->
      <div class="ark-ab-box mt-4">
        <div class="grid grid-cols-2 divide-x divide-[#DDDDDD]">
          <div class="px-3.5 py-2.5">
            <div class="text-[9.5px] font-bold uppercase tracking-wider text-[#222222]">Novo Preço / m²</div>
            <div id="prop-new-pm2" class="text-[14.5px] font-medium text-[#222222] mt-0.5 tabular"></div>
            <div id="prop-new-delta" class="text-[11px] font-medium text-[#059669] tabular"></div>
          </div>
          <div class="px-3.5 py-2.5">
            <div class="text-[9.5px] font-bold uppercase tracking-wider text-[#222222]">Custo Mensal</div>
            <div id="prop-total-mes" class="text-[14.5px] font-medium text-[#222222] mt-0.5 tabular"></div>
            <div class="text-[11px] text-[#717171]">Parc. <span id="prop-new-parc" class="font-medium text-[#222222]"></span></div>
          </div>
        </div>
        <div class="border-t border-[#DDDDDD] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <div class="text-[9.5px] font-bold uppercase tracking-wider text-[#222222]">Economia em juros (${state.simPrazoAnos}a)</div>
            <div id="prop-new-verdict" class="text-[11.5px] text-[#717171] mt-0.5"></div>
          </div>
          <span id="prop-int-saved" class="font-mono text-[15px] font-semibold text-[#059669] tabular shrink-0"></span>
        </div>
      </div>
    </div>

    <!-- Concise Objective Negotiation Arguments -->
    <div class="pt-3 border-t border-[#EBEBEB] space-y-2">
      <div class="text-[10.5px] font-bold uppercase tracking-wider text-[#717171]">Argumentos para a mesa</div>
      <ul class="space-y-1.5 text-[12px] text-[#484848]">
        ${a.neg.args.slice(0, 3).map((arg, i) => `
          <li class="flex items-start gap-2.5">
            <span class="w-4 h-4 rounded-full bg-[#F2F2F2] text-[#222222] font-mono text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5">${i + 1}</span>
            <span>${arg}</span>
          </li>`).join('')}
      </ul>
    </div>

    <!-- Clean Editable WhatsApp Message -->
    <div class="pt-3 border-t border-[#EBEBEB] space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-[10.5px] font-bold uppercase tracking-wider text-[#717171]">Mensagem para o corretor</span>
        <span class="text-[11px] text-[#717171]">Editável</span>
      </div>
      <textarea id="prop-wa-preview" rows="4" class="w-full bg-[#FAFAFA] border border-[#DDDDDD] focus:border-[#111111] focus:bg-white rounded-xl p-3 text-[12px] text-[#222222] leading-relaxed outline-none transition"></textarea>
    </div>
  `;
  updateOfferSimulatorDOM();
  syncPropostaPresetPills(state.offerDiscountPct);
  syncStageFooterCta();
}

/* --- TAB 3: COMPARAR (UNIFIED MINIMALIST AIRBNB WHITE CARD) --- */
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
  ].filter((x, i, arr) => x && !list.includes(x) && arr.indexOf(x) === i).slice(0, 3);

  const metricRow = (label, vals, bestMode) => {
    const nums = vals.map(v => v.num);
    const bestNum = bestMode === 'min' ? Math.min(...nums) : bestMode === 'max' ? Math.max(...nums) : null;
    return `
      <div class="grid items-center px-3.5 py-2.5 text-[12px] bg-white border-b border-[#F2F2F2] last:border-0" style="grid-template-columns: 1.15fr repeat(${list.length}, 1fr)">
        <div class="text-[#717171] pr-2">${label}</div>
        ${vals.map(v => {
          const isWin = bestNum !== null && list.length >= 2 && v.num === bestNum;
          return `<div class="text-right font-mono tabular ${isWin ? 'font-semibold text-[#059669]' : 'font-medium text-[#222222]'}">${v.txt}</div>`;
        }).join('')}
      </div>`;
  };

  body.innerHTML = `
    <div class="space-y-2.5">
      <div class="ark-cmp-input-wrap">
        <input id="stage-cmp-url-input" type="url" placeholder="Cole outra URL para comparar..."
          onkeydown="if(event.key==='Enter') addCompareUrlFromInput()"
          class="flex-1 text-[13px] text-[#222222] placeholder:text-[#9CA3AF] outline-none min-w-0 bg-transparent" />
        <button type="button" onclick="addCompareUrlFromInput()" class="px-3.5 py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[11.5px] font-semibold cursor-pointer transition shrink-0">
          + Adicionar
        </button>
      </div>
      ${quickPeers.length && list.length < 3 ? `
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-[11px] text-[#717171]">Vizinhos:</span>
          ${quickPeers.map(p => {
            const idx = DATA.emps.indexOf(p);
            const nm = (p.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
            return `<button type="button" onclick="addCompareEmpObject(DATA.emps[${idx}])" class="px-2.5 py-1 rounded-full bg-[#F7F7F7] hover:bg-[#EBEBEB] border border-[#E5E5E5] text-[11px] font-medium text-[#222222] cursor-pointer transition">+ ${nm.slice(0, 22)}</button>`;
          }).join('')}
        </div>` : ''}
    </div>

    ${winner ? `
      <div class="ark-ab-banner">
        <div class="text-[13px] font-semibold text-[#222222]">${(winner.e.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '').trim()} entrega melhor valor (${winner.a.lead.score.toFixed(1).replace('.', ',')}/10)</div>
        <div class="text-[11.5px] text-[#717171] mt-0.5">${fmtBRL(winner.e.pm2)}/m² · custo real ${fmtBRL(winner.custoMesTotal)}/mês · yield ${winner.a.yieldEst.toFixed(1).replace('.', ',')}%</div>
      </div>` : `
      <div class="ark-ab-banner">
        <div class="text-[12.5px] text-[#484848]">Adicione um 2º imóvel acima para comparar preço, custo mensal e nota lado a lado.</div>
      </div>`}

    <div class="grid gap-2" style="grid-template-columns: repeat(${list.length}, minmax(0, 1fr))">
      ${analyzed.map((it, idx) => `
        <div class="p-3 rounded-xl border ${idx === 0 ? 'bg-[#FAFAFA] border-[#222222]' : 'bg-white border-[#E5E5E5]'} min-w-0">
          <div class="flex items-center justify-between gap-1 mb-1">
            <span class="font-mono text-[10px] font-semibold text-[#717171]">${idx === 0 ? 'ATUAL' : '#' + (idx + 1)}</span>
            ${idx > 0 ? `<button type="button" onclick="removeCompareAt(${idx})" class="text-[11px] text-[#717171] hover:text-[#222222] cursor-pointer">✕</button>` : ''}
          </div>
          <div class="text-[12px] font-semibold text-[#222222] leading-snug line-clamp-2">${(it.e.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '').trim()}</div>
          <div class="font-mono text-[11px] text-[#717171] truncate mt-0.5">${it.e.m2Min} m² · <strong class="text-[#222222]">${it.a.lead.score.toFixed(1).replace('.', ',')}/10</strong></div>
        </div>
      `).join('')}
    </div>

    <div class="ark-ab-box overflow-x-auto no-scrollbar">
      <div class="${list.length >= 3 ? 'min-w-[320px]' : ''}">
        ${metricRow('Preço pedido', analyzed.map(x => ({ num: x.e.preco, txt: fmtK(x.e.preco) })), 'min')}
        ${metricRow('Alvo Ark', analyzed.map(x => ({ num: x.a.neg.anchorOffer, txt: fmtK(x.a.neg.anchorOffer) })), 'min')}
        ${metricRow('Preço / m²', analyzed.map(x => ({ num: x.e.pm2, txt: fmtBRL(x.e.pm2) })), 'min')}
        ${metricRow('Custo mensal*', analyzed.map(x => ({ num: x.custoMesTotal, txt: fmtBRL(x.custoMesTotal) })), 'min')}
        ${metricRow('Cond. + IPTU', analyzed.map(x => ({ num: x.a.cnd.custoFixoMes, txt: fmtBRL(x.a.cnd.custoFixoMes) })), 'min')}
        ${metricRow('Yield bruto', analyzed.map(x => ({ num: x.a.yieldEst, txt: x.a.yieldEst.toFixed(1).replace('.', ',') + '%' })), 'max')}
        ${metricRow('Nota Ark', analyzed.map(x => ({ num: x.a.lead.score, txt: x.a.lead.score.toFixed(1).replace('.', ',') })), 'max')}
      </div>
    </div>
    <div class="text-[11px] text-[#717171]">*Parcela estimada (${state.simEntradaPct}% entrada, ${state.simPrazoAnos}a) + condomínio + IPTU.</div>
  `;
  syncStageFooterCta();
}

/* --- TAB 4: VISITA & CHECKLIST (ACCESSED VIA ··· MENU · UNIFIED MINIMALIST WHITE CARD) --- */
function renderStageVisitaTab(body) {
  const e = state.drawerEmp, b = getBairro(e.slug), a = computeDotsAnalysis(e, b);
  const propKey = (e.qa && e.qa.id) || e.nome;
  const checks = getDynamicVisitChecklist(e, b, a);
  const store = loadVisitStorage();
  const doneCnt = checks.filter(it => store[propKey + ':' + it.k]).length;
  const pct = Math.round((doneCnt / Math.max(1, checks.length)) * 100);
  const savedNote = store['note:' + propKey] || '';

  body.innerHTML = `
    <div>
      <div class="flex items-center justify-between gap-2">
        <div>
          <div class="text-[10px] font-bold uppercase tracking-wider text-[#717171]">Checklist presencial</div>
          <div class="text-[17px] font-semibold text-[#222222] mt-0.5">${doneCnt} de ${checks.length} itens verificados</div>
        </div>
        <button type="button" onclick="setStageTab('dots')" class="text-[11.5px] font-medium text-[#717171] hover:text-[#222222] underline underline-offset-2 cursor-pointer">← Voltar ao resumo</button>
      </div>
      <div class="w-full h-1.5 rounded-full bg-[#EBEBEB] overflow-hidden mt-3">
        <div class="h-full bg-[#111111] transition-all" style="width:${pct}%"></div>
      </div>
    </div>

    <div class="space-y-2">
      ${checks.map(it => {
        const ck = propKey + ':' + it.k;
        const done = !!store[ck];
        return `
          <label class="ark-visit-row ${done ? 'is-done' : ''}">
            <input type="checkbox" ${done ? 'checked' : ''} onchange="toggleVisitCheck('${ck.replace(/'/g, "\\'")}')" class="sr-only" />
            <span class="ark-visit-check ${done ? 'is-checked' : ''}" aria-hidden="true">${done ? '✓' : ''}</span>
            <div class="min-w-0">
              <div class="text-[10px] font-bold uppercase tracking-wider text-[#717171]">${it.cat}</div>
              <div class="text-[12px] ${done ? 'line-through text-[#717171]' : 'text-[#222222]'} leading-snug mt-0.5">${it.lbl}</div>
            </div>
          </label>
        `;
      }).join('')}
    </div>

    <div class="pt-3 border-t border-[#EBEBEB] space-y-2">
      <div class="text-[10.5px] font-bold uppercase tracking-wider text-[#717171]">Anotações da visita</div>
      <textarea rows="3" placeholder="Ex.: andar silencioso, sol da manhã na sala, garagem livre..."
        oninput="saveVisitNote('${propKey.replace(/'/g, "\\'")}', this.value)"
        class="w-full bg-[#FAFAFA] border border-[#DDDDDD] focus:border-[#111111] focus:bg-white rounded-xl p-3 text-[12px] text-[#222222] outline-none transition">${savedNote.replace(/</g, '&lt;')}</textarea>
    </div>
  `;
  syncStageFooterCta();
}
