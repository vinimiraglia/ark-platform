/* ============ ARK v22.0 — MULTI-LAYER LIVE URL LISTING EXTRACTOR (BROWSER + API + CORS) ============ */
/* Pulls real price, area, condo, IPTU, bedrooms, parking, address & photos directly from listing URLs
   without requiring a manual confirmation modal step (works natively on GitHub Pages & localhost). */

const ARK_URL_CACHE_KEY = 'ark_live_url_cache_v1';
const ARK_URL_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24h

function arkNormalizeUrlKey(rawUrl) {
  try {
    const u = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : 'https://' + rawUrl);
    return (u.origin + u.pathname).replace(/\/+$/, '').toLowerCase();
  } catch (_) {
    return String(rawUrl || '').split('?')[0].replace(/\/+$/, '').toLowerCase();
  }
}

function arkExtractExpectedListingId(url) {
  const s = String(url || '');
  const mQa = s.match(/\/imovel\/(\d{6,12})\b/i);
  if (mQa) return mQa[1];
  const mId = s.match(/(?:[-_/]id[-_/]|\/anuncio\/|\/imovel\/[^/?#]*?-)(\d{6,12})\b/i);
  if (mId) return mId[1];
  const mMlb = s.match(/\b(MLB-?\d{7,12})\b/i);
  if (mMlb) return mMlb[1].toUpperCase();
  return null;
}

function arkLoadCachedLiveListing(url) {
  try {
    const raw = localStorage.getItem(ARK_URL_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw);
    if (!map || typeof map !== 'object') return null;
    const key = arkNormalizeUrlKey(url);
    const id = arkExtractExpectedListingId(url);
    const hit = map[key] || (id ? map['id:' + id] : null);
    if (!hit || !hit.ts || (Date.now() - hit.ts) > ARK_URL_CACHE_TTL_MS) return null;
    if (!hit.extracted || !hit.extracted.preco || !hit.extracted.area) return null;
    return hit.extracted;
  } catch (_) {
    return null;
  }
}

function arkSaveCachedLiveListing(url, extracted) {
  if (!extracted || !extracted.preco || !extracted.area) return;
  try {
    const raw = localStorage.getItem(ARK_URL_CACHE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    const entry = { ts: Date.now(), extracted };
    map[arkNormalizeUrlKey(url)] = entry;
    const id = arkExtractExpectedListingId(url);
    if (id) map['id:' + id] = entry;
    // Prune to latest 40 entries
    const keys = Object.keys(map);
    if (keys.length > 60) {
      keys
        .sort((a, b) => (map[b]?.ts || 0) - (map[a]?.ts || 0))
        .slice(40)
        .forEach(k => delete map[k]);
    }
    localStorage.setItem(ARK_URL_CACHE_KEY, JSON.stringify(map));
  } catch (_) {}
}

function arkParseBrMoney(str) {
  if (typeof str === 'number' && Number.isFinite(str)) return Math.round(str);
  if (!str) return 0;
  let cleaned = String(str).replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return 0;
  // Handle Brazilian format 725.000,00 -> 725000
  if (/,\d{2}$/.test(cleaned)) cleaned = cleaned.replace(/,\d{2}$/, '');
  cleaned = cleaned.replace(/\./g, '').replace(/,/g, '');
  const n = parseInt(cleaned, 10);
  return Number.isFinite(n) ? n : 0;
}

/* --- LEITOR DE TEXTO: um só para qualquer origem (página, texto colado, print) ---
   Não depende do site. Reúne todos os valores e áreas do texto e dá nota pelo rótulo mais próximo.
   ark_leitor.py segue as mesmas regras; tests/casos_leitura.json vale para os dois. */
const ARK_ROTULO_VENDA = /valor do imovel|preco|venda|vende|comprar|a partir de|a vista|\bpor\b|valor/g;
const ARK_ROTULO_NAO_VENDA = /\bate\b|financ|saldo|parcela|condominio|\bcond\b|iptu|aluguel|locacao|entrada|sinal|renda|similar|mensa|economi|desconto|taxa|\bde\b(?=\s*(?:r\$)?\s*$)/g;
const ARK_ROTULO_UTIL = /util|privativ|construida|apartamento|\bapto?\b/g;
const ARK_ROTULO_OUTRA_AREA = /terreno|total|lazer|comum|parque|praca|lote/g;

function arkSemAcento(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

function arkArrumarTexto(txt) {
  return String(txt || '')
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/\bR[S5§]\s*(?=\d)/g, 'R$ ')
    .replace(/(\d)\s*m\s?[?"'°º*”’](?![a-zA-Z0-9])/g, '$1 m²');
}

function arkUltimoRotulo(janela, rx) {
  let pos = -1;
  for (const m of janela.matchAll(rx)) pos = m.index + m[0].length;
  return pos;
}

function arkLerPreco(txt) {
  const s = arkSemAcento(arkArrumarTexto(txt).slice(0, 40000));
  const rx = /(r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\d+(?:,\d{1,3})?)(\s*(?:milhoes|milhao|mil|mi)\b)?/g;
  let melhor = null, fim = 0;
  for (const m of s.matchAll(rx)) {
    const escala = !m[3] ? 1 : /mil$/.test(m[3].trim()) ? 1e3 : 1e6;
    const valor = Math.round(Number(m[2].replace(/\./g, '').replace(',', '.')) * escala);
    const antes = s.slice(Math.max(fim, m.index - 45), m.index);
    if (m[1]) fim = m.index + m[0].length;
    if (!(valor >= 65000 && valor <= 90000000)) continue;
    const depois = s.slice(m.index + m[0].length, m.index + m[0].length + 14);
    const venda = arkUltimoRotulo(antes, ARK_ROTULO_VENDA), outro = arkUltimoRotulo(antes, ARK_ROTULO_NAO_VENDA);
    if (!m[1] && venda < 0) continue;
    if (outro > venda || /^\s*(?:\/|por)\s*(?:m\b|m²|m2|mes)|^\s*(?:mensais|de (?:entrada|desconto))/.test(depois)) continue;
    const nota = (m[1] ? 3 : 0) + (venda >= 0 ? 3 : 0);
    if (!melhor || nota > melhor.nota) melhor = { valor, nota };
  }
  return melhor ? melhor.valor : 0;
}

/* Lançamentos anunciam faixas ("150 a 343 m²") com o preço "a partir de": vale a menor unidade,
   que é a que corresponde ao preço anunciado. */
function arkLerArea(txt) {
  const s = arkSemAcento(arkArrumarTexto(txt).slice(0, 40000));
  const num = '(\\d{1,2}\\.\\d{3}|\\d{2,4})(?:,\\d{1,2}|\\.\\d{1,2})?';
  const un = 'm(?:²|2|etros\\s+quadrados)(?![a-z0-9])';
  const rx = new RegExp(`(^|[^\\d.,])(?:${num}\\s*(?:m[²2]?)?\\s*(?:a|ate|e|-|–)\\s*)?${num}\\s*${un}`, 'g');
  const n = v => Number(String(v).replace('.', ''));
  let melhor = null, fim = 0;
  for (const m of s.matchAll(rx)) {
    const ini = m.index + m[1].length, alta = n(m[3]), baixa = m[2] ? n(m[2]) : 0;
    const antes = s.slice(Math.max(fim, ini - 32), ini).split(/[\n;]|\.\s/).pop();
    fim = m.index + m[0].length;
    const depois = s.slice(fim, fim + 18).split(/[\n,;.]/)[0];
    const faixa = baixa >= 15 && baixa < alta;
    const area = faixa ? baixa : alta;
    if (!(area >= 15 && alta <= 5000)) continue;
    const util = arkUltimoRotulo(antes, ARK_ROTULO_UTIL), outra = arkUltimoRotulo(antes, ARK_ROTULO_OUTRA_AREA);
    let nota = util > outra ? 2 : outra > util ? -3 : 0;
    if (/^\s*(?:de\s+)?(?:area\s+)?(?:util|uteis|privativ|construid)/.test(depois)) nota += 2;
    if (/^\s*(?:de\s+)?(?:area\s+)?(?:terreno|total|lazer|comum|parque)/.test(depois)) nota -= 3;
    if (!melhor || nota > melhor.nota) melhor = { area, areaMax: faixa ? alta : null, nota };
  }
  return melhor ? { area: melhor.area, areaMax: melhor.areaMax } : null;
}

/* O que o próprio endereço do anúncio já conta, sem abrir a página */
function arkLerUrl(url) {
  let s = '';
  try { s = decodeURIComponent(new URL(url).pathname); } catch (_) { s = String(url || ''); }
  s = s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const out = {};
  const faixa = s.match(/(\d{2,4})-a-(\d{2,4})-?m2?(?![a-z0-9])/);
  const unica = s.match(/(\d{2,4})-?m2?(?![a-z0-9])/);
  if (faixa && Number(faixa[1]) >= 15 && Number(faixa[1]) < Number(faixa[2])) { out.area = Number(faixa[1]); out.areaMax = Number(faixa[2]); }
  else if (unica && Number(unica[1]) >= 15 && Number(unica[1]) <= 2000) out.area = Number(unica[1]);
  const q = s.match(/(\d)-(?:quartos?|dorm)/), su = s.match(/(\d)-suites?/), v = s.match(/(\d)-vagas?/), p = s.match(/rs-?(\d{5,8})(?!\d)/);
  if (q) out.quartos = Number(q[1]);
  if (su) out.suites = Number(su[1]);
  if (v) out.vagas = Number(v[1]);
  if (p && Number(p[1]) >= 65000) out.preco = Number(p[1]);
  const rua = s.match(/(?:^|[-/])(av|avenida|rua|r|alameda|al|travessa|praca)-([a-z-]+?)(?=-(?:proxim|perto|em|no|na|com|bairro|apartament|\d)|\/|$)/);
  if (rua && rua[2].length >= 4) {
    const tipo = { av: 'Avenida', avenida: 'Avenida', rua: 'Rua', r: 'Rua', alameda: 'Alameda', al: 'Alameda', travessa: 'Travessa', praca: 'Praça' }[rua[1]];
    out.end = `${tipo} ${rua[2].split('-').map(w => /^(d[aeo]s?|e)$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`;
  }
  if (/lancamento|na-planta/.test(s)) out.est = 'lancamento';
  return Object.keys(out).length ? { ...out, sourceEngine: 'url' } : null;
}

function arkStripHtmlToText(html) {
  if (!html) return '';
  return String(html)
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(?:h[1-6]|div|p|li|tr|section|article|header|footer|br)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&sup2;/gi, '²')
    .replace(/&([aeiouc])(acute|grave|circ|tilde|cedil);/gi, (m, l, k) => (l + { acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', cedil: '\u0327' }[k.toLowerCase()]).normalize('NFC'))
    .replace(/&#(x?)([0-9a-f]+);/gi, (m, x, n) => { const c = parseInt(n, x ? 16 : 10); return c > 31 && c < 0x10ffff ? String.fromCodePoint(c) : ' '; })
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/* --- PARSER A: __NEXT_DATA__ (QuintoAndar, Loft, Lopes, ZAP, VivaReal Next.js SSR) --- */
function arkCleanJsonBlob(raw) {
  if (typeof raw !== 'string') return raw;
  let s = raw.trim();
  if (s.startsWith('<script')) {
    const m = s.match(/<script[^>]*>([\s\S]*?)<\/script>/i);
    if (m) s = m[1].trim();
  }
  return s;
}

function arkParseNextDataJson(rawJson, expectedId, url) {
  let data = null;
  try {
    const cleaned = arkCleanJsonBlob(rawJson);
    data = typeof cleaned === 'string' ? JSON.parse(cleaned) : cleaned;
  } catch (_) {
    return null;
  }
  if (!data || typeof data !== 'object') return null;

  const pp = (data.props && data.props.pageProps) || data.pageProps || data;
  const normalizeHouseObj = (obj) => {
    if (!obj || typeof obj !== 'object') return null;
    const preco = Number(obj.salePrice || obj.forSalePrice || (obj.forSale !== false ? obj.price : 0) || obj.pricingInfos?.[0]?.price || 0);
    const area = Number(obj.area || obj.usableArea || obj.totalArea || (Array.isArray(obj.usableAreas) ? obj.usableAreas[0] : 0) || 0);
    if (!preco && !area) return null;

    const condoRaw = obj.condoPrice ?? obj.condoFee ?? obj.pricingInfos?.[0]?.monthlyCondoFee ?? obj.condominiumFee;
    const condMes = (condoRaw !== undefined && condoRaw !== null && Number(condoRaw) >= 0) ? Math.round(Number(condoRaw)) : null;
    let iptuRaw = obj.iptu ?? obj.iptuPrice ?? obj.pricingInfos?.[0]?.yearlyIptu;
    let iptuMes = null;
    if (iptuRaw !== undefined && iptuRaw !== null && Number(iptuRaw) >= 0) {
      const iv = Number(iptuRaw);
      iptuMes = (obj.pricingInfos?.[0]?.yearlyIptu !== undefined && iv > 400) || iv > 1400 ? Math.round(iv / 12) : Math.round(iv);
    }

    const quartos = Number(obj.bedrooms ?? obj.rooms ?? (Array.isArray(obj.bedrooms) ? obj.bedrooms[0] : 0) ?? 0) || null;
    const suites = Number(obj.suites ?? (Array.isArray(obj.suites) ? obj.suites[0] : 0) ?? 0) || null;
    const banheiros = Number(obj.bathrooms ?? (Array.isArray(obj.bathrooms) ? obj.bathrooms[0] : 0) ?? 0) || null;
    const vagas = (obj.parkingSpaces !== undefined && obj.parkingSpaces !== null)
      ? Number(Array.isArray(obj.parkingSpaces) ? obj.parkingSpaces[0] : obj.parkingSpaces)
      : null;

    const addrObj = (obj.address && typeof obj.address === 'object') ? obj.address : {};
    const condoObj = (obj.condominium && typeof obj.condominium === 'object') ? obj.condominium : {};
    const street = addrObj.street || condoObj.address || (typeof obj.street === 'string' ? obj.street : '');
    const number = addrObj.number || condoObj.number || '';
    const bairro = addrObj.neighborhood || addrObj.neighbourhood || condoObj.neighborhood || (obj.region && obj.region.name) || obj.neighbourhood || obj.neighborhood || '';
    const cidade = addrObj.city || obj.city || '';
    const condName = condoObj.name || '';
    const lat = Number(addrObj.lat ?? addrObj.latitude ?? addrObj.point?.lat ?? obj.lat ?? obj.latitude ?? 0) || null;
    const lng = Number(addrObj.lng ?? addrObj.lon ?? addrObj.longitude ?? addrObj.point?.lon ?? obj.lng ?? obj.longitude ?? 0) || null;

    const isQa = /quintoandar\.com/i.test(url || '');
    const photos = [];
    if (Array.isArray(obj.photos)) {
      obj.photos.slice(0, 8).forEach((ph, i) => {
        if (typeof ph === 'string' && ph.trim()) {
          const src = /^https?:\/\//i.test(ph) ? ph : (isQa ? `https://www.quintoandar.com.br/img/med/${ph}` : ph);
          photos.push({ src, label: i === 0 ? 'Destaque' : `Foto ${i + 1}` });
        } else if (ph && typeof ph === 'object' && ph.url) {
          const rawP = String(ph.url);
          const src = /^https?:\/\//i.test(rawP) ? rawP : (isQa ? `https://www.quintoandar.com.br/img/med/${rawP}` : rawP);
          photos.push({ src, label: ph.subtitle || (i === 0 ? 'Destaque' : `Foto ${i + 1}`) });
        }
      });
    } else if (Array.isArray(obj.medias)) {
      obj.medias.filter(m => m && m.url && (!m.type || /image/i.test(m.type))).slice(0, 8).forEach((m, i) => {
        const src = String(m.url).replace('{action}', 'fit-in').replace('{width}', '960').replace('{height}', '640');
        photos.push({ src, label: i === 0 ? 'Destaque' : `Foto ${i + 1}` });
      });
    }

    const hasFurniture = !!obj.hasFurniture;
    const est = obj.isPrimaryMarket ? 'lancamento' : 'pronto';
    const fullEnd = [street, number].filter(Boolean).join(', ');

    return {
      id: obj.id ? String(obj.id) : expectedId,
      preco: preco >= 50000 ? Math.round(preco) : 0,
      area: area >= 15 && area <= 5000 ? Math.round(area) : 0,
      condMes,
      iptuMes,
      quartos,
      suites,
      banheiros,
      vagas: Number.isFinite(vagas) ? vagas : null,
      tipo: obj.type || '',
      condName,
      end: fullEnd,
      bairro,
      cidade,
      lat,
      lng,
      photos,
      hasFurniture,
      est,
      sourceEngine: 'next_data'
    };
  };

  // 1. Canonical Next.js paths (QuintoAndar: pageProps.initialState.house.houseInfo)
  const directCandidates = [
    pp?.initialState?.house?.houseInfo,
    pp?.initialState?.house,
    pp?.house?.houseInfo,
    pp?.house,
    pp?.listing,
    pp?.property,
    pp?.initialProps?.listing
  ].filter(Boolean);

  for (const cand of directCandidates) {
    const cid = cand.id ? String(cand.id) : '';
    if (expectedId && cid && cid !== expectedId) continue;
    const parsed = normalizeHouseObj(cand);
    if (parsed && parsed.preco && parsed.area) return parsed;
  }

  // 2. Deep recursive search prioritizing exact listing ID
  let fallbackCand = null;
  let visited = 0;
  const search = (node) => {
    if (!node || typeof node !== 'object' || visited > 900) return null;
    visited++;
    if (Array.isArray(node)) {
      for (let i = 0; i < Math.min(node.length, 10); i++) {
        const r = search(node[i]);
        if (r) return r;
      }
      return null;
    }
    const hasPrice = ('salePrice' in node) || ('forSalePrice' in node) || ('pricingInfos' in node) || ('price' in node);
    const hasArea = ('area' in node) || ('usableArea' in node) || ('usableAreas' in node) || ('totalArea' in node);
    const hasBeds = ('bedrooms' in node) || ('rooms' in node);
    if (hasPrice && hasArea && hasBeds) {
      const nid = node.id ? String(node.id) : '';
      if (expectedId) {
        if (nid === expectedId) {
          const p = normalizeHouseObj(node);
          if (p && p.preco) return p;
        } else if (!nid && !fallbackCand) {
          const p = normalizeHouseObj(node);
          if (p && p.preco) fallbackCand = p;
        }
      } else {
        const p = normalizeHouseObj(node);
        if (p && p.preco) return p;
      }
    }
    for (const k of Object.keys(node)) {
      if (k === 'similar' || k === 'recommendations' || k === 'related' || k === 'footer') continue;
      const r = search(node[k]);
      if (r) return r;
    }
    return null;
  };

  return search(pp) || fallbackCand;
}

/* --- PARSER B: JSON-LD (Schema.org across all real-estate portals) --- */
function arkParseJsonLd(rawLd) {
  const blobs = Array.isArray(rawLd) ? rawLd : [rawLd];
  const out = {};
  const inspectObj = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) { obj.forEach(inspectObj); return; }
    if (Array.isArray(obj['@graph'])) obj['@graph'].forEach(inspectObj);

    const offers = Array.isArray(obj.offers) ? obj.offers[0] : obj.offers;
    const rawPrice = offers?.price ?? obj.price ?? obj.priceSpecification?.price;
    if (!out.preco && rawPrice) {
      const p = arkParseBrMoney(rawPrice);
      if (p >= 60000 && p <= 90000000) out.preco = p;
    }
    const fs = obj.floorSize?.value ?? obj.floorSize;
    if (!out.area && fs) {
      const a = Math.round(Number(String(fs).replace(',', '.').replace(/[^\d.]/g, '')));
      if (a >= 15 && a <= 5000) out.area = a;
    }
    if (!out.quartos && (obj.numberOfBedrooms || obj.numberOfRooms)) {
      const q = parseInt(obj.numberOfBedrooms || obj.numberOfRooms, 10);
      if (q > 0 && q <= 10) out.quartos = q;
    }
    if (!out.banheiros && obj.numberOfBathroomsTotal) {
      const b = parseInt(obj.numberOfBathroomsTotal, 10);
      if (b > 0 && b <= 10) out.banheiros = b;
    }
    if (!out.nome && obj.name && typeof obj.name === 'string' && obj.name.length > 4) {
      out.nome = obj.name.trim();
    }
    if (obj.address && typeof obj.address === 'object') {
      if (!out.end && obj.address.streetAddress) out.end = String(obj.address.streetAddress).trim();
      if (!out.cidade && obj.address.addressLocality) out.cidade = String(obj.address.addressLocality).trim();
    }
    if (obj.geo && typeof obj.geo === 'object') {
      const la = Number(obj.geo.latitude), lo = Number(obj.geo.longitude);
      if (!out.lat && Number.isFinite(la) && la !== 0) out.lat = la;
      if (!out.lng && Number.isFinite(lo) && lo !== 0) out.lng = lo;
    }
    if (obj.image) {
      const imgs = Array.isArray(obj.image) ? obj.image : [obj.image];
      out.photos = out.photos || [];
      imgs.slice(0, 6).forEach((im, i) => {
        const u = typeof im === 'string' ? im : (im && im.url);
        if (u && /^https?:\/\//i.test(u) && !out.photos.some(x => x.src === u)) {
          out.photos.push({ src: u, label: i === 0 ? 'Destaque' : `Foto ${i + 1}` });
        }
      });
    }
  };

  for (const b of blobs) {
    if (!b) continue;
    try {
      const cleaned = arkCleanJsonBlob(b);
      const parsed = typeof cleaned === 'string' ? JSON.parse(cleaned) : cleaned;
      inspectObj(parsed);
    } catch (_) {}
  }
  return (out.preco || out.area) ? { ...out, sourceEngine: 'json_ld' } : null;
}

/* --- PARSER C: Title + Description + Main Body Text (Universal Regex Fallback) --- */
function arkParseMetaAndText(title, description, bodyHtml, imageUrl) {
  const cleanTitle = arkStripHtmlToText(title);
  const cleanDesc = arkStripHtmlToText(description);
  const cleanBody = arkStripHtmlToText(bodyHtml || '');
  const metaText = `${cleanTitle}\n${cleanDesc}`;
  const fullText = `${metaText}\n${cleanBody.slice(0, 16000)}`;

  const out = { sourceEngine: 'meta_html' };

  const preco = arkLerPreco(metaText) || arkLerPreco(cleanBody);
  if (preco) out.preco = preco;

  // Area: prioritize metaText first (avoids grabbing similar listing area in footer)
  const ar = arkLerArea(metaText) || arkLerArea(cleanBody);
  if (ar) {
    out.area = ar.area;
    if (ar.areaMax) out.areaMax = ar.areaMax;
  }
  if (/a\s+partir\s+de\s*:?\s*R\$/i.test(fullText)) out.precoMinimo = true;
  if (/lan[çc]amento|na\s+planta/i.test(metaText)) out.est = 'lancamento';

  // Condo
  const mCondo = fullText.match(/condom[ií]nio\s*[:\-]?\s*R\$\s*([\d.]{2,7})/i);
  if (mCondo) {
    const c = arkParseBrMoney(mCondo[1]);
    if (c >= 0 && c <= 25000) out.condMes = c;
  }

  // IPTU
  const mIptu12 = fullText.match(/IPTU\s*(?:12x|mensal)\s*[:\-]?\s*R\$\s*([\d.]{2,6})/i);
  const mIptu = fullText.match(/IPTU\s*[:\-]?\s*R\$\s*([\d.]{2,7})/i);
  if (mIptu12) {
    out.iptuMes = arkParseBrMoney(mIptu12[1]);
  } else if (mIptu) {
    const iv = arkParseBrMoney(mIptu[1]);
    out.iptuMes = iv > 1400 ? Math.round(iv / 12) : iv;
  }

  // Rooms, suites, parking
  const mQ = metaText.match(/(\d)\s*(?:quartos?|dorms?)/i) || fullText.match(/(\d)\s*(?:quartos?|dorms?)/i);
  if (mQ) out.quartos = parseInt(mQ[1], 10);
  const mSu = fullText.match(/(\d)\s*su[ií]tes?/i);
  if (mSu) out.suites = parseInt(mSu[1], 10);
  const mV = metaText.match(/(\d)\s*vagas?/i) || fullText.match(/(\d)\s*vagas?/i);
  if (mV) out.vagas = parseInt(mV[1], 10);

  // Neighborhood & City from standard Brazilian listing title ("em Vila Assunção, Santo André por R$")
  const mLoc = cleanTitle.match(/\bem\s+([A-ZÁÉÍÓÚÂÊÔÃÕÇa-záéíóúâêôãõç\s'-]{3,38}),\s*([A-ZÁÉÍÓÚÂÊÔÃÕÇa-záéíóúâêôãõç\s'-]{3,30})(?:\s+por\s+R\$|\s*[-|]|$)/);
  if (mLoc) {
    out.bairro = mLoc[1].trim();
    out.cidade = mLoc[2].trim();
  }

  // "Apartamento na Avenida Portugal, 740, Centro em Santo André por R$ ..."
  const mEnd = metaText.match(/\bn[ao]\s+((?:Av|Rua|R\.|Alameda|Al\.|Travessa|Pra[çc]a|Estrada)[^,\n]{2,50}),\s*(\d{1,5}|s\/n),\s*([^,\n]{3,40}?)\s+em\s+([^,\n]{3,30}?)\s+por\s+R\$/i);
  if (mEnd) {
    out.end = `${mEnd[1].trim()}, ${mEnd[2]}`;
    out.bairro = mEnd[3].trim();
    out.cidade = mEnd[4].trim();
  }

  // "Rua dos Coqueiros, 120 - Vila Assunção, Santo André"
  if (!out.bairro) {
    const mBairro = fullText.match(/(?:^|[,\n–|·•-]|\bem\s)\s*([A-ZÁÉÍÓÚÂÊÔÃÕÇ][^,\n|·•–\d-]{2,38}?)\s*(?:,|-|–)\s*(Santo\s+Andr[ée]|S[ãa]o\s+Bernardo\s+do\s+Campo|S[ãa]o\s+Caetano\s+do\s+Sul|S[ãa]o\s+Paulo)(?![a-zà-ÿ])/);
    if (mBairro && !/^(?:rua|av|avenida|alameda|travessa|r\.)\b/i.test(mBairro[1])) { out.bairro = mBairro[1].trim(); out.cidade = mBairro[2].replace(/\s+/g, ' ').trim(); }
  }

  if (/mobiliad[oa]/i.test(metaText)) out.hasFurniture = true;
  if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
    out.photos = [{ src: imageUrl, label: 'Destaque' }];
  }
  return (out.preco || out.area) ? out : null;
}

function arkMergeExtracted(primary, secondary) {
  if (!primary && !secondary) return null;
  if (!primary) return secondary;
  if (!secondary) return primary;
  const out = { ...secondary, ...primary };
  ['preco', 'area', 'areaMax', 'est', 'condMes', 'iptuMes', 'quartos', 'suites', 'banheiros', 'vagas', 'condName', 'end', 'bairro', 'cidade', 'lat', 'lng', 'tipo'].forEach(k => {
    if (primary[k] === undefined || primary[k] === null || primary[k] === '' || primary[k] === 0) {
      if (secondary[k] !== undefined && secondary[k] !== null && secondary[k] !== '' && secondary[k] !== 0) {
        out[k] = secondary[k];
      }
    }
  });
  if ((!out.photos || !out.photos.length) && Array.isArray(secondary.photos) && secondary.photos.length) {
    out.photos = secondary.photos;
  }
  return out;
}

async function arkFetchWithTimeout(url, opts = {}, timeoutMs = 10000) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const resp = await fetch(url, ctrl ? { ...opts, signal: ctrl.signal } : opts);
    return resp;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* --- LAYER 2: MICROLINK STRUCTURED EXTRACTOR (CORS *, WORKS NATIVELY ON GITHUB PAGES) --- */
async function arkFetchViaMicrolink(normalizedUrl, { prerender = false } = {}) {
  const enc = encodeURIComponent(normalizedUrl);
  const qs = [
    `url=${enc}`,
    `prerender=${prerender ? 'true' : 'false'}`,
    'meta=true',
    'data.next.selector=%23__NEXT_DATA__',
    'data.ld.selector=script%5Btype%3D%22application%2Fld%2Bjson%22%5D',
    'data.body.selector=main'
  ].join('&');
  const endpoint = `https://api.microlink.io/?${qs}`;
  const resp = await arkFetchWithTimeout(endpoint, { method: 'GET' }, prerender ? 14000 : 10000);
  if (!resp.ok) return { ok: false, status: resp.status, extracted: null };
  const payload = await resp.json();
  if (!payload || payload.status !== 'success' || !payload.data) {
    return { ok: false, status: resp.status, extracted: null };
  }
  const d = payload.data;
  const expectedId = arkExtractExpectedListingId(normalizedUrl);
  const pNext = d.next ? arkParseNextDataJson(d.next, expectedId, normalizedUrl) : null;
  const pLd = d.ld ? arkParseJsonLd(d.ld) : null;
  const pMeta = arkParseMetaAndText(d.title, d.description, d.body, d.image?.url);

  let merged = arkMergeExtracted(pNext, pLd);
  merged = arkMergeExtracted(merged, pMeta);
  if (merged && d.image?.url && (!merged.photos || !merged.photos.length)) {
    merged.photos = [{ src: d.image.url, label: 'Destaque' }];
  }
  return { ok: true, status: 200, extracted: merged };
}

/* --- LAYER 3: PUBLIC CORS HTML PROXY FALLBACK --- */
async function arkFetchViaCorsHtmlFallback(normalizedUrl) {
  const enc = encodeURIComponent(normalizedUrl);
  const proxies = [
    `https://api.allorigins.win/raw?url=${enc}`,
    `https://api.codetabs.com/v1/proxy?quest=${enc}`,
    `https://corsproxy.org/?${enc}`
  ];
  const expectedId = arkExtractExpectedListingId(normalizedUrl);

  const lerDe = async (pu) => {
    const resp = await arkFetchWithTimeout(pu, { method: 'GET' }, 12000);
    if (!resp.ok) throw new Error('sem resposta');
    const ext = arkExtrairDeHtml(await resp.text(), expectedId, normalizedUrl);
    if (!ext) throw new Error('sem dados');
    if (!ext.preco || !ext.area) { parcial = arkMergeExtracted(parcial, ext); throw new Error('incompleto'); }
    return ext;
  };
  let parcial = null;
  // Todas ao mesmo tempo: uma rota lenta ou fora do ar não segura as outras
  try { return await Promise.any(proxies.map(lerDe)); } catch (_) { return parcial; }
}

function arkExtrairDeHtml(html, expectedId, url) {
  if (!html || html.length < 400) return null;
  const mNext = html.match(/<script\s+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  const pNext = mNext ? arkParseNextDataJson(mNext[1], expectedId, url) : null;
  const ldMatches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
  const pLd = ldMatches.length ? arkParseJsonLd(ldMatches) : null;
  const meta = (nome) => {
    const tag = (html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${nome}["'][^>]*>`, 'i')) || [])[0] || '';
    const c = tag.match(/content=(["'])([\s\S]*?)\1/i);
    return c ? c[2] : '';
  };
  const mTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pMeta = arkParseMetaAndText(mTitle ? mTitle[1] : '', meta('description') || meta('og:description'), html, meta('og:image'));
  return arkMergeExtracted(arkMergeExtracted(pNext, pLd), pMeta);
}

/* --- BUILD FULL ARK PROPERTY OBJECT FROM LIVE EXTRACTED DATA --- */
function buildArkPropertyFromLiveExtract(normalizedUrl, ext) {
  const fallback = typeof resolveUrlInBrowser === 'function' ? resolveUrlInBrowser(normalizedUrl) : null;
  if (!ext || (!ext.preco && !ext.area)) return fallback;

  const normText = `${ext.bairro || ''} ${ext.cidade || ''} ${normalizedUrl}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Match Santo André neighborhood or 30 Brazilian regional markets
  let matchedBairro = null;
  let matchedRegion = null;
  const isSantoAndre = normText.includes('santo andre') || normText.includes('santo-andre');

  if (typeof DATA !== 'undefined' && Array.isArray(DATA?.bairros)) {
    matchedBairro = [...DATA.bairros]
      .sort((a, b) => b.slug.length - a.slug.length)
      .find(b => {
        const bn = (b.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return normText.includes(b.slug) || (bn.length >= 4 && normText.includes(bn));
      });
  }
  if (!isSantoAndre && typeof REGIONAL_CLIENT_MARKETS !== 'undefined' && Array.isArray(REGIONAL_CLIENT_MARKETS)) {
    matchedRegion = REGIONAL_CLIENT_MARKETS.find(rm => rm.tokens.some(t => normText.includes(t)));
  }

  const slug = matchedBairro?.slug || matchedRegion?.slug || fallback?.slug || 'jardim';
  const bObj = typeof getBairro === 'function' ? getBairro(slug) : { slug, name: ext.bairro || 'Região', pm2: 8500, alug: 42 };
  const area = ext.area || fallback?.m2Min || 60;
  const preco = ext.preco || fallback?.preco || Math.round(((matchedRegion?.pm2 || bObj.pm2Ref || bObj.pm2) * area) / 1000) * 1000;
  const portal = (typeof inferHintClient === 'function' ? inferHintClient(normalizedUrl).portal : '') || fallback?._detectedPortal || 'Portal';
  const listingId = ext.id || arkExtractExpectedListingId(normalizedUrl);
  const bairroLabel = ext.bairro || matchedBairro?.name || matchedRegion?.bairro || bObj.name;
  const cidadeLabel = ext.cidade || (matchedBairro && isSantoAndre ? 'Santo André' : (matchedRegion?.cidade || fallback?.cidade || 'Santo André'));
  const quartos = ext.quartos || fallback?._detectedQuartos || (area <= 46 ? 1 : area <= 78 ? 2 : 3);
  const tipo = ext.tipo || 'Apartamento';
  const titleName = ext.end && !ext.condName && ext.areaMax
    ? `${tipo} · ${ext.end}`
    : ext.condName
    ? `${ext.condName} · ${bairroLabel}`
    : `${tipo} ${quartos}q · ${bairroLabel}`;

  const prop = buildCustomPropertyFromManual({
    nome: titleName,
    slug,
    preco,
    area,
    condMes: (ext.condMes !== null && ext.condMes !== undefined) ? ext.condMes : undefined,
    iptuMes: (ext.iptuMes !== null && ext.iptuMes !== undefined) ? ext.iptuMes : undefined,
    alugMes: matchedRegion ? Math.round(matchedRegion.alug * area) : undefined,
    est: ext.est || fallback?.est || 'pronto',
    url: normalizedUrl,
    vagas: ext.vagas !== null && ext.vagas !== undefined ? ext.vagas : undefined,
    end: ext.end || `${bairroLabel}, ${cidadeLabel}`,
    constName: `${portal}${listingId ? ' #' + listingId : ''}`,
    pad: `${quartos}q${ext.suites ? ' (' + ext.suites + ' suíte)' : ''} · ${area} m² · ${portal}`,
    hasArmarios: !!ext.hasFurniture
  });

  prop.cidade = cidadeLabel;
  prop.bairro = bairroLabel;
  if (ext.lat && ext.lng) {
    prop.lat = ext.lat;
    prop.lng = ext.lng;
    prop.geo = 'anuncio';
  } else if (matchedRegion && matchedRegion.lat && matchedRegion.lng) {
    prop.lat = matchedRegion.lat;
    prop.lng = matchedRegion.lng;
  }
  if (matchedRegion && !isSantoAndre) {
    prop.regMed = (matchedRegion.pm2Ref || matchedRegion.pm2);
    prop.delta = Number((((prop.pm2 - (matchedRegion.pm2Ref || matchedRegion.pm2)) / (matchedRegion.pm2Ref || matchedRegion.pm2)) * 100).toFixed(1));
    prop.near = [[matchedRegion.st_m, matchedRegion.st, 'Mobilidade · Eixo Urbano']];
  }

  const coreVerified = !!(ext.preco && ext.area);
  if (prop.qa) {
    if (listingId) prop.qa.id = listingId;
    prop.qa.source = portal;
    prop.qa.verified = coreVerified;
    prop.qa.needsConfirmation = !coreVerified;
    prop.qa.quartos = quartos;
    if (ext.suites) prop.qa.suites = ext.suites;
    if (ext.banheiros) prop.qa.banheiros = ext.banheiros;
    if (ext.vagas !== null && ext.vagas !== undefined) prop.qa.vagas = ext.vagas;
    if (matchedRegion && matchedRegion.itbi) prop.qa.itbiRate = matchedRegion.itbi;
    if (Array.isArray(ext.photos) && ext.photos.length) {
      prop.qa.photos = ext.photos;
    }
    prop.qa.extractedFields = {
      preco: ext.preco ? 'real' : 'estimado',
      area: ext.area ? 'real' : 'estimado',
      condominio: (ext.condMes !== null && ext.condMes !== undefined) ? 'real' : 'estimado',
      iptu: (ext.iptuMes !== null && ext.iptuMes !== undefined) ? 'real' : 'estimado',
      vagas: (ext.vagas !== null && ext.vagas !== undefined) ? 'real' : 'estimado',
      endereco: ext.end ? 'real' : 'estimado',
      entorno: 'estimado'
    };
  }
  if (ext.vagas !== null && ext.vagas !== undefined) prop.vagas = ext.vagas;
  prop.quartos = quartos;
  if (ext.areaMax) prop._faixaArea = [area, ext.areaMax];
  if (!matchedBairro && !matchedRegion) prop._bairroIncerto = true;
  prop._dataOrigin = coreVerified ? 'live_extracted' : 'partial_extracted';
  prop._needsConfirmation = !coreVerified;
  prop._extractEngine = ext.sourceEngine || 'browser_live';
  return ArkRegras.limparImovel(prop);
}

/* --- MASTER MULTI-LAYER AUTO-EXTRACTOR (ZERO BLOCKING MODAL) --- */
async function extractLiveListingForArk(rawUrl, onProgress) {
  const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl.trim() : 'https://' + rawUrl.trim();
  const report = (pct, title) => { if (typeof onProgress === 'function') onProgress(pct, title); };

  // Layer 0: Exact catalog match or 24h local cache
  const catalogMatch = typeof resolveUrlInBrowser === 'function' ? resolveUrlInBrowser(normalizedUrl) : null;
  if (catalogMatch && typeof isPropertyCoreVerified === 'function' && isPropertyCoreVerified(catalogMatch)) {
    report(100, 'Imóvel encontrado no catálogo.');
    return { prop: catalogMatch, source: 'catalog_verified' };
  }

  const cachedExt = arkLoadCachedLiveListing(normalizedUrl);
  if (cachedExt) {
    report(90, 'Recuperando a última leitura...');
    const prop = buildArkPropertyFromLiveExtract(normalizedUrl, cachedExt);
    if (prop) return { prop, source: 'browser_cache' };
  }

  // Layer 1: Dedicated Ark API (/api/analyze-url) if running locally or configured via ?api=
  let parcialApi = null;
  const apiBase = typeof getArkApiBase === 'function' ? getArkApiBase() : null;
  if (apiBase !== null) {
    report(38, 'Lendo o anúncio...');
    try {
      const resp = await arkFetchWithTimeout(apiBase + '/api/analyze-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Ark-Visitor': arkVisitanteId() },
        body: JSON.stringify({ url: normalizedUrl, goal: typeof intakeGoal !== 'undefined' ? intakeGoal : 'moradia' })
      }, 80000);
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.ok && data.property) {
          const p = ArkRegras.limparImovel(data.property);
          const lido = data.verified !== false;
          p._dataOrigin = lido ? 'live_extracted' : 'partial_extracted';
          p._needsConfirmation = !lido;
          if (p.qa) p.qa.needsConfirmation = !lido;
          if (lido) { report(100, 'Dados extraídos com sucesso!'); return { prop: p, source: 'ark_api' }; }
          parcialApi = p;
        }
      }
    } catch (_) {}
  }

  // Layer 2A: Microlink Fast SSR + __NEXT_DATA__ + JSON-LD + Main HTML
  report(52, 'Lendo anúncio ao vivo (preço, m², condomínio e fotos)...');
  let bestExt = null;
  try {
    const mlFast = await arkFetchViaMicrolink(normalizedUrl, { prerender: false });
    if (mlFast.extracted) bestExt = mlFast.extracted;
    if (bestExt && bestExt.preco && bestExt.area) {
      arkSaveCachedLiveListing(normalizedUrl, bestExt);
      report(100, 'Preço e área lidos do anúncio.');
      return { prop: buildArkPropertyFromLiveExtract(normalizedUrl, bestExt), source: 'microlink_ssr' };
    }

    // Layer 2B: If fast SSR succeeded (200) without price/area (JS-rendered SPA), retry with headless prerender
    if (mlFast.ok && (!bestExt || !bestExt.preco || !bestExt.area)) {
      report(72, 'Renderizando página dinâmica do portal...');
      const mlJs = await arkFetchViaMicrolink(normalizedUrl, { prerender: true });
      if (mlJs.extracted) bestExt = arkMergeExtracted(mlJs.extracted, bestExt);
      if (bestExt && bestExt.preco && bestExt.area) {
        arkSaveCachedLiveListing(normalizedUrl, bestExt);
        report(100, 'Preço e área lidos do anúncio.');
        return { prop: buildArkPropertyFromLiveExtract(normalizedUrl, bestExt), source: 'microlink_prerender' };
      }
    }
  } catch (_) {}

  // Layer 3: Public CORS HTML proxy fallback
  report(84, 'Consultando rota alternativa de leitura do anúncio...');
  try {
    const proxyExt = await arkFetchViaCorsHtmlFallback(normalizedUrl);
    if (proxyExt) bestExt = arkMergeExtracted(proxyExt, bestExt);
    if (bestExt && bestExt.preco && bestExt.area) {
      arkSaveCachedLiveListing(normalizedUrl, bestExt);
      report(100, 'Preço e área lidos do anúncio.');
      return { prop: buildArkPropertyFromLiveExtract(normalizedUrl, bestExt), source: 'cors_proxy' };
    }
  } catch (_) {}

  // Layer 4: Best-effort direct open (NEVER block user with mandatory manual modal!)
  if (parcialApi && !(bestExt && (bestExt.preco || bestExt.area))) return { prop: parcialApi, source: 'ark_api_parcial' };
  bestExt = arkMergeExtracted(bestExt, arkLerUrl(normalizedUrl));
  report(100, 'Abrindo diagnóstico...');
  const finalProp = bestExt
    ? buildArkPropertyFromLiveExtract(normalizedUrl, bestExt)
    : catalogMatch;
  return { prop: finalProp, source: bestExt ? 'partial_live' : 'url_fallback' };
}

/* --- v23.0 BOOKMARKLET 1-CLIQUE (ZAP, VIVAREAL, OLX, QUINTOANDAR — 0% BLOQUEIO WAF) --- */
function arkBuildBookmarkletHref() {
  const arkOrigin = (location.protocol.startsWith('http') && !location.hostname.includes('127.0.0.1') && !location.hostname.includes('localhost'))
    ? `${location.origin}${location.pathname}`
    : 'https://vinimiraglia.github.io/ark-platform/';

  // O botão só recolhe a página que a pessoa está vendo; quem interpreta é o leitor do site.
  // Assim, melhorar a leitura não exige instalar o botão de novo.
  const fnBody = `(function(){
    var d=document,m=function(q){return (d.querySelector(q)||{}).content||'';},
    ld=[].map.call(d.querySelectorAll('script[type="application/ld+json"]'),function(s){return s.textContent;}).filter(function(x){return x.length<9000;}).slice(0,4),
    o={v:2,url:location.href,title:d.title||'',desc:m('meta[name=description],meta[property="og:description"]'),img:m('meta[property="og:image"]'),texto:(d.body?d.body.innerText:'').slice(0,9500),ld:ld},
    b64=btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');
    location.href=${JSON.stringify(arkOrigin)}+'#ark_import='+b64;
  })();`;
  return 'javascript:' + fnBody.replace(/\s*\n\s*/g, '');
}

function tryImportBookmarkletHash() {
  if (!location.hash || !location.hash.startsWith('#ark_import=')) return false;
  try {
    let b64 = location.hash.slice('#ark_import='.length).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const raw = decodeURIComponent(escape(atob(b64)));
    const obj = JSON.parse(raw);
    if (!obj || !obj.url) return false;

    const ext = {
      id: arkExtractExpectedListingId(obj.url),
      preco: Number(obj.preco) || 0,
      area: Number(obj.area) || 0,
      condMes: obj.condMes !== undefined ? Number(obj.condMes) : null,
      iptuMes: obj.iptuMes !== undefined ? Number(obj.iptuMes) : null,
      quartos: Number(obj.quartos) || null,
      vagas: obj.vagas !== undefined && obj.vagas !== null ? Number(obj.vagas) : null,
      condName: obj.condName || '',
      end: obj.end || '',
      bairro: obj.bairro || '',
      cidade: obj.cidade || '',
      lat: Number(obj.lat) || null,
      lng: Number(obj.lng) || null,
      photos: obj.img ? [{ src: obj.img, label: 'Destaque' }] : [],
      sourceEngine: 'bookmarklet_dom'
    };

    // Fallback parse from title if preco/area missing
    const daPagina = arkMergeExtracted(obj.ld ? arkParseJsonLd(obj.ld) : null, arkParseMetaAndText(obj.title, obj.desc, obj.texto, obj.img));
    if (daPagina) Object.assign(ext, arkMergeExtracted(ext, daPagina));
    Object.assign(ext, arkMergeExtracted(ext, arkLerUrl(obj.url)));

    if (ext.preco && ext.area) arkSaveCachedLiveListing(obj.url, ext);
    const prop = buildArkPropertyFromLiveExtract(obj.url, ext);
    if (!prop) return false;

    if (isPropertyCoreVerified(prop) && typeof DATA !== 'undefined' && Array.isArray(DATA?.emps)) {
      DATA.emps.unshift(prop);
      if (typeof enrichDerived === 'function') enrichDerived();
    }
    if (history.replaceState) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (_) {}
    }
    if (typeof showToast === 'function') showToast('Anúncio importado do seu navegador.');
    if (typeof runOrchestrationAndOpen === 'function') runOrchestrationAndOpen(prop);
    return true;
  } catch (_) {
    return false;
  }
}

function openArkBookmarkletModal() {
  let modal = document.getElementById('ark-bookmarklet-modal');
  const href = arkBuildBookmarkletHref();
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'ark-bookmarklet-modal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:95;background:rgba(0,0,0,0.52);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:20px;';
    modal.onclick = (ev) => { if (ev.target === modal) closeArkBookmarkletModal(); };
    document.body.appendChild(modal);
  }
  modal.innerHTML = `
    <div style="background:#FFFFFF;border-radius:22px;max-width:520px;width:100%;padding:26px 28px;box-shadow:0 24px 64px rgba(0,0,0,0.28);border:1px solid #EBEBEB;color:#222222;" class="space-y-4">
      <div class="flex items-start justify-between gap-3">
        <div>
          <div class="text-[11px] font-bold uppercase tracking-wider text-[#6A6A6A]">Direto da página aberta</div>
          <h3 class="text-[20px] font-semibold text-[#111111] tracking-[-0.02em] mt-0.5">Botão Analisar na Ark</h3>
        </div>
        <button type="button" onclick="closeArkBookmarkletModal()" class="w-8 h-8 rounded-full bg-[#F5F5F5] hover:bg-[#EBEBEB] text-[#111111] flex items-center justify-center cursor-pointer" aria-label="Fechar">✕</button>
      </div>
      <p class="text-[13.5px] text-[#484848] leading-relaxed">
        Portais como ZAP Imóveis, VivaReal e OLX bloqueiam leitores externos por firewall. Arraste o botão abaixo para a sua <strong>barra de favoritos</strong> e clique nele sempre que estiver com um anúncio aberto: a Ark lê 100% dos dados direto da página!
      </p>
      <div class="p-4 rounded-2xl bg-[#F7F7F7] border border-[#E5E5E5] flex flex-col sm:flex-row items-center justify-between gap-3">
        <a id="ark-bm-drag-link" href="${href.replace(/"/g, '&quot;')}" onclick="event.preventDefault(); showToast('Arraste este botão para a barra de favoritos do navegador!');"
          class="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#111111] text-[#FFFFFF] text-[13px] font-semibold shadow-sm cursor-grab active:cursor-grabbing no-underline">
          <span>▲ Analisar na Ark</span>
        </a>
        <span class="text-[12px] text-[#6A6A6A]">← Arraste para a barra de favoritos</span>
      </div>
      <div class="flex items-center justify-between gap-2 pt-2 border-t border-[#EBEBEB] flex-wrap">
        <button type="button" onclick="copyArkBookmarkletCode()" class="ark-pill-dark px-4 py-2 text-[12.5px]">Copiar código manualmente</button>
        <button type="button" onclick="closeArkBookmarkletModal()" class="ark-pill-white px-4 py-2 text-[12.5px]">Entendi</button>
      </div>
    </div>
  `;
  modal.classList.remove('hidden');
}

function closeArkBookmarkletModal() {
  const modal = document.getElementById('ark-bookmarklet-modal');
  if (modal) modal.remove();
}

function copyArkBookmarkletCode() {
  const href = arkBuildBookmarkletHref();
  navigator.clipboard?.writeText(href)
    .then(() => { if (typeof showToast === 'function') showToast('Código do Bookmarklet copiado! Crie um favorito e cole na URL.'); })
    .catch(() => { if (typeof showToast === 'function') showToast('Arraste o botão preto direto para a barra de favoritos.'); });
}


/* --- PRINT DO ANÚNCIO: lido no próprio aparelho, sem enviar a imagem a ninguém --- */
let _arkOcr = null;
function arkCarregarOcr(aviso) {
  if (_arkOcr) return _arkOcr;
  const base = new URL('assets/ocr/', document.baseURI).href;
  _arkOcr = new Promise((ok, erro) => {
    if (window.Tesseract) return ok();
    const s = document.createElement('script');
    s.src = base + 'tesseract.min.js'; s.onload = ok; s.onerror = () => erro(new Error('leitor indisponível'));
    document.head.appendChild(s);
  }).then(() => window.Tesseract.createWorker('por', 1, {
    workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.wasm.js', langPath: base, workerBlobURL: false,
    logger: m => { if (m.status === 'recognizing text' && _arkOcr.aviso) _arkOcr.aviso(Math.round(m.progress * 100)); }
  }));
  _arkOcr.catch(() => { _arkOcr = null; });
  return _arkOcr;
}

async function arkLerPrints(arquivos, aviso) {
  const p = arkCarregarOcr();
  p.aviso = aviso;
  const leitor = await p;
  const textos = [];
  for (const f of [...arquivos].slice(0, 5)) {
    const img = await createImageBitmap(f);
    // Prints de celular chegam a 1290 px de largura; abaixo de 1000 px o texto pequeno se perde
    const k = Math.min(2, Math.max(1, 1200 / img.width), 6000 / img.height);
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    textos.push((await leitor.recognize(c)).data.text);
  }
  return textos.join('\n');
}
