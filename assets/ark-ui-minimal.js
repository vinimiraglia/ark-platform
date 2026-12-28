/* ============ ARK v23.0 MODULAR UI — FGTS 2Y AMORTIZATION, BANKS, VISIT COPILOT, ACCEPTANCE METER & DOSSIER ============ */

let arkHomeCityFilter = '';
let arkHomeActiveTab = 'destaques'; // 'destaques' | 'recentes' | 'salvos'
let arkSelectedCriterionId = 'preco';
let arkTrendWindowMonths = 36; // 12 | 36 | 48
let arkStressVacancyMonths = 1; // 0 | 1 | 2 | 3
let arkStressRentDropPct = 0;   // 0 | -10 | -15 | +5
let arkFgts2yAmount = 20000;    // Amortização extra com FGTS a cada 24 meses (R$)

/* --- v23.0 BANK RATE BENCHMARKS (SFH + TR REF.) & FGTS 2-YEAR AMORTIZATION SIMULATOR --- */
const ARK_BANK_BENCHMARKS = ArkRegras.REGRAS.bancos.lista.map(b => ({ id: b.id, name: b.nome, rate: b.taxaAa }));

function computeFgts2yAmortization(finVal, prazoAnos, jurosAa, sistema, fgtsCada2Anos) {
  const P = Math.max(0, Number(finVal) || 0);
  const nTotal = Math.max(12, Math.round((Number(prazoAnos) || 30) * 12));
  const r = ((Number(jurosAa) || ArkRegras.taxaPadraoAa()) / 100) / 12;
  const extra = Math.max(0, Number(fgtsCada2Anos) || 0);
  const isSac = sistema === 'sac';
  if (P <= 0 || r <= 0) {
    return { baseMonths: nTotal, newMonths: nTotal, monthsSaved: 0, yearsSaved: 0, baseInterest: 0, newInterest: 0, interestSaved: 0, newYears: prazoAnos, extra };
  }

  const runLoop = (extraAmt) => {
    let bal = P;
    let totInt = 0;
    let m = 0;
    const sacAmort = P / nTotal;
    const pricePmt = P * (r * Math.pow(1 + r, nTotal)) / (Math.pow(1 + r, nTotal) - 1);
    while (bal > 1 && m < nTotal) {
      m++;
      const interest = bal * r;
      totInt += interest;
      let amort = isSac ? sacAmort : Math.max(0, pricePmt - interest);
      if (amort > bal) amort = bal;
      bal -= amort;
      // Abate prazo com FGTS a cada 24 meses (regra oficial da Caixa/SFH)
      if (extraAmt > 0 && m % 24 === 0 && bal > 1) {
        bal = Math.max(0, bal - extraAmt);
      }
    }
    return { months: m, interest: Math.round(totInt) };
  };

  const base = runLoop(0);
  const accel = runLoop(extra);
  const monthsSaved = Math.max(0, base.months - accel.months);
  return {
    baseMonths: base.months,
    newMonths: accel.months,
    monthsSaved,
    yearsSaved: Number((monthsSaved / 12).toFixed(1)),
    newYears: Number((accel.months / 12).toFixed(1)),
    baseInterest: base.interest,
    newInterest: accel.interest,
    interestSaved: Math.max(0, base.interest - accel.interest),
    extra
  };
}

function setArkBankRate(rate) {
  const n = Number(rate);
  if (!Number.isFinite(n)) return;
  state.simJurosAa = n;
  renderStageActiveTab();
}

function setArkFgts2yAmount(val) {
  const n = Math.max(0, Math.min(250000, Number(val) || 0));
  arkFgts2yAmount = n;
  renderStageActiveTab();
}

/* --- v23.0 MODO VISITA PRESENCIAL (COPILOTO COM RECÁLCULO DE PREÇO JUSTO & NOTA) --- */
const ARK_VISIT_COPILOT_KEY = 'ark_visit_copilot_v1';
const ARK_VISIT_CRITERIA = [
  {
    id: 'sol',
    label: 'Incidência de sol',
    opts: [
      { v: 'manha', lbl: 'Sol da manhã', pct: 2.0, sc: 0.3 },
      { v: 'tarde', lbl: 'Sol da tarde', pct: 0.0, sc: 0.0 },
      { v: 'pouco', lbl: 'Pouca luz direta', pct: -3.0, sc: -0.4 }
    ]
  },
  {
    id: 'ruido',
    label: 'Ruído & acústica',
    opts: [
      { v: 'silencioso', lbl: 'Silencioso', pct: 1.5, sc: 0.3 },
      { v: 'moderado', lbl: 'Moderado', pct: 0.0, sc: 0.0 },
      { v: 'alto', lbl: 'Barulhento / via intensa', pct: -3.5, sc: -0.5 }
    ]
  },
  {
    id: 'vaga',
    label: 'Vaga de garagem',
    opts: [
      { v: 'livre', lbl: 'Livre / fácil manobra', pct: 1.5, sc: 0.2 },
      { v: 'presa', lbl: 'Presa / indiana', pct: -1.5, sc: -0.2 },
      { v: 'estreita', lbl: 'Estreita / difícil', pct: -2.5, sc: -0.3 }
    ]
  },
  {
    id: 'conservacao',
    label: 'Estado real interno',
    opts: [
      { v: 'impecavel', lbl: 'Impecável / reformado', pct: 2.0, sc: 0.3 },
      { v: 'boa', lbl: 'Bom estado', pct: 0.0, sc: 0.0 },
      { v: 'reforma', lbl: 'Pede reforma geral', pct: -4.5, sc: -0.6 }
    ]
  },
  {
    id: 'infiltracao',
    label: 'Umidade / infiltração',
    opts: [
      { v: 'nao', lbl: 'Sem sinais', pct: 0.0, sc: 0.1 },
      { v: 'sim', lbl: 'Sinais de infiltração', pct: -5.0, sc: -0.7 }
    ]
  }
];

