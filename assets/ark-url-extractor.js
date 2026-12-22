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
  const cleanTitle = String(title || '').replace(/\u00a0/g, ' ');
  const cleanDesc = String(description || '').replace(/\u00a0/g, ' ');
  const cleanBody = arkStripHtmlToText(bodyHtml || '');
  const metaText = `${cleanTitle}\n${cleanDesc}`;
  const fullText = `${metaText}\n${cleanBody.slice(0, 16000)}`;

  const out = { sourceEngine: 'meta_html' };

  // Price: prioritize explicit sale price patterns in title/meta first, then body
  const pricePatterns = [
    /(?:valor\s+do\s+im[óo]vel|pre[çc]o\s+de\s+venda|venda|comprar)\s*[:\-]?\s*R\$\s*([\d.]{5,11}(?:,\d{2})?)/i,
    /por\s+R\$\s*([\d.]{5,11}(?:,\d{2})?)/i,
    /R\$\s*([\d.]{6,11}(?:,\d{2})?)/i
  ];
  for (const rx of pricePatterns) {
    const m = metaText.match(rx) || fullText.match(rx);
    if (m) {
      const p = arkParseBrMoney(m[1]);
      if (p >= 65000 && p <= 90000000) { out.preco = p; break; }
    }
  }

  // Area: prioritize metaText first (avoids grabbing similar listing area in footer)
  const mArea = metaText.match(/(\d{2,4})\s*m[²2](?![a-zA-Z0-9])/i)
    || fullText.match(/(?:[áa]rea\s*(?:[úu]til|privativa|total)?\s*[:\-]?\s*)?(\d{2,4})\s*m[²2](?![a-zA-Z0-9])/i);
  if (mArea) {
    const a = parseInt(mArea[1], 10);
    if (a >= 15 && a <= 3500) out.area = a;
  }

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
  ['preco', 'area', 'condMes', 'iptuMes', 'quartos', 'suites', 'banheiros', 'vagas', 'condName', 'end', 'bairro', 'cidade', 'lat', 'lng', 'tipo'].forEach(k => {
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

  for (const pu of proxies) {
    try {
      const resp = await arkFetchWithTimeout(pu, { method: 'GET' }, 7500);
      if (!resp.ok) continue;
      const html = await resp.text();
      if (!html || html.length < 400) continue;

      const mNext = html.match(/<script\s+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
      const pNext = mNext ? arkParseNextDataJson(mNext[1], expectedId, normalizedUrl) : null;

      const ldMatches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
      const pLd = ldMatches.length ? arkParseJsonLd(ldMatches) : null;

      const mTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const mDesc = html.match(/<meta[^>]+(?:name=["']description["']|property=["']og:description["'])[^>]+content=["']([^"']+)["']/i);
      const mImg = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
      const pMeta = arkParseMetaAndText(mTitle ? mTitle[1] : '', mDesc ? mDesc[1] : '', html, mImg ? mImg[1] : '');

      let merged = arkMergeExtracted(pNext, pLd);
      merged = arkMergeExtracted(merged, pMeta);
      if (merged && merged.preco && merged.area) return merged;
    } catch (_) {}
  }
  return null;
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
  const titleName = ext.condName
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
      entorno: 'estimado'
    };
  }
  if (ext.vagas !== null && ext.vagas !== undefined) prop.vagas = ext.vagas;
  prop.quartos = quartos;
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
  const apiBase = typeof getArkApiBase === 'function' ? getArkApiBase() : null;
  if (apiBase !== null) {
    report(38, 'Lendo o anúncio...');
    try {
      const resp = await arkFetchWithTimeout(apiBase + '/api/analyze-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Ark-Visitor': arkVisitanteId() },
        body: JSON.stringify({ url: normalizedUrl, goal: typeof intakeGoal !== 'undefined' ? intakeGoal : 'moradia' })
      }, 12000);
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.ok && data.property) {
          const p = ArkRegras.limparImovel(data.property);
          const lido = data.verified !== false;
          p._dataOrigin = lido ? 'live_extracted' : 'partial_extracted';
          p._needsConfirmation = !lido;
          if (p.qa) p.qa.needsConfirmation = !lido;
          report(100, 'Dados extraídos com sucesso!');
          return { prop: p, source: 'ark_api' };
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

  // Compact self-contained DOM extractor executed directly inside the user's open listing tab
  const fnBody = `(function(){
    var d=document,u=location.href,t=(d.title||'').replace(/\\u00a0/g,' '),
    ds=(d.querySelector('meta[name=description],meta[property="og:description"]')||{}).content||'',
    im=(d.querySelector('meta[property="og:image"]')||{}).content||'',
    tx=(t+'\\n'+ds+'\\n'+(d.body?d.body.innerText:'').slice(0,9500)).replace(/\\u00a0/g,' '),
    pm=function(s){if(!s)return 0;var c=String(s).replace(/[^\\d.,]/g,'').replace(/,\\d{2}$/,'').replace(/[.,]/g,'');return parseInt(c,10)||0;},
    o={url:u,title:t,img:im};
    try{
      var nd=window.__NEXT_DATA__||JSON.parse((d.getElementById('__NEXT_DATA__')||{}).textContent||'null');
      var h=nd&&nd.props&&nd.props.pageProps&&((nd.props.pageProps.initialState&&nd.props.pageProps.initialState.house&&(nd.props.pageProps.initialState.house.houseInfo||nd.props.pageProps.initialState.house))||nd.props.pageProps.listing||nd.props.pageProps.property);
      if(h){
        o.preco=Number(h.salePrice||h.forSalePrice||h.price||0)||0;
        o.area=Number(h.area||h.usableArea||0)||0;
        if(h.condoPrice!=null)o.condMes=Math.round(Number(h.condoPrice));
        if(h.iptu!=null)o.iptuMes=Math.round(Number(h.iptu));
        if(h.bedrooms)o.quartos=Number(h.bedrooms);
        if(h.parkingSpaces!=null)o.vagas=Number(h.parkingSpaces);
        if(h.condominium&&h.condominium.name)o.condName=h.condominium.name;
        if(h.address){o.bairro=h.address.neighborhood||h.address.neighbourhood||'';o.cidade=h.address.city||'';o.end=[h.address.street,h.address.number].filter(Boolean).join(', ');if(h.address.lat)o.lat=Number(h.address.lat);if(h.address.lng||h.address.lon)o.lng=Number(h.address.lng||h.address.lon);}
      }
    }catch(e){}
    if(!o.preco){var mp=tx.match(/(?:valor do im[óo]vel|pre[çc]o|venda|comprar|por)\\s*[:\\-]?\\s*R\\$\\s*([\\d.]{5,11}(?:,\\d{2})?)/i)||tx.match(/R\\$\\s*([\\d.]{6,11}(?:,\\d{2})?)/i);if(mp){var v=pm(mp[1]);if(v>=60000&&v<=90000000)o.preco=v;}}
    if(!o.area){var ma=tx.match(/(\\d{2,4})\\s*m[²2](?![a-z0-9])/i);if(ma)o.area=parseInt(ma[1],10);}
    if(o.condMes==null){var mc=tx.match(/condom[ií]nio[^\\dR$]{0,16}R\\$\\s*([\\d.]{2,7})/i);if(mc)o.condMes=pm(mc[1]);}
    if(o.iptuMes==null){var mi=tx.match(/IPTU[^\\dR$]{0,16}(?:12x\\s*)?R\\$\\s*([\\d.]{2,7})/i);if(mi){var iv=pm(mi[1]);o.iptuMes=iv>1400?Math.round(iv/12):iv;}}
    if(!o.quartos){var mq=tx.match(/(\\d)\\s*(?:quartos?|dorms?)/i);if(mq)o.quartos=parseInt(mq[1],10);}
    if(o.vagas==null){var mv=tx.match(/(\\d)\\s*vagas?/i);if(mv)o.vagas=parseInt(mv[1],10);}
    var b64=btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');
    window.open(${JSON.stringify(arkOrigin)}+'#ark_import='+b64,'_blank');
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
    if ((!ext.preco || !ext.area) && obj.title) {
      const mExt = arkParseMetaAndText(obj.title, '', '', obj.img);
      if (mExt) Object.assign(ext, arkMergeExtracted(ext, mExt));
    }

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
          <div class="text-[11px] font-bold uppercase tracking-wider text-[#6A6A6A]">Extração 100% sem bloqueio</div>
          <h3 class="text-[20px] font-semibold text-[#111111] tracking-[-0.02em] mt-0.5">Botão 1-Clique (ZAP, VivaReal, OLX)</h3>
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

