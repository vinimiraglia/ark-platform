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
function arkNoto3D(codepoint, fallbackEmoji, size = 32) {
  const s = Number(size) || 32;
  if (typeof arkIcon === 'function') {
    const iconName = (typeof ARK_CP_TO_REICON !== 'undefined' && ARK_CP_TO_REICON[codepoint]) || codepoint || 'location';
    if (s >= 30 && typeof arkIconBadge === 'function') {
      return arkIconBadge(iconName, { boxSize: Math.max(36, Math.round(s * 1.12)), size: Math.round(s * 0.62), weight: 'Outline', variant: 'soft' });
    }
    const px = Math.max(16, Math.min(24, Math.round(s * 0.82)));
    const weight = (iconName === 'check-circle' || iconName === 'warning') ? 'Filled' : 'Outline';
    const color = iconName === 'check-circle' ? '#008A05' : iconName === 'warning' ? '#D97706' : '';
    return arkIcon(iconName, { size: px, weight, color });
  }
  return `<span>${fallbackEmoji || ''}</span>`;
}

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

function renderBfcmQuickPicks() {
  const track = document.getElementById('ark-home-cards-track');
  if (!track || !DATA || !Array.isArray(DATA.emps)) return;
  updateArkHomeTabCounts();
  arkVisMontar();
  arkVisRenderMapa();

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
      .slice(0, 8);
  }

  if (!resolved.length) {
    resolved = DATA.emps.slice(0, 8).map((emp, idx) => ({ emp, idx }));
  }

  const savedSet = new Set(loadSavedPropIds());
  track.innerHTML = resolved.map(({ emp, idx }) => {
    const esc = ArkRegras.escapar;
    const nome = (emp.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
    const foto = getPropertyPhotos(emp)[0];
    const d = Math.round(emp.delta || 0);
    const cor = d > 10 ? '#C2410C' : d >= -5 ? ARK_VIS.rampa[1] : ARK_VIS.rampa[2];
    const txt = Math.abs(d) <= 3 ? 'Na média da região' : `${Math.abs(d)}% ${d > 0 ? 'acima' : 'abaixo'} da média da região`;
    return `
      <button type="button" class="ark-vis-card" onclick="openFeaturedProperty(${idx})">
        ${foto ? `<span class="ark-vis-foto"><img src="${foto.src}" data-orig-src="${foto.origSrc || foto.src}" onerror="arkImgFallback(this)" alt="" loading="lazy">${foto.ilustrativa ? '<span class="ark-vis-selo">Imagem ilustrativa</span>' : ''}</span>` : '<span class="ark-vis-foto">Sem foto no anúncio</span>'}
        <span class="ark-vis-card-corpo">
          <span class="ark-vis-card-local">${savedSet.has(getArkStableEmpId(emp)) ? '★ ' : ''}${esc(emp.bairro || '')}${emp.m2Min ? ` · ${emp.m2Min} m²` : ''}</span>
          <span class="ark-vis-card-nome">${esc(nome)}</span>
          <span class="ark-vis-card-preco">${fmtBRL(emp.preco)}</span>
          <span class="ark-vis-card-media"><i style="background:${cor}"></i>${txt}</span>
        </span>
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

function selectArkCriterion(id) {
  arkSelectedCriterionId = id;
  if (state.activeView === 'stage' && state.drawerEmp && state.stageTab === 'dots') {
    const body = document.getElementById('stage-left-body');
    if (body) renderVercelBfcmInsights(body, state.drawerEmp);
  }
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
  return items.map(it => `
    <button type="button" class="ark-d2d-tile" onclick="if(typeof setArk3DCategoryFilter==='function') setArk3DCategoryFilter('${it.cat}');" title="Destacar ${it.label} no mapa 3D">
      <div class="flex items-center gap-2.5 min-w-0">
        <span class="w-8 h-8 rounded-xl bg-[#F5F5F5] border border-[#EAEAEA] inline-flex items-center justify-center shrink-0 text-[#111111]">
          ${typeof arkIcon === 'function' ? arkIcon(it.icon, { size: 16, weight: 'Outline' }) : ''}
        </span>
        <div class="min-w-0">
          <div class="text-[12px] font-semibold text-[#111111] leading-tight">${it.label}</div>
          <div class="text-[11px] text-[#6A6A6A] truncate mt-0.5">${it.name}${it.distTxt ? ' · ' + it.distTxt : ''}</div>
        </div>
      </div>
      <div class="text-right shrink-0 tabular">
        ${it.live && it.distM > 0 ? `
          <div class="text-[12px] font-semibold text-[#111111] leading-tight">${it.walkMin} min a pé</div>
          <div class="text-[10.5px] text-[#717171] mt-0.5">${it.driveMin} min carro</div>
        ` : `<div class="text-[11px] text-[#717171]">${it.name === 'Lendo mapa 3D...' ? '...' : '—'}</div>`}
      </div>
    </button>
  `).join('');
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
      name: 'Short-Stay (Airbnb)',
      sub: `${fmtBRL(a.abnb.diariaEst)}/noite · ${a.abnb.ocupPct}% ocup.`,
      netMes: a.abnb.liqMes,
      netMesLabel: `${fmtBRL(a.abnb.liqMes)}/mês`,
      yieldAa: Number(shortYieldAllIn.toFixed(1)),
      tirAa: shortTir5y,
      horizon: 'TIR 5 anos'
    },
    {
      id: 'flip',
      icon: 'ruler-pen',
      name: 'Revenda pós-obra (Flip)',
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

  const resilienceLabel = stressedCapRate >= 4.2 ? 'Fluxo resiliente' : stressedCapRate >= 3.2 ? 'Atenção à margem' : 'Exige reserva de liquidez';
  const resilienceCls = stressedCapRate >= 4.2 ? 'bg-[#ECFDF5] text-[#008A05]' : stressedCapRate >= 3.2 ? 'bg-[#FFFBEB] text-[#B45309]' : 'bg-[#FEF2F2] text-[#B91C1C]';

  const scenarios = [
    { label: 'Base (1m vago)', vac: 1, drop: 0 },
    { label: 'Vacância 2m/ano', vac: 2, drop: 0 },
    { label: 'Aluguel −10%', vac: 1, drop: -10 },
    { label: 'Severo (2m + −10%)', vac: 2, drop: -10 }
  ];

  return `
    <div class="flex items-center justify-between gap-2 flex-wrap">
      <div class="flex items-center gap-2.5">
        ${arkNoto3D('1f6e1', '🛡️', 26)}
        <div>
          <div class="text-[14.5px] font-semibold text-[#111111]">Teste de estresse (vacância &amp; aluguel)</div>
          <div class="text-[12px] text-[#6A6A6A] mt-0.5">Simule queda na demanda para validar a margem de segurança do investimento.</div>
        </div>
      </div>
      <span class="px-2.5 py-1 rounded-full text-[11.5px] font-semibold ${resilienceCls}">${resilienceLabel}</span>
    </div>

    <div class="flex items-center gap-2 flex-wrap">
      ${scenarios.map(sc => {
        const isAct = vacM === sc.vac && rentPct === sc.drop;
        return `<button type="button" onclick="setArkStressScenario(${sc.vac}, ${sc.drop})" class="ark-stress-pill ${isAct ? 'is-active' : ''}">${sc.label}</button>`;
      }).join('')}
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div class="ark-bento-inner p-3.5">
        <div class="text-[11.5px] text-[#6A6A6A]">Aluguel líquido estressado</div>
        <div class="text-[18px] font-semibold text-[#111111] tabular mt-0.5">${fmtBRL(stressedNetMes)}<span class="text-[11.5px] font-normal text-[#717171]">/mês</span></div>
        <div class="text-[11px] mt-1 tabular ${diffVsBase < 0 ? 'text-[#B45309]' : 'text-[#008A05]'}">${diffVsBase === 0 ? 'Cenário base ativo' : `${diffVsBase > 0 ? '+' : '−'}${fmtBRL(Math.abs(diffVsBase))}/mês vs base`}</div>
      </div>
      <div class="ark-bento-inner p-3.5">
        <div class="text-[11.5px] text-[#6A6A6A]">Cap Rate líq. all-in</div>
        <div class="text-[18px] font-semibold text-[#111111] tabular mt-0.5">${stressedCapRate.toFixed(2).replace('.', ',')}% <span class="text-[11.5px] font-normal text-[#717171]">a.a.</span></div>
        <div class="text-[11px] text-[#6A6A6A] mt-1 tabular">${Math.round(effOcc * 100)}% ocup. · aluguel ${rentPct >= 0 ? '+' : ''}${rentPct}%</div>
      </div>
      <div class="ark-bento-inner p-3.5">
        <div class="text-[11.5px] text-[#6A6A6A]">Saldo mensal (c/ financiamento)</div>
        <div class="text-[18px] font-semibold tabular mt-0.5 ${stressedCashFlow >= 0 ? 'text-[#008A05]' : 'text-[#111111]'}">${stressedCashFlow >= 0 ? '+' : '−'}${fmtBRL(Math.abs(stressedCashFlow))}</div>
        <div class="text-[11px] text-[#6A6A6A] mt-1">${stressedCashFlow >= 0 ? 'Cobre a parcela com folga' : 'Aporte mensal necessário'}</div>
      </div>
    </div>
  `;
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

  // Build crisp responsive SVG chart
  const W = 560, H = 168, padL = 54, padR = 16, padT = 16, padB = 26;
  const allVals = [...bairroPts.map(p => p.val), ...ipcaPts.map(p => p.val)];
  const minV = Math.min(...allVals) * 0.96;
  const maxV = Math.max(...allVals) * 1.03;
  const vSpan = Math.max(1, maxV - minV);
  const xFor = (i) => padL + (i / Math.max(1, bairroPts.length - 1)) * (W - padL - padR);
  const yFor = (v) => padT + (1 - (v - minV) / vSpan) * (H - padT - padB);

  const bairroPath = bairroPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xFor(i).toFixed(1)},${yFor(p.val).toFixed(1)}`).join(' ');
  const ipcaPath = ipcaPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xFor(i).toFixed(1)},${yFor(p.val).toFixed(1)}`).join(' ');
  const areaPath = `${bairroPath} L${xFor(bairroPts.length - 1).toFixed(1)},${(H - padB).toFixed(1)} L${xFor(0).toFixed(1)},${(H - padB).toFixed(1)} Z`;

  const midIdx = Math.floor((bairroPts.length - 1) / 2);
  const yTicks = [maxV, (minV + maxV) / 2, minV];

  return `
    <div class="flex items-center justify-between gap-2 flex-wrap">
      <div class="flex items-center gap-2.5">
        ${arkNoto3D('1f4c8', '📈', 26)}
        <div>
          <div class="text-[14.5px] font-semibold text-[#111111]">Tendência histórica do m² em ${empObj.bairro} vs. IPCA</div>
          <div class="text-[12px] text-[#6A6A6A] mt-0.5">Curva FipeZAP calibrada ao bairro (${formatArkYmShort(bairroPts[0].ym)} → ${formatArkYmShort(bairroPts[bairroPts.length - 1].ym)})</div>
        </div>
      </div>
      <div class="ark-seg-group" role="group" aria-label="Janela histórica">
        ${[12, 36, 48].map(m => `
          <button type="button" onclick="setArkTrendWindow(${m})" class="ark-seg-btn ${win === m ? 'is-active' : ''}">${m === 12 ? '12M' : m === 36 ? '3A' : '4A'}</button>
        `).join('')}
      </div>
    </div>

    <div class="grid grid-cols-3 gap-2.5">
      <div class="ark-bento-inner p-3">
        <div class="text-[11px] text-[#6A6A6A]">Valorização (${win === 12 ? '12m' : Math.round(win / 12) + ' anos'})</div>
        <div class="text-[17px] font-semibold text-[#111111] tabular mt-0.5">${nominalPct >= 0 ? '+' : ''}${nominalPct.toFixed(1).replace('.', ',')}%</div>
        <div class="text-[10.5px] text-[#717171] tabular">${fmtBRL(startVal)} → ${fmtBRL(endVal)}/m²</div>
      </div>
      <div class="ark-bento-inner p-3">
        <div class="text-[11px] text-[#6A6A6A]">Ganho real vs. IPCA</div>
        <div class="text-[17px] font-semibold tabular mt-0.5 ${realGainPp >= 0 ? 'text-[#008A05]' : 'text-[#B45309]'}">${realGainPp >= 0 ? '+' : ''}${realGainPp.toFixed(1).replace('.', ',')} p.p.</div>
        <div class="text-[10.5px] text-[#717171] tabular">IPCA est. +${ipcaPct.toFixed(1).replace('.', ',')}%</div>
      </div>
      <div class="ark-bento-inner p-3">
        <div class="text-[11px] text-[#6A6A6A]">Aluguel (12m FipeZAP)</div>
        <div class="text-[17px] font-semibold text-[#008A05] tabular mt-0.5">+${rent12m.toFixed(1).replace('.', ',')}%</div>
        <div class="text-[10.5px] text-[#717171]">Pressão locatícia ativa</div>
      </div>
    </div>

    <div class="ark-bento-inner p-3 sm:p-4">
      <svg viewBox="0 0 ${W} ${H}" class="ark-trend-svg" role="img" aria-label="Gráfico de valorização do m² versus IPCA">
        <defs>
          <linearGradient id="arkTrendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#B4F884" />
            <stop offset="100%" stop-color="#A4F0FB" />
          </linearGradient>
        </defs>
        ${yTicks.map(tv => {
          const y = yFor(tv).toFixed(1);
          return `
            <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#EAEAEA" stroke-width="1" />
            <text x="${padL - 8}" y="${Number(y) + 3.5}" text-anchor="end" font-size="10" fill="#717171" font-family="Inter Tight, sans-serif">${(tv / 1000).toFixed(1).replace('.', ',')}k</text>
          `;
        }).join('')}
        <path d="${areaPath}" fill="url(#arkTrendFill)" />
        <path d="${ipcaPath}" fill="none" stroke="#9CA3AF" stroke-width="1.6" stroke-dasharray="4 4" stroke-linecap="round" />
        <path d="${bairroPath}" fill="none" stroke="#007B5E" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="${xFor(bairroPts.length - 1).toFixed(1)}" cy="${yFor(endVal).toFixed(1)}" r="4" fill="#111111" stroke="#FFFFFF" stroke-width="2" />
        <circle cx="${xFor(ipcaPts.length - 1).toFixed(1)}" cy="${yFor(ipcaEndVal).toFixed(1)}" r="3" fill="#9CA3AF" stroke="#FFFFFF" stroke-width="1.5" />
        <text x="${padL}" y="${H - 6}" text-anchor="start" font-size="10" fill="#717171" font-family="Inter Tight, sans-serif">${formatArkYmShort(bairroPts[0].ym)}</text>
        <text x="${xFor(midIdx).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="#717171" font-family="Inter Tight, sans-serif">${formatArkYmShort(bairroPts[midIdx].ym)}</text>
        <text x="${W - padR}" y="${H - 6}" text-anchor="end" font-size="10" fill="#111111" font-weight="600" font-family="Inter Tight, sans-serif">${formatArkYmShort(bairroPts[bairroPts.length - 1].ym)}</text>
      </svg>
      <div class="flex items-center justify-between gap-3 pt-2 border-t border-[#EAEAEA] text-[11.5px] text-[#6A6A6A] flex-wrap">
        <div class="flex items-center gap-4">
          <span class="inline-flex items-center gap-1.5"><span class="w-3 h-0.5 bg-[#007B5E] inline-block rounded"></span><span>${empObj.bairro} (R$/m²)</span></span>
          <span class="inline-flex items-center gap-1.5"><span class="w-3 h-0.5 border-t-2 border-dashed border-[#9CA3AF] inline-block"></span><span>IPCA acumulado</span></span>
        </div>
        <span class="font-medium text-[#111111]">${realGainPp >= 0 ? 'Bairro superou a inflação no período' : 'Valorização abaixo do IPCA — margem para negociar'}</span>
      </div>
    </div>
  `;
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

function setStageAuditBadge(ok, texto) {
  const el = document.getElementById('stage-audit-badge-text');
  if (!el) return;
  el.textContent = texto;
  if (el.parentElement) {
    el.parentElement.className = `inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-semibold ${ok ? 'bg-[#ECFDF5] text-[#008A05]' : 'bg-[#FEF3C7] text-[#B45309]'}`;
  }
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
    <form id="ark-dados-faltando" class="ark-bento p-5 sm:p-6 space-y-5" onsubmit="event.preventDefault(); confirmarDadosFaltando();">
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
        <span id="ark-df-lido" role="status" class="hidden text-[12.5px] font-semibold text-[#008A05]"></span>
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
        <button type="submit" class="ark-pill-white px-5 py-2.5 text-[13px]">Ver análise</button>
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
      ? `Alvo justo em ${fmtBRL(a.neg.anchorOffer)}, ${targetSavePct}% abaixo do pedido.`
      : `Pedido alinhado ao preço justo de ${fmtBRL(a.neg.anchorOffer)}.`;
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
      cp: '1f4b0',
      fb: '💰',
      label: 'Preço & Valor Justo',
      score: a.fin.score,
      headline: targetSavePct > 0
        ? `Margem de negociação estimada em ${targetSavePct}%.`
        : 'Preço pedido dentro da faixa justa estimada.',
      summary: `Anunciado em ${fmtBRL(empObj.pm2)}/m² (${dSign}${dPct.toFixed(1).replace('.', ',')}% vs média de ${fmtBRL(empObj.regMed || b.pm2Ref || b.pm2)}/m²). Faixa justa calculada entre ${fmtK(a.fairValue.fairMin)} e ${fmtK(a.fairValue.fairMax)}.`,
      bullets: [
        `Preço pedido: ${fmtBRL(empObj.preco)} (${empObj.m2Min} m²)`,
        `Abertura sugerida: ${fmtBRL(a.neg.openOffer)}`,
        `Alvo realista de fechamento: ${fmtBRL(a.neg.anchorOffer)}`
      ]
    },
    {
      id: 'loc',
      cp: '1f4cd',
      fb: '📍',
      label: 'Localização & Walk Score',
      score: a.geo.score,
      headline: a.walk.score >= 75 ? 'Entorno consolidado com boa oferta de serviços a pé.' : 'Localização residencial com acesso estruturado.',
      summary: `Walk Score ${a.walk.score}/100 em ${empObj.bairro}, ${empObj.cidade || 'Santo André'}. ${a.liq.compsBairro ? `O catálogo tem ${a.liq.compsBairro} imóveis no bairro.` : 'Ainda não há imóveis do catálogo nesta região.'}`,
      bullets: [
        `Endereço: ${empObj.end || empObj.bairro}`,
        `Walk Score: ${a.walk.score}/100 (${a.walk.label})`,
        `Referência de região: ${fmtBRL(empObj.regMed || b.pm2Ref || b.pm2)}/m²`
      ]
    },
    {
      id: 'obra',
      cp: '1f6e0',
      fb: '🛠️',
      label: 'Arquitetura & Obra',
      score: a.arq.score,
      headline: a.arq.reformaTotal > 0 ? `Reserve ~${fmtK(a.arq.reformaTotal)} para acabamento ou adequação.` : 'Unidade sem capex imediato relevante.',
      summary: `Estágio atual: ${estLabel(empObj.est)}${empObj.ent ? ' (' + empObj.ent + ')' : ''}. Custo all-in (imóvel + obra + cartório): ${fmtBRL(a.arq.allInPm2)}/m².`,
      bullets: [
        `Estágio: ${estLabel(empObj.est)}`,
        `Capex selecionado: ${a.arq.reformaTotal > 0 ? fmtBRL(a.arq.reformaTotal) : 'R$ 0 (sem obra)'}`,
        `Incorporadora / origem: ${empObj.const || 'não informada'}`
      ]
    },
    {
      id: 'cond',
      cp: '1f3e2',
      fb: '🏢',
      label: 'Condomínio & IPTU',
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
      cp: '1f4c8',
      fb: '📈',
      label: 'Liquidez de Mercado',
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
      cp: '1f91d',
      fb: '🤝',
      label: 'Poder de Negociação',
      score: a.neg.score,
      headline: a.neg.args[0] || 'Compare com os preços anunciados no bairro.',
      summary: a.neg.args[1] || 'Use a média de R$/m² e o custo total de aquisição (ITBI + acabamento) para sustentar a proposta.',
      bullets: a.neg.args.slice(0, 3)
    },
    {
      id: 'jur',
      cp: '1f6e1',
      fb: '🛡️',
      label: 'Segurança Jurídica',
      score: a.jur.score,
      headline: `${empObj.const || 'Imóvel'} · validação documental padrão.`,
      summary: 'Antes de assinar, conferir matrícula atualizada (30 dias), certidões negativas dos vendedores, CND do condomínio e cronograma/incorporação.',
      bullets: [
        `Estágio: ${estLabel(empObj.est)}`,
        'Exigir matrícula atualizada e CND de débitos condominiais',
        'Validar garagem demarcada e área privativa na matrícula'
      ]
    },
    {
      id: 'short',
      cp: '1f3e0',
      fb: '🏠',
      label: 'Potencial Short-Stay',
      score: a.abnb.score,
      headline: `Diária estimada de ${fmtBRL(a.abnb.diariaEst)} (${a.abnb.ocupPct}% ocup.) · ${a.abnb.verdictShort}.`,
      summary: `Receita líquida estimada em ${fmtBRL(a.abnb.liqMes)}/mês no short-stay vs ${fmtBRL(a.cashflow.alugLiquido)}/mês no aluguel tradicional líquido (já descontando IR, vacância e adm).`,
      bullets: [
        `Diária short-stay estimada: ${fmtBRL(a.abnb.diariaEst)}`,
        `Aluguel líquido tradicional: ${fmtBRL(a.cashflow.alugLiquido)}/mês (Yield líq. ${yieldLiqTxt}%)`,
        `Yield bruto: ${yieldTxt}% a.a.`
      ]
    }
  ];

  const activeCrit = criteria.find(c => c.id === arkSelectedCriterionId) || criteria[0];
  arkSelectedCriterionId = activeCrit.id;

  const isInvestor = state.buyerGoal === 'investimento' || (typeof intakeGoal !== 'undefined' && intakeGoal === 'investidor');
  const enriched = computeArkEnrichedMetrics(empObj, b, a);
  const buy = enriched.buyer;
  const inv = enriched.investor;
  if (typeof syncStageAudienceSwitcher === 'function') syncStageAudienceSwitcher();

  // Audience-tailored 3 editorial highlights
  const highlightsHtml = isInvestor ? `
    <div class="ark-highlight-row">
      <div class="ark-highlight-ico-wrap">${arkNoto3D('1f4c8', '📈', 36)}</div>
      <div class="min-w-0">
        <div class="text-[15.5px] font-semibold text-[#111111] leading-snug">
          Cap Rate líq. all-in de ${inv.capRateLiqAllIn.toFixed(2).replace('.', ',')}% a.a. · ${fmtBRL(a.cashflow.alugLiquido)}/mês líquidos
        </div>
        <p class="text-[13.5px] text-[#6A6A6A] mt-0.5 leading-relaxed">
          Calculado sobre o custo total (<span class="text-[#222222] font-medium tabular">${fmtBRL(inv.allInTotal)}</span> com ITBI, cartório e obra) · payback estimado em <span class="text-[#222222] font-medium tabular">${String(inv.paybackAnos).replace('.', ',')} anos</span>.
        </p>
      </div>
    </div>

    <div class="ark-highlight-row">
      <div class="ark-highlight-ico-wrap">${arkNoto3D('1f4b0', '💰', 36)}</div>
      <div class="min-w-0">
        <div class="text-[15.5px] font-semibold text-[#111111] leading-snug">
          Melhor estratégia: ${inv.bestStrat.name} (TIR est. ${inv.bestStrat.tirAa.toFixed(1).replace('.', ',')}% a.a.)
        </div>
        <p class="text-[13.5px] text-[#6A6A6A] mt-0.5 leading-relaxed">
          ${inv.bestStrat.tirAa >= inv.cdiRefAa
            ? `Supera o CDI líquido de referência (${inv.cdiRefAa.toFixed(1).replace('.', ',')}% a.a.) somando renda e valorização patrimonial.`
            : `Fica abaixo do CDI líquido (${inv.cdiRefAa.toFixed(1).replace('.', ',')}% a.a.) no preço pedido — negociar para o alvo de ${fmtK(a.neg.anchorOffer)} melhora a TIR.`}
        </p>
      </div>
    </div>

    <div class="ark-highlight-row">
      <div class="ark-highlight-ico-wrap">${arkNoto3D('1f3c6', '🏆', 36)}</div>
      <div class="min-w-0">
        <div class="text-[15.5px] font-semibold text-[#111111] leading-snug">
          Nota Ark Investidor ${scoreTxt}/10 · ${a.lead.verdict}
        </div>
        <p class="text-[13.5px] text-[#6A6A6A] mt-0.5 leading-relaxed">
          Sobe para <span class="text-[#008A05] font-semibold tabular">${projScoreTxt}/10</span> fechando no alvo · liquidez ${a.liq.speed.toLowerCase()} em ${empObj.bairro}.
        </p>
      </div>
    </div>
  ` : `
    <div class="ark-highlight-row">
      <div class="ark-highlight-ico-wrap">${arkNoto3D('1f4b0', '💰', 36)}</div>
      <div class="min-w-0">
        <div class="text-[15.5px] font-semibold text-[#111111] leading-snug">
          ${targetSavePct > 0 ? `Alvo justo em ${fmtBRL(a.neg.anchorOffer)} (−${targetSavePct}% sobre o pedido)` : `Preço pedido dentro da faixa justa (${fmtBRL(empObj.preco)})`}
        </div>
        <p class="text-[13.5px] text-[#6A6A6A] mt-0.5 leading-relaxed">
          Anunciado a <span class="text-[#222222] font-medium tabular">${fmtBRL(empObj.pm2)}/m²</span> (${dSign}${dPct.toFixed(1).replace('.', ',')}% vs média de ${empObj.bairro}) · faixa justa entre ${fmtK(a.fairValue.fairMin)} e ${fmtK(a.fairValue.fairMax)}.
        </p>
      </div>
    </div>

    <div class="ark-highlight-row">
      <div class="ark-highlight-ico-wrap">${arkNoto3D('1f511', '🔑', 36)}</div>
      <div class="min-w-0">
        <div class="text-[15.5px] font-semibold text-[#111111] leading-snug">
          Custo mensal estimado de ${fmtBRL(buy.allInMes)}/mês · Renda recomendada ${fmtBRL(buy.rendaMinima30)}/mês
        </div>
        <p class="text-[13.5px] text-[#6A6A6A] mt-0.5 leading-relaxed">
          Soma parcela (${fmtBRL(buy.parcelaFin)}) + condomínio + IPTU + manutenção · <span class="text-[#111111] font-medium">${buy.creditBadge}</span>.
        </p>
      </div>
    </div>

    <div class="ark-highlight-row">
      <div class="ark-highlight-ico-wrap">${arkNoto3D('1f3c6', '🏆', 36)}</div>
      <div class="min-w-0">
        <div class="text-[15.5px] font-semibold text-[#111111] leading-snug">
          Nota Ark Moradia ${scoreTxt}/10 · Walk Score ${a.walk.score}/100 em ${empObj.bairro}
        </div>
        <p class="text-[13.5px] text-[#6A6A6A] mt-0.5 leading-relaxed">
          Sobe para <span class="text-[#008A05] font-semibold tabular">${projScoreTxt}/10</span> fechando no alvo · ${buy.condVerdict.toLowerCase()}.
        </p>
      </div>
    </div>
  `;

  // Audience-specific Primary Diagnostic Section
  const audienceSectionHtml = isInvestor ? `
      <!-- TOPICO EXCLUSIVO INVESTIDOR: CAP RATE ALL-IN, 3 ESTRATEGIAS + TIR & TESTE DE ESTRESSE -->
      <section class="ark-topic-section space-y-5" id="ark-investor-panel">
        <div class="ark-topic-header">
          ${arkVisFig('regiao', { perto: empObj.near }, empObj.near?.length ? 'Cada ponto é um local do entorno. Quanto mais longe do centro, maior a distância.' : '')}
          <div>
            <h2 class="ark-topic-title">Diagnóstico para Investidor</h2>
            <p class="ark-topic-sub">Cap Rate líquido sobre custo all-in, fluxo de caixa mensal, 3 estratégias de monetização e teste de estresse.</p>
          </div>
        </div>

        <!-- KPIs Investidor: Cap Rate All-In & Fluxo de Caixa -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="ark-bento p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div class="ark-bento-inner p-4 space-y-3">
              <div class="flex items-baseline justify-between gap-2">
                <span class="text-[12.5px] font-medium text-[#6A6A6A]">Cap Rate líquido all-in</span>
                <span class="text-[22px] font-semibold tracking-[-0.025em] text-[#111111] tabular whitespace-nowrap shrink-0">${inv.capRateLiqAllIn.toFixed(2).replace('.', ',')}% <span class="text-[12px] font-normal text-[#717171]">a.a.</span></span>
              </div>
              <div class="divide-y divide-[#EAEAEA] text-[12.5px]">
                <div class="py-2 flex justify-between gap-2">
                  <span class="text-[#6A6A6A]">Custo total all-in (imóvel + ITBI + obra)</span>
                  <span class="text-[#111111] font-medium tabular whitespace-nowrap shrink-0">${fmtBRL(inv.allInTotal)}</span>
                </div>
                <div class="py-2 flex justify-between gap-2">
                  <span class="text-[#6A6A6A]">Yield bruto sobre anúncio</span>
                  <span class="text-[#111111] font-medium tabular whitespace-nowrap shrink-0">${inv.capRateBruto.toFixed(2).replace('.', ',')}% a.a.</span>
                </div>
                <div class="pt-2 flex justify-between gap-2">
                  <span class="text-[#6A6A6A]">Payback estimado (renda líquida)</span>
                  <span class="text-[#111111] font-semibold tabular whitespace-nowrap shrink-0">${String(inv.paybackAnos).replace('.', ',')} anos</span>
                </div>
              </div>
            </div>
            <p class="text-[12.5px] text-[#6A6A6A] leading-relaxed">
              Retorno estimado já descontando vacância (8%), administração (8%), imposto de renda (supondo que o aluguel seja sua única renda) e todo o capital imobilizado na aquisição.
            </p>
          </div>

          <div class="ark-bento p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div class="ark-bento-inner p-4 space-y-3">
              <div class="flex items-baseline justify-between gap-2">
                <span class="text-[12.5px] font-medium text-[#6A6A6A]">Fluxo de caixa mensal (financiado)</span>
                <span class="text-[22px] font-semibold tracking-[-0.025em] tabular whitespace-nowrap shrink-0 ${inv.cashFlowAlav >= 0 ? 'text-[#008A05]' : 'text-[#111111]'}">${inv.cashFlowAlav >= 0 ? '+' : '−'}${fmtBRL(Math.abs(inv.cashFlowAlav))}</span>
              </div>
              <div class="divide-y divide-[#EAEAEA] text-[12.5px]">
                <div class="py-2 flex justify-between gap-2">
                  <span class="text-[#6A6A6A]">Fluxo mensal à vista (100% quitado)</span>
                  <span class="text-[#008A05] font-semibold tabular whitespace-nowrap shrink-0">+${fmtBRL(inv.cashFlowAvista)}/mês</span>
                </div>
                <div class="py-2 flex justify-between gap-2">
                  <span class="text-[#6A6A6A]">Cobertura da parcela pelo aluguel</span>
                  <span class="text-[#111111] font-medium tabular whitespace-nowrap shrink-0">${Math.round(a.cashflow.coberturaPct)}% da parcela</span>
                </div>
                <div class="pt-2 flex justify-between gap-2">
                  <span class="text-[#6A6A6A]">Cash-on-Cash anual (sobre caixa hoje)</span>
                  <span class="font-semibold tabular whitespace-nowrap shrink-0 ${inv.cashOnCashAlav >= 0 ? 'text-[#008A05]' : 'text-[#111111]'}">${inv.cashOnCashAlav >= 0 ? '+' : ''}${inv.cashOnCashAlav.toFixed(1).replace('.', ',')}% a.a.</span>
                </div>
              </div>
            </div>
            <p class="text-[12.5px] text-[#6A6A6A] leading-relaxed">
              ${inv.cashFlowAlav >= 0
                ? 'O aluguel líquido cobre integralmente a parcela do financiamento, gerando excedente mensal positivo.'
                : `Com ${state.simEntradaPct || 20}% de entrada, exige aporte líquido de ${fmtBRL(Math.abs(inv.cashFlowAlav))}/mês — teste elevar a entrada no simulador abaixo.`}
            </p>
          </div>
        </div>

        <!-- Comparativo das 3 Estratégias (Aluguel Tradicional vs Short-Stay vs Flip) -->
        <div class="ark-bento p-5 sm:p-6 space-y-4">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <div class="text-[15px] font-semibold text-[#111111]">Comparativo de 3 estratégias de monetização</div>
              <div class="text-[12.5px] text-[#6A6A6A] mt-0.5">Projeção de renda líquida e TIR estimada frente ao CDI líquido (${inv.cdiRefAa.toFixed(1).replace('.', ',')}% a.a.).</div>
            </div>
            <span class="px-2.5 py-1 rounded-full bg-[#111111] text-[#FFFFFF] text-[11.5px] font-semibold">Melhor: ${inv.bestStrat.name}</span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            ${inv.strategies.map(st => `
              <div class="ark-strategy-card ${st.isBest ? 'is-best' : ''}">
                <div class="space-y-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="w-8 h-8 rounded-xl ${st.isBest ? 'bg-[#111111] text-[#FFFFFF]' : 'bg-[#F5F5F5] text-[#111111]'} inline-flex items-center justify-center shrink-0">
                      ${typeof arkIcon === 'function' ? arkIcon(st.icon, { size: 16, weight: 'Outline' }) : ''}
                    </span>
                    ${st.isBest ? `<span class="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#008A05] text-[10.5px] font-semibold">Maior TIR</span>` : `<span class="text-[11px] text-[#717171]">${st.horizon}</span>`}
                  </div>
                  <div>
                    <div class="text-[14px] font-semibold text-[#111111]">${st.name}</div>
                    <div class="text-[11.5px] text-[#6A6A6A] mt-0.5">${st.sub}</div>
                  </div>
                </div>
                <div class="pt-3 border-t border-[#EAEAEA] space-y-1.5 tabular">
                  <div class="flex items-baseline justify-between gap-2">
                    <span class="text-[11.5px] text-[#6A6A6A]">${st.horizon}</span>
                    <span class="text-[19px] font-semibold text-[#111111] whitespace-nowrap">${st.tirAa.toFixed(1).replace('.', ',')}% <span class="text-[11px] font-normal text-[#717171]">a.a.</span></span>
                  </div>
                  <div class="flex items-center justify-between text-[12px]">
                    <span class="text-[#6A6A6A]">Resultado líq.</span>
                    <span class="font-semibold text-[#111111] whitespace-nowrap">${st.netMesLabel}</span>
                  </div>
                  <div class="text-[11px] ${st.tirAa >= inv.cdiRefAa ? 'text-[#008A05] font-semibold' : 'text-[#717171]'}">
                    ${st.tirAa >= inv.cdiRefAa ? `+${(st.tirAa - inv.cdiRefAa).toFixed(1).replace('.', ',')} p.p. acima do CDI líq.` : `${(st.tirAa - inv.cdiRefAa).toFixed(1).replace('.', ',')} p.p. vs CDI líq.`}
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Teste de Estresse Interativo -->
        <div id="ark-stress-card-host" class="ark-bento p-5 sm:p-6 space-y-4">
          ${renderArkStressCardInner(empObj, b, a, inv)}
        </div>
      </section>
  ` : `
      <!-- TOPICO EXCLUSIVO COMPRADOR (MORADIA): ALL-IN MENSAL, RENDA 30%, FGTS, CONDOMINIO/M2 & TEMPO PORTA A PORTA -->
      <section class="ark-topic-section space-y-5" id="ark-buyer-panel">
        <div class="ark-topic-header">
          ${arkVisFig('regiao', { perto: empObj.near }, empObj.near?.length ? 'Cada ponto é um local do entorno. Quanto mais longe do centro, maior a distância.' : '')}
          <div>
            <h2 class="ark-topic-title">Diagnóstico para Moradia</h2>
            <p class="ark-topic-sub">Custo mensal estimado, renda familiar recomendada pela regra bancária, elegibilidade a FGTS e tempos porta a porta.</p>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <!-- Card 1: Custo Mensal All-In + Renda Recomendada + FGTS -->
          <div class="ark-bento p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div class="ark-bento-inner p-4 space-y-3">
              <div class="flex items-baseline justify-between gap-2">
                <span class="text-[12.5px] font-medium text-[#6A6A6A]">Custo mensal estimado (all-in)</span>
                <span class="text-[22px] font-semibold tracking-[-0.025em] text-[#111111] tabular whitespace-nowrap shrink-0">${fmtBRL(buy.allInMes)}<span class="text-[12px] font-normal text-[#717171]">/mês</span></span>
              </div>
              <div class="divide-y divide-[#EAEAEA] text-[12.5px]">
                <div class="py-2 flex justify-between gap-2">
                  <span class="text-[#6A6A6A]">${parcLabel}</span>
                  <span class="text-[#111111] font-medium tabular whitespace-nowrap shrink-0">${fmtBRL(buy.parcelaFin)}</span>
                </div>
                <div class="py-2 flex justify-between gap-2">
                  <span class="text-[#6A6A6A]">Condomínio + IPTU</span>
                  <span class="text-[#111111] font-medium tabular whitespace-nowrap shrink-0">${fmtBRL(buy.condMes + buy.iptuMes)}</span>
                </div>
                <div class="py-2 flex justify-between gap-2">
                  <span class="text-[#6A6A6A]">Seguro residencial + manutenção est.</span>
                  <span class="text-[#111111] font-medium tabular whitespace-nowrap shrink-0">${fmtBRL(buy.seguroManutMes)}</span>
                </div>
                <div class="pt-2 flex justify-between gap-2">
                  <span class="text-[#6A6A6A]">Renda familiar mínima (regra 30%)</span>
                  <span class="text-[#111111] font-semibold tabular whitespace-nowrap shrink-0">${fmtBRL(buy.rendaMinima30)}/mês</span>
                </div>
              </div>
            </div>

            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold ${buy.fgtsEligible ? 'bg-[#ECFDF5] text-[#008A05]' : 'bg-[#F5F5F5] text-[#484848]'}">${buy.creditBadge}</span>
                <span class="text-[11.5px] text-[#6A6A6A] tabular">Folga ideal: ${fmtBRL(buy.rendaConfortavel30)}/mês</span>
              </div>
              <p class="text-[12.5px] text-[#6A6A6A] leading-relaxed">${buy.creditDetail}</p>
            </div>
          </div>

          <!-- Card 2: Raio-X do Condomínio/m² & Eficiência da Planta -->
          <div class="ark-bento p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div class="ark-bento-inner p-4 space-y-3">
              <div class="flex items-baseline justify-between gap-2">
                <span class="text-[12.5px] font-medium text-[#6A6A6A]">Condomínio por m²</span>
                <span class="text-[22px] font-semibold tracking-[-0.025em] text-[#111111] tabular whitespace-nowrap shrink-0">R$ ${buy.condM2.toFixed(2).replace('.', ',')}<span class="text-[12px] font-normal text-[#717171]">/m²</span></span>
              </div>
              <div class="divide-y divide-[#EAEAEA] text-[12.5px]">
                <div class="py-2 flex justify-between gap-2">
                  <span class="text-[#6A6A6A]">Referência Ark (estimativa)</span>
                  <span class="text-[#111111] font-medium tabular whitespace-nowrap shrink-0">R$ ${buy.bairroCondM2Med.toFixed(2).replace('.', ',')}/m² (${buy.condVsBairroPct >= 0 ? '+' : ''}${buy.condVsBairroPct.toFixed(0)}%)</span>
                </div>
                <div class="py-2 flex justify-between gap-2">
                  <span class="text-[#6A6A6A]">Preço por dormitório (${buy.bedrooms} ${buy.bedrooms === 1 ? 'quarto' : 'quartos'})</span>
                  <span class="text-[#111111] font-medium tabular whitespace-nowrap shrink-0">${fmtBRL(buy.precoPorQuarto)}/quarto</span>
                </div>
                <div class="pt-2 flex justify-between gap-2">
                  <span class="text-[#6A6A6A]">Eficiência da planta</span>
                  <span class="text-[#111111] font-semibold tabular whitespace-nowrap shrink-0">${buy.m2PorQuarto} m²/quarto · ${a.vagas} ${a.vagas === 1 ? 'vaga' : 'vagas'}</span>
                </div>
              </div>
            </div>

            <div class="space-y-1">
              <div class="text-[13.5px] font-semibold ${buy.condTone}">${buy.condVerdict}</div>
              <p class="text-[12.5px] text-[#6A6A6A] leading-relaxed">
                Cada R$ 200 extras no condomínio equivalem a ~R$ 25 mil no financiamento de 30 anos — confira a previsão orçamentária antes de assinar.
              </p>
            </div>
          </div>
        </div>

        <!-- Tempo Porta a Porta dos POIs do Mapa -->
        <div class="ark-bento p-5 sm:p-6 space-y-4">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2.5">
              ${arkNoto3D('1f4cd', '📍', 26)}
              <div>
                <div class="text-[14.5px] font-semibold text-[#111111]">Tempo porta a porta no dia a dia</div>
                <div class="text-[12px] text-[#6A6A6A] mt-0.5">Distância a pé e de carro para os pontos mais próximos do mapa 3D — clique para destacar.</div>
              </div>
            </div>
            <span class="text-[11.5px] font-semibold text-[#111111] tabular">Walk Score ${a.walk.score}/100</span>
          </div>
          <div id="ark-door-to-door-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            ${renderArkDoorToDoorHtml(empObj, b, a)}
          </div>
        </div>
      </section>
  `;

  // Real Comparables Evidence Section + Historical Trend vs IPCA (shared for both audiences)
  const compsList = Array.isArray(a.nearbyComps) ? a.nearbyComps.slice(0, 4) : [];
  const compPm2s = compsList.map(c => Number(c.pm2) || 0).filter(v => v > 0).sort((x, y) => x - y);
  const compsMedianPm2 = compPm2s.length
    ? Math.round((compPm2s[Math.floor((compPm2s.length - 1) / 2)] + compPm2s[Math.ceil((compPm2s.length - 1) / 2)]) / 2)
    : null;
  const foraSA = !ArkRegras.ehSantoAndre(empObj.cidade);

  const evidenceAndTrendHtml = `
      <!-- TOPICO: EVIDENCIA DE PRECO (COMPARAVEIS DO CATALOGO) & TENDENCIA HISTORICA DO BAIRRO -->
      <section class="ark-topic-section space-y-5">
        <div class="ark-topic-header">
          ${compsList.length ? arkVisFig('comps', { lista: [{ v: empObj.pm2, este: true }, ...compsList.map(c => ({ v: c.pm2 }))] }, 'Preço do m²: em verde-limão, este imóvel. Os outros são os parecidos da lista abaixo, na mesma ordem.') : arkVisFig('comparar')}
          <div>
            <h2 class="ark-topic-title">Comparáveis &amp; tendência do bairro</h2>
            <p class="ark-topic-sub">Preços anunciados na região e o histórico do m² contra a inflação.</p>
          </div>
        </div>

        <!-- Evidência de preço: imóveis do catálogo -->
        <div class="ark-bento p-5 sm:p-6 space-y-4">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <div class="text-[14.5px] font-semibold text-[#111111]">Imóveis parecidos na região</div>
              <div class="text-[12px] text-[#6A6A6A] mt-0.5">Preços anunciados no catálogo da Ark, com a distância em linha reta. Não são valores de venda fechada.</div>
            </div>
            <div class="flex items-center gap-2 text-[11.5px] tabular flex-wrap">
              <span class="px-2.5 py-1 rounded-full bg-[#F5F5F5] text-[#111111] font-semibold">Este: ${fmtBRL(empObj.pm2)}/m²</span>
              ${compsMedianPm2 ? `<span class="px-2.5 py-1 rounded-full bg-[#F5F5F5] text-[#484848]">Mediana: ${fmtBRL(compsMedianPm2)}/m²</span>` : ''}
            </div>
          </div>

          ${compsList.length ? '' : `<p id="ark-comps-vazio" class="text-[13px] text-[#6A6A6A] leading-relaxed">${foraSA
            ? `O catálogo da Ark cobre só Santo André, então não há comparáveis para ${empObj.cidade}. A média de ${fmtBRL(empObj.regMed)}/m² usada aqui é uma referência aproximada da região.`
            : `Ainda não há outros imóveis do catálogo perto deste. A média do bairro vem da base da cidade.`}</p>`}
          <div class="space-y-2">
            ${compsList.map((cp, idx) => {
              const diff = typeof cp.deltaVsTargetPct === 'number'
                ? cp.deltaVsTargetPct
                : Number((((empObj.pm2 - cp.pm2) / Math.max(1, cp.pm2)) * 100).toFixed(1));
              const diffSign = diff > 0 ? '+' : '';
              const diffCls = diff <= 0 ? 'bg-[#ECFDF5] text-[#008A05]' : diff <= 8 ? 'bg-[#F5F5F5] text-[#111111]' : 'bg-[#FFFBEB] text-[#B45309]';
              const distTxt = cp.distM === null ? 'mesmo bairro' : cp.distM >= 1000 ? `${(cp.distM / 1000).toFixed(1).replace('.', ',')} km` : `${cp.distM} m`;
              return `
                <div class="ark-comp-row">
                  <div class="min-w-0">
                    <div class="text-[13.5px] font-semibold text-[#111111] truncate">${(cp.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '')}</div>
                    <div class="text-[11.5px] text-[#6A6A6A] mt-0.5">${estLabel(cp.est)} · ${distTxt} · ${cp.area} m²</div>
                  </div>
                  <div class="text-[13px] font-medium text-[#222222] tabular">${fmtBRL(cp.preco)}</div>
                  <div class="tabular">
                    <div class="text-[13px] font-semibold text-[#111111]">${fmtBRL(cp.pm2)}/m²</div>
                    <span class="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${diffCls}">Este ${diffSign}${diff.toFixed(1).replace('.', ',')}%</span>
                  </div>
                  <div class="text-right">
                    <button type="button" onclick="compareWithNearbyComp(${idx})" class="px-3 py-1.5 rounded-full border border-[#DDDDDD] hover:border-[#111111] text-[11.5px] font-semibold text-[#111111] bg-white cursor-pointer transition">
                      ${cp.empRef ? 'Comparar' : 'Detalhe'}
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Tendência Histórica do m² no Bairro vs IPCA -->
        <div id="ark-trend-card-host" class="ark-bento p-5 sm:p-6 space-y-4">
          ${renderArkHistoricalTrendInner(empObj, b)}
        </div>
      </section>
  `;

  container.innerHTML = arkVisBlocosImovel(empObj, b) + `
    <div class="space-y-8">
      <!-- AIRBNB-STYLE EDITORIAL HIGHLIGHTS (CALIBRADOS PARA COMPRADOR OU INVESTIDOR) -->
      <section class="ark-highlights-list" aria-label="Destaques da análise">
        ${highlightsHtml}
      </section>

      ${audienceSectionHtml}

      <!-- TOPICO: PRECO JUSTO & CONTA REAL DE COMPRA -->
      <section class="ark-topic-section space-y-5">
        <div class="ark-topic-header">
          ${arkVisFig('proposta')}
          <div>
            <h2 class="ark-topic-title">Preço justo &amp; custo da compra</h2>
            <p class="ark-topic-sub">Faixa estimada a partir da média de ${empObj.bairro} e o que você desembolsa no fechamento.</p>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <!-- Card 1: Preço & Faixa Justa -->
          <div class="ark-bento p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div class="ark-bento-inner p-4 sm:p-5 space-y-4">
              <div class="flex items-baseline justify-between gap-3 flex-wrap">
                <div>
                  <div class="text-[12px] font-medium text-[#6A6A6A]">Alvo Ark</div>
                  <div class="text-[28px] font-semibold tracking-[-0.03em] text-[#111111] tabular mt-0.5">${fmtBRL(a.neg.anchorOffer)}</div>
                </div>
                <div class="text-right">
                  <div class="text-[12px] text-[#6A6A6A]">Pedido</div>
                  <div class="text-[14.5px] text-[#717171] line-through tabular mt-0.5">${fmtBRL(empObj.preco)}</div>
                </div>
              </div>

              <div class="space-y-2">
                <div class="relative h-2 rounded-full bg-[#E5E5E5]">
                  <div class="absolute inset-y-0 rounded-full bg-[#111111]/20" style="left:${posFairMin}%; right:${Math.max(4, 100 - posFairMax)}%;"></div>
                  <div class="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#111111] border-2 border-white shadow-sm" style="left:calc(${posTarget}% - 7px);" title="Alvo Ark: ${fmtBRL(a.neg.anchorOffer)}"></div>
                  <div class="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#6A6A6A]" style="left:calc(${posAsk}% - 5px);" title="Pedido: ${fmtBRL(empObj.preco)}"></div>
                </div>
                <div class="flex justify-between text-[11.5px] text-[#6A6A6A] tabular">
                  <span>Abrir ${fmtK(a.neg.openOffer)}</span>
                  <span class="text-[#111111] font-semibold">Alvo ${fmtK(a.neg.anchorOffer)}</span>
                  <span>Pedido ${fmtK(empObj.preco)}</span>
                </div>
              </div>

              <div class="flex items-center justify-between pt-3 border-t border-[#E5E5E5] text-[12px] gap-2 flex-wrap">
                <span class="text-[#6A6A6A]">Preço por m²</span>
                <span class="text-[#111111] font-medium tabular">${fmtBRL(empObj.pm2)}/m² <span class="${dPct <= 0 ? 'text-[#008A05] font-semibold' : 'text-[#6A6A6A]'}">(${dSign}${dPct.toFixed(1).replace('.', ',')}% vs bairro)</span></span>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between gap-2">
                <div class="text-[14.5px] font-semibold text-[#111111]">${a.lead.verdict}</div>
                <button type="button" onclick="if(typeof openConfirmListingModal==='function') openConfirmListingModal(state.drawerEmp, { editing: true });" class="text-[12.5px] font-semibold text-[#111111] underline underline-offset-4 hover:text-[#000000] cursor-pointer shrink-0">Ajustar valor/m²</button>
              </div>
              <p class="text-[13px] text-[#6A6A6A] mt-1 leading-relaxed">
                ${a.neg.args[0] || `Faixa justa estimada entre ${fmtK(a.fairValue.fairMin)} e ${fmtK(a.fairValue.fairMax)} frente à média da região.`}
              </p>
            </div>
          </div>

          <!-- Card 2: Conta Real de Compra & Caixa -->
          <div class="ark-bento p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div class="ark-bento-inner p-4 sm:p-5 divide-y divide-[#E5E5E5]">
              <div class="pb-3 flex items-baseline justify-between gap-2">
                <span class="text-[13px] font-medium text-[#6A6A6A]">Caixa necessário hoje</span>
                <span id="ark-kpi-caixa-hoje" class="text-[21px] font-semibold text-[#111111] tabular">${fmtBRL(a.cash.totalCaixaHoje)}</span>
              </div>
              <div class="py-2.5 flex justify-between text-[13px]">
                <span class="text-[#6A6A6A]">Entrada líquida (${state.simEntradaPct || 20}%${a.cash.fgts > 0 ? ' − FGTS ' + fmtK(a.cash.fgts) : ''})</span>
                <span class="text-[#111111] font-medium tabular">${fmtBRL(a.cash.entradaLiquida)}</span>
              </div>
              <div class="py-2.5 flex justify-between text-[13px]">
                <span class="text-[#6A6A6A]">ITBI (${(a.cash.itbiRate * 100).toFixed(1).replace('.0', '')}%) + cartório</span>
                <span class="text-[#111111] font-medium tabular">${fmtBRL(a.cash.cartorioTotal)}</span>
              </div>
              <div class="py-2.5 flex justify-between text-[13px]">
                <span class="text-[#6A6A6A]">Obra / acabamento (${activeRefCnt} ${activeRefCnt === 1 ? 'item' : 'itens'})</span>
                <span class="text-[#111111] font-medium tabular">${fmtBRL(a.arq.reformaTotal)}</span>
              </div>
              <div class="pt-3 flex justify-between text-[13px]">
                <span class="text-[#6A6A6A]">Condomínio + IPTU mensal</span>
                <span class="text-[#111111] font-semibold tabular">${fmtBRL(a.cnd.condMes + a.cnd.iptuMes)}/mês</span>
              </div>
            </div>

            <div>
              <div class="text-[14.5px] font-semibold text-[#111111]">Custo da compra</div>
              <p class="text-[13px] text-[#6A6A6A] mt-1 leading-relaxed">
                Soma de entrada, impostos, cartório e reserva para reforma.${a.cash.itbiDesconto > 0 ? ` O ITBI já tem o desconto de ${fmtBRL(a.cash.itbiDesconto)} da parte financiada pelo SFH.` : ''}
              </p>
            </div>
          </div>
        </div>

        <!-- Compact 3-Metric Strip with Reicon Icons -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div class="ark-bento p-5 space-y-3.5">
            <div class="flex items-center justify-between gap-2">
              <div class="inline-flex items-center gap-2">
                ${arkNoto3D('1f3c6', '🏆', 26)}
                <span class="px-2.5 py-0.5 rounded-lg bg-[#111111] text-[#FFFFFF] text-[14.5px] font-bold tabular">${scoreTxt}</span>
              </div>
              <span class="text-[12px] text-[#717171]">de 10</span>
            </div>
            <div>
              <div class="text-[14px] font-semibold text-[#111111]">Nota Ark (${isInvestor ? 'Investidor' : 'Moradia'})</div>
              <p class="text-[12.5px] text-[#6A6A6A] mt-1 leading-relaxed">
                Sobe para <span class="text-[#008A05] font-semibold tabular">${projScoreTxt}/10</span> se fechado próximo ao alvo de ${fmtK(a.neg.anchorOffer)}.
              </p>
            </div>
          </div>

          <div class="ark-bento p-5 space-y-3.5">
            <div class="flex items-center justify-between gap-2">
              <div class="inline-flex items-center gap-2">
                ${arkNoto3D('1f4c8', '📈', 26)}
                <span class="text-[20px] font-semibold tracking-[-0.02em] text-[#111111] tabular">${yieldTxt}% <span class="text-[12px] text-[#717171] font-normal">a.a.</span></span>
              </div>
              <span class="text-[12px] font-semibold text-[#008A05] tabular">${fmtBRL(aluguelMesEst)}/mês</span>
            </div>
            <div>
              <div class="text-[14px] font-semibold text-[#111111]">Yield bruto (${yieldLiqTxt}% líq.)</div>
              <p class="text-[12.5px] text-[#6A6A6A] mt-1 leading-relaxed">
                Aluguel líquido est. ${fmtBRL(a.cashflow.alugLiquido)}/mês já descontando vacância, administração e IR (se for sua única renda).
              </p>
            </div>
          </div>

          <div class="ark-bento p-5 space-y-3.5">
            <div class="flex items-center justify-between gap-2">
              <div class="inline-flex items-center gap-2">
                ${arkNoto3D('1f4cd', '📍', 26)}
                <span class="text-[20px] font-semibold tracking-[-0.02em] text-[#111111] tabular">${a.walk.score} <span class="text-[12px] text-[#717171] font-normal">/ 100</span></span>
              </div>
              <span class="text-[11.5px] font-medium text-[#6A6A6A] truncate">${a.liq.speed}</span>
            </div>
            <div>
              <div class="text-[14px] font-semibold text-[#111111]">Walk Score &amp; liquidez</div>
              <p class="text-[12.5px] text-[#6A6A6A] mt-1 leading-relaxed">
                ${empObj.end || empObj.bairro} — serviços essenciais e demanda ativa para ${empObj.m2Min} m².
              </p>
            </div>
          </div>
        </div>
      </section>

      ${evidenceAndTrendHtml}

      <!-- TOPICO: AUDITORIA DIVIDIDA POR TOPICOS -->
      <section class="ark-topic-section space-y-5">
        <div class="ark-topic-header">
          ${arkVisFig('nota', { notas: criteria.map(c => c.score) }, 'Uma faixa por tópico, na ordem da lista. A mais alta está em verde-limão.')}
          <div>
            <h2 class="ark-topic-title">Análise por tópico</h2>
            <p class="ark-topic-sub">Selecione cada pilar abaixo para inspecionar preço, localização, obra, custos e risco.</p>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div class="md:col-span-5 space-y-1">
            ${criteria.map(c => `
              <button type="button" class="ark-rail-item ${c.id === activeCrit.id ? 'is-active' : ''}" onclick="selectArkCriterion('${c.id}')">
                <span class="inline-flex items-center gap-2.5 min-w-0">
                  ${arkNoto3D(c.cp, c.fb, 22)}
                  <span class="truncate">${c.label}</span>
                </span>
                <span class="tabular text-[12px] font-semibold shrink-0 ${c.id === activeCrit.id ? 'text-[#FFFFFF]' : 'text-[#717171]'}">${c.score.toFixed(1).replace('.', ',')}</span>
              </button>
            `).join('')}
          </div>

          <div class="md:col-span-7 ark-bento p-5 sm:p-6 min-h-[296px] flex flex-col justify-between gap-5">
            <div class="space-y-3.5">
              <div class="flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-2.5 text-[12px] text-[#111111] font-semibold uppercase tracking-wider">
                  ${arkNoto3D(activeCrit.cp, activeCrit.fb, 28)}
                  <span>${activeCrit.label}</span>
                </span>
                <span class="text-[13px] text-[#6A6A6A] tabular">Nota <strong class="text-[#111111] font-semibold">${activeCrit.score.toFixed(1).replace('.', ',')}</strong> / 10</span>
              </div>
              <div class="text-[18px] sm:text-[20px] font-semibold text-[#111111] tracking-[-0.02em] leading-snug">${activeCrit.headline}</div>
              <p class="text-[13.5px] text-[#484848] leading-relaxed">${activeCrit.summary}</p>
              <div class="pt-3 border-t border-[#EBEBEB] space-y-2">
                ${activeCrit.bullets.map(bt => `
                  <div class="flex items-start gap-2.5 text-[13px] text-[#222222]">
                    <span class="w-1.5 h-1.5 rounded-full bg-[#111111] mt-1.5 shrink-0"></span>
                    <span>${bt}</span>
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="flex items-center justify-between gap-3 pt-4 border-t border-[#EBEBEB] text-[12px] text-[#6A6A6A] flex-wrap">
              <span>${a.confidence.resumo}</span>
              <button type="button" onclick="setStageTab('proposta')" class="text-[#111111] hover:text-[#000000] transition cursor-pointer font-semibold underline underline-offset-4">Usar na proposta →</button>
            </div>
          </div>
        </div>
      </section>

      <!-- TOPICO 3: FINANCIAMENTO, OBRA E RETORNO -->
      <section class="ark-topic-section space-y-5">
        <div class="ark-topic-header">
          ${arkVisFig('saldo', { anos: state.simPrazoAnos || 30, juros: state.simJurosAa || 10.26, sac: state.simSistema === 'sac' }, 'O que ainda falta pagar do financiamento, ano a ano.')}
          <div>
            <h2 class="ark-topic-title">Financiamento, obra e retorno</h2>
            <p class="ark-topic-sub">Simule Price vs SAC, uso de FGTS e reforma itemizada em tempo real.</p>
          </div>
        </div>

        <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
          <!-- Card A: Financiamento Price vs SAC + Comprar vs Alugar 5a -->
          <div class="ark-bento p-5 sm:p-6 space-y-5">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-2.5">
                ${arkNoto3D('1f4b0', '💰', 26)}
                <div>
                  <div class="text-[14.5px] font-semibold text-[#111111]">Simulador Price vs SAC</div>
                  <div class="text-[12px] text-[#6A6A6A] mt-0.5">Financiado: ${fmtBRL(a.financing.fin)}</div>
                </div>
              </div>
              <div class="ark-seg-group" role="group" aria-label="Sistema de amortização">
                <button type="button" id="ark-sys-price" onclick="setArkSimSistema('price')" class="ark-seg-btn ${finSys === 'price' ? 'is-active' : ''}">Price</button>
                <button type="button" id="ark-sys-sac" onclick="setArkSimSistema('sac')" class="ark-seg-btn ${finSys === 'sac' ? 'is-active' : ''}">SAC</button>
              </div>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <label class="space-y-1 block">
                <span class="text-[11px] font-medium text-[#6A6A6A]">Entrada (%)</span>
                <input type="number" min="5" max="80" step="5" value="${state.simEntradaPct}" onchange="updateArkFinParam('simEntradaPct', this.value)" class="ark-fin-input" />
              </label>
              <label class="space-y-1 block">
                <span class="text-[11px] font-medium text-[#6A6A6A]">FGTS (R$)</span>
                <input type="number" min="0" max="500000" step="10000" value="${state.simFgts || 0}" onchange="updateArkFinParam('simFgts', this.value)" class="ark-fin-input" />
              </label>
              <label class="space-y-1 block">
                <span class="text-[11px] font-medium text-[#6A6A6A]">Prazo (anos)</span>
                <input type="number" min="5" max="35" step="5" value="${state.simPrazoAnos}" onchange="updateArkFinParam('simPrazoAnos', this.value)" class="ark-fin-input" />
              </label>
              <label class="space-y-1 block">
                <span class="text-[11px] font-medium text-[#6A6A6A]">Juros (% a.a.)</span>
                <input type="number" min="5" max="18" step="0.01" value="${state.simJurosAa}" onchange="updateArkFinParam('simJurosAa', this.value)" class="ark-fin-input" />
              </label>
            </div>

            <div class="ark-bento-inner p-4 space-y-3">
              <div class="flex items-baseline justify-between gap-2">
                <span class="text-[12.5px] font-medium text-[#6A6A6A]">${parcLabel}</span>
                <span id="ark-sim-parcela" class="text-[20px] font-semibold text-[#111111] tabular">${fmtBRL(Math.round(a.financing.parcAtiva))}/mês</span>
              </div>
              <div class="flex justify-between text-[12px] text-[#6A6A6A] pt-2 border-t border-[#E5E5E5] gap-2 flex-wrap">
                <span>${finSys === 'sac' ? `Última parcela: ${fmtBRL(Math.round(a.financing.sacUlt))}` : `1ª parcela no SAC: ${fmtBRL(Math.round(a.financing.sacPrim))}`}</span>
                <span class="text-[#008A05] font-semibold tabular">SAC poupa ${fmtK(a.financing.sacEconomiaJuros)} em juros</span>
              </div>
            </div>

            <!-- v23.0 Comparativo de Bancos (Caixa, Itaú, Bradesco, Santander) -->
            <div class="ark-bento-inner p-4 space-y-2.5">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span class="text-[12px] text-[#111111] font-semibold">Comparativo de bancos (taxa a partir de, + TR)</span>
                <span class="text-[11px] text-[#717171]">Toque para simular</span>
              </div>
              <div class="text-[11px] text-[#717171]">${ArkRegras.REGRAS.bancos.fonte}. Sua taxa depende da renda e do relacionamento.</div>
              <div class="grid grid-cols-2 gap-2">
                ${ARK_BANK_BENCHMARKS.map(bk => {
                  const isAct = Math.abs((Number(state.simJurosAa) || 0) - bk.rate) < 0.06;
                  const bkParc = Math.round(calcFinancingMetrics(empObj.preco, state.simEntradaPct, state.simFgts, state.simPrazoAnos, bk.rate, finSys).parcAtiva);
                  return `
                    <button type="button" onclick="setArkBankRate(${bk.rate})" class="text-left px-3 py-2.5 rounded-xl border transition cursor-pointer ${isAct ? 'bg-[#111111] border-[#111111] text-white' : 'bg-white border-[#E5E5E5] hover:border-[#111111] text-[#111111]'}">
                      <div class="flex items-center justify-between gap-1.5">
                        <span class="text-[12.5px] font-semibold leading-tight">${bk.name}</span>
                        <span class="text-[11px] tabular ${isAct ? 'text-white/80' : 'text-[#6A6A6A]'}">${bk.rate.toFixed(2).replace('.', ',')}%</span>
                      </div>
                      <div class="text-[12.5px] font-semibold mt-1 tabular ${isAct ? 'text-white' : 'text-[#111111]'}">${fmtBRL(bkParc)}<span class="text-[10.5px] font-normal ${isAct ? 'text-white/75' : 'text-[#6A6A6A]'}">/mês</span></div>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>

            <!-- v23.0 Amortização Inteligente com FGTS a cada 2 anos -->
            ${(() => {
              const fg = computeFgts2yAmortization(a.financing.fin, state.simPrazoAnos, state.simJurosAa, finSys, arkFgts2yAmount);
              return `
                <div id="ark-fgts-2y-box" class="ark-bento-inner p-4 space-y-3">
                  <div class="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <span class="text-[12px] text-[#111111] font-semibold">Amortização com FGTS a cada 2 anos</span>
                      <div class="text-[11px] text-[#6A6A6A] mt-0.5">Abatendo o prazo a cada 24 meses (regra SFH)</div>
                    </div>
                    <div class="flex items-center gap-1">
                      ${[0, 15000, 20000, 35000].map(v => `
                        <button type="button" onclick="setArkFgts2yAmount(${v})" class="px-2 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition border ${arkFgts2yAmount === v ? 'bg-[#111111] border-[#111111] text-white' : 'bg-white border-[#E2E2E2] text-[#484848] hover:border-[#111111]'}">
                          ${v === 0 ? 'Sem' : fmtK(v)}
                        </button>
                      `).join('')}
                    </div>
                  </div>
                  ${fg.extra > 0 ? `
                    <div class="grid grid-cols-2 gap-3 pt-2 border-t border-[#E5E5E5] tabular">
                      <div>
                        <div class="text-[11px] text-[#6A6A6A]">Economia em juros</div>
                        <div class="text-[16px] font-semibold text-[#008A05] mt-0.5">${fmtK(fg.interestSaved)}</div>
                      </div>
                      <div>
                        <div class="text-[11px] text-[#6A6A6A]">Tempo eliminado</div>
                        <div class="text-[16px] font-semibold text-[#111111] mt-0.5">−${String(fg.yearsSaved).replace('.', ',')} anos <span class="text-[11px] font-normal text-[#717171]">(quita em ${String(fg.newYears).replace('.', ',')}a)</span></div>
                      </div>
                    </div>
                  ` : `
                    <div class="text-[12px] text-[#6A6A6A] pt-1">Selecione um valor de FGTS acima (ex.: R$ 20k a cada 2 anos) para ver quanto você economiza em juros e prazo.</div>
                  `}
                </div>
              `;
            })()}

            <!-- Comprar vs Alugar 5 anos vs CDI -->
            <div class="ark-bento-inner p-4 space-y-2.5">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span class="text-[12px] text-[#111111] font-semibold">Comprar vs Alugar (5 anos · CDI ${String(a.cashflow.cdiRateNetAa).replace('.', ',')}% líq.)</span>
                <span class="text-[11.5px] text-[#6A6A6A] tabular">Break-even: ano ${a.rentVsBuy.breakEvenYears}</span>
              </div>
              <div class="text-[13.5px] font-semibold text-[#111111]">${a.rentVsBuy.verdict}</div>
              <div class="grid grid-cols-2 gap-3 pt-1.5 text-[12px] text-[#6A6A6A] tabular">
                <div>Patrimônio comprando: <strong class="text-[#111111] font-semibold">${fmtK(a.rentVsBuy.equity5y)}</strong></div>
                <div>Alugar + investir caixa: <strong class="text-[#111111] font-semibold">${fmtK(a.rentVsBuy.rentInv5y)}</strong></div>
              </div>
            </div>
          </div>

          <!-- Card B: Reforma Itemizada (6 itens clicáveis) -->
          <div class="ark-bento p-5 sm:p-6 space-y-4">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-2.5">
                ${arkNoto3D('1f6e0', '🛠️', 26)}
                <div>
                  <div class="text-[14.5px] font-semibold text-[#111111]">Reforma &amp; adequação itemizada</div>
                  <div class="text-[12px] text-[#6A6A6A] mt-0.5">Total selecionado: <strong id="ark-reforma-total" class="text-[#111111] font-semibold tabular">${fmtBRL(a.reforma.total)}</strong> (${fmtBRL(a.reforma.perM2)}/m²)</div>
                </div>
              </div>
              <div class="ark-seg-group" role="group" aria-label="Preset de obra">
                <button type="button" onclick="setArkReformaPreset('nenhuma')" class="ark-seg-btn ${refPreset === 'nenhuma' ? 'is-active' : ''}">Sem obra</button>
                <button type="button" onclick="setArkReformaPreset('padrao')" class="ark-seg-btn ${refPreset === 'padrao' ? 'is-active' : ''}">Padrão</button>
                <button type="button" onclick="setArkReformaPreset('completa')" class="ark-seg-btn ${refPreset === 'completa' ? 'is-active' : ''}">Completa</button>
              </div>
            </div>

            <div class="space-y-2">
              ${a.reforma.catalog.map(it => {
                const on = !!a.reforma.activeMap[it.id];
                return `
                  <button type="button" data-ref-id="${it.id}" onclick="toggleArkReformaItem('${it.id}')" class="ark-ref-item ${on ? 'is-on' : ''}">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="ark-visit-check ${on ? 'is-checked' : ''}" aria-hidden="true">${on ? '✓' : ''}</span>
                      <div class="min-w-0">
                        <div class="text-[13px] ${on ? 'text-[#111111] font-semibold' : 'text-[#484848]'} truncate">${it.lbl}</div>
                        <div class="text-[11px] text-[#717171]">${it.note}</div>
                      </div>
                    </div>
                    <span class="text-[12.5px] tabular shrink-0 ${on ? 'text-[#111111] font-semibold' : 'text-[#717171]'}">${fmtBRL(it.cost)}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      </section>

      ${(alerts.length || positives.length) ? `
        <!-- TOPICO 4: PONTOS DE ATENCAO & SINAIS FAVORAVEIS -->
        <section class="ark-topic-section space-y-5">
          <div class="ark-topic-header">
            ${arkVisFig('risco')}
            <div>
              <h2 class="ark-topic-title">Riscos e diferenciais identificados</h2>
              <p class="ark-topic-sub">Pontos críticos para verificar antes da assinatura e vantagens competitivas do imóvel.</p>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            ${alerts.length ? `
              <div class="ark-bento p-5 sm:p-6 space-y-3.5">
                <div class="flex items-center gap-2 text-[13px] font-semibold text-[#111111]">
                  ${arkNoto3D('26a0', '⚠️', 22)}
                  <span>Pontos de atenção</span>
                </div>
                <div class="space-y-2.5">
                  ${alerts.map(al => `
                    <div class="flex items-start gap-2.5 text-[13px]">
                      <span class="w-2 h-2 rounded-full ${al.type === 'red' ? 'bg-[#111111]' : 'bg-[#D97706]'} mt-1.5 shrink-0"></span>
                      <div><span class="text-[#111111] font-semibold">${al.tag}:</span> <span class="text-[#484848]">${al.detail}</span></div>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
            ${positives.length ? `
              <div class="ark-bento p-5 sm:p-6 space-y-3.5">
                <div class="flex items-center gap-2 text-[13px] font-semibold text-[#111111]">
                  ${arkNoto3D('2705', '✅', 22)}
                  <span>Sinais favoráveis</span>
                </div>
                <div class="space-y-2.5">
                  ${positives.map(po => `
                    <div class="flex items-start gap-2.5 text-[13px]">
                      <span class="w-2 h-2 rounded-full bg-[#008A05] mt-1.5 shrink-0"></span>
                      <div><span class="text-[#111111] font-semibold">${po.tag}:</span> <span class="text-[#484848]">${po.detail}</span></div>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        </section>
      ` : ''}
    </div>
  `;
}

/* --- TAB 2: PROPOSTA (v23.0 — POSIÇÃO NA FAIXA JUSTA + PÓS-VISITA + WHATSAPP) --- */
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
  const e = state.drawerEmp, b = getBairro(e.slug), a = computeDotsAnalysis(e, b);
  const visitAdj = computeVisitAdjustment(e, a);
  const openPct = Math.round((a.neg.openDisc || 0.09) * 100);
  const alvoPct = Math.max(3, Math.round(openPct * 0.6));
  const tetoPct = Math.max(2, Math.round(openPct * 0.35));
  if (typeof state.offerDiscountPct !== 'number') state.offerDiscountPct = visitAdj.hasRatings ? visitAdj.recommendedDiscPct : alvoPct;
  stayline.offerDiscountPct = state.offerDiscountPct;

  body.innerHTML = `
    <div class="space-y-6">
      <div class="ark-topic-header" style="margin-bottom:4px;">
        ${arkVisFig('proposta')}
        <div>
          <h2 class="ark-topic-title">Estratégia de proposta &amp; negociação</h2>
          <p class="ark-topic-sub">Calibre o desconto ideal, veja onde a oferta fica na faixa justa e gere o roteiro para WhatsApp.</p>
        </div>
      </div>

      ${visitAdj.hasRatings ? `
        <div class="ark-bento p-4 flex items-center justify-between gap-3 flex-wrap bg-[#FAFAFA]">
          <div class="text-[13px] text-[#222222]">
            <strong class="text-[#111111]">Ajuste pós-visita ativo (${visitAdj.count} critérios):</strong>
            Alvo recalibrado para <strong class="tabular">${fmtBRL(visitAdj.adjustedAnchor)}</strong> (${visitAdj.pctAdj >= 0 ? '+' : ''}${visitAdj.pctAdj.toFixed(1).replace('.', ',')}% vs valor inicial).
          </div>
          <button type="button" onclick="setOfferPreset(${visitAdj.recommendedDiscPct}); syncPropostaPresetPills(${visitAdj.recommendedDiscPct});" class="ark-pill-dark px-3 py-1.5 text-[12px]">
            Usar alvo pós-visita (−${visitAdj.recommendedDiscPct}%)
          </button>
        </div>
      ` : ''}

      <div class="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div class="xl:col-span-7 ark-bento p-5 sm:p-6 space-y-6">
          <div class="flex items-baseline justify-between gap-3 flex-wrap">
            <div>
              <div class="text-[12px] font-medium text-[#6A6A6A]">Valor da proposta</div>
              <div id="prop-offer-val" class="text-[32px] font-semibold tracking-[-0.03em] text-[#111111] tabular mt-0.5">${fmtBRL(a.neg.anchorOffer)}</div>
              <div id="prop-save-direct" class="text-[13px] font-semibold text-[#008A05] mt-1"></div>
            </div>
            <div class="text-right">
              <div class="text-[12px] text-[#6A6A6A]">Nova nota Ark</div>
              <div class="flex items-baseline justify-end gap-2 mt-1">
                <span id="prop-new-score" class="text-[22px] font-semibold text-[#111111] tabular"></span>
                <span id="prop-score-diff" class="text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#008A05] tabular"></span>
              </div>
            </div>
          </div>

          <div class="space-y-3 pt-2">
            <div class="flex items-center justify-between text-[13px]">
              <span class="text-[#6A6A6A]">Desconto sobre o anunciado</span>
              <strong id="prop-disc-badge" class="text-[#111111] font-semibold tabular"></strong>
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

          <!-- Posição da oferta na faixa justa -->
          <div id="prop-accept-meter" class="ark-bento-inner p-4 space-y-2.5">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span class="text-[12px] font-semibold text-[#111111]">Sua oferta na faixa justa</span>
              <span class="text-[12px] tabular text-[#6A6A6A]">${fmtK(a.fairValue.fairMin)} a ${fmtK(a.fairValue.fairMax)}</span>
            </div>
            <div class="w-full h-2 rounded-full bg-[#E5E5E5] overflow-hidden">
              <div id="prop-accept-bar" class="h-full rounded-full transition-all duration-200" style="width:65%;background:#111111;"></div>
            </div>
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span id="prop-accept-lbl" class="px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold"></span>
              <span class="text-[11px] text-[#717171]">Não prevê se o vendedor vai aceitar</span>
            </div>
          </div>

          <div class="ark-bento-inner p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E5E5]">
            <div class="sm:pr-3">
              <div class="text-[12px] text-[#6A6A6A]">Novo preço / m²</div>
              <div id="prop-new-pm2" class="text-[15px] font-semibold text-[#111111] mt-0.5 tabular"></div>
              <div id="prop-new-delta" class="text-[11.5px] font-medium text-[#008A05] tabular mt-0.5"></div>
            </div>
            <div class="pt-3 sm:pt-0 sm:px-3">
              <div class="text-[12px] text-[#6A6A6A]">Custo mensal</div>
              <div id="prop-total-mes" class="text-[15px] font-semibold text-[#111111] mt-0.5 tabular"></div>
              <div class="text-[11.5px] text-[#6A6A6A] mt-0.5">Parc. <span id="prop-new-parc" class="text-[#111111] font-medium tabular"></span></div>
            </div>
            <div class="pt-3 sm:pt-0 sm:pl-3">
              <div class="text-[12px] text-[#6A6A6A]">Juros poupados (${state.simPrazoAnos}a)</div>
              <div id="prop-int-saved" class="text-[15px] font-semibold text-[#008A05] mt-0.5 tabular"></div>
              <div id="prop-new-verdict" class="text-[11.5px] text-[#6A6A6A] mt-0.5 truncate"></div>
            </div>
          </div>

          <div class="pt-4 border-t border-[#EBEBEB] space-y-2.5">
            <div class="text-[12px] font-semibold uppercase tracking-wider text-[#6A6A6A]">Argumentos para a negociação</div>
            <ul class="space-y-2 text-[13px] text-[#484848]">
              ${a.neg.args.slice(0, 3).map((arg, i) => `
                <li class="flex items-start gap-2.5">
                  <span class="w-5 h-5 rounded-full bg-[#F7F7F7] border border-[#E5E5E5] text-[#111111] text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular">${i + 1}</span>
                  <span class="leading-relaxed">${arg}</span>
                </li>`).join('')}
            </ul>
          </div>
        </div>

        <div class="xl:col-span-5 ark-bento p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div class="space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-[14.5px] font-semibold text-[#111111]">Mensagem para WhatsApp</span>
              <span class="text-[12px] text-[#6A6A6A]">Editável</span>
            </div>
            <textarea id="prop-wa-preview" rows="8" class="w-full bg-[#F7F7F7] border border-[#DDDDDD] focus:border-[#111111] focus:bg-white rounded-xl p-3.5 text-[13px] text-[#222222] leading-relaxed outline-none transition"></textarea>
          </div>
          <div class="space-y-2">
            <button type="button" onclick="copyDynamicProposal()" class="ark-pill-white w-full py-2.5 text-[13px]">
              Copiar proposta para WhatsApp
            </button>
            <button type="button" onclick="exportCleanDossierPDF()" class="ark-pill-dark w-full py-2 text-[12.5px]">
              Exportar dossiê PDF de apoio
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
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

  const metricRow = (label, vals, bestMode) => {
    const nums = vals.map(v => v.num);
    const bestNum = bestMode === 'min' ? Math.min(...nums) : bestMode === 'max' ? Math.max(...nums) : null;
    return `
      <tr class="border-b border-[#EBEBEB] last:border-0">
        <td class="py-3.5 px-5 text-[#6A6A6A] font-medium whitespace-nowrap">${label}</td>
        ${vals.map(v => {
          const isWin = bestNum !== null && list.length >= 2 && v.num === bestNum;
          return `<td class="py-3.5 px-5 text-right tabular ${isWin ? 'font-semibold text-[#008A05]' : 'text-[#111111]'}">${v.txt}</td>`;
        }).join('')}
      </tr>`;
  };

  body.innerHTML = `
    <div class="space-y-5">
      <div class="ark-topic-header" style="margin-bottom:4px;">
        ${arkVisFig('comparar')}
        <div>
          <h2 class="ark-topic-title">Comparativo lado a lado</h2>
          <p class="ark-topic-sub">Compare preço/m², custo mensal, retorno TIR e localização entre até 3 finalistas.</p>
        </div>
      </div>

      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="ark-cmp-input-wrap flex-1 max-w-lg">
          <input id="stage-cmp-url-input" type="url" placeholder="Cole outra URL para comparar lado a lado..."
            onkeydown="if(event.key==='Enter') addCompareUrlFromInput()"
            class="flex-1 text-[13px] text-[#222222] placeholder:text-[#717171] outline-none min-w-0 bg-transparent" />
          <button type="button" onclick="addCompareUrlFromInput()" class="ark-pill-white px-4 py-1.5 text-[12px] shrink-0">
            + Adicionar
          </button>
        </div>

        ${quickPeers.length && list.length < 3 ? `
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[12px] text-[#6A6A6A] mr-1">Sugeridos:</span>
            ${quickPeers.map(p => {
              const idx = DATA.emps.indexOf(p);
              const nm = (p.nome || '').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
              return `<button type="button" onclick="addCompareEmpObject(DATA.emps[${idx}])" class="ark-pill-dark px-3 py-1.5 text-[12px]">+ ${nm.slice(0, 22)}</button>`;
            }).join('')}
          </div>` : ''}
      </div>

      ${winner ? `
        <div class="space-y-3">
          <div class="ark-bento p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F7F7F7]">
            <div class="flex items-center gap-3">
              ${arkNoto3D('1f3c6', '🏆', 28)}
              <div>
                <div class="text-[12px] text-[#008A05] font-semibold uppercase tracking-wider">Veredito geral · Melhor custo-benefício</div>
                <div class="text-[17px] font-semibold text-[#111111] mt-0.5">${winner.cleanNome} (${winner.a.lead.score.toFixed(1).replace('.', ',')}/10)</div>
              </div>
            </div>
            <div class="text-[13px] text-[#484848] tabular">${fmtBRL(winner.e.pm2)}/m² · ${fmtBRL(winner.custoMesTotal)}/mês · TIR ${winner.enr.investor.bestStrat.tirAa.toFixed(1).replace('.', ',')}%</div>
          </div>

          <!-- v23.0 Quadro Vencedor por Critério -->
          <div id="ark-compare-winners-grid" class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="ark-bento p-4 space-y-1">
              <div class="text-[11px] font-semibold uppercase tracking-wider text-[#6A6A6A]">Melhor R$/m²</div>
              <div class="text-[14px] font-semibold text-[#111111] truncate">${bestPm2.cleanNome}</div>
              <div class="text-[12.5px] font-semibold text-[#008A05] tabular">${fmtBRL(bestPm2.e.pm2)}/m²</div>
            </div>
            <div class="ark-bento p-4 space-y-1">
              <div class="text-[11px] font-semibold uppercase tracking-wider text-[#6A6A6A]">Menor custo mensal</div>
              <div class="text-[14px] font-semibold text-[#111111] truncate">${bestMonthly.cleanNome}</div>
              <div class="text-[12.5px] font-semibold text-[#008A05] tabular">${fmtBRL(bestMonthly.custoMesTotal)}/mês</div>
            </div>
            <div class="ark-bento p-4 space-y-1">
              <div class="text-[11px] font-semibold uppercase tracking-wider text-[#6A6A6A]">Maior retorno (TIR)</div>
              <div class="text-[14px] font-semibold text-[#111111] truncate">${bestTir.cleanNome}</div>
              <div class="text-[12.5px] font-semibold text-[#008A05] tabular">${bestTir.enr.investor.bestStrat.tirAa.toFixed(1).replace('.', ',')}% a.a.</div>
            </div>
            <div class="ark-bento p-4 space-y-1">
              <div class="text-[11px] font-semibold uppercase tracking-wider text-[#6A6A6A]">Melhor localização</div>
              <div class="text-[14px] font-semibold text-[#111111] truncate">${bestLoc.cleanNome}</div>
              <div class="text-[12.5px] font-semibold text-[#008A05] tabular">Walk Score ${bestLoc.a.walk.score}/100</div>
            </div>
          </div>
        </div>` : `
        <div class="ark-bento p-5 text-[13.5px] text-[#484848]">
          Adicione um 2º imóvel acima (por URL ou clicando em um sugerido) para ver o vencedor automático por critério e comparar lado a lado.
        </div>`}

      <div class="ark-bento overflow-x-auto">
        <table class="w-full text-left text-[13px] border-collapse">
          <thead>
            <tr class="border-b border-[#EBEBEB] bg-[#FAFAFA]">
              <th class="py-4 px-5 font-semibold text-[#6A6A6A]">Métrica</th>
              ${analyzed.map((it, idx) => `
                <th class="py-4 px-5 text-right font-semibold text-[#111111] min-w-[160px]">
                  <div class="inline-flex items-center justify-end gap-2">
                    <span class="truncate max-w-[180px]">${it.cleanNome}</span>
                    ${idx > 0 ? `<button type="button" onclick="removeCompareAt(${idx})" class="text-[11px] text-[#717171] hover:text-[#111111] cursor-pointer" title="Remover">✕</button>` : ''}
                  </div>
                  <div class="text-[11.5px] font-normal text-[#6A6A6A] mt-0.5 tabular">${it.e.m2Min} m² · ${it.e.bairro}</div>
                </th>
              `).join('')}
            </tr>
          </thead>
          <tbody>
            ${metricRow('Preço pedido', analyzed.map(x => ({ num: x.e.preco, txt: fmtK(x.e.preco) })), 'min')}
            ${metricRow('Alvo Ark', analyzed.map(x => ({ num: x.a.neg.anchorOffer, txt: fmtK(x.a.neg.anchorOffer) })), 'min')}
            ${metricRow('Preço / m²', analyzed.map(x => ({ num: x.e.pm2, txt: fmtBRL(x.e.pm2) })), 'min')}
            ${metricRow('Caixa inicial', analyzed.map(x => ({ num: x.a.cash.totalCaixaHoje, txt: fmtK(x.a.cash.totalCaixaHoje) })), 'min')}
            ${metricRow('Custo mensal*', analyzed.map(x => ({ num: x.custoMesTotal, txt: fmtBRL(x.custoMesTotal) })), 'min')}
            ${metricRow('Cond. + IPTU', analyzed.map(x => ({ num: x.a.cnd.custoFixoMes, txt: fmtBRL(x.a.cnd.custoFixoMes) })), 'min')}
            ${metricRow('TIR 5a (melhor)', analyzed.map(x => ({ num: x.enr.investor.bestStrat.tirAa, txt: x.enr.investor.bestStrat.tirAa.toFixed(1).replace('.', ',') + '% a.a.' })), 'max')}
            ${metricRow('Walk Score', analyzed.map(x => ({ num: x.a.walk.score, txt: x.a.walk.score + ' / 100' })), 'max')}
            ${metricRow('Nota Ark', analyzed.map(x => ({ num: x.a.lead.score, txt: x.a.lead.score.toFixed(1).replace('.', ',') + ' / 10' })), 'max')}
          </tbody>
        </table>
      </div>
      <div class="text-[12px] text-[#717171]">*Parcela estimada (${state.simEntradaPct}% entrada, ${state.simPrazoAnos}a) + condomínio + IPTU.</div>
    </div>
  `;
  syncStageFooterCta();
  syncStageSaveBtn();
}

/* --- TAB 4: MODO VISITA PRESENCIAL (v23.0 — COPILOTO COM RECÁLCULO DE PREÇO JUSTO & NOTA) --- */
function renderStageVisitaTab(body) {
  const e = state.drawerEmp, b = getBairro(e.slug), a = computeDotsAnalysis(e, b);
  const propKey = getArkStableEmpId(e) || (e.qa && e.qa.id) || e.nome;
  const safeKey = propKey.replace(/'/g, "\\'");
  const checks = getDynamicVisitChecklist(e, b, a);
  const store = loadVisitStorage();
  const doneCnt = checks.filter(it => store[propKey + ':' + it.k]).length;
  const pct = Math.round((doneCnt / Math.max(1, checks.length)) * 100);
  const savedNote = store['note:' + propKey] || '';
  const visitAdj = computeVisitAdjustment(e, a);

  body.innerHTML = `
    <div class="space-y-6">
      <div class="ark-topic-header" style="margin-bottom:4px;">
        ${arkVisFig('visita')}
        <div>
          <h2 class="ark-topic-title">Modo visita presencial &amp; recálculo pós-visita</h2>
          <p class="ark-topic-sub">Avalie sol, ruído, vaga e conservação durante a visita — a Ark recalcula o preço justo e a nota na hora.</p>
        </div>
      </div>

      <!-- v23.0 Copiloto de Campo (5 Sensores Rápidos + Recálculo Live) -->
      <div id="ark-visit-copilot-card" class="ark-bento p-5 sm:p-6 space-y-5">
        <div class="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <div class="text-[15px] font-semibold text-[#111111]">Copiloto de vistoria rápida</div>
            <div class="text-[12.5px] text-[#6A6A6A] mt-0.5">Toque no que você observou presencialmente para calibrar o valor justo do imóvel.</div>
          </div>
          ${visitAdj.hasRatings ? `
            <span class="px-2.5 py-1 rounded-full text-[11.5px] font-semibold tabular ${visitAdj.pctAdj >= 0 ? 'bg-[#ECFDF5] text-[#008A05]' : 'bg-[#FFFBEB] text-[#B45309]'}">
              Ajuste pós-visita: ${visitAdj.pctAdj >= 0 ? '+' : ''}${visitAdj.pctAdj.toFixed(1).replace('.', ',')}%
            </span>
          ` : `<span class="text-[11.5px] text-[#717171]">Nenhum fator marcado ainda</span>`}
        </div>

        <div class="space-y-3.5">
          ${ARK_VISIT_CRITERIA.map(c => {
            const cur = visitAdj.ratings[c.id] || '';
            return `
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F0F0F0] last:border-0 last:pb-0">
                <span class="text-[13px] font-semibold text-[#111111]">${c.label}</span>
                <div class="flex flex-wrap gap-1.5">
                  ${c.opts.map(opt => {
                    const isAct = cur === opt.v;
                    return `
                      <button type="button" onclick="setVisitCopilotRating('${safeKey}', '${c.id}', '${opt.v}')" class="ark-stress-pill ${isAct ? 'is-active' : ''}">
                        ${opt.lbl}
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <!-- Resultado do Recálculo Pós-Visita -->
        <div class="ark-bento-inner p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="grid grid-cols-2 gap-5 tabular">
            <div>
              <div class="text-[11px] text-[#6A6A6A]">Alvo Ark pós-visita</div>
              <div id="ark-visit-adj-anchor" class="text-[20px] font-semibold text-[#111111] mt-0.5">${fmtBRL(visitAdj.adjustedAnchor)}</div>
              <div class="text-[11px] text-[#717171]">Antes: ${fmtBRL(a.neg.anchorOffer)}</div>
            </div>
            <div>
              <div class="text-[11px] text-[#6A6A6A]">Nota Ark pós-visita</div>
              <div id="ark-visit-adj-score" class="text-[20px] font-semibold text-[#111111] mt-0.5">${visitAdj.adjustedScore.toFixed(1).replace('.', ',')}<span class="text-[12px] font-normal text-[#717171]"> / 10</span></div>
              <div class="text-[11px] text-[#717171]">Antes: ${a.lead.score.toFixed(1).replace('.', ',')}/10</div>
            </div>
          </div>
          <button type="button" onclick="applyVisitAdjustmentToProposta()" class="ark-pill-white px-4 py-2.5 text-[12.5px] shrink-0">
            Aplicar na Proposta (−${visitAdj.recommendedDiscPct}%) →
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div class="xl:col-span-7 ark-bento p-5 sm:p-6 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="text-[12px] font-medium text-[#6A6A6A]">Checklist técnico</div>
              <div class="text-[18px] font-semibold text-[#111111] mt-0.5 tabular">${doneCnt} de ${checks.length} itens verificados</div>
            </div>
            <span class="text-[12.5px] font-semibold text-[#111111] tabular">${pct}%</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-[#EBEBEB] overflow-hidden">
            <div class="h-full bg-[#111111] transition-all duration-200" style="width:${pct}%"></div>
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
                    <div class="text-[11px] font-semibold uppercase tracking-wider text-[#717171]">${it.cat}</div>
                    <div class="text-[13px] ${done ? 'line-through text-[#717171]' : 'text-[#222222]'} leading-snug mt-0.5">${it.lbl}</div>
                  </div>
                </label>
              `;
            }).join('')}
          </div>
        </div>

        <div class="xl:col-span-5 ark-bento p-5 sm:p-6 space-y-4">
          <div class="space-y-2">
            <div class="text-[14.5px] font-semibold text-[#111111]">Anotações da visita</div>
            <p class="text-[12.5px] text-[#6A6A6A]">Ficam salvas automaticamente neste navegador e entram no dossiê PDF.</p>
            <textarea rows="6" placeholder="Ex.: andar silencioso, sol da manhã na sala, garagem livre..."
              oninput="saveVisitNote('${safeKey}', this.value)"
              class="w-full bg-[#F7F7F7] border border-[#DDDDDD] focus:border-[#111111] focus:bg-white rounded-xl p-3.5 text-[13px] text-[#222222] outline-none transition">${savedNote.replace(/</g, '&lt;')}</textarea>
          </div>
          <button type="button" onclick="exportCleanDossierPDF()" class="ark-pill-white w-full py-2.5 text-[13px]">
            Exportar dossiê executivo PDF
          </button>
        </div>
      </div>
    </div>
  `;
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