function loadVisitCopilotAll() {
  try {
    const raw = localStorage.getItem(ARK_VISIT_COPILOT_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return (parsed && typeof parsed === 'object') ? parsed : {};
  } catch (_) {
    return {};
  }
}

function getVisitCopilotForEmp(empObj) {
  const key = getArkStableEmpId(empObj);
  if (!key) return {};
  const all = loadVisitCopilotAll();
  return all[key] || {};
}

function setVisitCopilotRating(propKey, fieldId, val) {
  if (!propKey || !fieldId) return;
  const all = loadVisitCopilotAll();
  if (!all[propKey]) all[propKey] = {};
  all[propKey][fieldId] = (all[propKey][fieldId] === val) ? '' : val;
  try { localStorage.setItem(ARK_VISIT_COPILOT_KEY, JSON.stringify(all)); } catch (_) {}
  renderStageActiveTab();
}

function computeVisitAdjustment(empObj, a) {
  const ratings = getVisitCopilotForEmp(empObj);
  let pctAdj = 0;
  let scoreAdj = 0;
  let count = 0;
  const bullets = [];

  ARK_VISIT_CRITERIA.forEach(c => {
    const picked = ratings[c.id];
    if (!picked) return;
    const opt = c.opts.find(o => o.v === picked);
    if (!opt) return;
    count++;
    pctAdj += opt.pct;
    scoreAdj += opt.sc;
    bullets.push(`${c.label}: ${opt.lbl} (${opt.pct >= 0 ? '+' : ''}${opt.pct.toFixed(1).replace('.', ',')}%)`);
  });

  const baseAnchor = a?.neg?.anchorOffer || empObj?.preco || 0;
  const baseFair = a?.fairValue?.fairMid || baseAnchor;
  const baseScore = a?.lead?.score || 7.5;
  const clampedPct = Math.max(-15, Math.min(8, pctAdj));
  const adjustedFairVal = Math.round((baseFair * (1 + clampedPct / 100)) / 1000) * 1000;
  const adjustedAnchor = Math.round((baseAnchor * (1 + clampedPct / 100)) / 1000) * 1000;
  const adjustedScore = Math.max(3.5, Math.min(9.9, Number((baseScore + scoreAdj).toFixed(1))));
  const recommendedDiscPct = empObj?.preco > 0
    ? Math.max(0, Math.min(20, Math.round(((empObj.preco - adjustedAnchor) / empObj.preco) * 100)))
    : 6;

  return {
    ratings,
    hasRatings: count > 0,
    count,
    pctAdj: Number(clampedPct.toFixed(1)),
    scoreAdj: Number(scoreAdj.toFixed(1)),
    adjustedFairVal,
    adjustedAnchor,
    adjustedScore,
    recommendedDiscPct,
    bullets
  };
}

function applyVisitAdjustmentToProposta() {
  const e = state?.drawerEmp;
  if (!e) return;
  const b = getBairro(e.slug);
  const a = computeDotsAnalysis(e, b);
  const v = computeVisitAdjustment(e, a);
  state.offerDiscountPct = v.recommendedDiscPct;
  setStageTab('proposta');
  if (typeof showToast === 'function') {
    showToast(`Desconto pós-visita (−${v.recommendedDiscPct}%) aplicado na proposta!`);
  }
}

/* --- ONDE A OFERTA FICA EM RELAÇÃO À FAIXA JUSTA (não é chance de aceite: a Ark não tem histórico de propostas) --- */
function computeOfferPosition(empObj, a, discPct) {
  const oferta = (Number(empObj?.preco) || 0) * (1 - (Number(discPct) || 0) / 100);
  const { fairMin, fairMax } = a.fairValue;
  const lo = fairMin * 0.85, hi = Math.max(fairMax * 1.15, Number(empObj?.preco) || 0);
  const pos = Math.max(3, Math.min(97, Math.round(((oferta - lo) / Math.max(1, hi - lo)) * 100)));
  if (oferta < fairMin) return { pos, label: 'Abaixo da faixa justa · oferta agressiva', tone: '#B45309', bg: '#FFFBEB' };
  if (oferta <= fairMax) return { pos, label: 'Dentro da faixa justa', tone: '#008A05', bg: '#ECFDF5' };
  return { pos, label: 'Acima da faixa justa · há espaço para baixar', tone: '#B91C1C', bg: '#FEF2F2' };
}

/* --- OFFICIAL REICON ICON RENDERER (reicon.dev) --- */

/* --- PERSISTENT SHORTLIST (SALVOS) & HOME COLLECTIONS --- */
function getArkStableEmpId(emp) {
  if (!emp) return '';
  return String((emp.qa && emp.qa.id) || emp.nome || '').trim();
}

function loadSavedPropIds() {
  try {
    const arr = JSON.parse(localStorage.getItem('ark_saved_props_v1') || '[]');
    return Array.isArray(arr) ? arr.filter(Boolean) : [];
  } catch (_) {
    return [];
  }
}

function persistSavedPropIds(ids) {
  try {
    localStorage.setItem('ark_saved_props_v1', JSON.stringify(ids.slice(0, 24)));
  } catch (_) {}
}

function isEmpSaved(emp) {
  const id = getArkStableEmpId(emp);
  if (!id) return false;
  return loadSavedPropIds().includes(id);
}

function syncStageSaveBtn() {
  const btn = document.getElementById('stage-save-btn');
  const ico = document.getElementById('stage-save-ico');
  const lbl = document.getElementById('stage-save-lbl');
  if (!btn || !state?.drawerEmp) return;
  const saved = isEmpSaved(state.drawerEmp);
  btn.classList.toggle('is-saved', saved);
  if (ico) {
    ico.innerHTML = typeof arkIcon === 'function'
      ? arkIcon('bookmark', { size: 15, weight: saved ? 'Filled' : 'Outline' })
      : (saved ? '★' : '☆');
  }
  if (lbl) lbl.textContent = saved ? 'Salvo' : 'Salvar';
}

function toggleSaveCurrentProperty() {
  const emp = state?.drawerEmp;
  if (!emp) return;
  const id = getArkStableEmpId(emp);
  if (!id) return;
  const ids = loadSavedPropIds();
  const exists = ids.includes(id);
  const next = exists ? ids.filter(x => x !== id) : [id, ...ids];
  persistSavedPropIds(next);
  if (!exists && typeof saveLocalHistory === 'function') saveLocalHistory(emp);
  syncStageSaveBtn();
  updateArkHomeTabCounts();
  if (typeof showToast === 'function') {
    showToast(exists ? 'Removido dos salvos.' : 'Imóvel salvo na shortlist!');
  }
}

function resolveEmpEntriesByIds(ids) {
  if (!DATA || !Array.isArray(DATA.emps)) return [];
  const out = [];
  ids.forEach(id => {
    const idx = DATA.emps.findIndex(x => getArkStableEmpId(x) === String(id));
    if (idx >= 0) out.push({ emp: DATA.emps[idx], idx });
  });
  return out;
}

function updateArkHomeTabCounts() {
  const recCntEl = document.getElementById('ark-htab-recentes-cnt');
  const savCntEl = document.getElementById('ark-htab-salvos-cnt');
  const cmpSavedBtn = document.getElementById('ark-home-compare-saved-btn');

  const recCount = (typeof sessionAnalyzedIds !== 'undefined' ? resolveEmpEntriesByIds(sessionAnalyzedIds).length : 0);
  const savEntries = resolveEmpEntriesByIds(loadSavedPropIds());
  if (recCntEl) recCntEl.textContent = recCount > 0 ? `(${recCount})` : '';
  if (savCntEl) savCntEl.textContent = savEntries.length > 0 ? `(${savEntries.length})` : '';
  if (cmpSavedBtn) cmpSavedBtn.classList.toggle('hidden', savEntries.length < 2);

  // Floating subtle shortlist pill on Home (hidden when empty so Home stays pure white)
  const fab = document.getElementById('ark-home-shortlist-fab');
  const fabLbl = document.getElementById('ark-home-shortlist-fab-lbl');
  if (fab) {
    fab.classList.toggle('hidden', savEntries.length === 0);
    if (fabLbl) {
      fabLbl.textContent = savEntries.length >= 2
        ? `${savEntries.length} salvos · Comparar →`
        : `1 imóvel salvo · Abrir →`;
    }
  }

  ['destaques', 'recentes', 'salvos'].forEach(t => {
    document.getElementById('ark-htab-' + t)?.classList.toggle('is-active', arkHomeActiveTab === t);
  });
}

function openSavedShortlistFromHome() {
  const saved = resolveEmpEntriesByIds(loadSavedPropIds()).map(x => x.emp).slice(0, 3);
  if (!saved.length) return;
  if (saved.length >= 2) {
    compareSavedProperties();
  } else {
    zoomBfcmMapToProperty(saved[0]);
  }
}

function setArkHomeTab(tab) {
  arkHomeActiveTab = (tab === 'recentes' || tab === 'salvos') ? tab : 'destaques';
  if (arkHomeActiveTab !== 'destaques' && arkHomeCityFilter) {
    arkHomeCityFilter = '';
    document.getElementById('ark-home-filter-bar')?.classList.remove('is-active');
  }
  updateArkHomeTabCounts();
  renderBfcmQuickPicks();
}

function compareSavedProperties() {
  const saved = resolveEmpEntriesByIds(loadSavedPropIds()).map(x => x.emp).slice(0, 3);
  if (saved.length < 2) {
    if (typeof showToast === 'function') showToast('Salve pelo menos 2 imóveis para comparar.');
    return;
  }
  state.stageCompareEmps = saved;
  zoomBfcmMapToProperty(saved[0]);
  setStageTab('compare');
}

function filterBfcmHomeCardsByCity(cityName) {
  arkHomeCityFilter = (cityName || '').trim();
  if (arkHomeCityFilter) arkHomeActiveTab = 'destaques';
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
  updateArkHomeTabCounts();
  renderBfcmQuickPicks();
}

/* --- NETFLIX × ODDFELLOWS INSPIRED LUMINOUS JEWEL CALLOUT ICONS (DESIGNED FOR 18px) --- */
let _arkNfUid = 0;

function arkNetflixCalloutSvg(kind, size = 18) {
  const uid = ++_arkNfUid;
  const s = Number(size) || 18;
  switch (kind) {
    case 'oportunidade':
      // Faceted Emerald Gem Jewel (Abaixo do mercado / Oportunidade)
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="nfg${uid}a" x1="3" y1="2" x2="21" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#6EE7B7"/>
            <stop offset="52%" stop-color="#10B981"/>
            <stop offset="100%" stop-color="#047857"/>
          </linearGradient>
          <linearGradient id="nfg${uid}b" x1="6" y1="3" x2="15" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.72"/>
            <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.06"/>
          </linearGradient>
        </defs>
        <path d="M6.8 3.5h10.4l4.3 5.7-9.5 11.6L2.5 9.2l4.3-5.7Z" fill="url(#nfg${uid}a)"/>
        <path d="M6.8 3.5h10.4l-2.6 5.7H9.4L6.8 3.5Z" fill="url(#nfg${uid}b)"/>
        <path d="M9.4 9.2h5.2L12 20.8 9.4 9.2Z" fill="#A7F3D0" fill-opacity="0.34"/>
        <path d="M2.5 9.2h6.9L12 20.8 2.5 9.2Z" fill="#064E3B" fill-opacity="0.22"/>
        <path d="M6.8 3.5h10.4l4.3 5.7-9.5 11.6L2.5 9.2l4.3-5.7Z" stroke="#A7F3D0" stroke-opacity="0.65" stroke-width="0.9" stroke-linejoin="round"/>
      </svg>`;

    case 'alto_padrao':
      // Luminous Sapphire / Indigo Crown-Star Jewel (Alto padrão)
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="nfg${uid}a" x1="3" y1="2" x2="21" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#C7D2FE"/>
            <stop offset="48%" stop-color="#6366F1"/>
            <stop offset="100%" stop-color="#312E81"/>
          </linearGradient>
          <radialGradient id="nfg${uid}b" cx="40%" cy="32%" r="60%">
            <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.88"/>
            <stop offset="100%" stop-color="#818CF8" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <path d="M12 2.2 14.9 8.7 21.8 12l-6.9 3.3L12 21.8l-2.9-6.5L2.2 12l6.9-3.3L12 2.2Z" fill="url(#nfg${uid}a)"/>
        <path d="M12 2.2 14.9 8.7 21.8 12 12 12V2.2Z" fill="url(#nfg${uid}b)"/>
        <circle cx="12" cy="12" r="2.7" fill="#FFFFFF" fill-opacity="0.85"/>
        <path d="M12 2.2 14.9 8.7 21.8 12l-6.9 3.3L12 21.8l-2.9-6.5L2.2 12l6.9-3.3L12 2.2Z" stroke="#E0E7FF" stroke-opacity="0.7" stroke-width="0.85" stroke-linejoin="round"/>
      </svg>`;

    case 'lancamento':
      // Netflix Crimson-Coral Flame / Spark Jewel (Lançamento / Em obras)
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="nfg${uid}a" x1="12" y1="2" x2="12" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#FDA4AF"/>
            <stop offset="42%" stop-color="#F43F5E"/>
            <stop offset="100%" stop-color="#9F1239"/>
          </linearGradient>
          <linearGradient id="nfg${uid}b" x1="12" y1="9" x2="12" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#FEF08A"/>
            <stop offset="100%" stop-color="#25A384" stop-opacity="0.25"/>
          </linearGradient>
        </defs>
        <path d="M12.9 2.3c.4 3.4-1.5 5.1-2.8 6.5-1.4 1.5-2.1 2.8-2.1 4.4 0 2.5 1.8 4.4 4.1 4.4 2.4 0 4.2-1.9 4.2-4.4 0-1.4-.5-2.6-1.2-3.7 2.8 1.2 4.9 4 4.9 7.3 0 3.7-3.4 5.9-8 5.9S4 20.5 4 16.5c0-4 2.7-7.1 5.4-9.8 1.5-1.5 2.7-2.8 3.5-4.4Z" fill="url(#nfg${uid}a)"/>
        <path d="M12.1 10.6c1.5 1.3 2.5 2.9 2.5 4.7 0 2-1.3 3.4-2.8 3.4-1.6 0-2.7-1.2-2.7-2.9 0-1.8 1.1-3.4 3-5.2Z" fill="url(#nfg${uid}b)"/>
        <path d="M12.9 2.3c.4 3.4-1.5 5.1-2.8 6.5-1.4 1.5-2.1 2.8-2.1 4.4 0 2.5 1.8 4.4 4.1 4.4 2.4 0 4.2-1.9 4.2-4.4 0-1.4-.5-2.6-1.2-3.7 2.8 1.2 4.9 4 4.9 7.3 0 3.7-3.4 5.9-8 5.9S4 20.5 4 16.5c0-4 2.7-7.1 5.4-9.8 1.5-1.5 2.7-2.8 3.5-4.4Z" stroke="#FECDD3" stroke-opacity="0.55" stroke-width="0.8"/>
      </svg>`;

    case 'alto_yield':
      // Warm Amber-Gold Radiant Yield Orb (Alto retorno)
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="nfg${uid}a" x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#FDE68A"/>
            <stop offset="50%" stop-color="#F59E0B"/>
            <stop offset="100%" stop-color="#B45309"/>
          </linearGradient>
        </defs>
        <circle cx="12" cy="12" r="9.5" fill="url(#nfg${uid}a)"/>
        <path d="M5.5 9.2A7.6 7.6 0 0 1 17 5.8" stroke="#FFFFFF" stroke-opacity="0.58" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M8.5 14.8 11.4 11.9l2 2 3.3-4.1m0 0h-2.8m2.8 0v2.8" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="12" cy="12" r="9.5" stroke="#FEF3C7" stroke-opacity="0.65" stroke-width="0.85"/>
      </svg>`;

    case 'alta_liquidez':
      // Amethyst-Violet Luminous Pulse-Bolt Jewel (Alta liquidez / Procura)
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="nfg${uid}a" x1="4" y1="2" x2="19" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#F0ABFC"/>
            <stop offset="50%" stop-color="#A855F7"/>
            <stop offset="100%" stop-color="#6B21A8"/>
          </linearGradient>
        </defs>
        <path d="M13.5 2.4 5.2 13.1h6.1l-1 8.5 8.5-10.7h-6l.7-8.5Z" fill="url(#nfg${uid}a)" stroke="#F5D0FE" stroke-opacity="0.7" stroke-width="0.85" stroke-linejoin="round"/>
        <path d="M13.1 4.6 7.4 12.1h4.4L13.1 4.6Z" fill="#FFFFFF" fill-opacity="0.38"/>
      </svg>`;

    case 'pronto':
    default:
      // Sky-Cyan Glass Home Jewel (Pronto para morar)
      return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="nfg${uid}a" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#BAE6FD"/>
            <stop offset="50%" stop-color="#0EA5E9"/>
            <stop offset="100%" stop-color="#0369A1"/>
          </linearGradient>
        </defs>
        <path d="M3.4 11.2 11.2 4a1.2 1.2 0 0 1 1.6 0l7.8 7.2c.6.6.2 1.6-.7 1.6H19v6.4c0 .8-.7 1.5-1.5 1.5h-11c-.8 0-1.5-.7-1.5-1.5v-6.4h-.9c-.9 0-1.3-1-.7-1.6Z" fill="url(#nfg${uid}a)" stroke="#E0F2FE" stroke-opacity="0.68" stroke-width="0.85" stroke-linejoin="round"/>
        <path d="M12 4.7 5.8 10.6h12.4L12 4.7Z" fill="#FFFFFF" fill-opacity="0.34"/>
        <rect x="10.2" y="13.8" width="3.6" height="5.4" rx="1.2" fill="#FFFFFF" fill-opacity="0.82"/>
      </svg>`;
  }
}

function getArkPropertyCallouts(emp) {
  if (!emp) return { primary: { kind: 'pronto', label: 'Pronto p/ morar' }, secondary: null };
  const pad = String(emp.pad || '').toLowerCase();
  const est = String(emp.est || '').toLowerCase();
  const delta = Number(emp.delta) || 0;
  const preco = Number(emp.preco) || 0;
  const area = Math.max(18, Number(emp.m2Min) || 60);
  const alugM2 = Number(emp.alug) || 0;
  const estYield = (preco > 0 && alugM2 > 0) ? ((alugM2 * area * 12) / preco) * 100 : 0;

  const candidates = [];
  if (delta <= -4 || emp.status === 'oportunidade' || emp.status === 'bom_preco') {
    candidates.push({ kind: 'oportunidade', label: delta <= -8 ? 'Oportunidade' : 'Abaixo da média' });
  }
  if (/alto|alt[ií]ssimo|luxo/i.test(pad) || preco >= 1050000) {
    candidates.push({ kind: 'alto_padrao', label: 'Alto padrão' });
  }
  if (est === 'lancamento' || est === 'em_obras') {
    candidates.push({ kind: 'lancamento', label: est === 'lancamento' ? 'Lançamento' : 'Em obras' });
  }
  if (estYield >= 5.7) {
    candidates.push({ kind: 'alto_yield', label: 'Alto retorno' });
  }
  if (est === 'pronto') {
    candidates.push({ kind: 'pronto', label: 'Pronto p/ morar' });
  }
  if ((Number(emp.comps) || 0) >= 16 || area <= 65) {
    candidates.push({ kind: 'alta_liquidez', label: 'Alta liquidez' });
  }

  const primary = candidates[0] || { kind: 'pronto', label: 'No catálogo' };
  const secondary = candidates.find(c => c.kind !== primary.kind) || null;
  return { primary, secondary };
}

let arkXHomeTab = 'feed'; // 'feed' | 'mapa' | 'salvos'

function setArkXHomeTab(tab) {
  arkXHomeTab = (tab === 'mapa' || tab === 'salvos') ? tab : 'feed';
  document.querySelectorAll('[data-x-home-tab]').forEach(btn => {
    const on = btn.getAttribute('data-x-home-tab') === arkXHomeTab;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  document.querySelectorAll('[data-x-nav]').forEach(btn => {
    const k = btn.getAttribute('data-x-nav');
    const on = (arkXHomeTab === 'feed' && k === 'home') || (arkXHomeTab === 'mapa' && k === 'map2d') || (arkXHomeTab === 'salvos' && k === 'saved');
    btn.classList.toggle('is-active', on);
  });
  document.querySelectorAll('[data-x-mb]').forEach(btn => {
    const k = btn.getAttribute('data-x-mb');
    const on = (arkXHomeTab === 'salvos' && k === 'salvos') || (arkXHomeTab !== 'salvos' && k === 'home');
    btn.classList.toggle('is-active', on);
  });
  const mapPost = document.getElementById('x-home-map-post');
  const cardsWrap = document.getElementById('ark-home-cards-wrap');
  const pillars = document.getElementById('x-home-pillars-feed');
  if (mapPost) mapPost.classList.toggle('hidden', arkXHomeTab === 'salvos');
  if (cardsWrap) cardsWrap.classList.toggle('hidden', arkXHomeTab === 'mapa');
  if (pillars) pillars.classList.toggle('hidden', arkXHomeTab === 'salvos');
  renderBfcmQuickPicks();
  if (arkXHomeTab !== 'salvos' && typeof arkVisDesenhar === 'function') requestAnimationFrame(arkVisDesenhar);
  if (typeof window !== 'undefined' && window.scrollY > 80) window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleArkXCardSave(ev, empIdx) {
  if (ev) { ev.stopPropagation(); ev.preventDefault(); }
  const emp = DATA?.emps?.[empIdx];
  if (!emp) return;
  const id = getArkStableEmpId(emp);
  const cur = new Set(loadSavedPropIds());
  if (cur.has(id)) cur.delete(id); else cur.add(id);
  try { localStorage.setItem('ark_saved_props_v1', JSON.stringify([...cur])); } catch (_) {}
  renderBfcmQuickPicks();
  if (typeof showToast === 'function') showToast(cur.has(id) ? 'Salvo na sua lista' : 'Removido dos salvos');
}

function renderArkXHomeTrends() {
  const host = document.getElementById('x-home-trends-list');
  if (!host || !DATA || !Array.isArray(DATA.bairros)) return;
  const esc = ArkRegras.escapar;
  const top = [...DATA.bairros]
    .filter(b => (b.pm2Ref || b.pm2) > 0)
    .sort((a, b) => (b.pm2Ref || b.pm2) - (a.pm2Ref || a.pm2))
    .slice(0, 5);
  host.innerHTML = top.map((b, i) => `
    <button type="button" class="x-trend-item" onclick="enterDashboard(); selectBairro('${esc(b.slug)}'); window.scrollTo(0, 0);">
      <span class="x-trend-kicker">${i + 1} · Santo André · m² em destaque</span>
      <strong class="x-trend-name">${esc(b.name)}</strong>
      <span class="x-trend-sub">${fmtBRL(b.pm2Ref || b.pm2)}/m²${b.alug ? ` · Aluguel R$ ${Number(b.alug).toFixed(0)}/m²` : ''}</span>
    </button>
  `).join('');
}

function renderBfcmQuickPicks() {
  const track = document.getElementById('ark-home-cards-track');
  if (!track || !DATA || !Array.isArray(DATA.emps)) return;
  updateArkHomeTabCounts();
  arkVisMontar();
  arkVisRenderMapa();
  renderArkXHomeTrends();

  const savedIds = loadSavedPropIds();
  const savedSet = new Set(savedIds);
  const savedBadge = document.getElementById('x-nav-saved-badge');
  if (savedBadge) {
    savedBadge.textContent = String(savedIds.length);
    savedBadge.classList.toggle('hidden', savedIds.length === 0);
  }

  let resolved = [];
  if (arkXHomeTab === 'salvos') {
    resolved = DATA.emps
      .map((emp, idx) => ({ emp, idx }))
      .filter(({ emp }) => savedSet.has(getArkStableEmpId(emp)));
  } else if (arkHomeCityFilter) {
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
      .slice(0, 8);
  }

  if (!resolved.length && arkXHomeTab !== 'salvos') {
    resolved = DATA.emps.slice(0, 8).map((emp, idx) => ({ emp, idx }));
  }

  if (!resolved.length && arkXHomeTab === 'salvos') {
    track.innerHTML = `<div class="x-empty-feed"><strong>Nenhum imóvel salvo ainda</strong><p>Toque no ícone de salvar em qualquer imóvel do feed ou da análise para acompanhar sua lista aqui.</p><button type="button" class="x-submit-pill" onclick="setArkXHomeTab('feed')">Explorar imóveis</button></div>`;
    return;
  }

  const verifiedSvg = '<svg class="x-verified" viewBox="0 0 24 24" aria-hidden="true"><path fill="#1D9BF0" d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.66-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.33 2.19c-1.4-.46-2.91-.2-3.92.81s-1.26 2.52-.8 3.91c-1.31.67-2.2 1.91-2.2 3.34s.89 2.67 2.2 3.34c-.46 1.39-.21 2.9.8 3.91s2.52 1.26 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.68-.88 3.34-2.19c1.39.45 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34zm-11.71 4.2L6.8 12.46l1.41-1.42 2.26 2.26 4.8-5.23 1.47 1.36-6.2 6.77z"/></svg>';

  track.innerHTML = resolved.map(({ emp, idx }) => {
    const esc = ArkRegras.escapar;
    const nome = (emp.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
    const foto = getPropertyPhotos(emp)[0];
    const d = Math.round(emp.delta || 0);
    const isSaved = savedSet.has(getArkStableEmpId(emp));
    const cor = d > 10 ? '#F4212E' : d <= -4 ? '#00BA7C' : '#1D9BF0';
    const txt = Math.abs(d) <= 3 ? 'Na média do bairro' : `${Math.abs(d)}% ${d > 0 ? 'acima' : 'abaixo'} da média`;
    const initials = (emp.bairro || nome || 'AK').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    const handle = '@' + String(emp.bairro || 'santoandre').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
    const est = typeof estLabel === 'function' ? estLabel(emp.est) : '';
    return `
      <article class="x-post x-prop-post ark-vis-card" role="button" tabindex="0" onclick="openFeaturedProperty(${idx})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openFeaturedProperty(${idx});}">
        <div class="x-post-avatar" aria-hidden="true">${esc(initials)}</div>
        <div class="x-post-body">
          <div class="x-post-head">
            <strong class="x-post-author">${esc(nome)}</strong>
            ${verifiedSvg}
            <span class="x-post-meta">${esc(handle)}${emp.m2Min ? ` · ${emp.m2Min} m²` : ''}${est ? ` · ${esc(est)}` : ''}</span>
          </div>
          <p class="x-post-text"><strong>${fmtBRL(emp.preco)}</strong> · ${fmtBRL(emp.pm2)}/m² — <span style="color:${cor};font-weight:600">${txt}</span> em ${esc(emp.bairro || 'Santo André')}.</p>
          ${foto ? `<div class="x-post-media"><img src="${foto.src}" data-orig-src="${foto.origSrc || foto.src}" onerror="arkImgFallback(this)" alt="${esc(nome)}" loading="lazy">${foto.ilustrativa ? '<span class="ark-vis-selo">Imagem ilustrativa</span>' : ''}</div>` : ''}
          <div class="x-post-actions">
            <span class="x-act-stat"><span class="x-act-dot" style="background:${cor}"></span>${fmtBRL(emp.pm2)}/m²</span>
            <span class="x-act-stat">${emp.m2Min ? `${emp.m2Min} m²` : '—'}</span>
            <button type="button" class="x-act-btn ${isSaved ? 'is-saved' : ''}" onclick="toggleArkXCardSave(event, ${idx})" aria-label="${isSaved ? 'Remover dos salvos' : 'Salvar imóvel'}">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"/></svg>
              <span>${isSaved ? 'Salvo' : 'Salvar'}</span>
            </button>
            <span class="x-act-open">Auditoria →</span>
          </div>
        </div>
      </article>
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
  if (!isPropertyCoreVerified(state.drawerEmp)) {
    document.getElementById('ark-df-preco')?.focus();
    return;
  }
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
  // No celular o texto curto evita que o botão saia da tela
  const curto = window.matchMedia('(max-width: 639px)').matches;
  btn.classList.toggle('hidden', !!state.drawerEmp && !isPropertyCoreVerified(state.drawerEmp));
  if (state.stageTab === 'proposta') btn.textContent = curto ? 'Copiar' : 'Copiar proposta';
  else if (state.stageTab === 'visita') btn.textContent = curto ? 'PDF' : 'Exportar PDF';
  else btn.textContent = curto ? 'Proposta' : 'Simular proposta';
}

/* --- INTERACTIVE REFORMA & FINANCING (PRICE vs SAC + FGTS) LIVE HANDLERS --- */
function toggleArkReformaItem(itemId) {
  const e = state?.drawerEmp;
  if (!e || typeof getActiveReformaMap !== 'function') return;
  const map = getActiveReformaMap(e);
  map[itemId] = !map[itemId];
  state.reformaLevel = 'custom';
  renderStageActiveTab();
}

function setArkReformaPreset(level) {
  const e = state?.drawerEmp;
  if (!e || typeof getPropKey !== 'function') return;
  const key = getPropKey(e);
  const isNew = e.est === 'lancamento' || e.est === 'em_obras';
  const map = { pintura: false, box: false, marcenaria: false, piso: false, eletrica: false, sacada: false };
  if (level === 'completa') {
    Object.keys(map).forEach(k => { map[k] = true; });
  } else if (level === 'padrao') {
    map.pintura = true; map.box = true; map.marcenaria = true;
    if (isNew) map.piso = true;
  }
  state.reformaLevel = level;
  state.reformaItems[key] = map;
  renderStageActiveTab();
}

function setArkSimSistema(sys) {
  state.simSistema = sys === 'sac' ? 'sac' : 'price';
  renderStageActiveTab();
}

function updateArkFinParam(param, rawVal) {
  const n = Number(rawVal);
  if (Number.isNaN(n)) return;
  if (param === 'simEntradaPct') state.simEntradaPct = Math.max(5, Math.min(80, n));
  else if (param === 'simFgts') state.simFgts = Math.max(0, Math.min(500000, n));
  else if (param === 'simPrazoAnos') state.simPrazoAnos = Math.max(5, Math.min(35, n));
  else if (param === 'simJurosAa') state.simJurosAa = Math.max(5, Math.min(18, n));
  renderStageActiveTab();
}

/* --- v20.0 ENRICHED DIAGNOSIS ANALYTICS (COMPRADOR, INVESTIDOR, COMPARÁVEIS, TENDÊNCIA & ESTRESSE) --- */
function inferArkBedrooms(empObj, area) {
  if (empObj?.qa && Number(empObj.qa.quartos) > 0) return Math.min(6, Math.round(Number(empObj.qa.quartos)));
  if (Number(empObj?.quartos) > 0) return Math.min(6, Math.round(Number(empObj.quartos)));
  const txt = `${empObj?.nome || ''} ${empObj?.pad || ''}`;
  const m = txt.match(/(\d+)\s*(?:quarto|quartos|dorm|dorms|su[ií]te)/i);
  if (m && Number(m[1]) > 0) return Math.min(6, Number(m[1]));
  if (area <= 46) return 1;
  if (area <= 78) return 2;
  if (area <= 125) return 3;
  return 4;
}

function buildArkDoorToDoorItems(empObj, b, a) {
  const stats = (typeof ark3d !== 'undefined' && ark3d && ark3d.regionalCatalogStats) ? ark3d.regionalCatalogStats : null;
  const fallbackPlaces = (typeof ark3d !== 'undefined' && ark3d && Array.isArray(ark3d.places)) ? ark3d.places : [];
  const defs = [
    { cat: 'school', label: 'Escola', icon: 'school' },
    { cat: 'gym', label: 'Academia', icon: 'gym' },
    { cat: 'supermarket', label: 'Mercado', icon: 'cart' },
    { cat: 'mall', label: 'Shopping', icon: 'bag' },
    { cat: 'hospital', label: 'Hospital', icon: 'hospital' }
  ];

  const items = defs.map(d => {
    const entry = stats?.byCat?.[d.cat];
    const nearest = entry?.nearest || fallbackPlaces.find(p => p.kind === d.cat) || null;
    if (nearest && Number(nearest.distM) > 0) {
      const distM = Math.round(Number(nearest.distM));
      return {
        cat: d.cat,
        label: d.label,
        icon: d.icon,
        name: nearest.name || d.label,
        distM,
        distTxt: distM >= 1000 ? `${(distM / 1000).toFixed(1).replace('.', ',')} km` : `${distM} m`,
        walkMin: Math.max(1, Math.round(distM / 78)),
        driveMin: Math.max(2, Math.round(distM / 420) + 1),
        live: true
      };
    }
    return {
      cat: d.cat,
      label: d.label,
      icon: d.icon,
      name: stats ? 'Sem registro no raio' : 'Lendo mapa 3D...',
      distM: 0,
      distTxt: '',
      walkMin: 0,
      driveMin: 0,
      live: false
    };
  });

  // Add public transit / station anchor from neighborhood data
  const stDistM = Number(b?.st_m) || (Number(b?.st_min) ? Number(b.st_min) * 320 : 1200);
  const stDriveMin = Number(b?.st_min) || Math.max(3, Math.round(stDistM / 420) + 1);
  items.push({
    cat: 'all',
    label: 'Transporte',
    icon: 'tram',
    name: b?.st || 'Estação / corredor principal',
    distM: stDistM,
    distTxt: stDistM >= 1000 ? `${(stDistM / 1000).toFixed(1).replace('.', ',')} km` : `${stDistM} m`,
    walkMin: Math.max(3, Math.round(stDistM / 78)),
    driveMin: stDriveMin,
    live: true
  });
  return items;
}

function renderArkDoorToDoorHtml(empObj, b, a) {
  const items = buildArkDoorToDoorItems(empObj, b, a);
  return items.map(it => {
    const tempo = it.live && it.distM > 0 ? (it.walkMin <= 25 ? `${it.walkMin} min a pé` : `${it.driveMin} min de carro`) : it.name === 'Lendo mapa 3D...' ? '…' : '';
    return `<button type="button" ${it.cat === 'all' ? 'disabled' : `onclick="arkVerNoMapa('${it.cat}')"`}><span>${it.label}<small>${it.name === 'Lendo mapa 3D...' ? 'Medindo a distância' : it.name}</small></span><b>${tempo}<small>${it.distTxt}</small></b></button>`;
  }).join('');
}

function arkVerNoMapa(cat) {
  const pl = typeof ark3d !== 'undefined' && ark3d.places.find(p => p.kind === cat);
  if (!pl || typeof focusArk3DPlace !== 'function') return;
  focusArk3DPlace(pl.id);
  document.getElementById('ark3d-stage')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function refreshArkDoorToDoorFromMap() {
  const grid = document.getElementById('ark-door-to-door-grid');
  if (!grid || !state?.drawerEmp) return;
  const b = getBairro(state.drawerEmp.slug);
  const a = computeDotsAnalysis(state.drawerEmp, b);
  grid.innerHTML = renderArkDoorToDoorHtml(state.drawerEmp, b, a);
}

function computeArkEnrichedMetrics(empObj, b, a) {
  const preco = Math.max(1, Number(empObj.preco) || 1);
  const area = Math.max(18, Number(a.area) || Number(empObj.m2Min) || 60);
  const bedrooms = inferArkBedrooms(empObj, area);

  // 1. Pacote Comprador (Moradia)
  const parcelaFin = Math.round(a.financing.parcAtiva || 0);
  const condMes = Math.round(a.cnd.condMes || 0);
  const iptuMes = Math.round(a.cnd.iptuMes || 0);
  const seguroManutMes = Math.round((preco * 0.0018) / 12);
  const allInMes = parcelaFin + condMes + iptuMes + seguroManutMes;
  const rendaMinima30 = Math.round(parcelaFin / 0.30);
  const rendaConfortavel30 = Math.round(allInMes / 0.30);

  const linha = ArkRegras.linhaCredito(preco);
  const CREDITO = {
    mcmv3: ['Valor cabe no MCMV Faixa 3', `Imóvel até R$ 400 mil, para renda familiar de até ${fmtBRL(linha.rendaMax || 0)}/mês e juros de até 8,16% a.a. Acima dessa renda, o caminho é o SFH.`],
    mcmv4: ['Valor cabe no MCMV Faixa 4', `Imóvel até R$ 600 mil. Vale para renda familiar de até ${fmtBRL(linha.rendaMax || 0)}/mês; acima disso, o caminho é o SFH.`],
    sfh: ['SFH, com uso de FGTS', 'Dentro do teto do SFH (R$ 2,25 milhões). O FGTS pode entrar na compra se você cumprir as regras do fundo.'],
    sfi: ['SFI, acima do teto do SFH', 'Acima de R$ 2,25 milhões o financiamento sai pelo SFI, sem uso de FGTS.']
  };
  const [creditBadge, creditDetail] = CREDITO[linha.id] || CREDITO.sfh;
  const fgtsEligible = linha.id !== 'sfi';

  const condM2 = Number((condMes / area).toFixed(2));
  const refPm2 = Number(empObj.regMed || b?.pm2Ref || b?.pm2 || 8500);
  const bairroCondM2Med = Number((refPm2 >= 11500 ? 14.2 : refPm2 >= 9200 ? 12.2 : refPm2 >= 7200 ? 10.4 : 8.8).toFixed(2));
  const condVsBairroPct = Number((((condM2 - bairroCondM2Med) / Math.max(1, bairroCondM2Med)) * 100).toFixed(1));
  const condReal = (a.confidence.fields.find(x => x.k === 'condominio') || {}).status === 'real';
  const condVerdict = !condReal
    ? 'Condomínio estimado, confirme o valor com o anunciante'
    : condVsBairroPct <= -6
      ? 'Condomínio abaixo da referência para esta faixa de preço'
      : condVsBairroPct <= 12
        ? 'Condomínio próximo da referência para esta faixa de preço'
        : 'Condomínio acima da referência: use isso na negociação';
  const condTone = !condReal ? 'text-[#6A6A6A]' : condVsBairroPct <= -6 ? 'text-[#008A05]' : condVsBairroPct <= 12 ? 'text-[#111111]' : 'text-[#B45309]';

  const buyer = {
    parcelaFin, condMes, iptuMes, seguroManutMes, allInMes,
    rendaMinima30, rendaConfortavel30,
    creditBadge, creditDetail, fgtsEligible,
    condM2, bairroCondM2Med, condVsBairroPct, condVerdict, condTone,
    bedrooms,
    precoPorQuarto: Math.round(preco / bedrooms),
    m2PorQuarto: Math.round(area / bedrooms)
  };

  // 2. Pacote Investidor (Cap Rate All-In, Cash-on-Cash, 3 Estratégias + TIR 5a)
  const allInTotal = preco + (a.cash.cartorioTotal || 0) + (a.arq.reformaTotal || 0);
  const capRateBruto = ((a.alugMes * 12) / preco) * 100;
  const capRateLiqAllIn = ((a.cashflow.alugLiquido * 12) / Math.max(1, allInTotal)) * 100;
  const paybackAnos = a.cashflow.alugLiquido > 0 ? Number((allInTotal / (a.cashflow.alugLiquido * 12)).toFixed(1)) : 25;
  const cashFlowAlav = Math.round(a.cashflow.alugLiquido - a.financing.parcAtiva);
  const cashFlowAvista = Math.round(a.cashflow.alugLiquido);
  const cashOnCashAlav = a.cash.totalCaixaHoje > 0 ? Number((((cashFlowAlav * 12) / a.cash.totalCaixaHoje) * 100).toFixed(1)) : 0;

  // 3 Strategies: Long-Stay, Short-Stay (Airbnb), Flip (Revenda Pós-Obra 15m)
  const apprAa = 5.5;
  const exitDragAa = 1.1; // ~6% brokerage amortized over 5 years
  const longTir5y = Number((apprAa + capRateLiqAllIn - exitDragAa).toFixed(1));
  const shortYieldAllIn = ((a.abnb.liqMes * 12) / Math.max(1, allInTotal)) * 100;
  const shortTir5y = Number((apprAa + shortYieldAllIn - exitDragAa).toFixed(1));

  // Flip (buy near target anchor + renovation value uplift, sell in ~15 months)
  const flipEntry = a.neg.anchorOffer + (a.cash.cartorioTotal || 0) + (a.arq.reformaTotal || 0);
  const flipResale = Math.round(Math.max(a.fairValue.fairMax * 1.04, preco * 1.11) + (a.arq.reformaTotal * 1.35));
  const flipBrokerage = Math.round(flipResale * 0.06);
  const flipGrossGain = flipResale - flipBrokerage - flipEntry;
  const flipTax = flipGrossGain > 0 ? Math.round(flipGrossGain * 0.15) : 0;
  const flipNetProfit = flipGrossGain - flipTax;
  const flipRoiPct = Number(((flipNetProfit / Math.max(1, flipEntry)) * 100).toFixed(1));
  const flipTirAa = Number((flipRoiPct * (12 / 15)).toFixed(1));

  const strategies = [
    {
      id: 'long',
      icon: 'home-trend',
      name: 'Aluguel tradicional',
      sub: 'Contrato 30 meses · menor gestão',
      netMes: a.cashflow.alugLiquido,
      netMesLabel: `${fmtBRL(a.cashflow.alugLiquido)}/mês`,
      yieldAa: Number(capRateLiqAllIn.toFixed(1)),
      tirAa: longTir5y,
      horizon: 'TIR 5 anos'
    },
    {
      id: 'short',
      icon: 'building',
      name: 'Aluguel por temporada',
      sub: `${fmtBRL(a.abnb.diariaEst)}/noite · ${a.abnb.ocupPct}% de ocupação`,
      netMes: a.abnb.liqMes,
      netMesLabel: `${fmtBRL(a.abnb.liqMes)}/mês`,
      yieldAa: Number(shortYieldAllIn.toFixed(1)),
      tirAa: shortTir5y,
      horizon: 'TIR 5 anos'
    },
    {
      id: 'flip',
      icon: 'ruler-pen',
      name: 'Reforma e revenda',
      sub: `Entrada alvo + revenda ${fmtK(flipResale)}`,
      netMes: flipNetProfit,
      netMesLabel: `${flipNetProfit >= 0 ? '+' : ''}${fmtK(flipNetProfit)} líq.`,
      yieldAa: flipRoiPct,
      tirAa: flipTirAa,
      horizon: 'TIR 15 meses'
    }
  ];
  const bestStrat = strategies.reduce((best, cur) => (cur.tirAa > best.tirAa ? cur : best), strategies[0]);
  strategies.forEach(s => { s.isBest = s.id === bestStrat.id; });

  const investor = {
    allInTotal, capRateBruto, capRateLiqAllIn, paybackAnos,
    cashFlowAlav, cashFlowAvista, cashOnCashAlav,
    strategies, bestStrat,
    cdiRefAa: a.cashflow.cdiRateNetAa
  };

  return { buyer, investor };
}

function renderArkStressCardInner(empObj, b, a, inv) {
  const vacM = Math.max(0, Math.min(4, Number(arkStressVacancyMonths) || 0));
  const rentPct = Math.max(-25, Math.min(15, Number(arkStressRentDropPct) || 0));

  const stressedGross = Math.round(a.alugMes * (1 + rentPct / 100));
  const effOcc = Math.max(0.5, (12 - vacM) / 12);
  const grossEff = Math.round(stressedGross * effOcc);
  const admAdj = Math.round(grossEff * 0.08);
  const baseIr = Math.max(0, grossEff - admAdj);
  const irAdj = Math.round(ArkRegras.irMensal(baseIr));
  const stressedNetMes = Math.max(0, grossEff - admAdj - irAdj);
  const stressedCapRate = ((stressedNetMes * 12) / Math.max(1, inv.allInTotal)) * 100;
  const stressedCashFlow = Math.round(stressedNetMes - a.financing.parcAtiva);
  const diffVsBase = stressedNetMes - a.cashflow.alugLiquido;

  const V = (n, d = 1) => n.toFixed(d).replace('.', ','), sinal = n => (n >= 0 ? '+' : '−');
  const cenarios = [['Hoje', 1, 0], ['2 meses vazio', 2, 0], ['Aluguel 10% menor', 1, -10], ['Os dois juntos', 2, -10]];
  return `<h3>E se o aluguel piorar?</h3><p>${stressedCapRate >= 4.2 ? 'A renda aguenta bem este cenário.' : stressedCapRate >= 3.2 ? 'A margem fica apertada neste cenário.' : 'Neste cenário, tenha uma reserva para os meses ruins.'}</p>
    ${relOpcoes(cenarios.map(([t, v, d]) => [t, `setArkStressScenario(${v}, ${d})`, vacM === v && rentPct === d]), 'Cenário')}
    ${relLinhas([['Aluguel líquido por mês', `${fmtBRL(stressedNetMes)}${Math.abs(diffVsBase) > 50 ? ` (${sinal(diffVsBase)}${fmtBRL(Math.abs(diffVsBase))})` : ''}`], ['Retorno líquido por ano', `${V(stressedCapRate, 2)}%`], ['Sobra no mês, financiado', `${sinal(stressedCashFlow)}${fmtBRL(Math.abs(stressedCashFlow))}`, 1]])}`;
}

function setArkStressScenario(vacMonths, rentDropPct) {
  arkStressVacancyMonths = vacMonths;
  arkStressRentDropPct = rentDropPct;
  const host = document.getElementById('ark-stress-card-host');
  if (host && state?.drawerEmp) {
    const b = getBairro(state.drawerEmp.slug);
    const a = computeDotsAnalysis(state.drawerEmp, b);
    const enriched = computeArkEnrichedMetrics(state.drawerEmp, b, a);
    host.innerHTML = renderArkStressCardInner(state.drawerEmp, b, a, enriched.investor);
  }
}

function formatArkYmShort(ym) {
  if (!ym || typeof ym !== 'string' || !ym.includes('-')) return ym || '';
  const [y, m] = ym.split('-');
  const mos = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  return `${mos[Math.max(0, Math.min(11, Number(m) - 1))]}/${String(y).slice(-2)}`;
}

function renderArkHistoricalTrendInner(empObj, b) {
  const fullSerie = (typeof DATA !== 'undefined' && Array.isArray(DATA?.fipezap?.serie) && DATA.fipezap.serie.length >= 6)
    ? DATA.fipezap.serie
    : [['2023-11', 7050, 36.2, 6.1], ['2024-11', 7420, 40.1, 6.4], ['2025-11', 7760, 42.5, 6.5], ['2026-11', 8032, 44.7, 6.68]];
  const win = Math.min(fullSerie.length, Math.max(12, arkTrendWindowMonths));
  const slice = fullSerie.slice(-win);
  const latestCity = Number(slice[slice.length - 1][1]) || 8000;
  const targetPm2 = Number(empObj.regMed || b?.pm2Ref || b?.pm2 || empObj.pm2 || latestCity);
  const factor = targetPm2 / Math.max(1, latestCity);

  const bairroPts = slice.map(row => ({ ym: row[0], val: Math.round(Number(row[1]) * factor) }));
  const startVal = bairroPts[0].val;
  const endVal = bairroPts[bairroPts.length - 1].val;
  const ipcaAa = 0.0465; // IPCA médio anual de referência no horizonte
  const ipcaPts = bairroPts.map((pt, i) => ({
    ym: pt.ym,
    val: Math.round(startVal * Math.pow(1 + ipcaAa, i / 12))
  }));
  const ipcaEndVal = ipcaPts[ipcaPts.length - 1].val;

  const nominalPct = ((endVal - startVal) / Math.max(1, startVal)) * 100;
  const ipcaPct = ((ipcaEndVal - startVal) / Math.max(1, startVal)) * 100;
  const realGainPp = nominalPct - ipcaPct;
  const rent12m = Number(DATA?.fipezap?.acum_aluguel?.['12m']) || 11.84;

  const W = 640, H = 300, padT = 24, padB = 0, vs = [...bairroPts, ...ipcaPts].map(p => p.val), minV = Math.min(...vs) * .97, maxV = Math.max(...vs) * 1.01, n = bairroPts.length - 1;
  const X = i => (i / Math.max(1, n)) * W, Y = v => padT + (1 - (v - minV) / Math.max(1, maxV - minV)) * (H - padT - padB - 40);
  const linha = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.val).toFixed(1)}`).join('');
  const topo = x => { const q = x / W * n, i = Math.min(n - 1, Math.floor(q)); return Y(bairroPts[i].val + (bairroPts[i + 1].val - bairroPts[i].val) * (q - i)); };
  const periodo = win === 12 ? 'um ano' : `${Math.round(win / 12)} anos`, pct = v => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1).replace('.', ',')}%`;
  return `<div class="rel-topo"><h3>${realGainPp >= 0 ? 'O m² subiu mais que a inflação' : 'O m² subiu menos que a inflação'}</h3>${relOpcoes([[12, '1 ano'], [36, '3 anos'], [48, '4 anos']].map(([m, t]) => [t, `setArkTrendWindow(${m})`, win === m]), 'Período')}</div>
    <figure class="ark-vis-fig"><div class="ark-vis-quadro"><svg viewBox="0 0 ${W} ${H}" style="aspect-ratio:${W}/${H}" role="img" aria-label="Preço do metro quadrado em ${empObj.bairro} comparado à inflação">${arkVisTraco(arkVisGrade(0, 0, W, H, 20), .18)}${arkVisCamadas(topo, 8, 22, H + 10, 0, W)}<path d="${linha(ipcaPts)}" fill="none" stroke="#000" stroke-width="2.5" stroke-dasharray="7 6"/>${arkVisNo(0, Y(startVal), 12)}${arkVisNo(W, Y(endVal), 16)}</svg></div>
      <figcaption>A borda de cima é o m² em ${empObj.bairro}; a tracejada preta, a inflação. Curva do FipeZAP de Santo André ajustada ao preço do bairro. Inflação estimada em 4,65% ao ano.</figcaption></figure>
    ${relLinhas([[formatArkYmShort(bairroPts[0].ym), `${fmtBRL(startVal)}/m²`], [formatArkYmShort(bairroPts[n].ym), `${fmtBRL(endVal)}/m²`], [`Alta em ${periodo}`, pct(nominalPct)], ['Inflação no período', pct(ipcaPct)], ['Aluguel em 12 meses', pct(rent12m), 1]])}`;
}

function setArkTrendWindow(months) {
  arkTrendWindowMonths = months;
  const host = document.getElementById('ark-trend-card-host');
  if (host && state?.drawerEmp) {
    const b = getBairro(state.drawerEmp.slug);
    host.innerHTML = renderArkHistoricalTrendInner(state.drawerEmp, b);
  }
}

function compareWithNearbyComp(compIdx) {
  const e = state?.drawerEmp;
  if (!e) return;
  const b = getBairro(e.slug);
  const a = computeDotsAnalysis(e, b);
  const comp = (a.nearbyComps || [])[compIdx];
  if (!comp) return;
  if (comp.empRef) {
    state.stageCompareEmps = [e, comp.empRef, ...(state.stageCompareEmps || []).filter(x => x && x !== e && x !== comp.empRef)].slice(0, 3);
    setStageTab('compare');
  } else if (typeof showToast === 'function') {
    showToast(`${comp.nome}: ${fmtBRL(comp.pm2)}/m² (${comp.area} m²) usado como referência no bairro.`);
  }
}

/* Endereço que chega todo em maiúsculas */
function arkEndereco(t) {
  t = String(t || '');
  return t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s.\-/(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/ (D[aeo]s?|E) /g, m => m.toLowerCase()) : t;
}

function setStageAuditBadge(ok, texto) {
  const el = document.getElementById('stage-audit-badge-text');
  if (!el) return;
  el.textContent = texto;
  el.parentElement?.classList.toggle('is-falta', !ok);
}

/* --- PREÇO OU ÁREA NÃO LIDOS: sem nota, sem proposta e sem comparação até a pessoa informar os dois números --- */
function renderArkDadosFaltando(container, e) {
  const esc = ArkRegras.escapar;
  const ef = (e.qa && e.qa.extractedFields) || {};
  const preco = ef.preco === 'real' ? e.preco : '';
  const area = ef.area === 'real' ? e.m2Min : '';
  const faltam = !preco && !area ? 'o preço e a área' : !preco ? 'o preço' : !area ? 'a área' : 'a confirmação do preço e da área';
  const fora = !ArkRegras.ehSantoAndre(e.cidade);
  const bairros = [...DATA.bairros].sort((x, y) => x.name.localeCompare(y.name, 'pt-BR'));
  const linha = document.getElementById('stage-prop-verdict-line');
  if (linha) linha.textContent = 'Complete os dados do anúncio para ver a análise.';
  setStageAuditBadge(false, 'Faltam dados do anúncio');
  container.innerHTML = `
    <form id="ark-dados-faltando" class="space-y-6" onsubmit="event.preventDefault(); confirmarDadosFaltando();">
      <div>
        <h2 class="ark-topic-title">Falta ${faltam}</h2>
        <p class="ark-topic-sub">Este site não deixou a Ark ler a página. Envie um print do anúncio, cole o texto ou digite o que falta.</p>
      </div>
      <div class="space-y-1">
        <label class="ark-df-print">
          <input id="ark-df-print" type="file" accept="image/*" multiple onchange="lerPrintDadosFaltando(this.files)" />
          <span>Enviar print do anúncio</span>
        </label>
        <p class="text-[12.5px] text-[#6A6A6A]">Mostre o preço e a área. A imagem é lida no seu aparelho e não é enviada.</p>
      </div>
      <label class="space-y-1 block">
        <span class="text-[12px] font-medium text-[#484848]">Texto do anúncio</span>
        <textarea id="ark-df-texto" rows="3" class="ark-fin-input" placeholder="Cole aqui: eu encontro preço, área e bairro" oninput="lerTextoDadosFaltando()"></textarea>
        <span id="ark-df-lido" role="status" class="hidden text-[12.5px] font-semibold text-[#007B5E]"></span>
      </label>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label class="space-y-1 block">
          <span class="text-[12px] font-medium text-[#484848]">Preço de venda (R$)</span>
          <input id="ark-df-preco" type="text" inputmode="numeric" autocomplete="off" class="ark-fin-input" placeholder="Ex.: 725.000" value="${preco ? Number(preco).toLocaleString('pt-BR') : ''}" />
        </label>
        <label class="space-y-1 block">
          <span class="text-[12px] font-medium text-[#484848]">Área útil (m²)</span>
          <input id="ark-df-area" type="text" inputmode="decimal" autocomplete="off" class="ark-fin-input" placeholder="Ex.: 60" value="${area || ''}" />
          ${e._faixaArea ? `<span class="text-[12px] text-[#6A6A6A]">O anúncio tem unidades de ${e._faixaArea[0]} a ${e._faixaArea[1]} m². O preço "a partir de" costuma ser o da menor.</span>` : ''}
        </label>
        <label class="space-y-1 block sm:col-span-2">
          <span class="text-[12px] font-medium text-[#484848]">Bairro</span>
          <select id="ark-df-bairro" class="ark-fin-input">
            ${!fora && e._bairroIncerto ? '<option value="" selected>Escolha o bairro</option>' : ''}
            ${fora ? `<option value="__ext__" selected>${esc(e.bairro)} (${esc(e.cidade)})</option>` : ''}
            ${bairros.map(b => `<option value="${esc(b.slug)}" ${!fora && !e._bairroIncerto && b.slug === e.slug ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
          </select>
        </label>
      </div>
      <p id="ark-df-erro" role="alert" class="hidden text-[12.5px] font-semibold text-[#B91C1C]"></p>
      <div class="flex flex-wrap items-center gap-3">
        <button type="submit" class="ark-vis-botao">Ver análise</button>
        ${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer" class="text-[13px] font-semibold text-[#111111] underline underline-offset-4">Abrir anúncio</a>` : ''}
      </div>
    </form>
  `;
  syncStageFooterCta();
  syncStageSaveBtn();
}

function arkNumeroBR(txt) {
  let t = String(txt || '').replace(/[^\d.,]/g, '');
  t = /,\d{1,2}$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '').replace(/\.(?=\d{3}(\D|$))/g, '');
  return Number(t) || 0;
}

function lerTextoDadosFaltando() {
  const raw = document.getElementById('ark-df-texto')?.value || '';
  const lido = document.getElementById('ark-df-lido');
  if (raw.trim().length < 12) { lido?.classList.add('hidden'); return; }
  const p = parseListingTextClient(raw);
  const x = arkParseMetaAndText(raw, '', '') || {};
  const preco = p.preco || x.preco, area = p.area || x.area;
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const slug = x.bairro ? (DATA.bairros.find(b => norm(b.name) === norm(x.bairro)) || {}).slug : p.bairroSlug;
  if (preco) document.getElementById('ark-df-preco').value = Number(preco).toLocaleString('pt-BR');
  if (area) document.getElementById('ark-df-area').value = area;
  if (slug) document.getElementById('ark-df-bairro').value = slug;
  const e = state.drawerEmp;
  if (e) e._textoLido = { cond: p.condMes, iptu: p.iptuMes, quartos: p.quartos, vagas: p.vagas, end: x.end || p.endereco };
  if (lido) {
    const achei = [preco && fmtBRL(preco), area && `${area} m²`].filter(Boolean);
    lido.textContent = achei.length ? `Encontrei ${achei.join(' e ')}. Confira antes de seguir.` : 'Não achei preço nem área nesse texto. Digite os dois abaixo.';
    lido.classList.remove('hidden');
  }
}

async function lerPrintDadosFaltando(arquivos) {
  if (!arquivos || !arquivos.length) return;
  const lido = document.getElementById('ark-df-lido');
  const diz = t => { if (lido) { lido.textContent = t; lido.classList.remove('hidden'); } };
  diz('Preparando a leitura do print...');
  try {
    const texto = await arkLerPrints(arquivos, pct => diz(`Lendo o print: ${pct}%`));
    const campo = document.getElementById('ark-df-texto');
    if (!campo) return;
    campo.value = texto.trim();
    if (campo.value.length < 12) diz('Não consegui ler texto nesse print. Tente outro mais nítido ou digite os dados abaixo.');
    else lerTextoDadosFaltando();
  } catch (_) {
    diz('Não consegui ler esse print. Cole o texto do anúncio ou digite os dados abaixo.');
  }
}

function confirmarDadosFaltando() {
  const e = state.drawerEmp;
  const preco = arkNumeroBR(document.getElementById('ark-df-preco')?.value);
  const area = arkNumeroBR(document.getElementById('ark-df-area')?.value);
  const erro = document.getElementById('ark-df-erro');
  const semBairro = document.getElementById('ark-df-bairro')?.value === '';
  if (preco < 80000 || area < 16 || semBairro) {
    if (erro) {
      erro.textContent = preco >= 80000 && area >= 16 ? 'Escolha o bairro do imóvel.' : preco < 80000 ? 'Informe o preço de venda, a partir de R$ 80.000.' : 'Informe a área útil, a partir de 16 m².';
      erro.classList.remove('hidden');
    }
    return;
  }
  openConfirmListingModal(e, { silent: true });
  document.getElementById('ark-cf-preco').value = String(Math.round(preco));
  document.getElementById('ark-cf-area').value = String(area);
  document.getElementById('ark-cf-bairro').value = document.getElementById('ark-df-bairro').value;
  Object.entries(e._textoLido || {}).forEach(([k, v]) => {
    const campo = document.getElementById('ark-cf-' + k);
    if (campo && v !== null && v !== undefined && v !== '') campo.value = String(v);
  });
  confirmListingAndAnalyze();
}

/* --- TAB 1: RESUMO (AIRBNB EDITORIAL TOPICS + AUDIENCE-SPECIFIC DIAGNOSIS + COMPARABLES + TREND) --- */
function renderVercelBfcmInsights(container, empObj) {
  if (!container || !empObj) return;
  const b = getBairro(empObj.slug);
  const a = computeDotsAnalysis(empObj, b);
  const dPct = empObj.delta || 0;
  const dSign = dPct > 0 ? '+' : '';
  const yieldTxt = (a.yieldEst || 4.8).toFixed(1).replace('.', ',');
  const yieldLiqTxt = (a.cashflow?.yieldLiqAa || 3.8).toFixed(1).replace('.', ',');
  const scoreTxt = (a.lead?.score || 7.5).toFixed(1).replace('.', ',');
  const targetSavePct = empObj.preco > 0 ? Math.max(0, Math.round(((empObj.preco - a.neg.anchorOffer) / empObj.preco) * 100)) : 0;
  const projScoreTxt = Math.min(9.8, a.lead.score + targetSavePct * ARK_PONTOS_POR_DESCONTO).toFixed(1).replace('.', ',');
  const aluguelMesEst = a.alugMes || Math.round((empObj.preco * ((a.yieldEst || 4.8) / 100)) / 12);

  // Sync hero verdict line, audit badge & save button
  const verdictLine = document.getElementById('stage-prop-verdict-line');
  if (verdictLine) {
    verdictLine.textContent = targetSavePct > 0
      ? `Negocie para fechar em ${fmtBRL(a.neg.anchorOffer)}, ${targetSavePct}% abaixo do pedido.`
      : 'O pedido está dentro da faixa justa.';
  }
  setStageAuditBadge(true, a.confidence.resumo);
  const sfSub = document.getElementById('sf-sub');
  if (sfSub) sfSub.textContent = a.confidence.resumo;
  syncStageFooterCta();
  syncStageSaveBtn();

  // Price range track
  const minP = Math.min(a.neg.openOffer, a.fairValue.fairMin, empObj.preco) * 0.96;
  const maxP = Math.max(empObj.preco, a.fairValue.fairMax, a.neg.anchorOffer) * 1.03;
  const span = Math.max(1, maxP - minP);
  const pos = (v) => Math.max(4, Math.min(96, Math.round(((v - minP) / span) * 100)));
  const posFairMin = pos(a.fairValue.fairMin);
  const posFairMax = Math.max(posFairMin + 10, pos(a.fairValue.fairMax));
  const posTarget = pos(a.neg.anchorOffer);
  const posAsk = pos(empObj.preco);

  // Signals split cleanly by type
  const sigList = Array.isArray(a.signals) ? a.signals : [];
  const alerts = sigList.filter(s => s.type === 'red' || s.type === 'warn').slice(0, 4);
  const positives = sigList.filter(s => s.type === 'green').slice(0, 4);

  const activeRefCnt = a.reforma.catalog.filter(it => a.reforma.activeMap[it.id]).length;
  const refPreset = activeRefCnt === 0 ? 'nenhuma' : activeRefCnt === a.reforma.catalog.length ? 'completa' : 'padrao';
  const finSys = state.simSistema === 'sac' ? 'sac' : 'price';
  const parcLabel = finSys === 'sac' ? '1ª parcela (SAC)' : 'Parcela fixa (Price)';

  const criteria = [
    {
      id: 'preco',
      label: 'Preço',
      score: a.fin.score,
      headline: targetSavePct > 0
        ? `Margem de negociação estimada em ${targetSavePct}%.`
        : 'Preço pedido dentro da faixa justa estimada.',
      summary: `Anunciado em ${fmtBRL(empObj.pm2)}/m² (${dSign}${dPct.toFixed(1).replace('.', ',')}% sobre a média de ${fmtBRL(empObj.regMed || b.pm2Ref || b.pm2)}/m²). A faixa justa fica entre ${fmtK(a.fairValue.fairMin)} e ${fmtK(a.fairValue.fairMax)}.`,
      bullets: [
        `Preço pedido: ${fmtBRL(empObj.preco)} (${empObj.m2Min} m²)`,
        `Abertura sugerida: ${fmtBRL(a.neg.openOffer)}`,
        `Alvo para fechar: ${fmtBRL(a.neg.anchorOffer)}`
      ]
    },
    {
      id: 'loc',
      label: 'Localização',
      score: a.geo.score,
      headline: a.walk.score >= 75 ? 'Entorno consolidado com boa oferta de serviços a pé.' : 'Localização residencial com acesso estruturado.',
      summary: `Nota ${a.walk.score} de 100 para fazer tudo a pé em ${empObj.bairro}, ${empObj.cidade || 'Santo André'}. ${a.liq.compsBairro ? `O catálogo tem ${a.liq.compsBairro} imóveis no bairro.` : 'Ainda não há imóveis do catálogo nesta região.'}`,
      bullets: [
        `Endereço: ${arkEndereco(empObj.end || empObj.bairro)}`,
        `Tudo a pé: ${a.walk.score} de 100 (${a.walk.label})`,
        `Referência de região: ${fmtBRL(empObj.regMed || b.pm2Ref || b.pm2)}/m²`
      ]
    },
    {
      id: 'obra',
      label: 'Obra',
      score: a.arq.score,
      headline: a.arq.reformaTotal > 0 ? `Reserve ${fmtK(a.arq.reformaTotal)} para acabamento.` : 'Sem obra relevante para fazer agora.',
      summary: `Estágio atual: ${estLabel(empObj.est)}${empObj.ent ? ' (' + empObj.ent + ')' : ''}. Custo total, com obra e cartório: ${fmtBRL(a.arq.allInPm2)}/m².`,
      bullets: [
        `Estágio: ${estLabel(empObj.est)}`,
        `Obra prevista: ${a.arq.reformaTotal > 0 ? fmtBRL(a.arq.reformaTotal) : 'R$ 0 (sem obra)'}`,
        `Incorporadora / origem: ${empObj.const || 'não informada'}`
      ]
    },
    {
      id: 'cond',
      label: 'Condomínio e IPTU',
      score: a.cnd.score,
      headline: `Custo fixo mensal estimado em ${fmtBRL(a.cnd.condMes + a.cnd.iptuMes)}.`,
      summary: `Condomínio em ${fmtBRL(a.cnd.condMes)}/mês somado a IPTU mensal de ${fmtBRL(a.cnd.iptuMes)} (${Math.round(a.cnd.pesoSobreAlug)}% do aluguel estimado).`,
      bullets: [
        `Condomínio mensal: ${fmtBRL(a.cnd.condMes)}`,
        `IPTU mensal estimado: ${fmtBRL(a.cnd.iptuMes)}`,
        `Impacto por m²: ${fmtBRL(Math.round(a.cnd.condMes / Math.max(18, empObj.m2Min || 60)))}/m²`
      ]
    },
    {
      id: 'liq',
      label: 'Facilidade de revenda',
      score: a.liq.score,
      headline: `Velocidade de mercado: ${a.liq.speed}.`,
      summary: a.liq.compsBairro ? `O catálogo tem ${a.liq.compsBairro} imóveis em ${empObj.bairro}. A velocidade de venda é uma estimativa.` : `Sem imóveis do catálogo em ${empObj.bairro}. A velocidade de venda é uma estimativa.`,
      bullets: [
        `Absorção estimada: ${a.liq.speed}`,
        `Imóveis do catálogo no bairro: ${a.liq.compsBairro}`,
        `Tipologia de ${empObj.m2Min} m² · ${a.vagas} vaga${a.vagas === 1 ? '' : 's'}`
      ]
    },
    {
      id: 'neg',
      label: 'Espaço para negociar',
      score: a.neg.score,
      headline: a.neg.args[0] || 'Compare com os preços anunciados no bairro.',
      summary: a.neg.args[1] || 'Use a média de R$/m² e o custo total de aquisição (ITBI + acabamento) para sustentar a proposta.',
      bullets: a.neg.args.slice(0, 3)
    },
    {
      id: 'jur',
      label: 'Documentos',
      score: a.jur.score,
      headline: `Documentos a conferir antes de assinar.`,
      summary: 'Antes de assinar, conferir matrícula atualizada (30 dias), certidões negativas dos vendedores, CND do condomínio e cronograma/incorporação.',
      bullets: [
        `Estágio: ${estLabel(empObj.est)}`,
        'Exigir matrícula atualizada e CND de débitos condominiais',
        'Validar garagem demarcada e área privativa na matrícula'
      ]
    },
    {
      id: 'short',
      label: 'Aluguel por temporada',
      score: a.abnb.score,
      headline: `Diária estimada de ${fmtBRL(a.abnb.diariaEst)}, com ${a.abnb.ocupPct}% de ocupação.`,
      summary: `Receita líquida estimada em ${fmtBRL(a.abnb.liqMes)}/mês por temporada, contra ${fmtBRL(a.cashflow.alugLiquido)}/mês no aluguel comum, já sem imposto, vacância e administração.`,
      bullets: [
        `Diária estimada: ${fmtBRL(a.abnb.diariaEst)}`,
        `Aluguel comum líquido: ${fmtBRL(a.cashflow.alugLiquido)}/mês (${yieldLiqTxt}% ao ano)`,
        `Retorno bruto: ${yieldTxt}% ao ano`
      ]
    }
  ];

  const V = (n, d = 1) => Number(n).toFixed(d).replace('.', ',');
  const sinal = n => (n > 0 ? '+' : n < 0 ? '−' : '');
  const isInvestor = state.buyerGoal === 'investimento' || (typeof intakeGoal !== 'undefined' && intakeGoal === 'investidor');
  const enriched = computeArkEnrichedMetrics(empObj, b, a), buy = enriched.buyer, inv = enriched.investor;
  if (typeof syncStageAudienceSwitcher === 'function') syncStageAudienceSwitcher();
  const partesMes = [buy.parcelaFin, buy.condMes + buy.iptuMes, buy.seguroManutMes];
  const faixa = { min: a.fairValue.fairMin, max: a.fairValue.fairMax, alvo: a.neg.anchorOffer, pedido: empObj.preco, abre: a.neg.openOffer };
  const figs = {
    preco: ['faixa', faixa, 'Em verde-limão, a faixa justa. Os quadrados concêntricos são o seu alvo e a linha cheia é o pedido.'],
    loc: ['regiao', { perto: empObj.near }, empObj.near?.length ? 'Cada ponto é um local do entorno. Quanto mais longe do centro, maior a distância.' : ''],
    obra: ['visita', {}, ''],
    cond: ['mensal', { partes: partesMes }, 'Da esquerda para a direita: parcela, condomínio com IPTU, e manutenção.'],
    liq: ['comparar', {}, ''], neg: ['proposta', {}, ''], jur: ['papel', {}, ''],
    short: ['estadia', { pct: a.abnb.ocupPct }, `Um mês de 30 noites. Em verde-limão, as ocupadas: ${a.abnb.ocupPct}%.`]
  };

  const destaque = (fig, titulo, texto) => `<li>${arkVisMini(...fig)}<div><h3>${titulo}</h3><p>${texto}</p></div></li>`;
  const notaItem = destaque(['nota', { notas: criteria.map(c => c.score) }], `Nota ${scoreTxt} de 10`, `${a.lead.verdict.split('·')[0].trim()}. Fechando no alvo, a nota sobe para ${projScoreTxt}.`);
  const highlightsHtml = (isInvestor ? [
    destaque(['valor'], `Rende ${V(inv.capRateLiqAllIn, 2)}% ao ano, já com os custos`, `São ${fmtBRL(a.cashflow.alugLiquido)} líquidos por mês sobre ${fmtBRL(inv.allInTotal)} investidos, contando ITBI, cartório e obra. O retorno do capital leva ${V(inv.paybackAnos)} anos.`),
    destaque(['comparar'], `Melhor estratégia: ${inv.bestStrat.name}`, inv.bestStrat.tirAa >= inv.cdiRefAa
      ? `Retorno estimado de ${V(inv.bestStrat.tirAa)}% ao ano, acima do CDI líquido de ${V(inv.cdiRefAa)}%.`
      : `Retorno estimado de ${V(inv.bestStrat.tirAa)}% ao ano, abaixo do CDI líquido de ${V(inv.cdiRefAa)}%. Fechar em ${fmtK(a.neg.anchorOffer)} melhora a conta.`),
    notaItem
  ] : [
    destaque(['faixa', faixa], targetSavePct > 0 ? `Alvo: fechar em ${fmtBRL(a.neg.anchorOffer)}` : 'O preço pedido está na faixa justa', `${targetSavePct > 0 ? `Fica ${targetSavePct}% abaixo do pedido. ` : ''}A faixa justa vai de ${fmtK(a.fairValue.fairMin)} a ${fmtK(a.fairValue.fairMax)}.`),
    destaque(['mensal', { partes: partesMes }], `${fmtBRL(buy.allInMes)} por mês`, `Soma parcela, condomínio, IPTU e manutenção. A renda familiar mínima para financiar é de ${fmtBRL(buy.rendaMinima30)}.`),
    notaItem
  ]).join('');

  const audienceSectionHtml = isInvestor ? `
    <section class="ark-topic-section" id="ark-investor-panel">
      ${relCabeca(arkVisFig('comps', { lista: inv.strategies.map(s => ({ v: Math.max(.1, s.tirAa), este: s.isBest })) }, `Retorno anual estimado de cada estratégia, na ordem da lista abaixo. A maior está em verde-limão.`), 'Quanto este imóvel rende', 'Aluguel, caixa do mês e três formas de ganhar dinheiro com ele.')}
      ${relConta({ titulo: 'Retorno líquido por ano', valor: `${V(inv.capRateLiqAllIn, 2)}%`, linhas: [['Custo total, com ITBI e obra', fmtBRL(inv.allInTotal)], ['Retorno bruto sobre o anúncio', `${V(inv.capRateBruto, 2)}%`], ['Tempo para recuperar o investimento', `${V(inv.paybackAnos)} anos`, 1]], texto: 'Já desconta vacância de 8%, administração de 8% e imposto de renda, supondo que o aluguel seja sua única renda.' })}
      ${relConta({ titulo: 'Sobra no mês, financiado', valor: `${sinal(inv.cashFlowAlav)}${fmtBRL(Math.abs(inv.cashFlowAlav))}`, linhas: [['Sobra no mês, comprando à vista', `+${fmtBRL(inv.cashFlowAvista)}`], ['Parte da parcela paga pelo aluguel', `${Math.round(a.cashflow.coberturaPct)}%`], ['Retorno anual sobre o dinheiro colocado', `${sinal(inv.cashOnCashAlav)}${V(Math.abs(inv.cashOnCashAlav))}%`, 1]], texto: inv.cashFlowAlav >= 0 ? 'O aluguel líquido cobre a parcela e ainda sobra.' : `Com ${state.simEntradaPct || 20}% de entrada, você completa ${fmtBRL(Math.abs(inv.cashFlowAlav))} por mês. Uma entrada maior reduz esse valor.` })}
      <div class="rel-bloco"><h3>Três estratégias</h3><p>O CDI líquido de referência é ${V(inv.cdiRefAa)}% ao ano.</p>
        <ol class="rel-trio">${inv.strategies.map(st => `<li class="${st.isBest ? 'is-melhor' : ''}"><h4>${st.name}</h4>${relNum(`${V(st.tirAa)}%`, ' ao ano')}<p>${st.sub}</p>${relLinhas([['Resultado líquido', st.netMesLabel], ['Comparado ao CDI', `${sinal(st.tirAa - inv.cdiRefAa)}${V(Math.abs(st.tirAa - inv.cdiRefAa))} p.p.`]])}</li>`).join('')}</ol></div>
      <div id="ark-stress-card-host" class="rel-bloco">${renderArkStressCardInner(empObj, b, a, inv)}</div>
    </section>` : `
    <section class="ark-topic-section" id="ark-buyer-panel">
      ${relCabeca(arkVisFig('mensal', { partes: partesMes }, 'O custo do mês em partes: parcela em ciano, condomínio com IPTU em verde-limão e manutenção na malha fina.'), 'Quanto custa morar aqui', 'O gasto de cada mês, a renda que o banco pede e o que fica perto.')}
      ${relConta({ titulo: 'Custo por mês', valor: fmtBRL(buy.allInMes), linhas: [[parcLabel, fmtBRL(buy.parcelaFin)], ['Condomínio e IPTU', fmtBRL(buy.condMes + buy.iptuMes)], ['Seguro e manutenção, estimados', fmtBRL(buy.seguroManutMes)], ['Renda familiar mínima', fmtBRL(buy.rendaMinima30), 1], ['Renda com folga', fmtBRL(buy.rendaConfortavel30)]], texto: `<strong>${buy.creditBadge}.</strong> ${buy.creditDetail}` })}
      ${relConta({ titulo: 'Condomínio por m²', valor: `R$ ${V(buy.condM2, 2)}`, linhas: [['Referência estimada para a região', `R$ ${V(buy.bairroCondM2Med, 2)} (${sinal(buy.condVsBairroPct)}${Math.abs(buy.condVsBairroPct).toFixed(0)}%)`], [`Preço por quarto (${buy.bedrooms})`, fmtBRL(buy.precoPorQuarto)], ['Área por quarto', `${buy.m2PorQuarto} m²`], ['Vagas', a.vagas, 1]], texto: `<strong>${buy.condVerdict}.</strong> Peça a previsão orçamentária do condomínio antes de assinar.` })}
      <div class="rel-bloco"><h3>O que fica perto</h3><p>Toque em um item para ver no mapa.</p><div id="ark-door-to-door-grid" class="rel-perto">${renderArkDoorToDoorHtml(empObj, b, a)}</div></div>
    </section>`;

  const compsList = Array.isArray(a.nearbyComps) ? a.nearbyComps.slice(0, 4) : [];
  const compPm2s = compsList.map(c => Number(c.pm2) || 0).filter(v => v > 0).sort((x, y) => x - y);
  const mediana = compPm2s.length ? Math.round((compPm2s[Math.floor((compPm2s.length - 1) / 2)] + compPm2s[Math.ceil((compPm2s.length - 1) / 2)]) / 2) : null;
  const foraSA = !ArkRegras.ehSantoAndre(empObj.cidade);
  const evidenceAndTrendHtml = `
    <section class="ark-topic-section">
      ${relCabeca(compsList.length ? arkVisFig('comps', { lista: [{ v: empObj.pm2, este: true }, ...compsList.map(c => ({ v: c.pm2 }))] }, 'Preço do m²: em verde-limão, este imóvel. Os outros são os parecidos da lista abaixo, na mesma ordem.') : arkVisFig('comparar'), 'Imóveis parecidos na região', 'São preços anunciados no catálogo da Ark, não valores de venda fechada. A distância é em linha reta.')}
      ${compsList.length ? `<div class="rel-comps">
        <div class="is-este"><span><b>Este imóvel</b><small>${empObj.m2Min} m² · ${fmtBRL(empObj.preco)}</small></span><strong>${fmtBRL(empObj.pm2)}/m²</strong></div>
        ${compsList.map((cp, idx) => {
          const diff = typeof cp.deltaVsTargetPct === 'number' ? cp.deltaVsTargetPct : ((empObj.pm2 - cp.pm2) / Math.max(1, cp.pm2)) * 100;
          const dist = cp.distM === null ? 'mesmo bairro' : cp.distM >= 1000 ? `${V(cp.distM / 1000)} km` : `${cp.distM} m`;
          return `<button type="button" onclick="compareWithNearbyComp(${idx})"><span><b>${(cp.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '')}</b><small>${cp.area} m² · ${fmtBRL(cp.preco)} · ${dist}</small></span><strong>${fmtBRL(cp.pm2)}/m²<small>${Math.abs(diff) < .5 ? 'mesmo preço por m²' : `este custa ${V(Math.abs(diff), 0)}% ${diff > 0 ? 'mais' : 'menos'}`}</small></strong></button>`;
        }).join('')}
        ${mediana ? `<div><span>Mediana dos parecidos</span><strong>${fmtBRL(mediana)}/m²</strong></div>` : ''}</div>`
      : `<p id="ark-comps-vazio" class="rel-aviso">${foraSA ? `O catálogo da Ark cobre só Santo André, então não há comparáveis para ${empObj.cidade}. A média de ${fmtBRL(empObj.regMed)}/m² usada aqui é uma referência aproximada da região.` : 'Ainda não há outros imóveis do catálogo perto deste. A média do bairro vem da base da cidade.'}</p>`}
      <div id="ark-trend-card-host" class="rel-bloco">${renderArkHistoricalTrendInner(empObj, b)}</div>
    </section>`;

  const maior = Math.max(...criteria.map(c => c.score));
  const topicosHtml = criteria.map(c => {
    const [tipo, dados, leg] = figs[c.id];
    return `<details name="ark-topico" ${c.id === arkSelectedCriterionId ? 'open' : ''} ontoggle="if (this.open) arkSelectedCriterionId = '${c.id}'">
      <summary>${arkVisMini(tipo, dados)}<span class="rel-topico-nome">${c.label}<i style="--n:${(c.score * 10).toFixed(0)}%" class="${c.score === maior ? 'is-maior' : ''}"></i></span><b>${V(c.score)}</b></summary>
      <div class="rel-topico">${arkVisFig(tipo, dados, leg)}<h3>${c.headline}</h3><p>${c.summary}</p>${relLista(c.bullets)}</div></details>`;
  }).join('');

  const fg = computeFgts2yAmortization(a.financing.fin, state.simPrazoAnos, state.simJurosAa, finSys, arkFgts2yAmount);
  const campo = (rotulo, param, min, max, passo, valor) => `<label><span>${rotulo}</span><input type="number" inputmode="decimal" min="${min}" max="${max}" step="${passo}" value="${valor}" onchange="updateArkFinParam('${param}', this.value)" class="ark-fin-input" /></label>`;

  container.innerHTML = `<div class="rel">${arkVisBlocosImovel(empObj, b)}
    <ul class="rel-destaques" aria-label="Destaques da análise">${highlightsHtml}</ul>
    ${audienceSectionHtml}

    <section class="ark-topic-section">
      ${relCabeca(arkVisFig(...['faixa', faixa, figs.preco[2]]), 'Preço justo e custo da compra', `Calculado a partir da média de ${empObj.bairro}.`)}
      ${relConta({ titulo: 'Alvo para fechar', valor: fmtBRL(a.neg.anchorOffer), linhas: [['Preço pedido', fmtBRL(empObj.preco)], ['Preço justo estimado', fmtBRL(a.fairValue.fairMid)], ['Proposta para abrir', fmtBRL(a.neg.openOffer)], ['Faixa justa', `${fmtK(a.fairValue.fairMin)} a ${fmtK(a.fairValue.fairMax)}`], ['Preço por m²', `${fmtBRL(empObj.pm2)} (${dSign}${V(dPct)}% da média)`, 1]], texto: a.neg.args[0] || '', mais: `<button type="button" class="rel-link" onclick="if(typeof openConfirmListingModal==='function') openConfirmListingModal(state.drawerEmp, { editing: true });">Corrigir preço ou área</button>` })}
      ${relConta({ titulo: 'Dinheiro para fechar', valor: fmtBRL(a.cash.totalCaixaHoje), id: 'ark-kpi-caixa-hoje', linhas: [[`Entrada de ${state.simEntradaPct || 20}%${a.cash.fgts > 0 ? `, menos ${fmtK(a.cash.fgts)} de FGTS` : ''}`, fmtBRL(a.cash.entradaLiquida)], [`ITBI de ${V(a.cash.itbiRate * 100).replace(',0', '')}% e cartório`, fmtBRL(a.cash.cartorioTotal)], [`Obra (${activeRefCnt} ${activeRefCnt === 1 ? 'item' : 'itens'})`, fmtBRL(a.arq.reformaTotal)]], texto: a.cash.itbiDesconto > 0 ? `O ITBI já tem o desconto de ${fmtBRL(a.cash.itbiDesconto)} da parte financiada pelo SFH.` : '' })}
      ${relConta({ titulo: 'Se você alugar', valor: `${yieldTxt}%`, un: ' ao ano', linhas: [['Aluguel estimado', `${fmtBRL(aluguelMesEst)}/mês`], ['Líquido, depois de custos e imposto', `${fmtBRL(a.cashflow.alugLiquido)}/mês`], ['Retorno líquido', `${yieldLiqTxt}% ao ano`, 1]] })}
    </section>

    ${evidenceAndTrendHtml}

    <section class="ark-topic-section">
      ${relCabeca(arkVisFig('nota', { notas: criteria.map(c => c.score) }, 'Uma faixa por tópico, na ordem da lista. A mais alta está em verde-limão.'), `Nota ${scoreTxt}: tópico por tópico`, 'Toque em um tópico para ver de onde vem a nota.')}
      <div class="rel-topicos">${topicosHtml}</div>
      <p class="rel-nota">${a.confidence.resumo}</p>
      <button type="button" class="ark-vis-botao" onclick="setStageTab('proposta')">Montar a proposta</button>
    </section>

    <section class="ark-topic-section">
      ${relCabeca(arkVisFig('saldo', { anos: state.simPrazoAnos || 30, juros: state.simJurosAa || 10.26, sac: finSys === 'sac' }, 'O que ainda falta pagar do financiamento, ano a ano.'), 'Financiamento e obra', 'Mude os valores e as contas do relatório acompanham.')}
      <div class="rel-bloco">
        <div class="rel-topo"><h3>Financiamento</h3>${relOpcoes([['Price', "setArkSimSistema('price')", finSys === 'price'], ['SAC', "setArkSimSistema('sac')", finSys === 'sac']], 'Sistema de amortização')}</div>
        <div class="rel-campos">${campo('Entrada (%)', 'simEntradaPct', 5, 80, 5, state.simEntradaPct)}${campo('FGTS (R$)', 'simFgts', 0, 500000, 10000, state.simFgts || 0)}${campo('Prazo (anos)', 'simPrazoAnos', 5, 35, 5, state.simPrazoAnos)}${campo('Juros (% ao ano)', 'simJurosAa', 5, 18, .01, state.simJurosAa)}</div>
      </div>
      ${relConta({ titulo: parcLabel, valor: fmtBRL(Math.round(a.financing.parcAtiva)), un: '/mês', id: 'ark-sim-parcela', linhas: [['Valor financiado', fmtBRL(a.financing.fin)], finSys === 'sac' ? ['Última parcela', fmtBRL(Math.round(a.financing.sacUlt))] : ['Primeira parcela no SAC', fmtBRL(Math.round(a.financing.sacPrim))], ['Juros que o SAC economiza', fmtK(a.financing.sacEconomiaJuros), 1]] })}
      <div class="rel-bloco"><h3>Taxa de cada banco</h3><p>${ArkRegras.REGRAS.bancos.fonte}, mais TR. A sua taxa depende da renda e do relacionamento.</p>
        <div class="rel-bancos">${ARK_BANK_BENCHMARKS.map(bk => { const on = Math.abs((Number(state.simJurosAa) || 0) - bk.rate) < .06; return `<button type="button" aria-pressed="${on}" class="${on ? 'is-active' : ''}" onclick="setArkBankRate(${bk.rate})"><span>${bk.name}</span><small>${V(bk.rate, 2)}%</small><b>${fmtBRL(Math.round(calcFinancingMetrics(empObj.preco, state.simEntradaPct, state.simFgts, state.simPrazoAnos, bk.rate, finSys).parcAtiva))}/mês</b></button>`; }).join('')}</div></div>
      <div class="rel-bloco" id="ark-fgts-2y-box"><h3>FGTS a cada dois anos</h3><p>Pelas regras do SFH, o FGTS pode abater o prazo a cada 24 meses.</p>
        ${relOpcoes([0, 15000, 20000, 35000].map(v => [v ? fmtK(v) : 'Sem FGTS', `setArkFgts2yAmount(${v})`, arkFgts2yAmount === v]), 'Valor do FGTS')}
        ${fg.extra > 0 ? relLinhas([['Economia em juros', fmtK(fg.interestSaved)], ['Tempo a menos', `${String(fg.yearsSaved).replace('.', ',')} anos`], ['Quitação em', `${String(fg.newYears).replace('.', ',')} anos`, 1]]) : ''}</div>
      <div class="rel-bloco"><h3>Comprar ou alugar, em cinco anos</h3><p><strong>${a.rentVsBuy.verdict}</strong></p>${relLinhas([['Patrimônio comprando', fmtK(a.rentVsBuy.equity5y)], ['Alugando e investindo a entrada', fmtK(a.rentVsBuy.rentInv5y)], ['Comprar passa a valer a pena no ano', a.rentVsBuy.breakEvenYears, 1]])}</div>
      <div class="rel-bloco"><div class="rel-topo"><h3>Obra: <span id="ark-reforma-total">${fmtBRL(a.reforma.total)}</span></h3>${relOpcoes([['Sem obra', "setArkReformaPreset('nenhuma')", refPreset === 'nenhuma'], ['Padrão', "setArkReformaPreset('padrao')", refPreset === 'padrao'], ['Completa', "setArkReformaPreset('completa')", refPreset === 'completa']], 'Tamanho da obra')}</div>
        <div class="rel-marcar">${a.reforma.catalog.map(it => { const on = !!a.reforma.activeMap[it.id]; return `<button type="button" data-ref-id="${it.id}" aria-pressed="${on}" onclick="toggleArkReformaItem('${it.id}')" class="${on ? 'is-on' : ''}"><i></i><span>${it.lbl}<small>${it.note}</small></span><b>${fmtBRL(it.cost)}</b></button>`; }).join('')}</div></div>
    </section>

    ${alerts.length || positives.length ? `<section class="ark-topic-section">
      ${relCabeca(arkVisFig('risco'), 'Riscos e pontos a favor', 'O que conferir antes de assinar e o que joga a favor do imóvel.')}
      ${alerts.length ? `<div class="rel-bloco"><h3>Pontos de atenção</h3>${relLista(alerts.map(s => `<strong>${s.tag}.</strong> ${s.detail}`), 'is-atencao')}</div>` : ''}
      ${positives.length ? `<div class="rel-bloco"><h3>A favor</h3>${relLista(positives.map(s => `<strong>${s.tag}.</strong> ${s.detail}`))}</div>` : ''}
    </section>` : ''}
  </div>`;
}

/* --- PROPOSTA --- */
function syncPropostaPresetPills(discPct) {
  document.querySelectorAll('[data-offer-preset]').forEach(btn => {
    btn.classList.toggle('is-active', Number(btn.getAttribute('data-offer-preset')) === Number(discPct));
  });
  const e = state?.drawerEmp;
  if (!e) return;
  const b = getBairro(e.slug);
  const a = computeDotsAnalysis(e, b);
  const meter = computeOfferPosition(e, a, discPct);
  const lblEl = document.getElementById('prop-accept-lbl');
  const barEl = document.getElementById('prop-accept-bar');
  if (lblEl) { lblEl.textContent = meter.label; lblEl.style.color = meter.tone; lblEl.style.background = meter.bg; }
  if (barEl) { barEl.style.width = `${meter.pos}%`; barEl.style.background = meter.tone; }
}

function renderStagePropostaTab(body) {
  const e = state.drawerEmp, b = getBairro(e.slug), a = computeDotsAnalysis(e, b), visitAdj = computeVisitAdjustment(e, a);
  const openPct = Math.round((a.neg.openDisc || 0.09) * 100), alvoPct = Math.max(3, Math.round(openPct * 0.6)), tetoPct = Math.max(2, Math.round(openPct * 0.35));
  if (typeof state.offerDiscountPct !== 'number') state.offerDiscountPct = visitAdj.hasRatings ? visitAdj.recommendedDiscPct : alvoPct;
  stayline.offerDiscountPct = state.offerDiscountPct;
  const usar = p => `setOfferPreset(${p}); syncPropostaPresetPills(${p});`;
  const linha = (k, id, mais = '') => [k, `<span id="${id}"></span>${mais}`];

  body.innerHTML = `<div class="rel">
    <section class="ark-topic-section">
      ${relCabeca(arkVisFig('proposta'), 'Monte a sua proposta', 'Escolha o desconto, veja onde ele cai na faixa justa e copie a mensagem.')}
      ${visitAdj.hasRatings ? `<div class="rel-bloco"><h3>Ajuste da visita</h3><p>Com o que você anotou, o alvo passa a ${fmtBRL(visitAdj.adjustedAnchor)}.</p><button type="button" class="rel-link" onclick="${usar(visitAdj.recommendedDiscPct)}">Usar ${visitAdj.recommendedDiscPct}% de desconto</button></div>` : ''}
      <div class="rel-bloco">
        <h3>Valor da proposta</h3><p id="prop-offer-val" class="rel-num">${fmtBRL(a.neg.anchorOffer)}</p><p id="prop-save-direct"></p>
        <div class="rel-regua"><div class="rel-topo"><label for="offer-disc-slider">Desconto sobre o anunciado</label><strong id="prop-disc-badge"></strong></div>
          <input id="offer-disc-slider" type="range" min="-2" max="20" step="1" value="${state.offerDiscountPct}" oninput="onOfferSliderChange(this.value); syncPropostaPresetPills(this.value);" class="ark-clean-slider" /></div>
        <div class="rel-opcoes" role="group" aria-label="Descontos prontos">${[[openPct, 'Para abrir'], [alvoPct, 'Alvo'], [tetoPct, 'Seu teto'], [0, 'Pedido']].map(([p, t]) => `<button type="button" data-offer-preset="${p}" onclick="${usar(p)}">${t}${p ? `, −${p}%` : ''}</button>`).join('')}</div>
      </div>
      <div class="rel-bloco" id="prop-accept-meter"><h3>Sua oferta na faixa justa</h3><p>A faixa vai de ${fmtK(a.fairValue.fairMin)} a ${fmtK(a.fairValue.fairMax)}. Isto não prevê se o vendedor vai aceitar.</p>
        <div class="rel-barra"><div id="prop-accept-bar"></div></div><p><strong id="prop-accept-lbl"></strong></p></div>
      <div class="rel-bloco"><h3>Com essa proposta</h3>${relLinhas([linha('Nota do imóvel', 'prop-new-score', ' (<span id="prop-score-diff"></span>)'), linha('Preço por m²', 'prop-new-pm2', ' (<span id="prop-new-delta"></span>)'), linha('Custo por mês', 'prop-total-mes'), linha('Parcela', 'prop-new-parc'), linha(`Juros a menos em ${state.simPrazoAnos} anos`, 'prop-int-saved')])}<p id="prop-new-verdict"></p></div>
      <div class="rel-bloco"><h3>O que dizer na negociação</h3>${relLista(a.neg.args.slice(0, 3))}</div>
      <div class="rel-bloco"><h3><label for="prop-wa-preview">Mensagem para o WhatsApp</label></h3><p>Você pode editar antes de copiar.</p>
        <textarea id="prop-wa-preview" rows="8" class="rel-texto"></textarea>
        <div class="rel-acoes"><button type="button" onclick="copyDynamicProposal()" class="ark-vis-botao">Copiar mensagem</button><button type="button" onclick="exportCleanDossierPDF()" class="ark-vis-botao is-claro">Exportar PDF</button></div></div>
    </section></div>`;
  updateOfferSimulatorDOM();
  syncPropostaPresetPills(state.offerDiscountPct);
  syncStageFooterCta();
  syncStageSaveBtn();
}

/* --- TAB 3: COMPARAR (v23.0 — QUADRO VENCEDOR POR CRITÉRIO + TABELA LADO A LADO) --- */
function renderStageCompareTab(body) {
  const e0 = state.drawerEmp;
  if (!state.stageCompareEmps || !state.stageCompareEmps.length || state.stageCompareEmps[0] !== e0) {
    state.stageCompareEmps = [e0, ...(state.stageCompareEmps || []).filter(x => x && x !== e0)].slice(0, 3);
  }
  const list = state.stageCompareEmps;
  const analyzed = list.map(e => {
    const b = getBairro(e.slug);
    const a = computeDotsAnalysis(e, b);
    const enr = computeArkEnrichedMetrics(e, b, a);
    const parc = calcPriceInstallment(e.preco, state.simEntradaPct, state.simPrazoAnos, state.simJurosAa);
    const custoMesTotal = Math.round(parc + a.cnd.custoFixoMes);
    const valorScore = a.lead.score * 0.65 + (10 - Math.max(-10, Math.min(20, e.delta)) * 0.15) * 0.35;
    const cleanNome = (e.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
    return { e, b, a, enr, parc, custoMesTotal, valorScore, cleanNome };
  });
  const winner = analyzed.length >= 2 ? [...analyzed].sort((x, y) => y.valorScore - x.valorScore)[0] : null;
  const bestPm2 = analyzed.length >= 2 ? [...analyzed].sort((x, y) => x.e.pm2 - y.e.pm2)[0] : null;
  const bestMonthly = analyzed.length >= 2 ? [...analyzed].sort((x, y) => x.custoMesTotal - y.custoMesTotal)[0] : null;
  const bestTir = analyzed.length >= 2 ? [...analyzed].sort((x, y) => y.enr.investor.bestStrat.tirAa - x.enr.investor.bestStrat.tirAa)[0] : null;
  const bestLoc = analyzed.length >= 2 ? [...analyzed].sort((x, y) => y.a.walk.score - x.a.walk.score)[0] : null;

  const savedPeers = resolveEmpEntriesByIds(loadSavedPropIds()).map(x => x.emp);
  const quickPeers = [
    ...savedPeers,
    ...sessionAnalyzedIds.map(k => DATA.emps.find(x => (x.qa && x.qa.id === k) || x.nome === k)),
    ...DATA.emps.filter(x => x.slug === e0.slug && x !== e0).slice(0, 4)
  ].filter((x, i, arr) => x && !list.includes(x) && arr.indexOf(x) === i).slice(0, 4);

  const cel = (txt, melhor) => `<td>${melhor ? `<mark>${txt}</mark>` : txt}</td>`;
  const metricRow = (label, vals, modo) => {
    const melhor = Math[modo](...vals.map(v => v.num));
    return `<tr><th scope="row">${label}</th>${vals.map(v => cel(v.txt, list.length >= 2 && v.num === melhor)).join('')}</tr>`;
  };
  const T = x => x.enr.investor.bestStrat.tirAa, V = n => n.toFixed(1).replace('.', ',');

  body.innerHTML = `<div class="rel">
    <section class="ark-topic-section">
      ${relCabeca(analyzed.length >= 2 ? arkVisFig('comps', { lista: analyzed.map(x => ({ v: x.e.pm2, este: x === winner })) }, 'Preço do m² de cada imóvel, na ordem da tabela. Em verde-limão, o de melhor custo-benefício.') : arkVisFig('comparar'), winner ? `Melhor custo-benefício: ${winner.cleanNome}` : 'Compare com outro imóvel', winner ? `Nota ${V(winner.a.lead.score)}, ${fmtBRL(winner.e.pm2)}/m² e ${fmtBRL(winner.custoMesTotal)} por mês.` : 'Adicione um segundo imóvel para ver qual vence em cada critério. Cabem até três.')}
      ${list.length < 3 ? `<div class="rel-bloco"><h3><label for="stage-cmp-url-input">Adicionar imóvel</label></h3>
        <div class="rel-url"><input id="stage-cmp-url-input" type="url" placeholder="Cole o link do anúncio" onkeydown="if(event.key==='Enter') addCompareUrlFromInput()" /><button type="button" onclick="addCompareUrlFromInput()" class="ark-vis-botao">Adicionar</button></div>
        ${quickPeers.length ? `<p>Ou escolha um destes:</p><div class="rel-opcoes">${quickPeers.map(p => `<button type="button" onclick="addCompareEmpObject(DATA.emps[${DATA.emps.indexOf(p)}])">${(p.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '').trim().slice(0, 26)}</button>`).join('')}</div>` : ''}</div>` : ''}
      ${winner ? `<div class="rel-bloco" id="ark-compare-winners-grid"><h3>Quem vence em cada critério</h3>${relLinhas([['Menor preço por m²', `${bestPm2.cleanNome}<small>${fmtBRL(bestPm2.e.pm2)}</small>`], ['Menor custo por mês', `${bestMonthly.cleanNome}<small>${fmtBRL(bestMonthly.custoMesTotal)}</small>`], ['Maior retorno', `${bestTir.cleanNome}<small>${V(T(bestTir))}% ao ano</small>`], ['Mais fácil de fazer tudo a pé', `${bestLoc.cleanNome}<small>${bestLoc.a.walk.score} de 100</small>`]])}</div>` : ''}
      <div class="rel-bloco"><h3>Lado a lado</h3><div class="rel-tabela"><table><thead><tr><th></th>${analyzed.map((it, idx) => `<th scope="col">${it.cleanNome}<small>${it.e.m2Min} m² · ${it.e.bairro}</small>${idx > 0 ? `<button type="button" onclick="removeCompareAt(${idx})" class="rel-link">Remover</button>` : ''}</th>`).join('')}</tr></thead><tbody>
        ${metricRow('Preço pedido', analyzed.map(x => ({ num: x.e.preco, txt: fmtK(x.e.preco) })), 'min')}
        ${metricRow('Alvo para fechar', analyzed.map(x => ({ num: x.a.neg.anchorOffer, txt: fmtK(x.a.neg.anchorOffer) })), 'min')}
        ${metricRow('Preço por m²', analyzed.map(x => ({ num: x.e.pm2, txt: fmtBRL(x.e.pm2) })), 'min')}
        ${metricRow('Dinheiro para fechar', analyzed.map(x => ({ num: x.a.cash.totalCaixaHoje, txt: fmtK(x.a.cash.totalCaixaHoje) })), 'min')}
        ${metricRow('Custo por mês', analyzed.map(x => ({ num: x.custoMesTotal, txt: fmtBRL(x.custoMesTotal) })), 'min')}
        ${metricRow('Condomínio e IPTU', analyzed.map(x => ({ num: x.a.cnd.custoFixoMes, txt: fmtBRL(x.a.cnd.custoFixoMes) })), 'min')}
        ${metricRow('Retorno por ano', analyzed.map(x => ({ num: T(x), txt: `${V(T(x))}%` })), 'max')}
        ${metricRow('Tudo a pé, de 100', analyzed.map(x => ({ num: x.a.walk.score, txt: x.a.walk.score })), 'max')}
        ${metricRow('Nota', analyzed.map(x => ({ num: x.a.lead.score, txt: V(x.a.lead.score) })), 'max')}
      </tbody></table></div><p>O custo por mês soma parcela (${state.simEntradaPct}% de entrada, ${state.simPrazoAnos} anos), condomínio e IPTU.</p></div>
    </section></div>`;
  syncStageFooterCta();
  syncStageSaveBtn();
}

/* --- VISITA --- */
function renderStageVisitaTab(body) {
  const e = state.drawerEmp, b = getBairro(e.slug), a = computeDotsAnalysis(e, b);
  const propKey = getArkStableEmpId(e) || (e.qa && e.qa.id) || e.nome, safeKey = propKey.replace(/'/g, "\\'");
  const checks = getDynamicVisitChecklist(e, b, a), store = loadVisitStorage(), doneCnt = checks.filter(it => store[propKey + ':' + it.k]).length;
  const savedNote = store['note:' + propKey] || '', visitAdj = computeVisitAdjustment(e, a), V = n => n.toFixed(1).replace('.', ',');

  body.innerHTML = `<div class="rel">
    <section class="ark-topic-section">
      ${relCabeca(arkVisFig('visita'), 'Leve para a visita', 'Marque o que você viu e o alvo da negociação é recalculado na hora.')}
      <div class="rel-bloco" id="ark-visit-copilot-card"><h3>O que você observou</h3>
        ${ARK_VISIT_CRITERIA.map(c => `<div class="rel-obs"><span>${c.label}</span>${relOpcoes(c.opts.map(o => [o.lbl, `setVisitCopilotRating('${safeKey}', '${c.id}', '${o.v}')`, visitAdj.ratings[c.id] === o.v]), c.label)}</div>`).join('')}</div>
      ${relConta({ titulo: 'Alvo depois da visita', valor: fmtBRL(visitAdj.adjustedAnchor), id: 'ark-visit-adj-anchor', linhas: [['Antes da visita', fmtBRL(a.neg.anchorOffer)], ['Ajuste', visitAdj.hasRatings ? `${visitAdj.pctAdj >= 0 ? '+' : '−'}${V(Math.abs(visitAdj.pctAdj))}%` : 'nada marcado ainda'], ['Nota depois da visita', `<span id="ark-visit-adj-score">${V(visitAdj.adjustedScore)}</span>`, 1], ['Nota antes', V(a.lead.score)]], mais: `<button type="button" onclick="applyVisitAdjustmentToProposta()" class="ark-vis-botao">Usar na proposta</button>` })}
      <div class="rel-bloco"><h3>Lista de verificação: ${doneCnt} de ${checks.length}</h3><div class="rel-barra"><div style="width:${Math.round(doneCnt / Math.max(1, checks.length) * 100)}%"></div></div>
        <div class="rel-marcar">${checks.map(it => { const ck = propKey + ':' + it.k, on = !!store[ck]; return `<label class="${on ? 'is-on' : ''}"><input type="checkbox" ${on ? 'checked' : ''} onchange="toggleVisitCheck('${ck.replace(/'/g, "\\'")}')" /><i></i><span>${it.cat}<small>${it.lbl}</small></span></label>`; }).join('')}</div></div>
      <div class="rel-bloco"><h3><label for="ark-visita-nota">Anotações</label></h3><p>Ficam salvas neste navegador e entram no PDF.</p>
        <textarea id="ark-visita-nota" rows="6" placeholder="Ex.: andar silencioso, sol da manhã na sala, garagem livre" oninput="saveVisitNote('${safeKey}', this.value)" class="rel-texto">${savedNote.replace(/</g, '&lt;')}</textarea>
        <div class="rel-acoes"><button type="button" onclick="exportCleanDossierPDF()" class="ark-vis-botao">Exportar PDF</button></div></div>
    </section></div>`;
  syncStageFooterCta();
  syncStageSaveBtn();
}

/* --- EDITORIAL MONOCHROME EXECUTIVE DOSSIER PDF (v23.0) --- */
function renderArkEditorialDossierPDF(skipPrint) {
  const e = state?.drawerEmp;
  if (!e || !isPropertyCoreVerified(e)) return;
  const b = getBairro(e.slug);
  const a = computeDotsAnalysis(e, b);
  const enr = computeArkEnrichedMetrics(e, b, a);
  const visitAdj = computeVisitAdjustment(e, a);
  const fg2y = computeFgts2yAmortization(a.financing.fin, state.simPrazoAnos, state.simJurosAa, state.simSistema, arkFgts2yAmount);
  const sheet = document.getElementById('print-dossier-sheet');
  if (!sheet) { if (!skipPrint) window.print(); return; }

  const checks = getDynamicVisitChecklist(e, b, a);
  const store = loadVisitStorage();
  const propKey = getArkStableEmpId(e) || (e.qa && e.qa.id) || e.nome;
  const note = store['note:' + propKey] || '';
  const cleanName = (e.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
  const today = new Date().toLocaleDateString('pt-BR');
  const dSign = (e.delta || 0) > 0 ? '+' : '';
  const isInv = state.buyerGoal === 'investimento';
  const finalAnchor = visitAdj.hasRatings ? visitAdj.adjustedAnchor : a.neg.anchorOffer;
  const finalScore = visitAdj.hasRatings ? visitAdj.adjustedScore : a.lead.score;
  const comps = (a.nearbyComps || []).slice(0, 4);
  const sigs = Array.isArray(a.signals) ? a.signals : [];

  sheet.innerHTML = `
    <div class="ark-pdf-header" style="border-bottom:2px solid #111111;padding-bottom:10px;margin-bottom:12px;">
      <div>
        <div style="font-size:9.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#52525B;">
          ▲ ARK · DOSSIÊ EXECUTIVO (${isInv ? 'PERFIL INVESTIDOR' : 'PERFIL MORADIA'}) 
        </div>
        <h1 style="font-size:21px;font-weight:700;margin:4px 0 2px;letter-spacing:-.025em;color:#111111;">${cleanName}</h1>
        <div style="font-size:11px;color:#52525B;">${e.end || e.bairro} · ${e.bairro}, ${e.cidade || 'Santo André'} · ${e.m2Min} m² · ${estLabel(e.est)}</div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:9.5px;color:#6B7280;">Emitido em ${today}</div>
        <div style="font-size:21px;font-weight:700;color:#111111;margin-top:2px;">${finalScore.toFixed(1).replace('.', ',')}<span style="font-size:11px;color:#6B7280;font-weight:500;"> / 10</span></div>
        <div style="font-size:10.5px;font-weight:600;color:#008A05;">${a.lead.verdict}</div>
      </div>
    </div>

    <div class="ark-pdf-grid-4">
      <div class="ark-pdf-kpi">
        <div style="font-size:9px;text-transform:uppercase;color:#6B7280;">Preço Pedido</div>
        <div style="font-size:14px;font-weight:700;color:#111111;margin-top:2px;">${fmtBRL(e.preco)}</div>
        <div style="font-size:9.5px;color:#6B7280;">${fmtBRL(e.pm2)}/m² (${dSign}${(e.delta || 0).toFixed(1).replace('.', ',')}% vs bairro)</div>
      </div>
      <div class="ark-pdf-kpi" style="border-color:#111111;background:#F7F7F7;">
        <div style="font-size:9px;text-transform:uppercase;color:#111111;font-weight:700;">${visitAdj.hasRatings ? 'Alvo Pós-Visita' : 'Alvo Ark'}</div>
        <div style="font-size:14px;font-weight:700;color:#111111;margin-top:2px;">${fmtBRL(finalAnchor)}</div>
        <div style="font-size:9.5px;color:#374151;">Abrir ${fmtK(a.neg.openOffer)} · Teto ${fmtK(a.neg.maxOffer)}</div>
      </div>
      <div class="ark-pdf-kpi">
        <div style="font-size:9px;text-transform:uppercase;color:#6B7280;">${isInv ? 'Cap Rate Líq. All-In' : 'Custo Mensal All-In'}</div>
        <div style="font-size:14px;font-weight:700;color:#111111;margin-top:2px;">${isInv ? enr.investor.capRateLiqAllIn.toFixed(2).replace('.', ',') + '% a.a.' : fmtBRL(enr.buyer.allInMes) + '/mês'}</div>
        <div style="font-size:9.5px;color:#6B7280;">${isInv ? `Payback ${String(enr.investor.paybackAnos).replace('.', ',')}a · TIR ${enr.investor.bestStrat.tirAa.toFixed(1).replace('.', ',')}%` : `Renda mín. ${fmtBRL(enr.buyer.rendaMinima30)}/mês`}</div>
      </div>
      <div class="ark-pdf-kpi">
        <div style="font-size:9px;text-transform:uppercase;color:#6B7280;">Caixa Necessário Hoje</div>
        <div style="font-size:14px;font-weight:700;color:#111111;margin-top:2px;">${fmtBRL(a.cash.totalCaixaHoje)}</div>
        <div style="font-size:9.5px;color:#008A05;font-weight:600;">${fg2y.extra > 0 ? `FGTS 2a poupa ${fmtK(fg2y.interestSaved)}` : enr.buyer.creditBadge}</div>
      </div>
    </div>

    <div class="ark-pdf-grid-2">
      <div class="ark-pdf-box">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px;color:#111111;">Custo da Compra &amp; Financiamento</div>
        <table class="ark-pdf-table">
          <tr><td>Entrada líquida (${state.simEntradaPct}%${a.cash.fgts > 0 ? ' − FGTS ' + fmtK(a.cash.fgts) : ''})</td><td style="text-align:right;font-weight:600;">${fmtBRL(a.cash.entradaLiquida)}</td></tr>
          <tr><td>ITBI (${(a.cash.itbiRate * 100).toFixed(1).replace('.0', '')}%${a.cash.itbiDesconto > 0 ? ', com desconto SFH' : ''}) + Cartório &amp; Registro</td><td style="text-align:right;font-weight:600;">${fmtBRL(a.cash.cartorioTotal)}</td></tr>
          <tr><td>Reforma / Acabamento selecionado</td><td style="text-align:right;font-weight:600;">${fmtBRL(a.arq.reformaTotal)}</td></tr>
          <tr style="background:#F7F7F7;"><td style="font-weight:700;">Total de Caixa Hoje</td><td style="text-align:right;font-weight:700;">${fmtBRL(a.cash.totalCaixaHoje)}</td></tr>
          <tr><td>Parcela (${state.simSistema.toUpperCase()} · ${state.simJurosAa}% a.a.) + Cond./IPTU</td><td style="text-align:right;font-weight:600;">${fmtBRL(Math.round(a.financing.parcAtiva) + a.cnd.custoFixoMes)}/mês</td></tr>
          ${fg2y.extra > 0 ? `<tr><td>Amortizando ${fmtK(fg2y.extra)} FGTS a cada 2 anos</td><td style="text-align:right;font-weight:600;color:#008A05;">−${String(fg2y.yearsSaved).replace('.', ',')}a · poupa ${fmtK(fg2y.interestSaved)}</td></tr>` : ''}
        </table>
      </div>

      <div class="ark-pdf-box">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px;color:#111111;">Estratégia de Negociação (3 Rodadas)</div>
        <div style="font-size:10.5px;margin-bottom:8px;">
          <strong>1. Abertura:</strong> ${fmtBRL(a.neg.openOffer)} ·
          <strong>2. Alvo:</strong> ${fmtBRL(finalAnchor)} ·
          <strong>3. Teto:</strong> ${fmtBRL(a.neg.maxOffer)}
        </div>
        <ol style="margin:0;padding-left:16px;font-size:10.5px;color:#374151;">
          ${a.neg.args.slice(0, 3).map(arg => `<li style="margin-bottom:4px;">${arg}</li>`).join('')}
        </ol>
      </div>
    </div>

    ${comps.length ? `
      <div class="ark-pdf-box" style="margin-bottom:14px;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px;color:#111111;">Imóveis parecidos no catálogo · preços anunciados</div>
        <table class="ark-pdf-table">
          <thead><tr style="color:#6B7280;text-align:left;"><th>Imóvel comparável</th><th>Área</th><th style="text-align:right;">Valor</th><th style="text-align:right;">R$/m²</th><th style="text-align:right;">Este vs Comp</th></tr></thead>
          <tbody>
            ${comps.map(cp => {
              const df = typeof cp.deltaVsTargetPct === 'number' ? cp.deltaVsTargetPct : (((e.pm2 - cp.pm2) / Math.max(1, cp.pm2)) * 100);
              return `
                <tr>
                  <td style="font-weight:600;">${(cp.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '')}<span style="font-weight:400;color:#6B7280;"> · ${cp.distM === null ? 'mesmo bairro' : fmtDist(cp.distM)}</span></td>
                  <td>${cp.area} m²</td>
                  <td style="text-align:right;">${fmtBRL(cp.preco)}</td>
                  <td style="text-align:right;font-weight:600;">${fmtBRL(cp.pm2)}/m²</td>
                  <td style="text-align:right;font-weight:600;color:${df <= 0 ? '#008A05' : '#111111'};">${df > 0 ? '+' : ''}${df.toFixed(1).replace('.', ',')}%</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    ` : ''}

    <div class="ark-pdf-grid-2">
      <div class="ark-pdf-box">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px;color:#111111;">Vistoria Presencial &amp; Notas</div>
        ${visitAdj.hasRatings ? `
          <div style="margin-bottom:6px;padding:6px 8px;background:#F7F7F7;border-radius:6px;font-size:10px;">
            <strong>Copiloto Pós-Visita (${visitAdj.pctAdj >= 0 ? '+' : ''}${visitAdj.pctAdj.toFixed(1).replace('.', ',')}%):</strong>
            ${visitAdj.bullets.join(' · ')}
          </div>
        ` : ''}
        ${checks.slice(0, 6).map(it => {
          const done = !!store[propKey + ':' + it.k];
          return `<div style="margin-bottom:3px;font-size:10px;"><span>${done ? '☑' : '☐'}</span> <strong>${it.cat}:</strong> ${it.lbl}</div>`;
        }).join('')}
        ${note ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid #ECEEF2;font-size:10px;"><strong>Anotações:</strong> ${note.replace(/</g, '&lt;')}</div>` : ''}
      </div>

      <div class="ark-pdf-box">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px;color:#111111;">Sinais &amp; Pontos de Atenção</div>
        ${sigs.slice(0, 6).map(s => `
          <div style="margin-bottom:4px;font-size:10px;">
            <strong style="color:${s.type === 'green' ? '#008A05' : s.type === 'red' ? '#B91C1C' : '#B45309'};">${s.tag}:</strong>
            <span style="color:#4B5563;">${s.detail}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  sheet.insertAdjacentHTML('beforeend', `<div style="margin-top:10px;font-size:9px;color:#6B7280;">${a.confidence.resumo}. Taxas e regras conferidas em ${ArkRegras.REGRAS.conferidoEm.split('-').reverse().join('/')}. Preços dos imóveis parecidos são de anúncio, não de venda fechada.</div>`);

  if (!skipPrint) setTimeout(() => window.print(), 60);
}

