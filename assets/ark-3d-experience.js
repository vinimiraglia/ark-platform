/* ============ ARK v18.0 — APPLE MAPS iOS 27 LIQUID GLASS & DETAILED CITY EXPERIENCE + REGIONAL ANALYSIS ============ */

const ARK3D_POI_CATS = {
  school:      { label: 'Escolas',       singular: 'Escola',       color: '#FF9500', hex: 0xff9500, cp: '1f3eb', fb: '🏫' },
  gym:         { label: 'Academias',     singular: 'Academia',     color: '#007AFF', hex: 0x007aff, cp: '1f4aa', fb: '💪' },
  supermarket: { label: 'Supermercados', singular: 'Supermercado', color: '#34C759', hex: 0x34c759, cp: '1f6d2', fb: '🛒' },
  mall:        { label: 'Shoppings',     singular: 'Shopping',     color: '#AF52DE', hex: 0xaf52de, cp: '1f6cd', fb: '🛍️' },
  hospital:    { label: 'Hospitais',     singular: 'Hospital',     color: '#FF3B30', hex: 0xff3b30, cp: '1f3e5', fb: '🏥' }
};
const ARK3D_POI_CAT_ORDER = ['school', 'gym', 'supermarket', 'mall', 'hospital'];

const ark3d = {
  loadingThree: null,
  raf: 0,
  renderer: null,
  scene: null,
  camera: null,
  container: null,
  emp: null,
  places: [],
  regionalCatalogStats: null,
  activePlaceId: null,
  activeCategory: 'all',
  skyMode: 'day', // 'day' | 'sunset' | 'night' | 'rain' — Apple Maps iOS 27 sunlit daylight default
  // Camera orbit state (zoomed-out panoramic regional Apple Maps 3D default)
  yaw: 0.64,
  pitch: 0.72,
  dist: 122,
  target: { x: 0, y: 1.8, z: 0 },
  anim: null,
  dragging: false,
  moved: false,
  lastX: 0,
  lastY: 0,
  // Dynamic scene refs for Day / Sunset / Night / Rain
  lights: {},
  emissiveMats: [],
  lampLights: [],
  warmGlowPlanes: [],
  headlightCones: [],
  cityMaterials: {},
  waterTextures: [],
  movingCars: [],
  clouds: [],
  rainSystem: null,
  skyDomeMat: null,
  resizeObs: null,
  keyHandler: null,
  tourPlaying: false,
  tourTimer: null,
  flyover: false,
  solarHour: 9.5,
  solarOpen: false,
  showWalkRings: false,
  walkRingsGroup: null,
  activeRouteGroup: null,
  activeRouteCurve: null,
  activeRouteBeads: [],
  syntheticCityGroup: null,
  realOSMGroup: null,
  regionalPOIGroup: null,
  regionalBeacons: [],
  poiCatalogPromise: null,
  osmAbort: null,
  poiAbort: null,
  osmRealCount: 0,
  sharedCityAssets: null,
  overview: { yaw: 0.64, pitch: 0.72, dist: 122, target: { x: 0, y: 1.8, z: 0 } }
};

function ensureThreeLoaded() {
  if (typeof window.THREE !== 'undefined') return Promise.resolve(window.THREE);
  if (ark3d.loadingThree) return ark3d.loadingThree;
  ark3d.loadingThree = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    const src = typeof arkAssetSrc === 'function' ? arkAssetSrc('assets/three.min.js') : 'assets/three.min.js';
    s.src = src + '?v=13.0';
    s.async = true;
    s.onload = () => (window.THREE ? resolve(window.THREE) : reject(new Error('THREE unavailable')));
    s.onerror = () => reject(new Error('Falha ao carregar Three.js'));
    document.head.appendChild(s);
  });
  return ark3d.loadingThree;
}

function ark3dHash(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function ark3dEase(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/* --- PROCEDURAL APPLE MAPS / ANYWHERE TEXTURES --- */
function makeSoftAOTexture(T, shape = 'rect') {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  if (shape === 'circle') {
    const g = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
    g.addColorStop(0, 'rgba(18, 26, 40, 0.42)');
    g.addColorStop(0.55, 'rgba(18, 26, 40, 0.20)');
    g.addColorStop(1, 'rgba(18, 26, 40, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  } else {
    const pad = 18;
    ctx.shadowColor = 'rgba(16, 22, 36, 0.55)';
    ctx.shadowBlur = 22;
    ctx.fillStyle = 'rgba(16, 22, 36, 0.36)';
    ctx.fillRect(pad, pad, 128 - pad * 2, 128 - pad * 2);
  }
  return new T.CanvasTexture(c);
}

function makeWarmPoolGlowTexture(T, hexRgb = '255, 190, 102') {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, `rgba(${hexRgb}, 0.85)`);
  g.addColorStop(0.35, `rgba(${hexRgb}, 0.36)`);
  g.addColorStop(0.75, `rgba(${hexRgb}, 0.10)`);
  g.addColorStop(1, `rgba(${hexRgb}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}

function makeHeadlightConeTexture(T) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(64, 0, 64, 256);
  g.addColorStop(0, 'rgba(255, 244, 200, 0.82)');
  g.addColorStop(0.4, 'rgba(255, 226, 150, 0.34)');
  g.addColorStop(1, 'rgba(255, 215, 130, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(46, 0);
  ctx.lineTo(82, 0);
  ctx.lineTo(124, 256);
  ctx.lineTo(4, 256);
  ctx.closePath();
  ctx.fill();
  return new T.CanvasTexture(c);
}

function makeStreetLabelTexture(T, labelText) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 64);
  ctx.font = '700 24px "Inter Tight", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const txt = (labelText || 'AV. PRINCIPAL').slice(0, 28);
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(26, 28, 46, 0.78)';
  ctx.strokeText(txt, 256, 32);
  ctx.fillStyle = 'rgba(255, 253, 249, 0.96)';
  ctx.fillText(txt, 256, 32);
  const tex = new T.CanvasTexture(c);
  tex.anisotropy = 4;
  if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
  return tex;
}

function makeAppleMapsFacadeTextures(T, cols, rows, seedStr, palette = 'cream') {
  const w = 512, h = 512;
  const colC = document.createElement('canvas');
  colC.width = w; colC.height = h;
  const ctx = colC.getContext('2d');

  const emC = document.createElement('canvas');
  emC.width = w; emC.height = h;
  const ectx = emC.getContext('2d');

  // Authentic Apple Maps DCE × anywhere.place warm miniature architectural palettes
  const wallBg = palette === 'hero' ? '#fbf7f0'
    : palette === 'comp' ? '#dde6f0'
    : palette === 'sandstone' ? '#e7c97c'
    : palette === 'terracotta' ? '#cc7a67'
    : palette === 'sky' ? '#95b4cf'
    : palette === 'sage' ? '#88b39a'
    : palette === 'warm' ? '#e2c9ab'
    : palette === 'cool' ? '#d4dce7'
    : '#e9e2d7'; // cream / limestone default

  ctx.fillStyle = wallBg;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical sunlit-to-ambient-occlusion gradient (tactile Apple Maps miniature feel)
  const ambGrad = ctx.createLinearGradient(0, 0, 0, h);
  ambGrad.addColorStop(0, 'rgba(255, 252, 244, 0.22)');
  ambGrad.addColorStop(0.58, 'rgba(255, 255, 255, 0.0)');
  ambGrad.addColorStop(1, 'rgba(42, 46, 78, 0.18)');
  ctx.fillStyle = ambGrad;
  ctx.fillRect(0, 0, w, h);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  const cellW = w / cols;
  const cellH = h / rows;

  for (let r = 0; r < rows; r++) {
    // Crisp architectural cornice / floor slab line
    ctx.fillStyle = palette === 'hero' ? 'rgba(90, 82, 74, 0.22)' : 'rgba(54, 58, 86, 0.14)';
    ctx.fillRect(0, r * cellH, w, Math.max(2, cellH * 0.08));

    for (let c = 0; c < cols; c++) {
      const rnd = ark3dHash(`${seedStr}-w-${r}-${c}`);
      const rnd2 = ark3dHash(`${seedStr}-c-${r}-${c}`);
      const padX = cellW * (palette === 'hero' ? 0.10 : 0.17);
      const padY = cellH * (palette === 'hero' ? 0.14 : 0.20);
      const wx = c * cellW + padX;
      const wy = r * cellH + padY;
      const ww = cellW - padX * 2;
      const wh = cellH - padY * 1.55;

      // Crisp warm-white outer frame / sill (signature anywhere.place rowhouse detail)
      ctx.fillStyle = 'rgba(255, 252, 246, 0.56)';
      ctx.fillRect(wx - 1.5, wy + wh - 1, ww + 3, 3.2);
      ctx.fillStyle = 'rgba(34, 40, 68, 0.22)';
      ctx.fillRect(wx - 1, wy - 1, ww + 2, wh + 1.5);

      // Rich architectural glazing: deep navy-slate reflective panes with subtle warmth
      const dg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      if (palette === 'hero') {
        dg.addColorStop(0, '#547fa8');
        dg.addColorStop(0.52, '#335376');
        dg.addColorStop(1, '#1e344e');
      } else if (palette === 'comp') {
        dg.addColorStop(0, '#6a90b8');
        dg.addColorStop(1, '#44658a');
      } else if (rnd > 0.72) {
        // Occasional warm sunlit interior tint for lived-in diorama feel
        dg.addColorStop(0, '#8ba2b8');
        dg.addColorStop(1, '#61748c');
      } else {
        dg.addColorStop(0, '#667f9c');
        dg.addColorStop(1, '#465b76');
      }
      ctx.fillStyle = dg;
      ctx.fillRect(wx, wy, ww, wh);

      // Subtle diagonal daylight sky reflection
      ctx.fillStyle = palette === 'hero' ? 'rgba(255, 255, 255, 0.28)' : 'rgba(236, 245, 255, 0.22)';
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + ww * 0.56, wy);
      ctx.lineTo(wx + ww * 0.18, wy + wh);
      ctx.lineTo(wx, wy + wh);
      ctx.closePath();
      ctx.fill();

      // Night/Sunset/Rain emissive golden window glow
      const litChance = palette === 'hero' ? 0.42 : palette === 'comp' ? 0.48 : 0.55;
      if (rnd > litChance) {
        const eg = ectx.createLinearGradient(wx, wy, wx, wy + wh);
        if (palette === 'comp' && rnd2 < 0.42) {
          eg.addColorStop(0, '#88ccff');
          eg.addColorStop(1, '#3c6e9e');
        } else if (rnd2 > 0.28) {
          eg.addColorStop(0, '#ffeba8');
          eg.addColorStop(0.55, '#f6be68');
          eg.addColorStop(1, '#c88036');
        } else {
          eg.addColorStop(0, '#fff7dc');
          eg.addColorStop(1, '#d9ba86');
        }
        ectx.fillStyle = eg;
        ectx.fillRect(wx, wy, ww, wh);
        ectx.fillStyle = 'rgba(0,0,0,0.28)';
        ectx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
      }
    }
  }

  const map = new T.CanvasTexture(colC);
  const emissiveMap = new T.CanvasTexture(emC);
  map.anisotropy = 4;
  emissiveMap.anisotropy = 4;
  if (T.sRGBEncoding) {
    map.encoding = T.sRGBEncoding;
    emissiveMap.encoding = T.sRGBEncoding;
  }
  return { map, emissiveMap };
}

function makeWoodDeckTexture(T) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c4976b';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const shade = 0.92 + ((y * 13) % 10) * 0.018;
    ctx.fillStyle = `rgb(${Math.round(196 * shade)}, ${Math.round(150 * shade)}, ${Math.round(106 * shade)})`;
    ctx.fillRect(0, y, 256, 14);
    ctx.fillStyle = 'rgba(72, 44, 22, 0.20)';
    ctx.fillRect(0, y + 14, 256, 2);
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(2, 2);
  if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
  return tex;
}

function makeWaterCausticsTexture(T) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  // Rich cerulean-teal water (Central Park Pond & Seine daylight palette)
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#308cb8');
  g.addColorStop(0.5, '#46a8ce');
  g.addColorStop(1, '#267aa6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(224, 248, 255, 0.36)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    const rx = (i * 47) % 256;
    const ry = (i * 83) % 256;
    ctx.beginPath();
    ctx.ellipse(rx, ry, 28 + (i % 4) * 8, 11 + (i % 3) * 4, (i % 5) * 0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(2, 2);
  if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
  return tex;
}

function makeAppleRoadTexture(T) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  // Signature anywhere.place matte slate-indigo asphalt with crisp golden-yellow double centerlines
  ctx.fillStyle = '#5c6174';
  ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(18,20,38,0.05)';
    ctx.fillRect((i * 71) % 256, (i * 113) % 512, 3, 3);
  }
  // Subtle sandstone curb bevel along road edges
  ctx.fillStyle = 'rgba(232, 224, 210, 0.42)';
  ctx.fillRect(0, 0, 7, 512);
  ctx.fillRect(249, 0, 7, 512);
  // Crisp white shoulder lines
  ctx.fillStyle = 'rgba(255, 253, 248, 0.52)';
  ctx.fillRect(14, 0, 3, 512);
  ctx.fillRect(239, 0, 3, 512);
  // Iconic golden-yellow double center divider (anywhere.place SF & Central Park)
  ctx.fillStyle = '#e4bc4e';
  ctx.fillRect(121, 0, 4.5, 512);
  ctx.fillRect(130.5, 0, 4.5, 512);
  // Subtle dashed lane marks on outer lanes
  ctx.fillStyle = 'rgba(255, 253, 248, 0.34)';
  for (let y = 18; y < 512; y += 72) {
    ctx.fillRect(66, y, 3, 26);
    ctx.fillRect(187, y, 3, 26);
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(1, 18);
  tex.anisotropy = 4;
  if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
  return tex;
}

function makeSidewalkTileTexture(T) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  // Warm sunlit sandstone-cream sidewalk paving (contrasts crisply with slate asphalt)
  ctx.fillStyle = '#e1d7c6';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 250, 240, 0.14)' : 'rgba(130, 118, 100, 0.06)';
    ctx.fillRect((i * 53) % 256, (i * 89) % 256, 16, 16);
  }
  ctx.strokeStyle = 'rgba(128, 118, 104, 0.15)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(6, 6);
  if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
  return tex;
}

function makeParkGrassTexture(T) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  // Sunlit spring-lime to warm-olive turf (Central Park & San Francisco anywhere.place palette)
  ctx.fillStyle = '#9ac460';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 200; i++) {
    ctx.fillStyle = i % 3 === 0
      ? 'rgba(182, 218, 114, 0.28)'
      : i % 3 === 1
      ? 'rgba(110, 158, 62, 0.18)'
      : 'rgba(218, 236, 156, 0.16)';
    ctx.beginPath();
    ctx.arc((i * 73) % 256, (i * 41) % 256, 14 + (i % 20), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(3, 3);
  if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
  return tex;
}

function makeSkyDomeTexture(T, mode) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, c.height);
  if (mode === 'day') {
    g.addColorStop(0.00, '#78b4f4');
    g.addColorStop(0.28, '#b5d9fb');
    g.addColorStop(0.47, '#e6f2fe');
    g.addColorStop(0.56, '#f4f8fd');
    g.addColorStop(1.00, '#eaeff5');
  } else if (mode === 'night') {
    g.addColorStop(0.00, '#090e20');
    g.addColorStop(0.32, '#141c38');
    g.addColorStop(0.50, '#222d54');
    g.addColorStop(0.59, '#2b345c');
    g.addColorStop(1.00, '#14192e');
  } else if (mode === 'rain') {
    g.addColorStop(0.00, '#1f293a');
    g.addColorStop(0.32, '#334259');
    g.addColorStop(0.52, '#53657e');
    g.addColorStop(0.62, '#405066');
    g.addColorStop(1.00, '#232e3e');
  } else {
    g.addColorStop(0.00, '#232248');
    g.addColorStop(0.25, '#553c6c');
    g.addColorStop(0.42, '#b96574');
    g.addColorStop(0.51, '#f0976e');
    g.addColorStop(0.58, '#fbd09c');
    g.addColorStop(1.00, '#533d52');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);

  if (mode === 'sunset') {
    const sg = ctx.createRadialGradient(230, 265, 10, 230, 265, 200);
    sg.addColorStop(0, 'rgba(255, 240, 204, 0.85)');
    sg.addColorStop(0.35, 'rgba(255, 174, 110, 0.42)');
    sg.addColorStop(1, 'rgba(255, 120, 80, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, c.width, c.height);
  } else if (mode === 'night') {
    for (let i = 0; i < 240; i++) {
      const sx = (i * 97 + 13) % c.width;
      const sy = (i * 43 + 7) % 210;
      const a = 0.22 + ((i * 19) % 10) * 0.07;
      ctx.fillStyle = `rgba(218, 234, 255, ${a.toFixed(2)})`;
      const sz = i % 7 === 0 ? 2 : 1.2;
      ctx.fillRect(sx, sy, sz, sz);
    }
  }
  const tex = new T.CanvasTexture(c);
  if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
  return tex;
}

/* --- BUILD REAL PLACES LIST FROM PROPERTY + NEIGHBORHOOD + COMPARABLES --- */
function buildArk3DPlaces(empObj, b, a) {
  const cleanName = (empObj.nome || 'Imóvel').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
  const photos = typeof getPropertyPhotos === 'function' ? getPropertyPhotos(empObj) : [];
  const mainPhoto = photos[0]?.src || '';
  const secondPhoto = photos[1]?.src || mainPhoto;
  const isHouse = /casa|sobrado|chácara|chalé/i.test(cleanName);
  const seed = cleanName + '|' + (empObj.bairro || '');
  const floors = isHouse ? 2 : Math.max(8, Math.min(16, Math.round(9 + ark3dHash(seed) * 7)));
  const heroH = isHouse ? 4.8 : (3.1 + floors * 0.90);

  const places = [];

  places.push({
    id: 'hero-main',
    kind: 'hero',
    badge: 'Imóvel analisado',
    name: cleanName,
    distLabel: `${empObj.m2Min || 65} m² · ${estLabel(empObj.est)}`,
    note: `${fmtBRL(empObj.preco)} (${fmtBRL(empObj.pm2)}/m²). Alvo justo Ark em ${fmtBRL(a.neg.anchorOffer)} com Nota ${a.lead.score.toFixed(1).replace('.', ',')}/10.`,
    secondary: `${empObj.end || empObj.bairro} · ${empObj.bairro}, ${empObj.cidade || 'Santo André'}`,
    photo: mainPhoto,
    anchor: [0, heroH + 2.3, 0],
    cam: { yaw: 0.62, pitch: 0.34, dist: isHouse ? 17 : Math.max(24, heroH * 1.65), target: { x: 0, y: heroH * 0.45, z: 0 } },
    actionLabel: 'Simular proposta →',
    actionFn: () => setStageTab('proposta')
  });

  places.push({
    id: 'hero-lazer',
    kind: 'amenity',
    badge: isHouse ? 'Quintal & Piscina' : 'Rooftop & Piscina',
    name: isHouse ? 'Deck & Piscina' : 'Cobertura & Piscina',
    distLabel: `Cond. est. ${fmtBRL(a.cnd.condMes)}/mês`,
    note: isHouse
      ? `Área externa privativa com piscina, deck em madeira e reserva estimada de ${fmtK(a.arq.reformaTotal)} para personalização.`
      : `Torre contemporânea (~${floors} pavimentos) com lazer elevado. Condomínio representa ${Math.round(a.cnd.pesoSobreAlug)}% do aluguel estimado.`,
    secondary: `Walk Score ${a.walk.score}/100 · ${a.walk.label}`,
    photo: secondPhoto,
    anchor: isHouse ? [-4.4, 2.0, -2.6] : [3.2, heroH * 0.56, 3.4],
    cam: isHouse
      ? { yaw: -2.25, pitch: 0.38, dist: 15, target: { x: -3.6, y: 1.4, z: -2.4 } }
      : { yaw: 2.35, pitch: 0.60, dist: 15, target: { x: 0, y: heroH - 0.1, z: -0.4 } },
    actionLabel: 'Ver custos & reforma →',
    actionFn: () => {
      const el = document.getElementById('ark-resumo-dados-anchor');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  const rawNear = (Array.isArray(empObj.near) && empObj.near.length)
    ? empObj.near.slice(0, 3)
    : [
        [b?.st_m || 750, b?.st || 'Estação / Eixo de Transporte', 'Mobilidade'],
        [420, `Parque / Praça ${empObj.bairro || 'Central'}`, 'Parque / Praça'],
        [580, `Comércio & Serviços ${empObj.bairro || ''}`, 'Serviços']
      ];

  const poiSlots = [
    { x: -19.5, z: 18.0, yaw: -0.78, pitch: 0.42, dist: 18 },
    { x: -19.5, z: -16.5, yaw: -2.05, pitch: 0.42, dist: 18 },
    { x: 19.5, z: -16.5, yaw: 0.90, pitch: 0.42, dist: 18 }
  ];

  rawNear.forEach((n, idx) => {
    const distM = Number(n[0]) || 450;
    const pName = String(n[1] || 'Ponto de interesse');
    const pCat = String(n[2] || 'Entorno');
    const walkMin = Math.max(2, Math.round(distM / 78));
    const slot = poiSlots[idx % poiSlots.length];
    const isPark = /parque|praça|praca|bosque|lago|orla|canto/i.test(pName + ' ' + pCat);
    const isTransit = /estaç|estac|metrô|metro|cptm|parada|terminal|corredor|vlt|ônibus|onibus/i.test(pName + ' ' + pCat);
    const kind = isPark ? 'park' : isTransit ? 'transit' : 'anchor';
    const anchorY = isPark ? 4.2 : isTransit ? 4.6 : 6.8;

    places.push({
      id: 'poi-' + idx,
      kind,
      badge: isPark ? 'Área Verde' : isTransit ? 'Mobilidade' : pCat,
      name: pName,
      distLabel: `${walkMin} min a pé · ${fmtDist(distM)}`,
      note: isPark
        ? `Área verde a ${fmtDist(distM)} eleva qualidade de vida, caminhabilidade e liquidez de revenda em ${empObj.bairro}.`
        : isTransit
          ? `Acesso de transporte a ${walkMin} minutos a pé reduz dependência de carro e sustenta demanda de locação (${a.yieldEst.toFixed(1).replace('.', ',')}% a.a.).`
          : `Âncora urbana relevante a ${fmtDist(distM)}, contribuindo para o Walk Score de ${a.walk.score}/100 da região.`,
      secondary: `Raio real de entorno · ${empObj.bairro}, ${empObj.cidade || 'Santo André'}`,
      slotX: slot.x,
      slotZ: slot.z,
      anchor: [slot.x, anchorY, slot.z],
      cam: { yaw: slot.yaw, pitch: slot.pitch, dist: slot.dist, target: { x: slot.x, y: anchorY * 0.42, z: slot.z } },
      actionLabel: 'Ver checklist de visita →',
      actionFn: () => setStageTab('visita')
    });
  });

  const compEmp = (DATA?.emps || []).find(x => x !== empObj && x.slug === empObj.slug)
    || (DATA?.emps || []).find(x => x !== empObj && x.cidade === empObj.cidade);

  if (compEmp) {
    const compName = (compEmp.nome || 'Vizinho').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
    const diffPm2 = empObj.pm2 - compEmp.pm2;
    const compPhotos = typeof getPropertyPhotos === 'function' ? getPropertyPhotos(compEmp) : [];
    const compH = Math.max(7.2, Math.min(13.5, 8.0 + Math.round(ark3dHash(compName) * 5)));
    places.push({
      id: 'comp-0',
      kind: 'comp',
      badge: 'Vizinho comparável',
      name: compName,
      distLabel: `${fmtBRL(compEmp.pm2)}/m² · ${compEmp.m2Min} m²`,
      note: diffPm2 > 0
        ? `Este vizinho sai ${fmtBRL(Math.abs(diffPm2))}/m² mais barato (${fmtBRL(compEmp.preco)}) — ótimo argumento para ancorar sua proposta.`
        : `Seu imóvel está ${fmtBRL(Math.abs(diffPm2))}/m² abaixo deste vizinho (${fmtBRL(compEmp.preco)}), reforçando competitividade.`,
      secondary: `${compEmp.end || compEmp.bairro} · ${estLabel(compEmp.est)}`,
      photo: compPhotos[0]?.src || '',
      compEmp,
      slotX: 19.0,
      slotZ: 17.0,
      compH,
      anchor: [19.0, compH + 1.5, 17.0],
      cam: { yaw: 0.72, pitch: 0.36, dist: 20, target: { x: 19.0, y: compH * 0.48, z: 17.0 } },
      actionLabel: 'Comparar lado a lado →',
      actionFn: () => {
        if (typeof addCompareEmpObject === 'function') addCompareEmpObject(compEmp);
        setStageTab('compare');
      }
    });
  }

  return { places, isHouse, floors, heroH };
}

/* --- APPLE MAPS × ANYWHERE FLUFFY ORGANIC TREES (POOLED GEOMETRIES & MATERIALS FOR 60 FPS) --- */
function getSharedTreeAssets(T) {
  if (ark3d._treeAssets && ark3d._treeAssets.T === T) return ark3d._treeAssets;
  const palettes = [
    [0x5e903c, 0x91c454],
    [0x4b7832, 0x76ab47],
    [0x6ea043, 0xa2d162],
    [0x3e6a2d, 0x608f3d]
  ].map(([c0, c1]) => [
    new T.MeshStandardMaterial({ color: c0, roughness: 0.86, metalness: 0.0 }),
    new T.MeshStandardMaterial({ color: c1, roughness: 0.80, metalness: 0.0 })
  ]);
  ark3d._treeAssets = {
    T,
    aoGeo: new T.PlaneGeometry(2.7, 2.7),
    trunkGeo: new T.CylinderGeometry(0.10, 0.16, 1.15, 6),
    palmTrunkGeo: new T.CylinderGeometry(0.09, 0.16, 3.1, 6),
    palmFrondGeo: new T.BoxGeometry(0.26, 0.05, 1.38),
    sphereGeo: new T.SphereGeometry(1, 8, 6),
    trunkMat: new T.MeshStandardMaterial({ color: 0x73563f, roughness: 0.92 }),
    palmLeafMat: new T.MeshStandardMaterial({ color: 0x5ea352, roughness: 0.72 }),
    palettes
  };
  return ark3d._treeAssets;
}

function addAppleMapsTree(T, group, x, z, scale = 1, aoMat, variant = 'apple') {
  const assets = getSharedTreeAssets(T);
  const tg = new T.Group();
  tg.position.set(x, 0, z);
  const seed = ark3dHash(`amtr-${x.toFixed(1)}-${z.toFixed(1)}`);
  const isNear = Math.hypot(x, z) <= 28;

  if (aoMat) {
    const ao = new T.Mesh(assets.aoGeo, aoMat);
    ao.rotation.x = -Math.PI / 2;
    ao.scale.set(scale, scale, 1);
    ao.position.y = 0.25;
    tg.add(ao);
  }

  if (variant === 'palm') {
    const h = 3.1 * scale;
    const trunk = new T.Mesh(assets.palmTrunkGeo, assets.trunkMat);
    trunk.scale.set(scale, scale, scale);
    trunk.position.y = h / 2 + 0.18;
    trunk.rotation.z = (seed - 0.5) * 0.12;
    trunk.castShadow = isNear;
    tg.add(trunk);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + seed;
      const frond = new T.Mesh(assets.palmFrondGeo, assets.palmLeafMat);
      frond.scale.set(scale, scale, scale);
      frond.position.set(Math.sin(ang) * 0.62 * scale, h + 0.12, Math.cos(ang) * 0.62 * scale);
      frond.rotation.y = ang; frond.rotation.x = 0.42; frond.castShadow = isNear;
      tg.add(frond);
    }
    group.add(tg);
    return;
  }

  const trunkH = 1.15 * scale;
  const trunk = new T.Mesh(assets.trunkGeo, assets.trunkMat);
  trunk.scale.set(scale, scale, scale);
  trunk.position.y = trunkH / 2 + 0.18;
  trunk.castShadow = isNear;
  tg.add(trunk);

  const pal = assets.palettes[Math.floor(seed * assets.palettes.length) % assets.palettes.length];
  const mBase = pal[0];
  const mTop = pal[1];

  const clusters = isNear
    ? [
        [0, 1.92, 0, 0.98, mBase],
        [0.48, 1.78, 0.30, 0.68, mTop],
        [-0.46, 1.82, -0.26, 0.70, mBase],
        [0.10, 2.44, -0.10, 0.64, mTop],
        [-0.24, 1.72, 0.44, 0.60, mTop]
      ]
    : [
        [0, 1.92, 0, 1.02, mBase],
        [0.44, 1.82, 0.26, 0.72, mTop],
        [-0.36, 2.18, -0.20, 0.68, mTop]
      ];
  clusters.forEach(([cx, cy, cz, cr, mat]) => {
    const puff = new T.Mesh(assets.sphereGeo, mat);
    puff.position.set(cx * scale, cy * scale + 0.18, cz * scale);
    puff.scale.set(cr * scale, cr * scale * 0.88, cr * scale);
    puff.castShadow = isNear;
    puff.receiveShadow = isNear;
    tg.add(puff);
  });

  group.add(tg);
}

/* --- STREETLAMP WITH WARM PAVEMENT LIGHT POOL (SHIBUYA / ANYWHERE NIGHT MAGIC!) --- */
function addCityLamp(T, group, x, z, warmPoolTex) {
  const g = new T.Group();
  g.position.set(x, 0, z);
  const poleH = 3.2;
  const pole = new T.Mesh(
    new T.CylinderGeometry(0.045, 0.07, poleH, 7),
    new T.MeshStandardMaterial({ color: 0x2b3242, roughness: 0.45, metalness: 0.6 })
  );
  pole.position.y = poleH / 2 + 0.2;
  g.add(pole);

  const bulbMat = new T.MeshStandardMaterial({
    color: 0xfff5dc,
    emissive: 0xffc66e,
    emissiveIntensity: 0.2,
    roughness: 0.2
  });
  ark3d.emissiveMats.push({ mat: bulbMat, day: 0.05, sunset: 1.6, night: 3.0, rain: 2.5 });
  const bulb = new T.Mesh(new T.SphereGeometry(0.14, 8, 8), bulbMat);
  bulb.position.y = poleH + 0.24;
  g.add(bulb);

  const glowMat = new T.MeshBasicMaterial({
    map: warmPoolTex,
    transparent: true,
    opacity: 0.0,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const glow = new T.Mesh(new T.PlaneGeometry(7.2, 7.2), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.27;
  g.add(glow);
  ark3d.warmGlowPlanes.push({ mat: glowMat, day: 0.0, sunset: 0.34, night: 0.68, rain: 0.56 });

  group.add(g);
}

/* --- SLEEK APPLE MAPS MINI-CAR WITH HEADLIGHT CONE --- */
function addCityCar(T, group, x, z, rotY, bodyColor, coneTex) {
  const cg = new T.Group();
  cg.position.set(x, 0.10, z);
  cg.rotation.y = rotY;

  const bodyMat = new T.MeshStandardMaterial({ color: bodyColor, roughness: 0.30, metalness: 0.45 });
  const glassMat = new T.MeshStandardMaterial({ color: 0x162030, roughness: 0.14, metalness: 0.7 });

  const base = new T.Mesh(new T.BoxGeometry(1.06, 0.34, 2.22), bodyMat);
  base.position.y = 0.24; base.castShadow = true; cg.add(base);
  const cabin = new T.Mesh(new T.BoxGeometry(0.88, 0.28, 1.15), glassMat);
  cabin.position.set(0, 0.52, -0.05); cg.add(cabin);
  const roof = new T.Mesh(new T.BoxGeometry(0.84, 0.05, 0.96), bodyMat);
  roof.position.set(0, 0.68, -0.05); cg.add(roof);

  const hlMat = new T.MeshStandardMaterial({ color: 0xfff8de, emissive: 0xffe4a0, emissiveIntensity: 0.2 });
  const tlMat = new T.MeshStandardMaterial({ color: 0xff4c4c, emissive: 0xff2828, emissiveIntensity: 0.2 });
  ark3d.emissiveMats.push({ mat: hlMat, day: 0.05, sunset: 1.4, night: 2.6, rain: 2.2 });
  ark3d.emissiveMats.push({ mat: tlMat, day: 0.1, sunset: 1.2, night: 2.2, rain: 1.9 });

  const hl = new T.Mesh(new T.BoxGeometry(0.82, 0.08, 0.05), hlMat);
  hl.position.set(0, 0.26, 1.12); cg.add(hl);
  const tl = new T.Mesh(new T.BoxGeometry(0.82, 0.08, 0.05), tlMat);
  tl.position.set(0, 0.26, -1.12); cg.add(tl);

  if (coneTex) {
    const cMat = new T.MeshBasicMaterial({
      map: coneTex,
      transparent: true,
      opacity: 0.0,
      blending: T.AdditiveBlending,
      depthWrite: false
    });
    const cone = new T.Mesh(new T.PlaneGeometry(2.2, 4.8), cMat);
    cone.rotation.x = -Math.PI / 2;
    cone.position.set(0, 0.03, 3.4);
    cg.add(cone);
    ark3d.headlightCones.push({ mat: cMat, day: 0.0, sunset: 0.26, night: 0.62, rain: 0.54 });
  }

  group.add(cg);
  return cg;
}

/* --- APPLE MAPS DETAILED CITY BUILDING (SOFT CLAY/CERAMIC + ROOF DETAILS + SHOPFRONT + AO) --- */
function addAppleCityBuilding(T, scene, cfg, rectAOMat, warmPoolTex, pool) {
  const { x, z, w, h, d, palette, roofStyle, seed, cornerShop } = cfg;
  const doShadow = cfg.castShadow !== false;
  const g = new T.Group();
  g.position.set(x, 0, z);

  if (rectAOMat) {
    const ao = new T.Mesh(new T.PlaneGeometry(w + 2.0, d + 2.0), rectAOMat);
    ao.rotation.x = -Math.PI / 2;
    ao.position.y = 0.23;
    g.add(ao);
  }

  let bodyMat = pool?.facades?.[palette];
  if (!bodyMat) {
    const cols = Math.max(3, Math.round(w * 0.85));
    const rows = Math.max(2, Math.round(h * 0.72));
    const fac = makeAppleMapsFacadeTextures(T, cols, rows, seed, palette);
    bodyMat = new T.MeshStandardMaterial({
      map: fac.map, emissive: 0xffd18c, emissiveMap: fac.emissiveMap, emissiveIntensity: 0.0, roughness: 0.72, metalness: 0.08
    });
    ark3d.emissiveMats.push({ mat: bodyMat, day: 0.0, sunset: 0.72, night: 1.55, rain: 1.15 });
  }

  const roofMat = pool?.roofs?.[roofStyle] || pool?.roofs?.flat || new T.MeshStandardMaterial({ color: 0xbac4d2, roughness: 0.76, metalness: 0.08 });

  const shaft = new T.Mesh(new T.BoxGeometry(w, h, d), [bodyMat, bodyMat, roofMat, roofMat, bodyMat, bodyMat]);
  shaft.position.y = h / 2 + 0.22;
  shaft.castShadow = doShadow;
  shaft.receiveShadow = true;
  g.add(shaft);

  const rimMat = palette === 'warm'
    ? (pool?.rimWarm || new T.MeshStandardMaterial({ color: 0xdcd4c8, roughness: 0.78 }))
    : (pool?.rimCool || new T.MeshStandardMaterial({ color: 0xcbd2de, roughness: 0.78 }));
  const rim = new T.Mesh(new T.BoxGeometry(w + 0.22, 0.22, d + 0.22), rimMat);
  rim.position.y = h + 0.26;
  g.add(rim);

  const innerDeck = new T.Mesh(new T.BoxGeometry(w - 0.36, 0.08, d - 0.36), roofMat);
  innerDeck.position.y = h + 0.35;
  g.add(innerDeck);

  const rHash = ark3dHash(seed + '-roof');
  if (roofStyle === 'hip' && h < 7.5) {
    const mansard = new T.Mesh(
      new T.ConeGeometry(Math.max(w, d) * 0.68, 1.35, 4),
      pool?.roofs?.hip || new T.MeshStandardMaterial({ color: 0x667b9a, roughness: 0.72 })
    );
    mansard.rotation.y = Math.PI / 4;
    mansard.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    mansard.position.y = h + 1.0;
    mansard.castShadow = doShadow;
    g.add(mansard);
  } else {
    const mech = new T.Mesh(
      new T.BoxGeometry(w * 0.34, 0.68, d * 0.30),
      pool?.mech || new T.MeshStandardMaterial({ color: 0x9aa4b4, roughness: 0.8 })
    );
    mech.position.set((rHash - 0.5) * w * 0.3, h + 0.70, (0.5 - rHash) * d * 0.25);
    mech.castShadow = doShadow;
    g.add(mech);
    if (rHash > 0.45) {
      const ac = new T.Mesh(new T.BoxGeometry(0.65, 0.34, 0.65), pool?.ac || new T.MeshStandardMaterial({ color: 0xc8ced8, roughness: 0.75 }));
      ac.position.set(-w * 0.22, h + 0.54, d * 0.18);
      g.add(ac);
    }
  }

  if (cornerShop) {
    const shopMat = pool?.shop || new T.MeshStandardMaterial({ color: 0xfff0cc, emissive: 0xffbf66, emissiveIntensity: 0.1, roughness: 0.18 });
    const shop = new T.Mesh(new T.BoxGeometry(w * 0.72, 1.35, d + 0.08), shopMat);
    shop.position.y = 0.92;
    g.add(shop);

    if (warmPoolTex) {
      const sGlowMat = new T.MeshBasicMaterial({
        map: warmPoolTex,
        transparent: true,
        opacity: 0.0,
        blending: T.AdditiveBlending,
        depthWrite: false
      });
      const sGlow = new T.Mesh(new T.PlaneGeometry(w + 4.5, d + 4.5), sGlowMat);
      sGlow.rotation.x = -Math.PI / 2;
      sGlow.position.y = 0.25;
      g.add(sGlow);
      ark3d.warmGlowPlanes.push({ mat: sGlowMat, day: 0.0, sunset: 0.26, night: 0.54, rain: 0.44 });
    }
  }

  scene.add(g);
}

/* --- BUILD FULL APPLE MAPS / ANYWHERE DETAILED 3D CITY SCENE --- */
function buildArk3DScene(T, empObj, meta) {
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0xdce8f4, 0.0044);

  ark3d.emissiveMats = [];
  ark3d.lampLights = [];
  ark3d.warmGlowPlanes = [];
  ark3d.headlightCones = [];
  ark3d.waterTextures = [];
  ark3d.movingCars = [];
  ark3d.clouds = [];
  ark3d.rainSystem = null;

  const circleAOMat = new T.MeshBasicMaterial({ map: makeSoftAOTexture(T, 'circle'), transparent: true, depthWrite: false });
  const rectAOMat = new T.MeshBasicMaterial({ map: makeSoftAOTexture(T, 'rect'), transparent: true, depthWrite: false });
  const warmPoolTex = makeWarmPoolGlowTexture(T, '255, 192, 108');
  const coneTex = makeHeadlightConeTexture(T);

  ark3d.skyDomeMat = new T.MeshBasicMaterial({ side: T.BackSide, fog: false, depthWrite: false });
  const skyDome = new T.Mesh(new T.SphereGeometry(320, 40, 24), ark3d.skyDomeMat);
  scene.add(skyDome);

  const cloudMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.26, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const cg = new T.Group();
    const ang = (i / 6) * Math.PI * 2;
    const rad = 82 + (i % 3) * 22;
    cg.position.set(Math.cos(ang) * rad, 44 + (i % 2) * 6, Math.sin(ang) * rad);
    for (let k = 0; k < 3; k++) {
      const puff = new T.Mesh(new T.SphereGeometry(5.2 + k * 1.2, 10, 8), cloudMat);
      puff.position.set((k - 1) * 5.4, (k % 2) * 0.8, 0);
      puff.scale.set(1.7, 0.36, 1.0);
      cg.add(puff);
    }
    scene.add(cg);
    ark3d.clouds.push({ group: cg, speed: 0.006 + (i % 3) * 0.002 });
  }

  const hemi = new T.HemisphereLight(0xf7fbff, 0xb8c2d0, 1.24);
  scene.add(hemi);

  const sun = new T.DirectionalLight(0xfffcf4, 1.56);
  sun.position.set(36, 52, 28);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 6;
  sun.shadow.camera.far = 220;
  sun.shadow.camera.left = -74;
  sun.shadow.camera.right = 74;
  sun.shadow.camera.top = 74;
  sun.shadow.camera.bottom = -74;
  sun.shadow.bias = -0.00038;
  sun.shadow.radius = 3.2;
  scene.add(sun);

  const rim = new T.DirectionalLight(0xa8d6ff, 0.34);
  rim.position.set(-30, 20, -28);
  scene.add(rim);

  ark3d.lights = { hemi, sun, rim, cloudMat };

  // Continuous urban ground + road & sidewalk materials (anywhere.place × Apple Maps DCE daylight palette)
  const baseGroundMat = new T.MeshStandardMaterial({ color: 0xd5cfc2, roughness: 0.92, metalness: 0.0 });
  const baseGround = new T.Mesh(new T.PlaneGeometry(640, 640), baseGroundMat);
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.receiveShadow = true;
  scene.add(baseGround);

  const roadTex = makeAppleRoadTexture(T);
  const roadMat = new T.MeshStandardMaterial({ map: roadTex, color: 0xffffff, roughness: 0.84, metalness: 0.04 });
  const crossMat = new T.MeshStandardMaterial({ color: 0x5c6174, roughness: 0.84, metalness: 0.04 });
  const sidewalkTex = makeSidewalkTileTexture(T);
  const sidewalkMat = new T.MeshStandardMaterial({ map: sidewalkTex, color: 0xffffff, roughness: 0.88, metalness: 0.01 });
  const parkGrassMat = new T.MeshStandardMaterial({ map: makeParkGrassTexture(T), color: 0xffffff, roughness: 0.90 });
  ark3d.cityMaterials = { baseGroundMat, roadMat, crossMat, sidewalkMat, parkGrassMat };

  const syntheticCityGroup = new T.Group();
  const roadCoords = [-52.5, -30.5, -9.5, 9.5, 30.5, 52.5];
  roadCoords.forEach((coord) => {
    const rZ = new T.Mesh(new T.PlaneGeometry(5.6, 360), roadMat);
    rZ.rotation.x = -Math.PI / 2; rZ.position.set(coord, 0.04, 0); rZ.receiveShadow = true; syntheticCityGroup.add(rZ);
    const rX = new T.Mesh(new T.PlaneGeometry(360, 5.6), roadMat);
    rX.rotation.x = -Math.PI / 2; rX.position.set(0, 0.05, coord); rX.receiveShadow = true; syntheticCityGroup.add(rX);
  });

  const stripeMat = new T.MeshBasicMaterial({ color: 0xfffdf8, transparent: true, opacity: 0.92 });
  [[-9.5, -9.5], [9.5, -9.5], [-9.5, 9.5], [9.5, 9.5], [-30.5, -9.5], [30.5, -9.5], [-30.5, 9.5], [30.5, 9.5], [-9.5, -30.5], [9.5, -30.5], [-9.5, 30.5], [9.5, 30.5]].forEach(([ix, iz]) => {
    const patch = new T.Mesh(new T.PlaneGeometry(6.0, 6.0), crossMat);
    patch.rotation.x = -Math.PI / 2; patch.position.set(ix, 0.06, iz); patch.receiveShadow = true; syntheticCityGroup.add(patch);
    for (let s = -2.0; s <= 2.01; s += 0.8) {
      const nS = new T.Mesh(new T.PlaneGeometry(0.38, 1.35), stripeMat);
      nS.rotation.x = -Math.PI / 2; nS.position.set(ix + s, 0.075, iz - 3.6); syntheticCityGroup.add(nS);
      const sS = nS.clone(); sS.position.set(ix + s, 0.075, iz + 3.6); syntheticCityGroup.add(sS);
      const wS = new T.Mesh(new T.PlaneGeometry(1.35, 0.38), stripeMat);
      wS.rotation.x = -Math.PI / 2; wS.position.set(ix - 3.6, 0.075, iz + s); syntheticCityGroup.add(wS);
      const eS = wS.clone(); eS.position.set(ix + 3.6, 0.075, iz + s); syntheticCityGroup.add(eS);
    }
  });

  // Real Street Name Labels Engraved on Roads
  const mainStreetName = (empObj.end || `Rua ${empObj.bairro || 'Central'}`).split(',')[0].trim();
  const secondStreetName = `Av. ${empObj.bairro || empObj.cidade || 'Brasil'}`;
  const lbl1 = new T.Mesh(
    new T.PlaneGeometry(12.5, 1.55),
    new T.MeshBasicMaterial({ map: makeStreetLabelTexture(T, mainStreetName), transparent: true, depthWrite: false })
  );
  lbl1.rotation.x = -Math.PI / 2; lbl1.position.set(0, 0.09, 9.5); syntheticCityGroup.add(lbl1);

  const lbl2 = new T.Mesh(
    new T.PlaneGeometry(12.5, 1.55),
    new T.MeshBasicMaterial({ map: makeStreetLabelTexture(T, secondStreetName), transparent: true, depthWrite: false })
  );
  lbl2.rotation.x = -Math.PI / 2; lbl2.rotation.z = Math.PI / 2; lbl2.position.set(9.5, 0.09, 0); syntheticCityGroup.add(lbl2);

  // Raised Sidewalk Urban City Blocks (center hero pad stays in scene; surrounding pads live in syntheticCityGroup)
  const blockCenters = [-20, 0, 20];
  blockCenters.forEach(bx => {
    blockCenters.forEach(bz => {
      const isHeroPad = bx === 0 && bz === 0;
      const bw = bx === 0 ? 13.4 : 15.2;
      const bd = bz === 0 ? 13.4 : 15.2;
      const pad = new T.Mesh(new T.BoxGeometry(bw, 0.22, bd), sidewalkMat);
      pad.position.set(bx, 0.11, bz);
      pad.receiveShadow = true;
      (isHeroPad ? scene : syntheticCityGroup).add(pad);
    });
  });

  const woodTex = makeWoodDeckTexture(T);
  const woodMat = new T.MeshStandardMaterial({ map: woodTex, roughness: 0.72 });
  const heroStone = new T.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.62 });
  const darkMetal = new T.MeshStandardMaterial({ color: 0x222836, roughness: 0.35, metalness: 0.65 });
  const glassRailMat = new T.MeshStandardMaterial({
    color: 0x7fd6ff, roughness: 0.10, metalness: 0.55, transparent: true, opacity: 0.46
  });
  const poolTex = makeWaterCausticsTexture(T);
  ark3d.waterTextures.push(poolTex);
  const poolMat = new T.MeshStandardMaterial({
    map: poolTex, color: 0x50d0ff, emissive: 0x1a8ac2, emissiveIntensity: 0.25, roughness: 0.12, metalness: 0.32
  });
  ark3d.emissiveMats.push({ mat: poolMat, day: 0.20, sunset: 0.68, night: 1.35, rain: 0.90 });

  // === HERO PROPERTY MONUMENT ARCHITECTURE ===
  const heroGroup = new T.Group();
  const seed = (empObj.nome || 'ark') + (empObj.bairro || '');

  const heroAO = new T.Mesh(new T.PlaneGeometry(11.4, 10.6), rectAOMat);
  heroAO.rotation.x = -Math.PI / 2; heroAO.position.y = 0.23;
  heroGroup.add(heroAO);

  if (meta.isHouse) {
    const plinth = new T.Mesh(new T.BoxGeometry(9.6, 0.32, 7.6), heroStone);
    plinth.position.set(0.4, 0.38, 0.2); plinth.receiveShadow = true; heroGroup.add(plinth);
    const gf = new T.Mesh(new T.BoxGeometry(7.2, 2.5, 5.2), heroStone);
    gf.position.set(0.6, 1.8, 0.6); gf.castShadow = true; gf.receiveShadow = true; heroGroup.add(gf);
    const livingGlass = new T.MeshStandardMaterial({ color: 0x5c7c9e, emissive: 0xffc674, emissiveIntensity: 0.1, roughness: 0.14, metalness: 0.45 });
    ark3d.emissiveMats.push({ mat: livingGlass, day: 0.08, sunset: 0.95, night: 1.75, rain: 1.35 });
    const gPane = new T.Mesh(new T.BoxGeometry(5.8, 2.05, 5.34), livingGlass);
    gPane.position.set(0.4, 1.7, 0.6); heroGroup.add(gPane);
    const uf = new T.Mesh(new T.BoxGeometry(7.8, 2.35, 4.6), woodMat);
    uf.position.set(-0.2, 4.2, 0.1); uf.castShadow = true; uf.receiveShadow = true; heroGroup.add(uf);
    const uFrame = new T.Mesh(new T.BoxGeometry(8.2, 0.26, 5.0), heroStone);
    uFrame.position.set(-0.2, 5.45, 0.1); uFrame.castShadow = true; heroGroup.add(uFrame);
    const deck = new T.Mesh(new T.BoxGeometry(6.8, 0.22, 4.8), woodMat);
    deck.position.set(-4.2, 0.34, -2.6); deck.receiveShadow = true; heroGroup.add(deck);
    const pool = new T.Mesh(new T.BoxGeometry(4.2, 0.18, 2.4), poolMat);
    pool.position.set(-4.4, 0.44, -2.7); heroGroup.add(pool);
  } else {
    const podH = 2.85;
    const pod = new T.Mesh(
      new T.BoxGeometry(8.8, podH, 8.2),
      new T.MeshStandardMaterial({ color: 0x384152, roughness: 0.58, metalness: 0.18 })
    );
    pod.position.y = podH / 2 + 0.22; pod.castShadow = true; pod.receiveShadow = true;
    heroGroup.add(pod);

    const lobbyMat = new T.MeshStandardMaterial({
      color: 0xffecc8, emissive: 0xffc670, emissiveIntensity: 0.18, roughness: 0.14, metalness: 0.40
    });
    ark3d.emissiveMats.push({ mat: lobbyMat, day: 0.14, sunset: 1.05, night: 1.95, rain: 1.50 });
    const lobby = new T.Mesh(new T.BoxGeometry(5.6, 2.25, 0.24), lobbyMat);
    lobby.position.set(0, 1.46, 4.08);
    heroGroup.add(lobby);

    const lobGlowMat = new T.MeshBasicMaterial({ map: warmPoolTex, transparent: true, opacity: 0.0, blending: T.AdditiveBlending, depthWrite: false });
    const lobGlow = new T.Mesh(new T.PlaneGeometry(8.5, 6.2), lobGlowMat);
    lobGlow.rotation.x = -Math.PI / 2; lobGlow.position.set(0, 0.26, 5.2);
    heroGroup.add(lobGlow);
    ark3d.warmGlowPlanes.push({ mat: lobGlowMat, day: 0.0, sunset: 0.35, night: 0.72, rain: 0.58 });

    const canopy = new T.Mesh(new T.BoxGeometry(6.2, 0.24, 2.1), darkMetal);
    canopy.position.set(0, 2.66, 4.75); canopy.castShadow = true; heroGroup.add(canopy);
    const canopyUnder = new T.Mesh(new T.BoxGeometry(5.8, 0.08, 1.8), woodMat);
    canopyUnder.position.set(0, 2.51, 4.72); heroGroup.add(canopyUnder);
    [-2.5, -0.85, 0.85, 2.5].forEach(cx => {
      const col = new T.Mesh(new T.BoxGeometry(0.20, 2.45, 0.28), heroStone);
      col.position.set(cx, 1.43, 4.22); col.castShadow = true; heroGroup.add(col);
    });
    const frontPool = new T.Mesh(new T.BoxGeometry(3.2, 0.12, 1.4), poolMat);
    frontPool.position.set(-2.9, 0.28, 4.95); heroGroup.add(frontPool);

    const shaftH = meta.heroH - podH;
    const tW = 6.5, tD = 5.9;
    const fac = makeAppleMapsFacadeTextures(T, 6, Math.max(6, Math.round(meta.floors * 0.85)), seed, 'hero');
    const shaftMat = new T.MeshStandardMaterial({
      map: fac.map,
      emissive: 0xffd596,
      emissiveMap: fac.emissiveMap,
      emissiveIntensity: 0.0,
      roughness: 0.42,
      metalness: 0.22
    });
    ark3d.emissiveMats.push({ mat: shaftMat, day: 0.0, sunset: 0.88, night: 1.65, rain: 1.30 });
    const shaftTopMat = new T.MeshStandardMaterial({ color: 0x9aa4b4, roughness: 0.78 });
    const shaft = new T.Mesh(new T.BoxGeometry(tW, shaftH, tD), [shaftMat, shaftMat, shaftTopMat, shaftTopMat, shaftMat, shaftMat]);
    shaft.position.y = podH + shaftH / 2 + 0.22;
    shaft.castShadow = true; shaft.receiveShadow = true;
    heroGroup.add(shaft);

    [[-tW / 2, -tD / 2], [tW / 2, -tD / 2], [-tW / 2, tD / 2], [tW / 2, tD / 2]].forEach(([px, pz]) => {
      const pil = new T.Mesh(new T.BoxGeometry(0.42, shaftH + 0.2, 0.42), heroStone);
      pil.position.set(px, podH + shaftH / 2 + 0.22, pz); pil.castShadow = true; heroGroup.add(pil);
    });
    for (let s = 0; s < 5; s++) {
      const slat = new T.Mesh(new T.BoxGeometry(0.08, shaftH - 0.6, 0.24), woodMat);
      slat.position.set(tW / 2 + 0.14, podH + shaftH / 2 + 0.22, -1.6 + s * 0.72);
      slat.castShadow = true; heroGroup.add(slat);
    }

    const bandCount = Math.min(8, Math.max(4, Math.floor(meta.floors / 2)));
    for (let i = 1; i <= bandCount; i++) {
      const fy = podH + 0.22 + (shaftH / (bandCount + 0.4)) * i;
      const slab = new T.Mesh(new T.BoxGeometry(tW + 0.85, 0.18, tD + 0.85), heroStone);
      slab.position.y = fy; slab.castShadow = true; slab.receiveShadow = true; heroGroup.add(slab);

      const railF = new T.Mesh(new T.BoxGeometry(tW + 0.72, 0.46, 0.06), glassRailMat);
      railF.position.set(0, fy + 0.30, (tD + 0.76) / 2); heroGroup.add(railF);
      const railB = railF.clone(); railB.position.z = -(tD + 0.76) / 2; heroGroup.add(railB);
      const railL = new T.Mesh(new T.BoxGeometry(0.06, 0.46, tD + 0.72), glassRailMat);
      railL.position.set(-(tW + 0.76) / 2, fy + 0.30, 0); heroGroup.add(railL);
      const railR = railL.clone(); railR.position.x = (tW + 0.76) / 2; heroGroup.add(railR);
    }

    const roofY = meta.heroH + 0.32;
    const rSlab = new T.Mesh(new T.BoxGeometry(tW + 0.9, 0.28, tD + 0.9), heroStone);
    rSlab.position.y = roofY - 0.12; rSlab.castShadow = true; heroGroup.add(rSlab);
    const rDeck = new T.Mesh(new T.BoxGeometry(tW + 0.3, 0.14, tD + 0.3), woodMat);
    rDeck.position.y = roofY + 0.08; rDeck.receiveShadow = true; heroGroup.add(rDeck);

    const rPoolRim = new T.Mesh(new T.BoxGeometry(3.9, 0.24, 2.35), heroStone);
    rPoolRim.position.set(-1.1, roofY + 0.18, -0.8); heroGroup.add(rPoolRim);
    const rPool = new T.Mesh(new T.BoxGeometry(3.6, 0.22, 2.05), poolMat);
    rPool.position.set(-1.1, roofY + 0.24, -0.8); heroGroup.add(rPool);

    const loungeGlass = new T.Mesh(new T.BoxGeometry(2.1, 1.35, 2.2), lobbyMat);
    loungeGlass.position.set(1.75, roofY + 0.80, -0.8); heroGroup.add(loungeGlass);
    const loungeRoof = new T.Mesh(new T.BoxGeometry(2.5, 0.16, 2.6), darkMetal);
    loungeRoof.position.set(1.75, roofY + 1.52, -0.8); loungeRoof.castShadow = true; heroGroup.add(loungeRoof);

    for (let b = 0; b < 5; b++) {
      const beam = new T.Mesh(new T.BoxGeometry(0.10, 0.12, 1.9), woodMat);
      beam.position.set(-1.6 + b * 0.65, roofY + 1.32, 1.55);
      beam.castShadow = true; heroGroup.add(beam);
    }
    [-1.8, -1.0, -0.2].forEach(lx => {
      const ch = new T.Mesh(new T.BoxGeometry(0.42, 0.14, 1.05), heroStone);
      ch.position.set(lx, roofY + 0.22, 1.5); heroGroup.add(ch);
    });

    const pF = new T.Mesh(new T.BoxGeometry(tW + 0.78, 0.68, 0.06), glassRailMat);
    pF.position.set(0, roofY + 0.36, (tD + 0.78) / 2); heroGroup.add(pF);
    const pB = pF.clone(); pB.position.z = -(tD + 0.78) / 2; heroGroup.add(pB);
    const pL = new T.Mesh(new T.BoxGeometry(0.06, 0.68, tD + 0.78), glassRailMat);
    pL.position.set(-(tW + 0.78) / 2, roofY + 0.36, 0); heroGroup.add(pL);
    const pR = pL.clone(); pR.position.x = (tW + 0.78) / 2; heroGroup.add(pR);

    const crownGlow = new T.MeshStandardMaterial({ color: 0x52b2ff, emissive: 0x52b2ff, emissiveIntensity: 0.4 });
    ark3d.emissiveMats.push({ mat: crownGlow, day: 0.25, sunset: 1.4, night: 2.3, rain: 1.9 });
    const cStrip = new T.Mesh(new T.BoxGeometry(2.54, 0.07, 2.64), crownGlow);
    cStrip.position.set(1.75, roofY + 1.62, -0.8); heroGroup.add(cStrip);
  }
  scene.add(heroGroup);

  addAppleMapsTree(T, scene, -5.4, 5.1, 0.95, circleAOMat, 'palm');
  addAppleMapsTree(T, scene, 5.4, 5.0, 0.90, circleAOMat, 'palm');
  addAppleMapsTree(T, scene, -5.5, -4.8, 1.0, circleAOMat, 'apple');
  addAppleMapsTree(T, scene, 5.3, -4.6, 0.92, circleAOMat, 'apple');
  addCityCar(T, scene, 2.4, 5.6, 0.12, 0xf8fafc, null);

  // === SURROUNDING REAL PLACES ===
  meta.places.forEach((pl) => {
    if (pl.kind === 'hero' || pl.kind === 'amenity') return;
    const gx = pl.slotX || 0, gz = pl.slotZ || 0;

    if (pl.kind === 'park') {
      const pg = new T.Group();
      pg.position.set(gx, 0, gz);

      const lawn = new T.Mesh(new T.BoxGeometry(14.0, 0.14, 14.0), parkGrassMat);
      lawn.position.y = 0.28; lawn.receiveShadow = true; pg.add(lawn);

      const pathMat = new T.MeshStandardMaterial({ color: 0xe9e3d8, roughness: 0.88 });
      const p1 = new T.Mesh(new T.BoxGeometry(13.8, 0.04, 1.6), pathMat);
      p1.position.y = 0.36; p1.receiveShadow = true; pg.add(p1);
      const p2 = new T.Mesh(new T.BoxGeometry(1.6, 0.04, 13.8), pathMat);
      p2.position.y = 0.36; p2.receiveShadow = true; pg.add(p2);
      const plazaRing = new T.Mesh(new T.CylinderGeometry(3.7, 3.7, 0.05, 32), pathMat);
      plazaRing.position.y = 0.36; plazaRing.receiveShadow = true; pg.add(plazaRing);

      const pondTex = makeWaterCausticsTexture(T);
      ark3d.waterTextures.push(pondTex);
      const pondMat = new T.MeshStandardMaterial({
        map: pondTex, color: 0x52c2f6, emissive: 0x166494, emissiveIntensity: 0.15, roughness: 0.14, metalness: 0.35
      });
      ark3d.emissiveMats.push({ mat: pondMat, day: 0.15, sunset: 0.45, night: 0.88, rain: 0.62 });
      const pond = new T.Mesh(new T.CylinderGeometry(2.65, 2.65, 0.08, 28), pondMat);
      pond.position.y = 0.38; pg.add(pond);

      const pDeck = new T.Mesh(new T.BoxGeometry(2.0, 0.14, 1.3), woodMat);
      pDeck.position.set(2.4, 0.42, 0.2); pg.add(pDeck);

      [[-4.4, -4.2, 1.15, 'apple'], [-4.8, 3.6, 1.05, 'apple'], [4.2, -4.4, 1.15, 'apple'],
       [4.6, 3.8, 1.10, 'apple'], [-2.4, -4.8, 0.92, 'apple'], [2.5, 4.9, 0.95, 'apple'],
       [-5.1, -1.6, 0.88, 'apple'], [5.0, 1.5, 0.90, 'palm']
      ].forEach(([tx, tz, sc, kind]) => addAppleMapsTree(T, pg, tx, tz, sc, circleAOMat, kind));

      addCityLamp(T, pg, 3.6, 2.2, warmPoolTex);
      addCityLamp(T, pg, -3.6, -2.2, warmPoolTex);
      scene.add(pg);
    } else if (pl.kind === 'transit') {
      const sg = new T.Group();
      sg.position.set(gx, 0, gz);
      const plat = new T.Mesh(new T.BoxGeometry(10.6, 0.34, 4.8), sidewalkMat);
      plat.position.y = 0.30; plat.receiveShadow = true; sg.add(plat);
      const canopyRoof = new T.Mesh(new T.BoxGeometry(9.6, 0.26, 3.8), new T.MeshStandardMaterial({ color: 0xf0f4f8, roughness: 0.4, metalness: 0.3 }));
      canopyRoof.position.y = 3.0; canopyRoof.castShadow = true; sg.add(canopyRoof);
      const stripMat = new T.MeshStandardMaterial({ color: 0x52b2ff, emissive: 0x52b2ff, emissiveIntensity: 0.6 });
      ark3d.emissiveMats.push({ mat: stripMat, day: 0.35, sunset: 1.5, night: 2.5, rain: 2.1 });
      const strip = new T.Mesh(new T.BoxGeometry(9.4, 0.14, 0.14), stripMat);
      strip.position.set(0, 3.0, 1.92); sg.add(strip);
      [-3.8, 0, 3.8].forEach(px => {
        const col = new T.Mesh(new T.CylinderGeometry(0.11, 0.13, 2.75, 10), darkMetal);
        col.position.set(px, 1.55, 0); col.castShadow = true; sg.add(col);
      });
      addCityLamp(T, sg, 0, 2.8, warmPoolTex);
      scene.add(sg);
    } else if (pl.kind === 'comp') {
      const compH = pl.compH || 10.5;
      const cg = new T.Group();
      cg.position.set(gx, 0, gz);
      const cAO = new T.Mesh(new T.PlaneGeometry(8.8, 8.2), rectAOMat);
      cAO.rotation.x = -Math.PI / 2; cAO.position.y = 0.23; cg.add(cAO);

      const cPod = new T.Mesh(new T.BoxGeometry(7.4, 2.2, 6.8), new T.MeshStandardMaterial({ color: 0x3b4659, roughness: 0.62 }));
      cPod.position.y = 1.32; cPod.castShadow = true; cg.add(cPod);

      const cFac = makeAppleMapsFacadeTextures(T, 5, Math.max(5, Math.round(compH * 0.72)), pl.name, 'comp');
      const cMat = new T.MeshStandardMaterial({
        map: cFac.map, emissive: 0x8cc8ff, emissiveMap: cFac.emissiveMap, emissiveIntensity: 0.0, roughness: 0.36, metalness: 0.32
      });
      ark3d.emissiveMats.push({ mat: cMat, day: 0.0, sunset: 0.78, night: 1.55, rain: 1.25 });

      const cRoof = new T.MeshStandardMaterial({ color: 0x7a8ea8, roughness: 0.74 });
      const cTower = new T.Mesh(new T.BoxGeometry(5.8, compH - 2.0, 5.4), [cMat, cMat, cRoof, cRoof, cMat, cMat]);
      cTower.position.y = 2.4 + (compH - 2.0) / 2; cTower.castShadow = true; cTower.receiveShadow = true; cg.add(cTower);

      const cParapet = new T.Mesh(new T.BoxGeometry(6.05, 0.32, 5.65), new T.MeshStandardMaterial({ color: 0xcbd5e4, roughness: 0.72 }));
      cParapet.position.y = compH + 0.45; cg.add(cParapet);
      const cMech = new T.Mesh(new T.BoxGeometry(2.2, 0.90, 1.9), new T.MeshStandardMaterial({ color: 0x8b9ab0, roughness: 0.78 }));
      cMech.position.set(-0.6, compH + 1.05, -0.5); cMech.castShadow = true; cg.add(cMech);
      const cHalo = new T.MeshStandardMaterial({ color: 0xc084fc, emissive: 0xa855f7, emissiveIntensity: 0.4 });
      ark3d.emissiveMats.push({ mat: cHalo, day: 0.25, sunset: 1.2, night: 2.0, rain: 1.6 });
      const cTrim = new T.Mesh(new T.BoxGeometry(2.26, 0.07, 1.96), cHalo);
      cTrim.position.set(-0.6, compH + 1.54, -0.5); cg.add(cTrim);

      addAppleMapsTree(T, cg, -4.6, 4.2, 0.90, circleAOMat, 'apple');
      addAppleMapsTree(T, cg, 4.6, -4.0, 0.95, circleAOMat, 'apple');
      addAppleCityBuilding(T, scene, { x: gx - 4.2, z: gz - 4.4, w: 4.6, h: 5.2, d: 4.2, palette: 'warm', roofStyle: 'hip', seed: 'comp-sub-' + seed, cornerShop: true }, rectAOMat, warmPoolTex);
      scene.add(cg);
    } else {
      addAppleCityBuilding(T, scene, { x: gx, z: gz, w: 7.4, h: 6.8, d: 6.2, palette: 'warm', roofStyle: 'slate', seed: pl.name, cornerShop: true }, rectAOMat, warmPoolTex);
      addAppleCityBuilding(T, scene, { x: gx + 4.4, z: gz - 4.2, w: 4.4, h: 4.8, d: 4.4, palette: 'cool', roofStyle: 'hip', seed: pl.name + '-2', cornerShop: false }, rectAOMat, warmPoolTex);
    }
  });

  // === SHARED MATERIAL POOL FOR 75+ ANYWHERE.PLACE × APPLE MAPS BUILDINGS ===
  const palettes = ['cream', 'sandstone', 'terracotta', 'sky', 'sage', 'warm'];
  const roofStyles = ['slate', 'warm', 'hip', 'flat'];
  const cityPool = {
    facades: {},
    roofs: {
      slate: new T.MeshStandardMaterial({ color: 0x5c6b92, roughness: 0.72, metalness: 0.06 }),
      warm: new T.MeshStandardMaterial({ color: 0xd8cfc2, roughness: 0.78, metalness: 0.02 }),
      flat: new T.MeshStandardMaterial({ color: 0xcbc6bd, roughness: 0.80, metalness: 0.03 }),
      hip: new T.MeshStandardMaterial({ color: 0x567b72, roughness: 0.70, metalness: 0.06 })
    },
    rimWarm: new T.MeshStandardMaterial({ color: 0xeee7da, roughness: 0.78 }),
    rimCool: new T.MeshStandardMaterial({ color: 0xdfe4ed, roughness: 0.78 }),
    mech: new T.MeshStandardMaterial({ color: 0xb6becb, roughness: 0.80 }),
    ac: new T.MeshStandardMaterial({ color: 0xd6d3cc, roughness: 0.76 }),
    shop: new T.MeshStandardMaterial({ color: 0xfff2d2, emissive: 0xffbf66, emissiveIntensity: 0.10, roughness: 0.18 })
  };
  ark3d.emissiveMats.push({ mat: cityPool.shop, day: 0.06, sunset: 1.1, night: 2.1, rain: 1.7 });
  palettes.forEach((pal) => {
    const f = makeAppleMapsFacadeTextures(T, 5, 6, `${pal}-${seed}`, pal);
    const m = new T.MeshStandardMaterial({
      map: f.map, emissive: 0xffd18c, emissiveMap: f.emissiveMap, emissiveIntensity: 0.0, roughness: 0.70, metalness: 0.04
    });
    ark3d.emissiveMats.push({ mat: m, day: 0.0, sunset: 0.72, night: 1.55, rain: 1.15 });
    cityPool.facades[pal] = m;
  });

  const innerFillBlocks = [
    [0, -20], [0, 20], [-20, 0], [20, 0]
  ];
  innerFillBlocks.forEach(([bx, bz], bi) => {
    // Signature anywhere.place lush inner-block garden courtyard nestled between buildings
    const cLawn = new T.Mesh(new T.BoxGeometry(8.6, 0.10, 8.6), parkGrassMat);
    cLawn.position.set(bx, 0.24, bz); cLawn.receiveShadow = true; syntheticCityGroup.add(cLawn);
    addAppleMapsTree(T, syntheticCityGroup, bx, bz, 0.96, circleAOMat, 'apple');
    addAppleMapsTree(T, syntheticCityGroup, bx + (bi % 2 === 0 ? 1.5 : -1.5), bz + (bi < 2 ? -1.4 : 1.4), 0.78, circleAOMat, 'apple');

    const subOffsets = [[-3.7, -3.7], [3.7, -3.5], [-3.5, 3.7], [3.8, 3.8]];
    subOffsets.forEach(([ox, oz], si) => {
      const sKey = `in-${bi}-${si}-${seed}`;
      const r = ark3dHash(sKey);
      const r2 = ark3dHash(sKey + 'h');
      const bw = 4.4 + r * 1.6;
      const bd = 4.2 + r2 * 1.6;
      const bh = 4.0 + r * 6.6 + (bi === 0 ? 2.0 : 0);
      addAppleCityBuilding(T, syntheticCityGroup, {
        x: bx + ox, z: bz + oz, w: bw, h: bh, d: bd,
        palette: palettes[(bi * 2 + si) % palettes.length],
        roofStyle: roofStyles[(bi * 3 + si) % roofStyles.length],
        seed: sKey,
        cornerShop: (si === 2 || si === 3) && r > 0.32,
        castShadow: true
      }, rectAOMat, warmPoolTex, cityPool);
    });
  });

  const outerCoords = [
    [-42, -40], [-20, -42], [0, -42], [20, -42], [42, -40],
    [-42, -20], [42, -20],
    [-42, 0], [42, 0],
    [-42, 20], [42, 20],
    [-42, 40], [-20, 42], [0, 42], [20, 42], [42, 40]
  ];
  outerCoords.forEach(([ox, oz], oi) => {
    const oPad = new T.Mesh(new T.BoxGeometry(15.5, 0.22, 15.5), sidewalkMat);
    oPad.position.set(ox, 0.11, oz); oPad.receiveShadow = true; syntheticCityGroup.add(oPad);

    // Apple Maps DCE × anywhere.place: intersperse landscaped pocket parks & lush green courtyards
    const isGreenBlock = (oi === 1 || oi === 6 || oi === 11 || oi === 14);
    if (isGreenBlock) {
      const gLawn = new T.Mesh(new T.BoxGeometry(13.4, 0.14, 13.4), parkGrassMat);
      gLawn.position.set(ox, 0.26, oz); gLawn.receiveShadow = true; syntheticCityGroup.add(gLawn);
      [[-3.8, -3.4, 1.12], [3.6, -3.0, 1.0], [-3.0, 3.8, 1.04], [3.8, 3.4, 1.16], [0.2, 0.2, 1.22], [-0.4, -3.8, 0.86], [2.4, 0.6, 0.90]].forEach(([tx, tz, sc]) => {
        addAppleMapsTree(T, syntheticCityGroup, ox + tx, oz + tz, sc, circleAOMat, 'apple');
      });
      return;
    }

    // Green inner courtyard patch with 2 lush trees inside built blocks (anywhere.place SF signature!)
    const oCourt = new T.Mesh(new T.BoxGeometry(7.2, 0.10, 7.2), parkGrassMat);
    oCourt.position.set(ox, 0.24, oz); oCourt.receiveShadow = true; syntheticCityGroup.add(oCourt);
    addAppleMapsTree(T, syntheticCityGroup, ox - 0.8, oz + 0.6, 0.92, null, 'apple');
    if (oi % 2 === 0) addAppleMapsTree(T, syntheticCityGroup, ox + 1.2, oz - 1.0, 0.78, null, 'apple');

    const subs = [[-3.7, -3.4], [3.8, -3.2], [-3.5, 3.6], [3.6, 3.7]];
    subs.forEach(([dx, dz], si) => {
      const sKey = `out-${oi}-${si}-${seed}`;
      const r = ark3dHash(sKey);
      const bh = 3.8 + r * 9.2;
      addAppleCityBuilding(T, syntheticCityGroup, {
        x: ox + dx, z: oz + dz,
        w: 4.7 + r * 1.7, h: bh, d: 4.5 + (1 - r) * 1.6,
        palette: palettes[(oi * 2 + si) % palettes.length],
        roofStyle: roofStyles[(oi + si) % roofStyles.length],
        seed: sKey,
        cornerShop: false,
        castShadow: false
      }, rectAOMat, null, cityPool);
    });
  });

  // Regional outer ring (±64) so zoomed-out panoramic framing stays dense & vibrant
  const farRingCoords = [
    [-64, -64], [-42, -64], [-20, -64], [0, -64], [20, -64], [42, -64], [64, -64],
    [-64, -42], [64, -42], [-64, -20], [64, -20], [-64, 0], [64, 0],
    [-64, 20], [64, 20], [-64, 42], [64, 42],
    [-64, 64], [-42, 64], [-20, 64], [0, 64], [20, 64], [42, 64], [64, 64]
  ];
  farRingCoords.forEach(([fx, fz], fi) => {
    const fPad = new T.Mesh(new T.BoxGeometry(16.2, 0.18, 16.2), sidewalkMat);
    fPad.position.set(fx, 0.09, fz); syntheticCityGroup.add(fPad);
    if (fi % 5 === 2) {
      const fLawn = new T.Mesh(new T.BoxGeometry(14.0, 0.12, 14.0), parkGrassMat);
      fLawn.position.set(fx, 0.22, fz); syntheticCityGroup.add(fLawn);
      addAppleMapsTree(T, syntheticCityGroup, fx - 3.2, fz - 2.4, 1.16, null, 'apple');
      addAppleMapsTree(T, syntheticCityGroup, fx + 3.0, fz + 2.6, 1.08, null, 'apple');
      addAppleMapsTree(T, syntheticCityGroup, fx + 0.4, fz - 0.6, 1.12, null, 'apple');
      return;
    }
    const fCourt = new T.Mesh(new T.BoxGeometry(8.0, 0.08, 8.0), parkGrassMat);
    fCourt.position.set(fx, 0.20, fz); syntheticCityGroup.add(fCourt);
    addAppleMapsTree(T, syntheticCityGroup, fx, fz, 0.96, null, 'apple');
    [[-3.8, -3.4], [3.8, 3.6]].forEach(([dx, dz], si) => {
      const sKey = `far-${fi}-${si}-${seed}`;
      const r = ark3dHash(sKey);
      addAppleCityBuilding(T, syntheticCityGroup, {
        x: fx + dx, z: fz + dz,
        w: 5.8 + r * 2.0, h: 3.4 + r * 7.6, d: 5.6 + (1 - r) * 1.8,
        palette: palettes[(fi * 2 + si) % palettes.length],
        roofStyle: roofStyles[(fi + si) % roofStyles.length],
        seed: sKey,
        cornerShop: false,
        castShadow: false
      }, null, null, cityPool);
    });
  });

  // Streetlamps with Warm Light Pools at Key Intersections
  [
    [6.4, 6.4], [-6.4, 6.4], [12.8, 6.4], [6.4, -6.4], [-6.4, -6.4],
    [12.8, -6.4], [6.4, 12.8], [-6.4, 12.8], [12.8, 12.8], [12.8, -14.5], [-12.8, 6.4]
  ].forEach(([lx, lz]) => addCityLamp(T, syntheticCityGroup, lx, lz, warmPoolTex));

  // Boulevard Trees Lining Sidewalks
  const streetTrees = [
    [-6.6, 2.2, 0.82], [-6.6, -2.0, 0.86], [6.6, 2.4, 0.80], [6.6, -2.4, 0.84],
    [-2.5, 6.6, 0.78], [-2.5, -6.6, 0.85], [2.5, -6.6, 0.82],
    [12.6, 2.0, 0.86], [12.6, -2.5, 0.82], [-12.6, 2.4, 0.88], [-12.6, -2.8, 0.84],
    [2.6, 12.6, 0.85], [-2.8, 12.6, 0.88], [2.4, -12.6, 0.86], [-2.6, -12.6, 0.84],
    [12.6, 12.6, 0.85], [-12.6, 12.6, 0.90], [26.8, -6.4, 0.92], [-26.8, 6.4, 0.90]
  ];
  streetTrees.forEach(([tx, tz, sc]) => addAppleMapsTree(T, syntheticCityGroup, tx, tz, sc, circleAOMat, 'apple'));

  // Living Traffic with Dynamic Headlight Cones
  const carColors = [0x3b82f6, 0xf8fafc, 0xef4444, 0x64748b, 0xf59e0b];
  const carConfigs = [
    { x: 8.2, z: -34, rot: 0, axis: 'z', dir: 1, speed: 0.082 },
    { x: 10.8, z: 36, rot: Math.PI, axis: 'z', dir: -1, speed: 0.074 },
    { x: -10.8, z: 22, rot: 0, axis: 'z', dir: 1, speed: 0.068 },
    { x: -38, z: 10.8, rot: Math.PI / 2, axis: 'x', dir: 1, speed: 0.072 },
    { x: 36, z: -8.2, rot: -Math.PI / 2, axis: 'x', dir: -1, speed: 0.078 }
  ];
  carConfigs.forEach((cc, i) => {
    const mesh = addCityCar(T, syntheticCityGroup, cc.x, cc.z, cc.rot, carColors[i % carColors.length], coneTex);
    ark3d.movingCars.push({ mesh, axis: cc.axis, dir: cc.dir, min: -48, max: 48, speed: cc.speed });
  });

  scene.add(syntheticCityGroup);
  ark3d.syntheticCityGroup = syntheticCityGroup;
  ark3d.sharedCityAssets = { cityPool, circleAOMat, rectAOMat, roadMat, sidewalkMat, parkGrassMat, warmPoolTex };

  // Regional POI 3D Beacons Layer (Escolas, Academias, Supermercados, Shoppings & Hospitais)
  ark3d.regionalPOIGroup = new T.Group();
  ark3d.regionalBeacons = [];
  scene.add(ark3d.regionalPOIGroup);

  // Walkability Rings (5 min / 10 min)
  ark3d.walkRingsGroup = buildArk3DWalkRings(T);
  scene.add(ark3d.walkRingsGroup);

  // === CINEMATIC 3D RAIN SYSTEM (BIG BEN IN ANYWHERE EFFECT!) ===
  const rainCount = 950;
  const rainPos = new Float32Array(rainCount * 6);
  for (let i = 0; i < rainCount; i++) {
    const rx = (ark3dHash(`rx-${i}`) - 0.5) * 124;
    const ry = ark3dHash(`ry-${i}`) * 54;
    const rz = (ark3dHash(`rz-${i}`) - 0.5) * 124;
    const idx = i * 6;
    rainPos[idx] = rx; rainPos[idx + 1] = ry; rainPos[idx + 2] = rz;
    rainPos[idx + 3] = rx - 0.14; rainPos[idx + 4] = ry - 1.35; rainPos[idx + 5] = rz - 0.08;
  }
  const rainGeo = new T.BufferGeometry();
  rainGeo.setAttribute('position', new T.BufferAttribute(rainPos, 3));
  const rainMat = new T.LineBasicMaterial({ color: 0xcbe4ff, transparent: true, opacity: 0.42, depthWrite: false });
  const rainLines = new T.LineSegments(rainGeo, rainMat);
  rainLines.visible = false;
  scene.add(rainLines);
  ark3d.rainSystem = { mesh: rainLines, geo: rainGeo, count: rainCount };

  return scene;
}

/* --- APPLY DAY / SUNSET / NIGHT / RAIN ATMOSPHERE --- */
function setArk3DSkyMode(mode) {
  ark3d.skyMode = (mode === 'sunset' || mode === 'night' || mode === 'rain') ? mode : 'day';
  ['day', 'sunset', 'night', 'rain'].forEach(k => {
    const btn = document.getElementById('ark3d-time-' + k);
    if (btn) {
      btn.classList.toggle('is-active', ark3d.skyMode === k);
      btn.setAttribute('aria-pressed', ark3d.skyMode === k ? 'true' : 'false');
    }
  });
  const stage = document.getElementById('ark3d-stage');
  if (stage) stage.dataset.sky = ark3d.skyMode;

  if (!ark3d.scene || !ark3d.lights.sun) return;
  const T = window.THREE;
  const presets = {
    day: {
      bg: 0xdce6f2, fog: 0xe2eaf4, fogDens: 0.00058,
      hemiSky: 0xe6f2ff, hemiGnd: 0x7b81a4, hemiInt: 1.08,
      sunCol: 0xfff3dc, sunInt: 1.68, sunPos: [38, 54, 26],
      rimCol: 0x90beff, rimInt: 0.38, cloudOp: 0.16,
      roadCol: 0xffffff, crossCol: 0x5c6174, roadRough: 0.84, roadMetal: 0.04,
      sidewalkCol: 0xffffff, groundCol: 0xd5cfc2, grassCol: 0xffffff,
      exposure: 1.06
    },
    sunset: {
      bg: 0x523c52, fog: 0x6c4c5c, fogDens: 0.0022,
      hemiSky: 0xffd0a4, hemiGnd: 0x3b3d52, hemiInt: 0.96,
      sunCol: 0xffa660, sunInt: 1.85, sunPos: [42, 16, 20],
      rimCol: 0x62b8ff, rimInt: 0.56, cloudOp: 0.18,
      roadCol: 0xb8b2c4, crossCol: 0x454a5c, roadRough: 0.65, roadMetal: 0.14,
      sidewalkCol: 0xc2b6ac, groundCol: 0x46485a, grassCol: 0x9bb878,
      exposure: 1.06
    },
    night: {
      bg: 0x131930, fog: 0x1b2342, fogDens: 0.0028,
      hemiSky: 0x495f9c, hemiGnd: 0x1b223b, hemiInt: 0.82,
      sunCol: 0x86a8ff, sunInt: 0.85, sunPos: [-26, 36, -20],
      rimCol: 0x6b8cff, rimInt: 0.72, cloudOp: 0.05,
      roadCol: 0x6c759c, crossCol: 0x262e46, roadRough: 0.42, roadMetal: 0.28,
      sidewalkCol: 0x68728f, groundCol: 0x20273d, grassCol: 0x567458,
      exposure: 1.14
    },
    rain: {
      bg: 0x36455c, fog: 0x4a5b73, fogDens: 0.0036,
      hemiSky: 0x8ea7c4, hemiGnd: 0x2d3748, hemiInt: 0.92,
      sunCol: 0xb6cce6, sunInt: 0.95, sunPos: [22, 38, 18],
      rimCol: 0x76b8f2, rimInt: 0.60, cloudOp: 0.34,
      roadCol: 0x7c8aa3, crossCol: 0x2d384a, roadRough: 0.16, roadMetal: 0.58,
      sidewalkCol: 0x909cad, groundCol: 0x384354, grassCol: 0x789c6c,
      exposure: 1.06
    }
  };

  const pr = presets[ark3d.skyMode];
  ark3d.scene.background = new T.Color(pr.bg);
  ark3d.scene.fog = new T.FogExp2(pr.fog, pr.fogDens);
  if (ark3d.renderer) ark3d.renderer.toneMappingExposure = pr.exposure;
  if (ark3d.skyDomeMat) {
    if (ark3d.skyDomeMat.map) ark3d.skyDomeMat.map.dispose();
    ark3d.skyDomeMat.map = makeSkyDomeTexture(T, ark3d.skyMode);
    ark3d.skyDomeMat.needsUpdate = true;
  }
  if (ark3d.lights.cloudMat) ark3d.lights.cloudMat.opacity = pr.cloudOp;
  ark3d.lights.hemi.color.setHex(pr.hemiSky);
  ark3d.lights.hemi.groundColor.setHex(pr.hemiGnd);
  ark3d.lights.hemi.intensity = pr.hemiInt;
  ark3d.lights.sun.color.setHex(pr.sunCol);
  ark3d.lights.sun.intensity = pr.sunInt;
  ark3d.lights.sun.position.set(...pr.sunPos);
  ark3d.lights.rim.color.setHex(pr.rimCol);
  ark3d.lights.rim.intensity = pr.rimInt;

  if (ark3d.cityMaterials.roadMat) {
    ark3d.cityMaterials.roadMat.color.setHex(pr.roadCol);
    ark3d.cityMaterials.roadMat.roughness = pr.roadRough;
    ark3d.cityMaterials.roadMat.metalness = pr.roadMetal;
    ark3d.cityMaterials.crossMat.color.setHex(pr.crossCol || pr.roadCol);
    ark3d.cityMaterials.crossMat.roughness = pr.roadRough;
    ark3d.cityMaterials.crossMat.metalness = pr.roadMetal;
    ark3d.cityMaterials.sidewalkMat.color.setHex(pr.sidewalkCol);
    ark3d.cityMaterials.baseGroundMat.color.setHex(pr.groundCol);
    ark3d.cityMaterials.parkGrassMat.color.setHex(pr.grassCol);
  }
  ark3d.emissiveMats.forEach(item => {
    item.mat.emissiveIntensity = item[ark3d.skyMode] ?? 0.5;
  });
  ark3d.warmGlowPlanes.forEach(item => {
    item.mat.opacity = item[ark3d.skyMode] ?? 0.0;
  });
  ark3d.headlightCones.forEach(item => {
    item.mat.opacity = item[ark3d.skyMode] ?? 0.0;
  });
  if (ark3d.rainSystem) {
    ark3d.rainSystem.mesh.visible = ark3d.skyMode === 'rain';
  }
}

/* --- SMOOTH CAMERA FLY-TO, GUIDED TOUR, FLYOVER & PLACE CARDS --- */
function flyArk3DCameraTo(dest, durationMs = 900) {
  ark3d.anim = {
    startTs: performance.now(),
    dur: durationMs,
    from: { yaw: ark3d.yaw, pitch: ark3d.pitch, dist: ark3d.dist, tx: ark3d.target.x, ty: ark3d.target.y, tz: ark3d.target.z },
    to: { yaw: dest.yaw, pitch: dest.pitch, dist: dest.dist, tx: dest.target.x, ty: dest.target.y, tz: dest.target.z }
  };
}

function ark3dIsRegionalCat(kind) {
  return !!ARK3D_POI_CATS[kind];
}

function ark3dKindColor(kind) {
  if (ARK3D_POI_CATS[kind]) return ARK3D_POI_CATS[kind].color;
  if (kind === 'hero') return '#111111';
  if (kind === 'park') return '#30D158';
  if (kind === 'transit') return '#0A84FF';
  if (kind === 'comp') return '#5856D6';
  return '#007AFF';
}

function ark3dKindHex(kind) {
  if (ARK3D_POI_CATS[kind]) return ARK3D_POI_CATS[kind].hex;
  if (kind === 'hero') return 0x111111;
  if (kind === 'park') return 0x30d158;
  if (kind === 'transit') return 0x0a84ff;
  if (kind === 'comp') return 0x5856d6;
  return 0x007aff;
}

function ark3dKindIcon(kind) {
  if (typeof arkIcon === 'function') {
    const map = {
      school: 'school',
      gym: 'gym',
      supermarket: 'cart',
      mall: 'bag',
      hospital: 'hospital',
      park: 'tree',
      transit: 'tram',
      amenity: 'droplet',
      comp: 'buildings',
      anchor: 'location',
      hero: 'building'
    };
    return arkIcon(map[kind] || 'building', { size: 12, weight: 'Filled' });
  }
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path stroke-linecap="round" stroke-linejoin="round" d="M3 21h18M5 21V4h10v17m0-12h4v12M9 8h2m-2 4h2m-2 4h2"/></svg>';
}

function syncArk3DControlsUI() {
  const tourBtn = document.getElementById('ark3d-tour-btn');
  if (tourBtn) {
    tourBtn.innerHTML = ark3d.tourPlaying
      ? '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg><span>Pausar tour</span>'
      : '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4v16l14-8z"/></svg><span>Tour guiado</span>';
    tourBtn.setAttribute('aria-pressed', ark3d.tourPlaying ? 'true' : 'false');
  }
  const flyBtn = document.getElementById('ark3d-fly-btn');
  if (flyBtn) {
    flyBtn.classList.toggle('is-active', !!ark3d.flyover);
    flyBtn.setAttribute('aria-pressed', ark3d.flyover ? 'true' : 'false');
    flyBtn.innerHTML = ark3d.flyover
      ? '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" d="M8 5v14M16 5v14"/></svg><span>Parar voo</span>'
      : '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path stroke-linecap="round" stroke-linejoin="round" d="M21 3L3 10l8 3 3 8 7-18z"/></svg><span>Sobrevoar</span>';
  }
  const footer = document.getElementById('ark3d-footer-hud');
  if (footer) footer.classList.toggle('is-card-open', !!ark3d.activePlaceId);

  document.querySelectorAll('.ark3d-nav-chip').forEach(el => {
    const pid = el.dataset.placeId || '';
    const isAct = (!ark3d.activePlaceId && pid === '__overview__') || (ark3d.activePlaceId && pid === ark3d.activePlaceId);
    el.classList.toggle('is-active', !!isAct);
  });
}

function stopArk3DTour(keepFlyover = false) {
  ark3d.tourPlaying = false;
  if (ark3d.tourTimer) { clearTimeout(ark3d.tourTimer); ark3d.tourTimer = null; }
  if (!keepFlyover) ark3d.flyover = false;
  syncArk3DControlsUI();
}

function toggleArk3DTour() {
  if (ark3d.tourPlaying) {
    stopArk3DTour(false);
    return;
  }
  if (!ark3d.places.length) return;
  ark3d.flyover = false;
  ark3d.tourPlaying = true;
  syncArk3DControlsUI();

  const curIdx = ark3d.places.findIndex(p => p.id === ark3d.activePlaceId);
  let nextIdx = curIdx < 0 ? 0 : (curIdx + 1) % ark3d.places.length;

  const stepTour = () => {
    if (!ark3d.tourPlaying || !ark3d.places.length) return;
    focusArk3DPlace(ark3d.places[nextIdx].id, { fromTour: true });
    nextIdx = (nextIdx + 1) % ark3d.places.length;
    ark3d.tourTimer = setTimeout(() => {
      if (!ark3d.tourPlaying) return;
      if (nextIdx === 0) {
        ark3d.tourPlaying = false;
        resetArk3DOverview();
        return;
      }
      stepTour();
    }, 3900);
  };
  stepTour();
}

function toggleArk3DFlyover() {
  if (ark3d.flyover) {
    ark3d.flyover = false;
    syncArk3DControlsUI();
    return;
  }
  stopArk3DTour(true);
  ark3d.activePlaceId = null;
  document.getElementById('ark3d-back-btn')?.classList.add('hidden');
  document.getElementById('ark3d-detail-card')?.classList.add('hidden');
  document.querySelectorAll('.ark3d-marker, .ark3d-dock-chip').forEach(el => el.classList.remove('is-active'));
  ark3d.flyover = true;
  flyArk3DCameraTo({
    yaw: ark3d.yaw + 0.35,
    pitch: 0.44,
    dist: Math.max(46, ark3d.overview.dist * 0.84),
    target: { x: 0, y: ark3d.overview.target.y * 1.15, z: 0 }
  }, 950);
  syncArk3DControlsUI();
}

function zoomArk3D(factor) {
  ark3d.anim = null;
  ark3d.dist = Math.max(13, Math.min(195, ark3d.dist * factor));
}

function resizeArk3DRenderer() {
  const host = ark3d.container || document.getElementById('ark3d-canvas-host');
  if (!ark3d.renderer || !ark3d.camera || !host) return;
  const nw = host.clientWidth || 720;
  const nh = host.clientHeight || 520;
  ark3d.renderer.setSize(nw, nh, false);
  ark3d.camera.aspect = nw / Math.max(1, nh);
  ark3d.camera.updateProjectionMatrix();
}

function syncArk3DFullscreenBtn() {
  const btn = document.getElementById('ark3d-full-btn');
  if (!btn) return;
  const exp = !!ark3d.isExpanded;
  btn.classList.toggle('is-expanded', exp);
  btn.setAttribute('aria-pressed', exp ? 'true' : 'false');
  btn.title = exp ? 'Sair da tela cheia (Esc)' : 'Expandir mapa em tela cheia';
  btn.setAttribute('aria-label', exp ? 'Sair da tela cheia' : 'Expandir mapa em tela cheia');
  if (typeof arkIcon === 'function') {
    btn.innerHTML = arkIcon(exp ? 'minimize' : 'maximize', { size: 18, weight: 'Outline' });
  } else {
    btn.innerHTML = exp
      ? '<svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 4v5H4m11-5v5h5M4 15h5v5m11-5h-5v5"/></svg>'
      : '<svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
  }
}

function exitArk3DFullscreen() {
  if (!ark3d.isExpanded && !document.fullscreenElement) return;
  ark3d.isExpanded = false;
  document.getElementById('ark3d-wrapper')?.classList.remove('is-expanded');
  document.body.classList.remove('ark-map-expanded-lock');
  if (document.fullscreenElement) {
    document.exitFullscreen?.().catch?.(() => {});
  }
  syncArk3DFullscreenBtn();
  requestAnimationFrame(() => resizeArk3DRenderer());
  setTimeout(resizeArk3DRenderer, 120);
}

function toggleArk3DFullscreen() {
  const wrap = document.getElementById('ark3d-wrapper');
  if (!wrap) return;
  if (ark3d.isExpanded) {
    exitArk3DFullscreen();
    return;
  }
  ark3d.isExpanded = true;
  wrap.classList.add('is-expanded');
  document.body.classList.add('ark-map-expanded-lock');
  syncArk3DFullscreenBtn();
  requestAnimationFrame(() => resizeArk3DRenderer());
  setTimeout(resizeArk3DRenderer, 120);
}

/* --- PILAR 2: REAL SOLAR STUDY (SOUTHERN HEMISPHERE BRAZIL ARC + LIVE SHADOWS) --- */
function formatArk3DHour(h) {
  const hrs = Math.floor(h);
  const mins = Math.round((h - hrs) * 60);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function syncArk3DSolarUI(h) {
  const lbl = document.getElementById('ark3d-solar-pill-lbl');
  const ro = document.getElementById('ark3d-solar-readout');
  const sl = document.getElementById('ark3d-solar-slider');
  const ins = document.getElementById('ark3d-solar-insight');
  const formatted = formatArk3DHour(h);
  if (lbl) lbl.textContent = `Solar · ${formatted}`;
  if (ro) ro.textContent = formatted;
  if (sl) sl.value = String(h);

  const isMorn = h < 11.25;
  const isNoon = h >= 11.25 && h <= 13.75;
  const isAft = h > 13.75;
  document.getElementById('ark3d-sp-morning')?.classList.toggle('is-active', Math.abs(h - 8.5) < 0.8);
  document.getElementById('ark3d-sp-noon')?.classList.toggle('is-active', Math.abs(h - 12) < 0.8);
  document.getElementById('ark3d-sp-afternoon')?.classList.toggle('is-active', Math.abs(h - 16.25) < 0.9);

  if (ins) {
    if (isMorn) {
      ins.innerHTML = `<strong class="text-[#222222]">Sol da manhã (Leste/Norte)</strong> · Iluminação direta suave nas fachadas Leste e Norte; sombras alongadas para Oeste.`;
    } else if (isNoon) {
      ins.innerHTML = `<strong class="text-[#222222]">Sol a pino (Face Norte)</strong> · Máxima insolação na cobertura/piscina e fachada Norte (face mais valorizada no Brasil).`;
    } else {
      ins.innerHTML = `<strong class="text-[#222222]">Sol da tarde (Oeste/Norte)</strong> · Calor térmico mais forte nas fachadas Oeste; observe a sombra real projetada pelos vizinhos.`;
    }
  }
}

function toggleArk3DSolarPanel() {
  ark3d.solarOpen = !ark3d.solarOpen;
  document.getElementById('ark3d-solar-panel')?.classList.toggle('hidden', !ark3d.solarOpen);
  document.getElementById('ark3d-solar-toggle')?.classList.toggle('is-active', ark3d.solarOpen);
  if (ark3d.solarOpen) {
    if (ark3d.skyMode === 'night' || ark3d.skyMode === 'rain') setArk3DSkyMode('day');
    setArk3DSolarHour(ark3d.solarHour);
  }
}

function setArk3DSolarHour(hour) {
  const h = Math.max(6.5, Math.min(18.5, Number(hour) || 9.5));
  ark3d.solarHour = h;
  syncArk3DSolarUI(h);
  if (!ark3d.scene || !ark3d.lights.sun) return;

  // Automatically pick daylight or golden-hour mood while preserving exact solar shadow angle
  const targetMode = (h < 7.3 || h > 16.8) ? 'sunset' : 'day';
  if (ark3d.skyMode !== targetMode) {
    setArk3DSkyMode(targetMode);
  }

  // Real Southern Hemisphere Solar Arc (Brazil ~23.6°S: East +X -> North -Z -> West -X)
  const frac = (h - 6.0) / 12.0; // 0 = 06h East (+X), 0.5 = 12h North (-Z), 1.0 = 18h West (-X)
  const azim = frac * Math.PI;
  const elev = Math.max(0.16, Math.sin(frac * Math.PI) * 1.12);
  const R = 64;
  const sx = R * Math.cos(elev) * Math.cos(azim);
  const sy = R * Math.sin(elev);
  const sz = -R * Math.cos(elev) * Math.sin(azim);

  ark3d.lights.sun.position.set(sx, sy, sz);
  // Dynamic warm-to-crisp solar color temperature
  const warmFactor = Math.max(0, 1 - Math.sin(frac * Math.PI) * 1.35);
  const T = window.THREE;
  if (T) {
    const cNoon = new T.Color(0xfffaf0);
    const cGold = new T.Color(0xff9c52);
    ark3d.lights.sun.color.copy(cNoon).lerp(cGold, warmFactor);
    ark3d.lights.sun.intensity = 1.45 + Math.sin(frac * Math.PI) * 0.45;
  }
}

/* --- PILAR 3: WALKABILITY RINGS (5 MIN / 10 MIN) & ANIMATED 3D STREET ROUTE --- */
function makeWalkRingLabelTexture(T, text, accentHex) {
  const c = document.createElement('canvas');
  c.width = 360; c.height = 76;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 360, 76);
  ctx.fillStyle = 'rgba(9, 13, 22, 0.88)';
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(12, 10, 336, 56, 28) : ctx.fillRect(12, 10, 336, 56);
  ctx.fill();
  ctx.strokeStyle = accentHex || 'rgba(82, 178, 255, 0.95)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.font = '700 24px Inter, -apple-system, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 180, 38);
  const tex = new T.CanvasTexture(c);
  if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
  return tex;
}

function buildArk3DWalkRings(T) {
  const g = new T.Group();
  g.visible = !!ark3d.showWalkRings;

  const makeRing = (radius, label, colorHex, accentCss, opacity, angleRad) => {
    // Glowing 3D torus rim elevated cleanly above streets/sidewalks
    const torus = new T.Mesh(
      new T.TorusGeometry(radius, 0.24, 10, 96),
      new T.MeshBasicMaterial({ color: colorHex, transparent: true, opacity, depthWrite: false })
    );
    torus.rotation.x = Math.PI / 2;
    torus.position.y = 0.56;
    torus.renderOrder = 10;
    g.add(torus);

    // Subtle translucent vertical radar halo curtain cutting cleanly between blocks
    const curtain = new T.Mesh(
      new T.CylinderGeometry(radius, radius, 2.2, 72, 1, true),
      new T.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: opacity * 0.16, side: T.DoubleSide, depthWrite: false })
    );
    curtain.position.y = 1.65;
    curtain.renderOrder = 9;
    g.add(curtain);

    // Soft tinted floor wash
    const fill = new T.Mesh(
      new T.CircleGeometry(radius, 64),
      new T.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: opacity * 0.09, depthWrite: false })
    );
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.36;
    g.add(fill);

    // Floating billboard sprite pill ALWAYS legible above neighboring rooftops
    const spr = new T.Sprite(
      new T.SpriteMaterial({
        map: makeWalkRingLabelTexture(T, label, accentCss),
        transparent: true,
        depthTest: false,
        depthWrite: false
      })
    );
    spr.scale.set(10.8, 2.28, 1);
    spr.position.set(Math.sin(angleRad) * radius, 4.4, Math.cos(angleRad) * radius);
    spr.renderOrder = 25;
    g.add(spr);
  };

  makeRing(21.5, '5 min a pé · 380 m', 0x007aff, 'rgba(56, 189, 248, 0.95)', 0.92, -0.58);
  makeRing(38.0, '10 min a pé · 750 m', 0x38bdf8, 'rgba(125, 211, 252, 0.90)', 0.72, -0.22);
  return g;
}

function toggleArk3DWalkRings() {
  ark3d.showWalkRings = !ark3d.showWalkRings;
  if (ark3d.walkRingsGroup) ark3d.walkRingsGroup.visible = ark3d.showWalkRings;
  document.getElementById('ark3d-rings-btn')?.classList.toggle('is-active', ark3d.showWalkRings);
  // Smoothly widen framing when activating walkability rings so both 5 min & 10 min rings show cleanly
  if (ark3d.showWalkRings && !ark3d.activePlaceId && ark3d.overview) {
    flyArk3DCameraTo({
      yaw: ark3d.yaw,
      pitch: Math.max(ark3d.pitch, 0.74),
      dist: Math.max(ark3d.dist, 98),
      target: { x: 0, y: 1.4, z: 0 }
    }, 700);
  } else if (!ark3d.showWalkRings && !ark3d.activePlaceId && ark3d.overview) {
    flyArk3DCameraTo(ark3d.overview, 650);
  }
}

function clearArk3DRoute() {
  if (ark3d.activeRouteGroup && ark3d.scene) {
    ark3d.scene.remove(ark3d.activeRouteGroup);
  }
  ark3d.activeRouteGroup = null;
  ark3d.activeRouteCurve = null;
  ark3d.activeRouteBeads = [];
}

function showArk3DRouteToPlace(pl) {
  clearArk3DRoute();
  const T = window.THREE;
  if (!T || !ark3d.scene || !pl) return;
  if (pl.kind === 'hero' || pl.kind === 'amenity') return;
  if (typeof pl.slotX !== 'number' || typeof pl.slotZ !== 'number') return;

  const sx = pl.slotX, sz = pl.slotZ;
  const y = 0.62;
  const routeHex = ark3dKindHex(pl.kind);
  // Realistic street-following route from Hero entrance along core avenues (±9.5) to destination!
  const midX = sx >= 0 ? 9.5 : -9.5;
  const midZ = sz >= 0 ? 9.5 : -9.5;
  const pts = [
    new T.Vector3(0, y, 6.2),
    new T.Vector3(0, y, 9.5),
    new T.Vector3(midX, y, 9.5),
    new T.Vector3(midX, y, midZ),
    new T.Vector3(sx * 0.72 + midX * 0.28, y, sz * 0.72 + midZ * 0.28),
    new T.Vector3(sx, y, sz)
  ];
  // Deduplicate very close consecutive points
  const cleanPts = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].distanceTo(cleanPts[cleanPts.length - 1]) > 1.2) cleanPts.push(pts[i]);
  }
  const curve = new T.CatmullRomCurve3(cleanPts, false, 'catmullrom', 0.22);
  const rg = new T.Group();

  // Signature anywhere.place white-cased vivid route ribbon (flat white outer casing + vibrant core on top)
  const flatPts = cleanPts.map(p => new T.Vector3(p.x, 0, p.z));
  const flatCurve = new T.CatmullRomCurve3(flatPts, false, 'catmullrom', 0.22);

  const shadowRibbon = new T.Mesh(
    new T.TubeGeometry(flatCurve, 68, 0.72, 8, false),
    new T.MeshBasicMaterial({ color: 0x142049, transparent: true, opacity: 0.26, depthWrite: false })
  );
  shadowRibbon.scale.y = 0.12;
  shadowRibbon.position.y = 0.44;
  shadowRibbon.renderOrder = 10;
  rg.add(shadowRibbon);

  const casing = new T.Mesh(
    new T.TubeGeometry(flatCurve, 68, 0.56, 10, false),
    new T.MeshBasicMaterial({ color: 0xffffff })
  );
  casing.scale.y = 0.16;
  casing.position.y = 0.54;
  casing.renderOrder = 11;
  rg.add(casing);

  const tube = new T.Mesh(
    new T.TubeGeometry(flatCurve, 68, 0.34, 10, false),
    new T.MeshBasicMaterial({ color: routeHex })
  );
  tube.scale.y = 0.18;
  tube.position.y = 0.64;
  tube.renderOrder = 13;
  rg.add(tube);

  // Origin & Destination Beacon Rings (crisp double-ring Apple Maps pin base)
  [cleanPts[0], cleanPts[cleanPts.length - 1]].forEach((pt, idx) => {
    const outer = new T.Mesh(
      new T.RingGeometry(0.85, 1.45, 28),
      new T.MeshBasicMaterial({ color: idx === 0 ? 0xffffff : routeHex, transparent: true, opacity: 0.95, side: T.DoubleSide, depthWrite: false })
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(pt.x, y - 0.08, pt.z);
    outer.renderOrder = 13;
    rg.add(outer);

    const core = new T.Mesh(
      new T.CircleGeometry(0.60, 24),
      new T.MeshBasicMaterial({ color: idx === 0 ? routeHex : 0xffffff, transparent: true, opacity: 0.95, side: T.DoubleSide, depthWrite: false })
    );
    core.rotation.x = -Math.PI / 2;
    core.position.set(pt.x, y - 0.06, pt.z);
    core.renderOrder = 14;
    rg.add(core);
  });

  // 6 Animated Flowing Pulse Beads along the route
  const beadGeo = new T.SphereGeometry(0.36, 12, 12);
  const beadMat = new T.MeshBasicMaterial({ color: 0xffffff });
  const beads = [];
  for (let i = 0; i < 6; i++) {
    const b = new T.Mesh(beadGeo, beadMat);
    b.renderOrder = 15;
    rg.add(b);
    beads.push(b);
  }

  ark3d.scene.add(rg);
  ark3d.activeRouteGroup = rg;
  ark3d.activeRouteCurve = curve;
  ark3d.activeRouteBeads = beads;
}

/* --- PILAR 1: REAL OPENSTREETMAP (OVERPASS) 3D NEIGHBORHOOD EXTRUSION IN APPLE MAPS STYLE --- */
async function resolveExactLatLngForOSM(empObj, signal) {
  if (empObj?.volumetria && typeof empObj.volumetria.lat === 'number' && typeof empObj.volumetria.lng === 'number') {
    return { lat: empObj.volumetria.lat, lng: empObj.volumetria.lng };
  }
  const addr = String(empObj?.end || '').trim();
  const bairro = String(empObj?.bairro || '').trim();
  const cidade = String(empObj?.cidade || 'Santo André').trim();
  const qKey = `ark_geo_${addr}_${bairro}_${cidade}`.toLowerCase();
  try {
    const cached = sessionStorage.getItem(qKey);
    if (cached) return JSON.parse(cached);
  } catch (_) {}

  if (addr && addr.length > 4) {
    try {
      const q = encodeURIComponent(`${addr}, ${bairro}, ${cidade}, SP, Brazil`);
      const tCtrl = new AbortController();
      const tid = setTimeout(() => tCtrl.abort(), 3200);
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${q}`, {
        signal: signal || tCtrl.signal,
        headers: { 'Accept': 'application/json' }
      });
      clearTimeout(tid);
      if (res.ok) {
        const arr = await res.json();
        if (Array.isArray(arr) && arr[0] && arr[0].lat && arr[0].lon) {
          const hit = { lat: parseFloat(arr[0].lat), lng: parseFloat(arr[0].lon) };
          try { sessionStorage.setItem(qKey, JSON.stringify(hit)); } catch (_) {}
          return hit;
        }
      }
    } catch (_) {}
  }
  if (typeof resolvePropertyLatLng === 'function') return resolvePropertyLatLng(empObj);
  return { lat: -23.6639, lng: -46.5383 };
}

async function loadRealOSMNeighborhoodAsync(T, empObj, meta) {
  if (!ark3d.scene || !ark3d.sharedCityAssets) return;
  if (ark3d.osmAbort) { try { ark3d.osmAbort.abort(); } catch (_) {} }
  const ctrl = new AbortController();
  ark3d.osmAbort = ctrl;

  const badge = document.getElementById('ark3d-osm-badge');
  const badgeTxt = document.getElementById('ark3d-osm-badge-txt');
  if (badgeTxt) badgeTxt.textContent = 'Carregando OSM...';

  try {
    const ll = await resolveExactLatLngForOSM(empObj, ctrl.signal);
    if (ctrl.signal.aborted || !ark3d.scene) return;

    const lat = Number(ll.lat), lng = Number(ll.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const cacheKey = `ark_osm3d_v2_${lat.toFixed(4)}_${lng.toFixed(4)}`;
    let osmData = null;
    try {
      const c = sessionStorage.getItem(cacheKey);
      if (c) osmData = JSON.parse(c);
    } catch (_) {}

    if (!osmData) {
      const query = `[out:json][timeout:8];(way["building"](around:270,${lat},${lng});way["highway"~"^(primary|secondary|tertiary|residential|living_street|unclassified)$"](around:320,${lat},${lng});way["leisure"~"^(park|garden)$"](around:320,${lat},${lng}););out body;>;out skel qt;`;
      const endpoints = [
        'https://overpass-api.de/api/interpreter',
        'https://overpass.kumi.systems/api/interpreter'
      ];
      for (const ep of endpoints) {
        if (ctrl.signal.aborted) return;
        try {
          const epCtrl = new AbortController();
          const onOuterAbort = () => epCtrl.abort();
          ctrl.signal.addEventListener('abort', onOuterAbort, { once: true });
          const tOut = setTimeout(() => epCtrl.abort(), 5800);
          const resp = await fetch(ep, {
            method: 'POST',
            body: 'data=' + encodeURIComponent(query),
            signal: epCtrl.signal
          });
          clearTimeout(tOut);
          ctrl.signal.removeEventListener('abort', onOuterAbort);
          if (resp.ok) {
            const j = await resp.json();
            if (j && Array.isArray(j.elements) && j.elements.length > 10) {
              osmData = j;
              try { sessionStorage.setItem(cacheKey, JSON.stringify(j)); } catch (_) {}
              break;
            }
          }
        } catch (_) {}
      }
    }

    if (ctrl.signal.aborted || !ark3d.scene || !osmData || !Array.isArray(osmData.elements)) {
      if (badgeTxt) badgeTxt.textContent = 'Cidade 3D';
      return;
    }

    const nodes = new Map();
    const buildings = [];
    const roads = [];
    const parks = [];

    osmData.elements.forEach(el => {
      if (el.type === 'node') nodes.set(el.id, [el.lat, el.lon]);
    });
    osmData.elements.forEach(el => {
      if (el.type !== 'way' || !Array.isArray(el.nodes) || el.nodes.length < 2) return;
      const tags = el.tags || {};
      if (tags.building) buildings.push(el);
      else if (tags.highway) roads.push(el);
      else if (tags.leisure) parks.push(el);
    });

    if (buildings.length < 6 && roads.length < 2) {
      if (badgeTxt) badgeTxt.textContent = 'Cidade 3D';
      return;
    }

    // Project real lat/lng to 3D scene meters (1 real meter = 0.30 scene units -> 270m = 81 units!)
    const SCALE = 0.30;
    const cosLat = Math.cos(lat * Math.PI / 180);
    const toXZ = (nLat, nLng) => [
      (nLng - lng) * 111320 * cosLat * SCALE,
      -(nLat - lat) * 111320 * SCALE
    ];

    const realGroup = new T.Group();
    const { cityPool, circleAOMat, roadMat, parkGrassMat } = ark3d.sharedCityAssets;
    const palettes = ['cream', 'sandstone', 'terracotta', 'sky', 'sage', 'warm'];
    const roofKeys = ['slate', 'warm', 'flat', 'hip'];

    // 1. Real OSM Park Polygons
    parks.slice(0, 18).forEach(way => {
      const pts = way.nodes.map(id => nodes.get(id)).filter(Boolean).map(([la, lo]) => toXZ(la, lo));
      if (pts.length < 3) return;
      const shape = new T.Shape();
      shape.moveTo(pts[0][0], -pts[0][1]);
      for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], -pts[i][1]);
      shape.closePath();
      const geo = new T.ShapeGeometry(shape);
      const mesh = new T.Mesh(geo, parkGrassMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.14;
      mesh.receiveShadow = true;
      realGroup.add(mesh);

      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
      const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      if (Math.hypot(cx, cz) > 8.5) addAppleMapsTree(T, realGroup, cx, cz, 1.0, circleAOMat, 'apple');
    });

    // 2. Real OSM Roads + Real Street Name Labels
    const labeledNames = new Set();
    roads.slice(0, 140).forEach(way => {
      const pts = way.nodes.map(id => nodes.get(id)).filter(Boolean).map(([la, lo]) => toXZ(la, lo));
      if (pts.length < 2) return;
      const hw = way.tags?.highway || 'residential';
      const rw = hw === 'primary' ? 5.6 : hw === 'secondary' ? 4.8 : hw === 'tertiary' ? 4.0 : 3.2;
      let longestSeg = null, longestLen = 0;

      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
        const len = Math.hypot(x2 - x1, z2 - z1);
        if (len < 0.6) continue;
        const seg = new T.Mesh(new T.PlaneGeometry(rw, len + rw * 0.45), roadMat);
        seg.rotation.x = -Math.PI / 2;
        seg.rotation.z = Math.atan2(x2 - x1, z2 - z1);
        seg.position.set((x1 + x2) / 2, 0.08, (z1 + z2) / 2);
        seg.receiveShadow = true;
        realGroup.add(seg);
        if (len > longestLen) {
          longestLen = len;
          longestSeg = { mx: (x1 + x2) / 2, mz: (z1 + z2) / 2, ang: Math.atan2(z2 - z1, x2 - x1) };
        }
      }

      const rName = way.tags?.name;
      if (rName && longestSeg && longestLen > 9 && !labeledNames.has(rName) && labeledNames.size < 10) {
        labeledNames.add(rName);
        const lbl = new T.Mesh(
          new T.PlaneGeometry(11.5, 1.4),
          new T.MeshBasicMaterial({ map: makeStreetLabelTexture(T, rName), transparent: true, depthWrite: false })
        );
        lbl.rotation.x = -Math.PI / 2;
        let rot = -longestSeg.ang;
        if (rot > Math.PI / 2) rot -= Math.PI;
        if (rot < -Math.PI / 2) rot += Math.PI;
        lbl.rotation.z = rot;
        lbl.position.set(longestSeg.mx, 0.13, longestSeg.mz);
        realGroup.add(lbl);
      }
    });

    // 3. Real OSM 3D Building Footprints Extruded in Apple Maps Ceramic Style!
    let builtCount = 0;
    buildings.slice(0, 210).forEach((way, idx) => {
      const pts = way.nodes.map(id => nodes.get(id)).filter(Boolean).map(([la, lo]) => toXZ(la, lo));
      if (pts.length < 3) return;
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
      const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      const distC = Math.hypot(cx, cz);
      // Keep clear around central Hero Tower so our detailed architectural hero shines cleanly!
      if (distC < 8.2 || distC > 98) return;

      const shape = new T.Shape();
      shape.moveTo(pts[0][0], -pts[0][1]);
      for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], -pts[i][1]);
      shape.closePath();

      const tags = way.tags || {};
      const parsedH = parseFloat(tags.height);
      const parsedLvl = parseFloat(tags['building:levels']);
      const hHash = ark3dHash(`osmb-${way.id || idx}`);
      const h = Number.isFinite(parsedH) && parsedH > 2
        ? Math.min(20, parsedH * SCALE * 1.15)
        : Number.isFinite(parsedLvl) && parsedLvl > 0
          ? Math.min(18, parsedLvl * 1.15 + 0.8)
          : (3.2 + hHash * 7.8);

      try {
        const geo = new T.ExtrudeGeometry(shape, {
          depth: h,
          bevelEnabled: true,
          bevelThickness: 0.08,
          bevelSize: 0.06,
          bevelSegments: 1
        });
        const pal = palettes[idx % palettes.length];
        const rKey = roofKeys[idx % roofKeys.length];
        const mesh = new T.Mesh(geo, [cityPool.roofs[rKey], cityPool.facades[pal]]);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.y = 0.14;
        mesh.castShadow = distC < 44;
        mesh.receiveShadow = true;
        realGroup.add(mesh);
        builtCount++;
      } catch (_) {}
    });

    if (builtCount >= 6 && ark3d.scene && !ctrl.signal.aborted) {
      if (ark3d.syntheticCityGroup) ark3d.syntheticCityGroup.visible = false;
      ark3d.scene.add(realGroup);
      ark3d.realOSMGroup = realGroup;
      ark3d.osmRealCount = builtCount;
      if (badge) badge.classList.add('is-real');
      if (badgeTxt) badgeTxt.textContent = `OSM Real · ${builtCount} prédios`;
      setArk3DSkyMode(ark3d.skyMode);
    } else if (badgeTxt) {
      badgeTxt.textContent = 'Cidade 3D';
    }
  } catch (_) {
    if (badgeTxt) badgeTxt.textContent = 'Cidade 3D';
  }
}

/* --- REGIONAL POI HIGHLIGHTING: ESCOLAS, ACADEMIAS, SUPERMERCADOS, SHOPPINGS & HOSPITAIS --- */
function loadLocalPOICatalog() {
  if (ark3d.poiCatalogPromise) return ark3d.poiCatalogPromise;
  const src = typeof arkAssetSrc === 'function' ? arkAssetSrc('assets/ark-pois.json') : 'assets/ark-pois.json';
  ark3d.poiCatalogPromise = fetch(src + '?v=15.0')
    .then(r => (r.ok ? r.json() : null))
    .then(j => (j && Array.isArray(j.pois) ? j.pois : []))
    .catch(() => []);
  return ark3d.poiCatalogPromise;
}

function ark3dHaversineM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

function addRegionalPOIBeacon(T, pl) {
  if (!ark3d.regionalPOIGroup || !T) return null;
  const hex = ark3dKindHex(pl.kind);
  const g = new T.Group();
  g.position.set(pl.slotX, 0, pl.slotZ);

  // Soft Apple Maps ground halo ring + translucent radar disc
  const ring = new T.Mesh(
    new T.TorusGeometry(2.15, 0.16, 12, 36),
    new T.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.78, depthWrite: false })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.44;
  ring.renderOrder = 10;
  g.add(ring);

  const disc = new T.Mesh(
    new T.CircleGeometry(2.15, 32),
    new T.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.16, depthWrite: false })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.34;
  disc.renderOrder = 9;
  g.add(disc);

  // Delicate Apple Maps glass-like vertical stem
  const beamH = 6.8;
  const beam = new T.Mesh(
    new T.CylinderGeometry(0.11, 0.24, beamH, 12, 1, true),
    new T.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.32, side: T.DoubleSide, depthWrite: false })
  );
  beam.position.y = beamH / 2 + 0.4;
  beam.renderOrder = 11;
  g.add(beam);

  // Glossy Apple Maps iOS 27 floating pearl pin + crisp white equatorial halo
  const gem = new T.Group();
  const pearl = new T.Mesh(
    new T.SphereGeometry(0.92, 18, 14),
    new T.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: 0.28,
      roughness: 0.16,
      metalness: 0.18
    })
  );
  gem.add(pearl);
  const halo = new T.Mesh(
    new T.TorusGeometry(1.16, 0.10, 10, 28),
    new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 })
  );
  halo.rotation.x = Math.PI / 2.2;
  gem.add(halo);
  gem.position.y = beamH + 1.3;
  g.add(gem);

  ark3d.regionalPOIGroup.add(g);
  const entry = { placeId: pl.id, kind: pl.kind, group: g, gem, baseY: beamH + 1.3, phase: ark3dHash(pl.id) * Math.PI * 2 };
  ark3d.regionalBeacons.push(entry);
  return entry;
}

function buildArk3DMarkerHtml(pl) {
  const dotColor = ark3dKindColor(pl.kind);
  const isCat = ark3dIsRegionalCat(pl.kind);
  const isHero = pl.kind === 'hero';
  const shortDist = pl.shortDist || '';
  const isAct = ark3d.activePlaceId === pl.id;
  const shortLabel = (pl.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim().slice(0, isCat ? 22 : 24).replace(/[\s(·-]+$/, '');
  return `
    <button type="button" class="ark3d-marker ${isHero ? 'is-hero' : ''} ${isCat ? 'is-poi-cat' : ''} ${isAct ? 'is-active' : ''}" data-place-id="${pl.id}" data-kind="${pl.kind}" style="--pin-accent:${dotColor};" onclick="focusArk3DPlace('${pl.id}')">
      <span class="ark3d-pin-pill">
        <span class="ark3d-pin-ico">${ark3dKindIcon(pl.kind)}</span>
        <span class="ark3d-marker-name">${shortLabel}</span>
        ${shortDist ? `<span class="ark3d-pin-dist">${shortDist}</span>` : ''}
      </span>
      <span class="ark3d-pin-stem" aria-hidden="true"></span>
      <span class="ark3d-pin-anchor" aria-hidden="true"></span>
    </button>
  `;
}

function rebuildArk3DMarkersAndFilters() {
  const markersHost = document.getElementById('ark3d-markers');
  if (markersHost) {
    markersHost.innerHTML = ark3d.places.map(pl => buildArk3DMarkerHtml(pl)).join('');
  }

  const filterHost = document.getElementById('ark3d-cat-filters');
  if (filterHost) {
    const counts = {};
    ARK3D_POI_CAT_ORDER.forEach(c => { counts[c] = 0; });
    if (ark3d.regionalCatalogStats) {
      ARK3D_POI_CAT_ORDER.forEach(c => {
        counts[c] = ark3d.regionalCatalogStats.byCat[c]?.count || 0;
      });
    } else {
      ark3d.places.forEach(pl => {
        if (counts[pl.kind] !== undefined) counts[pl.kind]++;
      });
    }
    const totalReg = ARK3D_POI_CAT_ORDER.reduce((s, c) => s + counts[c], 0);
    const activeCat = ark3d.activeCategory || 'all';
    const allChip = `
      <button type="button" class="ark3d-cat-chip ${activeCat === 'all' ? 'is-active' : ''}" style="--cat-accent:#111111;" onclick="setArk3DCategoryFilter('all')">
        <span class="ark3d-cat-dot"></span>
        <span>Região completa</span>
        ${totalReg > 0 ? `<span class="ark3d-cat-cnt">${totalReg}</span>` : ''}
      </button>
    `;
    const catChips = ARK3D_POI_CAT_ORDER.map(cat => {
      const cfg = ARK3D_POI_CATS[cat];
      const cnt = counts[cat];
      return `
        <button type="button" class="ark3d-cat-chip ${activeCat === cat ? 'is-active' : ''}" style="--cat-accent:${cfg.color};" onclick="setArk3DCategoryFilter('${cat}')">
          <span class="ark3d-cat-dot"></span>
          <span>${cfg.label}</span>
          <span class="ark3d-cat-cnt">${cnt}</span>
        </button>
      `;
    }).join('');
    filterHost.innerHTML = allChip + catChips;
  }

  const chipsHost = document.getElementById('ark3d-bottom-chips');
  if (chipsHost) {
    const activeCat = ark3d.activeCategory || 'all';
    const filtered = activeCat === 'all'
      ? ark3d.places
      : ark3d.places.filter(pl => pl.kind === 'hero' || pl.kind === activeCat);
    chipsHost.innerHTML = filtered.map(pl => {
      const col = ark3dKindColor(pl.kind);
      const isAct = ark3d.activePlaceId === pl.id;
      return `
        <button type="button" data-place-id="${pl.id}" onclick="focusArk3DPlace('${pl.id}')" class="ark3d-dock-chip ark-pill-dark px-3 py-1.5 text-[12px] whitespace-nowrap inline-flex items-center gap-1.5 ${isAct ? 'is-active' : ''}">
          <span style="width:7px;height:7px;border-radius:9999px;background:${col};flex-shrink:0;"></span>
          <span>${pl.name.slice(0, 24)}</span>
          <span class="text-[#717171] text-[11px] tabular">${pl.shortDist || pl.distLabel.split('·')[0].trim()}</span>
        </button>
      `;
    }).join('');
  }

  if (typeof renderArkRegionAnalysisPanel === 'function' && ark3d.emp) {
    renderArkRegionAnalysisPanel(ark3d.emp);
  }
}

function setArk3DCategoryFilter(cat) {
  const next = (cat && cat !== 'all' && ark3d.activeCategory === cat) ? 'all' : (cat || 'all');
  ark3d.activeCategory = next;

  // Toggle 3D beacons visibility/emphasis
  ark3d.regionalBeacons.forEach(b => {
    if (b.group) b.group.visible = (next === 'all' || b.kind === next);
  });

  if (next !== 'all' && ark3d.activePlaceId) {
    const cur = ark3d.places.find(p => p.id === ark3d.activePlaceId);
    if (cur && cur.kind !== next && cur.kind !== 'hero') {
      ark3d.activePlaceId = null;
      clearArk3DRoute();
      document.getElementById('ark3d-back-btn')?.classList.add('hidden');
      document.getElementById('ark3d-detail-card')?.classList.add('hidden');
    }
  }

  // Gently widen camera on regional filter so all matching highlights across the neighborhood are framed
  if (!ark3d.activePlaceId && ark3d.overview) {
    flyArk3DCameraTo({
      yaw: ark3d.yaw,
      pitch: next === 'all' ? ark3d.overview.pitch : Math.max(ark3d.pitch, 0.74),
      dist: next === 'all' ? ark3d.overview.dist : Math.max(ark3d.dist, 132),
      target: { x: 0, y: 1.8, z: 0 }
    }, 620);
  }

  rebuildArk3DMarkersAndFilters();
  syncArk3DControlsUI();
}

async function loadRegionalPOIsAsync(T, empObj, meta) {
  if (!ark3d.scene || !ark3d.regionalPOIGroup) return;
  if (ark3d.poiAbort) { try { ark3d.poiAbort.abort(); } catch (_) {} }
  const ctrl = new AbortController();
  ark3d.poiAbort = ctrl;

  try {
    const ll = await resolveExactLatLngForOSM(empObj, ctrl.signal);
    if (ctrl.signal.aborted || !ark3d.scene) return;
    const lat = Number(ll.lat), lng = Number(ll.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const candidates = [];
    const seenKeys = new Set();
    const pushCand = (kind, name, addr, la, lo, opts = {}) => {
      if (!ARK3D_POI_CATS[kind] || !name || !Number.isFinite(la) || !Number.isFinite(lo)) return;
      const distM = Math.round(ark3dHaversineM(lat, lng, la, lo));
      const maxR = 3800; // Full 3.8 km regional radius across all 5 categories
      if (distM > maxR || distM < 15) return;
      const key = `${kind}:${name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '').slice(0, 14)}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      candidates.push({
        kind, name: name.trim(), addr: addr || '', lat: la, lng: lo, distM,
        priority: opts.priority || 1,
        rating: opts.rating || null,
        reviews: opts.reviews || null,
        desc: opts.desc || ''
      });
    };

    // 1. Instant curated local POI catalog (Santo André / ABC — 0ms latency, offline-safe)
    const localPois = await loadLocalPOICatalog();
    if (ctrl.signal.aborted || !ark3d.scene) return;
    localPois.forEach(p => {
      pushCand(p.kind, p.name, p.addr, Number(p.lat), Number(p.lng), {
        priority: p.p || 1, rating: p.rating, reviews: p.reviews, desc: p.desc
      });
    });

    // 2. Also pull any live OSM POIs already attached by backend server.py
    if (Array.isArray(empObj?.qa?.osmPois)) {
      empObj.qa.osmPois.forEach(p => {
        const catLow = String((p.cat || '') + ' ' + (p.name || '')).toLowerCase();
        let kind = null;
        if (/shopping|mall|plaza/i.test(catLow)) kind = 'mall';
        else if (/hospital|maternidade|pronto/i.test(catLow)) kind = 'hospital';
        else if (/mercado|supermercado|hipermercado|hortifruti|coop|carrefour/i.test(catLow)) kind = 'supermarket';
        else if (/academia|fitness|smart\s*fit|bluefit|pilates|crossfit/i.test(catLow)) kind = 'gym';
        else if (/escola|col[ée]gio|faculdade|universidade|educa/i.test(catLow)) kind = 'school';
        if (kind && p.lat && p.lng) pushCand(kind, p.name, p.addr || '', Number(p.lat), Number(p.lng), { priority: 2 });
      });
    }

    // 3. Live Overpass POI query (for cities outside Santo André OR if any category still has < 2 hits)
    const needLive = ARK3D_POI_CAT_ORDER.some(c => candidates.filter(x => x.kind === c).length < 2);
    if (needLive) {
      const poiCacheKey = `ark_pois_osm_${lat.toFixed(3)}_${lng.toFixed(3)}`;
      let osmPois = null;
      try {
        const cached = sessionStorage.getItem(poiCacheKey);
        if (cached) osmPois = JSON.parse(cached);
      } catch (_) {}

      if (!osmPois) {
        const q = `[out:json][timeout:7];(nwr["amenity"~"^(school|college|university)$"](around:1500,${lat},${lng});nwr["leisure"="fitness_centre"](around:1500,${lat},${lng});nwr["shop"~"^(supermarket|hypermarket|mall)$"](around:2200,${lat},${lng});nwr["amenity"~"^(hospital|clinic)$"](around:2200,${lat},${lng}););out center tags 60;`;
        for (const ep of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
          if (ctrl.signal.aborted) return;
          try {
            const epCtrl = new AbortController();
            const onOuter = () => epCtrl.abort();
            ctrl.signal.addEventListener('abort', onOuter, { once: true });
            const tOut = setTimeout(() => epCtrl.abort(), 5000);
            const resp = await fetch(ep, { method: 'POST', body: 'data=' + encodeURIComponent(q), signal: epCtrl.signal });
            clearTimeout(tOut);
            ctrl.signal.removeEventListener('abort', onOuter);
            if (resp.ok) {
              const j = await resp.json();
              if (j && Array.isArray(j.elements)) {
                osmPois = j.elements;
                try { sessionStorage.setItem(poiCacheKey, JSON.stringify(osmPois)); } catch (_) {}
                break;
              }
            }
          } catch (_) {}
        }
      }

      if (Array.isArray(osmPois)) {
        osmPois.forEach(el => {
          const tags = el.tags || {};
          const nm = (tags.name || '').trim();
          const c = el.center || el;
          if (!nm || !c.lat || !c.lon) return;
          let kind = null;
          if (tags.shop === 'mall') kind = 'mall';
          else if (tags.amenity === 'hospital' || tags.amenity === 'clinic') kind = 'hospital';
          else if (tags.shop === 'supermarket' || tags.shop === 'hypermarket') kind = 'supermarket';
          else if (tags.leisure === 'fitness_centre') kind = 'gym';
          else if (tags.amenity === 'school' || tags.amenity === 'college' || tags.amenity === 'university') kind = 'school';
          if (kind) {
            const street = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(', ');
            pushCand(kind, nm, street, Number(c.lat), Number(c.lon), { priority: tags.amenity === 'hospital' || tags.shop === 'mall' ? 2 : 1 });
          }
        });
      }
    }

    if (ctrl.signal.aborted || !ark3d.scene || !candidates.length) return;

    // Record complete regional catalog counts & nearest highlights per category for the Regional Analysis panel
    const byCat = {};
    let totalCount = 0;
    ARK3D_POI_CAT_ORDER.forEach(cat => {
      const sorted = candidates.filter(c => c.kind === cat).sort((a, b) => a.distM - b.distM);
      totalCount += sorted.length;
      byCat[cat] = {
        count: sorted.length,
        nearest: sorted[0] || null,
        top: sorted.slice(0, 3)
      };
    });
    ark3d.regionalCatalogStats = { total: totalCount, radiusKm: 3.8, byCat };

    // Pick top 2 per category for 3D map beacons (keeps 3D canvas clean & uncluttered)
    const selected = [];
    ARK3D_POI_CAT_ORDER.forEach(cat => {
      const list = candidates
        .filter(c => c.kind === cat)
        .sort((a, b) => (a.distM - (a.priority > 1 ? 260 : 0)) - (b.distM - (b.priority > 1 ? 260 : 0)))
        .slice(0, 2);
      selected.push(...list);
    });
    if (!selected.length) return;

    // Project real compass bearings onto 3D map radius (16..62 units) with collision nudging
    const cosLat = Math.cos(lat * Math.PI / 180);
    const occupied = [
      { x: 0, z: 0 },
      ...ark3d.places.filter(p => typeof p.slotX === 'number').map(p => ({ x: p.slotX, z: p.slotZ }))
    ];

    // Remove previously injected regional POIs if re-running
    ark3d.places = ark3d.places.filter(p => !p._isRegionalPoi);
    while (ark3d.regionalPOIGroup.children.length) {
      ark3d.regionalPOIGroup.remove(ark3d.regionalPOIGroup.children[0]);
    }
    ark3d.regionalBeacons = [];

    selected.forEach((item, idx) => {
      const dxM = (item.lng - lng) * 111320 * cosLat;
      const dzM = -(item.lat - lat) * 111320;
      let ang = Math.atan2(dxM, dzM);
      // Smooth piecewise radial compression preserving exact N/S/E/W compass direction
      let rad = item.distM <= 260
        ? 16.5 + (item.distM / 260) * 15.5
        : 32.0 + Math.min(31.0, Math.log10(item.distM / 260 + 1) * 28.0);

      // Gentle angular nudge if colliding with an existing landmark slot
      for (let tries = 0; tries < 10; tries++) {
        const tx = Math.sin(ang) * rad;
        const tz = Math.cos(ang) * rad;
        const tooClose = occupied.some(o => Math.hypot(o.x - tx, o.z - tz) < 10.5);
        if (!tooClose) break;
        ang += (tries % 2 === 0 ? 1 : -1) * 0.16 * (Math.floor(tries / 2) + 1);
        rad = Math.min(64, rad + 1.4);
      }

      const sx = Math.sin(ang) * rad;
      const sz = Math.cos(ang) * rad;
      occupied.push({ x: sx, z: sz });

      const walkMin = Math.max(2, Math.round(item.distM / 78));
      const driveMin = Math.max(2, Math.round(item.distM / 420));
      const cfg = ARK3D_POI_CATS[item.kind];
      const shortDist = item.distM >= 1000 ? `${(item.distM / 1000).toFixed(1).replace('.', ',')} km` : `${item.distM} m`;
      const timeLabel = item.distM <= 1200 ? `${walkMin} min a pé` : `${driveMin} min carro`;
      const ratingNote = item.rating ? ` Avaliação ${String(item.rating).replace('.', ',')}★${item.reviews ? ' (' + item.reviews + ' aval.)' : ''}.` : '';
      const defaultNote = item.desc
        || `${cfg.singular} real a ${shortDist} (${timeLabel}) do imóvel — reforça conveniência diária e valorização em ${empObj.bairro || 'sua região'}.${ratingNote}`;

      const pl = {
        id: `reg-${item.kind}-${idx}`,
        kind: item.kind,
        _isRegionalPoi: true,
        badge: cfg.singular,
        name: item.name,
        shortDist,
        distM: item.distM,
        distLabel: `${timeLabel} · ${shortDist}`,
        note: defaultNote,
        secondary: item.addr || `${empObj.bairro || ''}, ${empObj.cidade || 'Santo André'}`,
        slotX: sx,
        slotZ: sz,
        anchor: [sx, 10.2, sz],
        cam: {
          yaw: Math.atan2(sx, sz) + 0.52,
          pitch: 0.44,
          dist: 24,
          target: { x: sx, y: 3.4, z: sz }
        },
        actionLabel: 'Voltar à região →',
        actionFn: () => resetArk3DOverview()
      };

      ark3d.places.push(pl);
      addRegionalPOIBeacon(T, pl);
    });

    // Respect current activeCategory filter if user already clicked a category
    if (ark3d.activeCategory && ark3d.activeCategory !== 'all') {
      ark3d.regionalBeacons.forEach(b => {
        if (b.group) b.group.visible = (b.kind === ark3d.activeCategory);
      });
    }

    rebuildArk3DMarkersAndFilters();
  } catch (_) {}
}

function focusArk3DPlace(placeId, opts = {}) {
  const pl = ark3d.places.find(x => x.id === placeId);
  if (!pl) return;
  if (!opts.fromTour) stopArk3DTour(false);
  else ark3d.flyover = false;

  ark3d.activePlaceId = pl.id;
  flyArk3DCameraTo(pl.cam, 880);

  // Draw animated 3D street route from Hero entrance to surrounding POIs!
  if (pl.kind !== 'hero' && pl.kind !== 'amenity') {
    showArk3DRouteToPlace(pl);
  } else {
    clearArk3DRoute();
  }

  document.getElementById('ark3d-back-btn')?.classList.remove('hidden');
  document.querySelectorAll('.ark3d-marker').forEach(el => {
    el.classList.toggle('is-active', el.dataset.placeId === pl.id);
  });
  document.querySelectorAll('.ark3d-dock-chip').forEach(el => {
    el.classList.toggle('is-active', el.dataset.placeId === pl.id);
  });
  syncArk3DControlsUI();

  const card = document.getElementById('ark3d-detail-card');
  if (card) {
    const idx = ark3d.places.indexOf(pl);
    const nextPl = ark3d.places[(idx + 1) % ark3d.places.length];
    const kindColor = ark3dKindColor(pl.kind);
    card.innerHTML = `
      <button type="button" onclick="resetArk3DOverview()" class="ark3d-detail-close" aria-label="Fechar detalhes">✕</button>
      ${pl.photo ? `
        <div class="ark3d-detail-photo">
          <img src="${pl.photo}" onerror="this.parentElement.style.display='none'" alt="${pl.name}" />
        </div>
      ` : ''}
      <div class="ark3d-detail-copy">
        <div class="flex items-center gap-2 text-[11px] font-semibold" style="color:${kindColor}">
          <span class="w-2 h-2 rounded-full" style="background:${kindColor}"></span>
          <span>${pl.badge}</span>
          <span class="text-[#CCCCCC]">·</span>
          <span class="text-[#6A6A6A] font-medium tabular">${pl.distLabel}</span>
        </div>
        <h3 class="text-[19px] font-semibold text-[#222222] tracking-[-0.02em] leading-tight mt-1 pr-6">${pl.name}</h3>
        <p class="text-[12.5px] text-[#484848] leading-relaxed mt-1.5">${pl.note}</p>
        <p class="text-[11.5px] text-[#717171] mt-1">${pl.secondary || ''}</p>
        <div class="flex items-center gap-2 flex-wrap mt-3">
          <button type="button" id="ark3d-detail-primary-act" class="ark-pill-white px-3.5 py-1.5 text-[12px]">${pl.actionLabel || 'Ver detalhes'}</button>
          ${nextPl && nextPl.id !== pl.id ? `<button type="button" onclick="focusArk3DPlace('${nextPl.id}')" class="ark-pill-dark px-3 py-1.5 text-[12px]">Próximo: ${nextPl.name.slice(0, 18)} →</button>` : ''}
        </div>
      </div>
    `;
    const actBtn = card.querySelector('#ark3d-detail-primary-act');
    if (actBtn && typeof pl.actionFn === 'function') actBtn.onclick = pl.actionFn;
    card.classList.toggle('has-photo', !!pl.photo);
    card.classList.remove('hidden');
  }
}

function resetArk3DOverview() {
  stopArk3DTour(false);
  clearArk3DRoute();
  ark3d.activePlaceId = null;
  flyArk3DCameraTo(ark3d.overview, 850);
  document.getElementById('ark3d-back-btn')?.classList.add('hidden');
  document.getElementById('ark3d-detail-card')?.classList.add('hidden');
  document.querySelectorAll('.ark3d-marker, .ark3d-dock-chip').forEach(el => el.classList.remove('is-active'));
  syncArk3DControlsUI();
}

/* --- PROJECT 3D ANCHORS TO ARCHITECTURAL STEM PINS --- */
function updateArk3DMarkers(W, H) {
  const T = window.THREE;
  if (!T || !ark3d.camera) return;
  const v = new T.Vector3();
  const visible = [];
  const hasFocus = !!ark3d.activePlaceId;
  const activeCat = ark3d.activeCategory || 'all';

  ark3d.places.forEach(pl => {
    const el = document.querySelector(`.ark3d-marker[data-place-id="${pl.id}"]`);
    if (!el) return;
    const isFocused = ark3d.activePlaceId === pl.id;
    // Category filter visibility
    if (activeCat !== 'all' && !isFocused && pl.kind !== 'hero' && pl.kind !== activeCat) {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      return;
    }
    // In full regional view, hide secondary rooftop amenity pin so regional POIs breathe cleanly
    if (activeCat === 'all' && !isFocused && pl.kind === 'amenity' && ark3d.regionalBeacons.length > 0) {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      return;
    }

    v.set(pl.anchor[0], pl.anchor[1], pl.anchor[2]);
    v.project(ark3d.camera);
    if (v.z > 1 || v.z < -1) {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      return;
    }
    const sx = (v.x * 0.5 + 0.5) * W;
    const sy = (-v.y * 0.5 + 0.5) * H;
    const padX = Math.min(62, W * 0.12);
    const bottomLimit = H - 16;
    const minTop = isFocused ? 12 : 24;
    const inView = sx > 12 && sx < W - 12 && sy > minTop && sy < bottomLimit;
    const inTopRightBtn = !isFocused && sx > W - 68 && sy < 68;
    if (!inView || inTopRightBtn) {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      return;
    }
    visible.push({
      pl,
      el,
      isFocused,
      prio: isFocused ? 0 : pl.kind === 'hero' ? 1 : ark3dIsRegionalCat(pl.kind) ? 2 : 3,
      x: Math.max(padX, Math.min(W - padX, sx)),
      y: Math.max(46, Math.min(bottomLimit, sy)),
      w: el.offsetWidth || 150,
      h: el.offsetHeight || 48
    });
  });

  visible.sort((a, b) => (a.prio !== b.prio ? a.prio - b.prio : a.y - b.y));
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < visible.length; i++) {
      for (let j = i + 1; j < visible.length; j++) {
        const A = visible[i], B = visible[j];
        const minDX = (A.w + B.w) * 0.45 + 8;
        const minDY = 38;
        const dx = B.x - A.x;
        const dy = B.y - A.y;
        if (Math.abs(dx) < minDX && Math.abs(dy) < minDY) {
          const pushY = (minDY - Math.abs(dy)) * 0.55 + 2;
          if (dy >= 0) {
            if (!A.isFocused) A.y = Math.max(70, A.y - pushY * 0.42);
            B.y = Math.min(H - 82, B.y + pushY * 0.72);
          } else {
            B.y = Math.max(70, B.y - pushY * 0.72);
            if (!A.isFocused) A.y = Math.min(H - 82, A.y + pushY * 0.42);
          }
        }
      }
    }
  }

  visible.forEach(item => {
    item.el.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    item.el.style.opacity = hasFocus ? (item.isFocused ? '1' : '0.32') : '1';
    item.el.style.pointerEvents = 'auto';
  });
}

function stopArk3DExperience() {
  if (typeof exitArk3DFullscreen === 'function') exitArk3DFullscreen();
  if (ark3d.osmAbort) { try { ark3d.osmAbort.abort(); } catch (_) {} ark3d.osmAbort = null; }
  if (ark3d.poiAbort) { try { ark3d.poiAbort.abort(); } catch (_) {} ark3d.poiAbort = null; }
  if (ark3d.tourTimer) { clearTimeout(ark3d.tourTimer); ark3d.tourTimer = null; }
  ark3d.tourPlaying = false;
  ark3d.flyover = false;
  if (ark3d.raf) { cancelAnimationFrame(ark3d.raf); ark3d.raf = 0; }
  if (ark3d.resizeObs) { ark3d.resizeObs.disconnect(); ark3d.resizeObs = null; }
  if (ark3d.keyHandler) { window.removeEventListener('keydown', ark3d.keyHandler); ark3d.keyHandler = null; }
  if (ark3d.renderer) {
    try { ark3d.renderer.dispose(); } catch (_) {}
    ark3d.renderer = null;
  }
  ark3d.scene = null;
  ark3d.camera = null;
  ark3d.skyDomeMat = null;
  ark3d.waterTextures = [];
  ark3d.movingCars = [];
  ark3d.clouds = [];
  ark3d.warmGlowPlanes = [];
  ark3d.headlightCones = [];
  ark3d.rainSystem = null;
  ark3d.walkRingsGroup = null;
  ark3d.regionalPOIGroup = null;
  ark3d.regionalBeacons = [];
  ark3d.activeRouteGroup = null;
  ark3d.activeRouteCurve = null;
  ark3d.activeRouteBeads = [];
  ark3d.syntheticCityGroup = null;
  ark3d.realOSMGroup = null;
  ark3d.sharedCityAssets = null;
  ark3d.regionalCatalogStats = null;
}

/* --- ANÁLISE COMPLETA DA REGIÃO ABAIXO DO MAPA (POIs, CRIMINALIDADE/SEGURANÇA, DESENVOLVIMENTO, RENDA & MOBILIDADE) --- */
function arkRegionNotoIcon(cp, fb, size = 26) {
  if (typeof arkNoto3D === 'function') return arkNoto3D(cp, fb, size);
  const url = `https://fonts.gstatic.com/s/e/noto3demoji/latest/${cp}/128.png`;
  return `<img src="${url}" width="${size}" height="${size}" class="ark-3d-ico" style="width:${size}px;height:${size}px;" alt="" loading="lazy" />`;
}

function renderArkRegionAnalysisPanel(empObj) {
  const host = document.getElementById('ark-region-analysis-panel');
  if (!host || !empObj) return;

  const b = (typeof getBairro === 'function' ? getBairro(empObj.slug) : null) || {};
  const a = (typeof computeDotsAnalysis === 'function' ? computeDotsAnalysis(empObj, b) : null);
  const bairroName = empObj.bairro || b.name || 'Região';
  const cidade = empObj.cidade || 'Santo André';
  const macro = b.macro || cidade;
  const tag = b.tag || 'Bairro consolidado com serviços e comércio no entorno';

  // City-wide averages from DATA.bairros for real benchmark comparison
  const allBairros = (typeof DATA !== 'undefined' && Array.isArray(DATA?.bairros) && DATA.bairros.length) ? DATA.bairros : [];
  const avgSeg = allBairros.length
    ? Math.round(allBairros.reduce((s, x) => s + (Number(x.seg) || 70), 0) / allBairros.length)
    : 72;
  const avgVerts = allBairros.length
    ? Math.round(allBairros.reduce((s, x) => s + (Number(x.verts) || 40), 0) / allBairros.length)
    : 70;
  const avgRenda = allBairros.length
    ? Math.round(allBairros.reduce((s, x) => s + (Number(x.renda) || 4800), 0) / allBairros.length)
    : 4800;

  // Real neighborhood metrics
  const segScore = Math.max(25, Math.min(99, Math.round(Number(b.seg) || 74)));
  const segDiff = segScore - avgSeg;
  const segCompareTxt = segDiff === 0
    ? `Na média da cidade (${avgSeg})`
    : `${segDiff > 0 ? '+' : ''}${segDiff} pts vs média (${avgSeg})`;
  const crimeLabel = segScore >= 80
    ? 'Baixa criminalidade'
    : segScore >= 70
      ? 'Segurança boa'
      : segScore >= 60
        ? 'Incidência moderada'
        : 'Atenção redobrada';
  const crimeTone = segScore >= 78 ? 'text-[#008A05]' : segScore >= 65 ? 'text-[#111111]' : 'text-[#B45309]';

  const urbScore = Math.max(30, Math.min(99, Math.round(Number(b.score) || 72)));
  const verts = Number(b.verts) || 0;
  const devStage = verts >= 220
    ? 'Alta verticalização & polo consolidado'
    : verts >= 80
      ? 'Em expansão urbana ativa'
      : 'Perfil residencial de baixa densidade';
  const vacPct = typeof b.vac === 'number' ? b.vac : 1.2;
  const vacLabel = vacPct <= 1.0 ? 'Demanda muito alta' : vacPct <= 3.5 ? 'Demanda equilibrada' : 'Oferta elevada';
  const luos = b.luos || 'Zona mista / residencial consolidada';

  const renda = Number(b.renda) || avgRenda;
  const mediana = Number(b.mediana) || Math.round(renda * 0.76);
  const pop = Number(b.pop) || 0;
  const areaKm2 = Number(b.area) || 1.2;
  const dens = pop > 0 ? Math.round(pop / Math.max(0.2, areaKm2)) : 0;

  const stName = b.st || 'Transporte estrutural';
  const stMin = Number(b.st_min) || 12;
  const stKm = b.st_m ? `${(Number(b.st_m) / 1000).toFixed(1).replace('.', ',')} km` : '';
  const walkScore = a?.walk?.score ?? Math.min(94, Math.max(48, Math.round((Number(b.pois) || 24) * 1.4 + 34)));
  const walkLabel = a?.walk?.label || (walkScore >= 80 ? 'Muito caminhável' : walkScore >= 65 ? 'Caminhável' : 'Acesso motorizado');

  const floodCode = Number(b.flood) || 0;
  const floodLabel = floodCode === 0 ? 'Baixo risco de alagamento' : floodCode === 1 ? 'Atenção em pontos baixos' : 'Zona de alerta em chuvas fortes';
  const floodBadgeCls = floodCode === 0 ? 'bg-[#ECFDF5] text-[#008A05]' : floodCode === 1 ? 'bg-[#FFFBEB] text-[#B45309]' : 'bg-[#FEF2F2] text-[#B91C1C]';

  const bPm2 = Number(b.pm2) || Number(empObj.regMed) || Number(empObj.pm2) || 8000;
  const bAlug = Number(b.alug) || Math.round((bPm2 * 0.0052) * 10) / 10;
  const bYield = ((bAlug * 12) / Math.max(1, bPm2)) * 100;

  // Live nearby POI counts synchronized with the 3D map
  const stats = ark3d.regionalCatalogStats;
  const activeCat = ark3d.activeCategory || 'all';
  const catCards = ARK3D_POI_CAT_ORDER.map(cat => {
    const cfg = ARK3D_POI_CATS[cat];
    const shortCatLabel = cat === 'supermarket' ? 'Mercados' : cfg.label;
    const entry = stats?.byCat?.[cat];
    const fallbackPlaces = ark3d.places.filter(p => p.kind === cat);
    const count = entry ? entry.count : fallbackPlaces.length;
    const nearest = entry?.nearest || fallbackPlaces[0] || null;
    const nearDist = nearest
      ? (nearest.shortDist || (nearest.distM >= 1000 ? `${(nearest.distM / 1000).toFixed(1).replace('.', ',')} km` : `${nearest.distM} m`))
      : '';
    const nearName = nearest ? nearest.name.slice(0, 18) : 'Sem registro no raio';
    const isAct = activeCat === cat;
    return `
      <button type="button" onclick="setArk3DCategoryFilter('${cat}')" class="ark-reg-cat-tile ${isAct ? 'is-active' : ''}" title="Filtrar ${cfg.label} no mapa 3D">
        <div class="flex items-center justify-between gap-2 w-full">
          ${arkRegionNotoIcon(cfg.cp, cfg.fb, 26)}
          <span class="ark-reg-cat-num tabular">${count}</span>
        </div>
        <div class="text-left w-full mt-2">
          <div class="text-[12px] font-semibold leading-tight truncate">${shortCatLabel}</div>
          <div class="ark-reg-cat-near truncate mt-0.5">${nearest ? `${nearName}${nearDist ? ' · ' + nearDist : ''}` : 'Ver no mapa'}</div>
        </div>
      </button>
    `;
  }).join('');

  const totalNearby = stats ? stats.total : ARK3D_POI_CAT_ORDER.reduce((s, c) => s + ark3d.places.filter(p => p.kind === c).length, 0);
  const fBRL = (v) => (typeof fmtBRL === 'function' ? fmtBRL(v) : `R$ ${Math.round(v).toLocaleString('pt-BR')}`);

  host.innerHTML = `
    <div class="ark-bento p-5 sm:p-6 space-y-5">
      <!-- Header -->
      <div class="flex items-start justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-3 min-w-0">
          ${arkRegionNotoIcon('1f5fa', '🗺️', 32)}
          <div class="min-w-0">
            <h3 class="text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[#111111] leading-tight truncate">
              Análise da região · ${bairroName}
            </h3>
            <p class="text-[12.5px] text-[#6A6A6A] mt-0.5 truncate">${macro} · ${tag}</p>
          </div>
        </div>
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F5F5F5] border border-[#EBEBEB] text-[11.5px] font-semibold text-[#111111] tabular shrink-0">
          <span>${totalNearby > 0 ? `${totalNearby} locais em ${stats?.radiusKm || 3.8} km` : 'Carregando entorno...'}</span>
        </span>
      </div>

      <!-- Locais próximos por categoria (sincronizado com o mapa 3D) -->
      <div class="space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[12px] font-semibold uppercase tracking-wider text-[#6A6A6A]">Locais próximos ao redor</span>
          <span class="text-[11.5px] text-[#717171]">Clique para destacar no mapa</span>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
          ${catCards}
        </div>
      </div>

      <!-- Indicadores da Região: Criminalidade/Segurança, Desenvolvimento, Renda & Mobilidade -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <!-- 1. Segurança & Criminalidade -->
        <div class="ark-bento-inner p-4 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <div class="inline-flex items-center gap-2 min-w-0">
              ${arkRegionNotoIcon('1f6e1', '🛡️', 24)}
              <span class="text-[13px] font-semibold text-[#111111]">Segurança</span>
            </div>
            <span class="text-[14px] font-bold text-[#111111] tabular shrink-0">${segScore}<span class="text-[11px] font-normal text-[#717171]">/100</span></span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-[#E5E5E5] overflow-hidden">
            <div class="h-full rounded-full bg-[#111111]" style="width:${segScore}%"></div>
          </div>
          <div class="flex items-center justify-between gap-2 text-[11.5px] flex-wrap">
            <span class="${crimeTone} font-semibold">${crimeLabel}</span>
            <span class="text-[#6A6A6A] tabular">${segCompareTxt}</span>
          </div>
        </div>

        <!-- 2. Desenvolvimento Urbano & Verticalização -->
        <div class="ark-bento-inner p-4 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="inline-flex items-center gap-2 min-w-0">
              ${arkRegionNotoIcon('1f3d9', '🏙️', 24)}
              <span class="text-[13px] font-semibold text-[#111111]">Desenvolvimento</span>
            </div>
            <span class="text-[14px] font-bold text-[#111111] tabular shrink-0">${urbScore}<span class="text-[11px] font-normal text-[#717171]">/100</span></span>
          </div>
          <div class="text-[12.5px] font-medium text-[#222222] leading-snug">${devStage}</div>
          <div class="text-[11.5px] text-[#6A6A6A] tabular">
            <strong class="text-[#111111]">${verts}</strong> torres · vacância <strong class="text-[#111111]">${String(vacPct).replace('.', ',')}%</strong> (${vacLabel})
          </div>
          <div class="text-[11px] text-[#717171] truncate" title="${luos}">Zoneamento: ${luos}</div>
        </div>

        <!-- 3. Perfil Socioeconômico (IBGE) -->
        <div class="ark-bento-inner p-4 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="inline-flex items-center gap-2 min-w-0">
              ${arkRegionNotoIcon('1f465', '👥', 24)}
              <span class="text-[13px] font-semibold text-[#111111]">Renda &amp; perfil</span>
            </div>
            <span class="text-[11.5px] font-semibold ${renda >= avgRenda ? 'text-[#008A05]' : 'text-[#6A6A6A]'} tabular shrink-0">${renda >= avgRenda ? '+' : ''}${Math.round(((renda - avgRenda) / Math.max(1, avgRenda)) * 100)}% vs cidade</span>
          </div>
          <div class="flex items-baseline justify-between gap-2 text-[12.5px]">
            <span class="text-[#6A6A6A]">Renda média</span>
            <strong class="text-[#111111] font-semibold tabular whitespace-nowrap">${fBRL(renda)}/mês</strong>
          </div>
          <div class="flex items-baseline justify-between gap-2 text-[11.5px] text-[#6A6A6A] flex-wrap">
            <span class="whitespace-nowrap">Mediana <strong class="text-[#222222] font-medium tabular">${fBRL(mediana)}</strong></span>
            ${pop > 0 ? `<span class="tabular whitespace-nowrap">${pop.toLocaleString('pt-BR')} hab.</span>` : `<span>${cidade}</span>`}
          </div>
        </div>

        <!-- 4. Mobilidade & Risco Climático -->
        <div class="ark-bento-inner p-4 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="inline-flex items-center gap-2 min-w-0">
              ${arkRegionNotoIcon('1f686', '🚆', 24)}
              <span class="text-[13px] font-semibold text-[#111111]">Mobilidade</span>
            </div>
            <span class="text-[12px] font-semibold text-[#111111] tabular whitespace-nowrap shrink-0">Walk ${walkScore}/100</span>
          </div>
          <div class="text-[12.5px] text-[#222222] truncate">
            <strong class="font-semibold">${stName}</strong> <span class="text-[#6A6A6A] tabular">· ${stMin} min${stKm ? ' (' + stKm + ')' : ''}</span>
          </div>
          <div class="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${floodBadgeCls}">${floodLabel}</span>
            <span class="text-[11px] text-[#6A6A6A]">${walkLabel}</span>
          </div>
        </div>
      </div>

      <!-- Termômetro do Mercado no Bairro -->
      <div class="pt-3.5 border-t border-[#EBEBEB] flex items-center justify-between gap-3 flex-wrap text-[12.5px]">
        <div class="inline-flex items-center gap-2 text-[#111111] font-semibold">
          ${arkRegionNotoIcon('1f4c8', '📈', 20)}
          <span>Mercado em ${bairroName}</span>
        </div>
        <div class="flex items-center gap-4 text-[#484848] tabular flex-wrap">
          <span>Venda <strong class="text-[#111111]">${fBRL(bPm2)}/m²</strong></span>
          <span>Aluguel <strong class="text-[#111111]">R$ ${String(bAlug.toFixed(1)).replace('.', ',')}/m²</strong></span>
          <span>Yield médio <strong class="text-[#008A05]">${bYield.toFixed(1).replace('.', ',')}% a.a.</strong></span>
        </div>
      </div>
    </div>
  `;
  if (typeof refreshArkDoorToDoorFromMap === 'function') refreshArkDoorToDoorFromMap();
}

/* --- MOUNT APPLE MAPS iOS 27 3D CITY IN RIGHT SPLIT PANEL + FULLSCREEN EXPAND + REGIONAL ANALYSIS (BUILD v18.0) --- */
function mountArk3DExperienceInto(targetEl, empObj) {
  if (!targetEl || !empObj) return;
  stopArk3DExperience();

  const b = getBairro(empObj.slug);
  const a = computeDotsAnalysis(empObj, b);
  const meta = buildArk3DPlaces(empObj, b, a);
  const cleanName = (empObj.nome || 'Imóvel').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
  ark3d.emp = empObj;
  ark3d.places = meta.places;
  ark3d.regionalCatalogStats = null;
  ark3d.activePlaceId = null;
  ark3d.activeCategory = 'all';
  ark3d.solarOpen = false;
  ark3d.isExpanded = false;
  ark3d.osmRealCount = 0;
  ark3d.overview = {
    yaw: 0.64,
    pitch: 0.72,
    dist: meta.isHouse ? 96 : Math.max(122, meta.heroH * 6.4),
    target: { x: 0, y: meta.heroH * 0.14, z: 0 }
  };
  ark3d.yaw = ark3d.overview.yaw;
  ark3d.pitch = ark3d.overview.pitch;
  ark3d.dist = ark3d.overview.dist;
  ark3d.target = { ...ark3d.overview.target };
  ark3d.anim = null;

  targetEl.innerHTML = `
    <div id="ark3d-wrapper" class="ark3d-wrapper">
      <div id="ark3d-stage" class="ark3d-stage" data-sky="${ark3d.skyMode}">
        <div id="ark3d-canvas-host" class="ark3d-canvas-host"></div>
        <div class="ark3d-shade" aria-hidden="true"></div>

        <div id="ark3d-markers" class="ark3d-markers">
          ${meta.places.map(pl => buildArk3DMarkerHtml(pl)).join('')}
        </div>

        <div class="ark3d-top-tools">
          <button type="button" id="ark3d-full-btn" onclick="toggleArk3DFullscreen()" class="ark3d-glass ark3d-circle-btn ark3d-full-icon-btn" title="Expandir mapa em tela cheia" aria-label="Expandir mapa em tela cheia" aria-pressed="false">
            ${typeof arkIcon === 'function' ? arkIcon('maximize', { size: 18, weight: 'Outline' }) : '<svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>'}
          </button>
        </div>

        <aside id="ark3d-detail-card" class="ark3d-glass ark3d-detail hidden" aria-live="polite"></aside>

        <div id="ark3d-loading" class="ark3d-loading">Carregando mapa 3D da região...</div>
      </div>

      <!-- Destaques da Região: Escolas, Academias, Supermercados, Shoppings e Hospitais -->
      <div class="space-y-2 shrink-0">
        <div id="ark3d-cat-filters" class="ark3d-cat-bar"></div>
        <div id="ark3d-bottom-chips" class="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"></div>
      </div>
    </div>

    <!-- Análise da Região abaixo do mapa -->
    <section id="ark-region-analysis-panel" class="ark-region-panel" aria-label="Análise da região"></section>
  `;
  rebuildArk3DMarkersAndFilters();

  ensureThreeLoaded().then(T => {
    const host = document.getElementById('ark3d-canvas-host');
    if (!host || state.activeView !== 'stage') return;
    if (state.stageTab === 'compare') return;
    document.getElementById('ark3d-loading')?.classList.add('hidden');

    let renderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch (_) {
      host.innerHTML = `<div class="flex items-center justify-center h-full text-[13px] text-[#6A6A6A] p-6 text-center">Seu navegador não habilitou WebGL para a visualização 3D interativa.</div>`;
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    if (T.ACESFilmicToneMapping) {
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
    }
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const W = host.clientWidth || 640;
    const H = host.clientHeight || 520;
    renderer.setSize(W, H, false);

    const camera = new T.PerspectiveCamera(38, W / Math.max(1, H), 0.5, 640);
    const scene = buildArk3DScene(T, empObj, meta);
    ark3d.renderer = renderer;
    ark3d.scene = scene;
    ark3d.camera = camera;
    ark3d.container = host;
    setArk3DSkyMode(ark3d.skyMode);
    syncArk3DSolarUI(ark3d.solarHour);

    // Progressive Real OpenStreetMap 3D Block Enrichment + Regional POIs (Escolas, Academias, Supermercados, Shoppings, Hospitais)
    loadRealOSMNeighborhoodAsync(T, empObj, meta);
    loadRegionalPOIsAsync(T, empObj, meta);

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', (ev) => {
      stopArk3DTour(false);
      ark3d.dragging = true;
      ark3d.moved = false;
      ark3d.anim = null;
      ark3d.lastX = ev.clientX;
      ark3d.lastY = ev.clientY;
      dom.setPointerCapture?.(ev.pointerId);
    });
    dom.addEventListener('pointermove', (ev) => {
      if (!ark3d.dragging) return;
      const dx = ev.clientX - ark3d.lastX;
      const dy = ev.clientY - ark3d.lastY;
      if (Math.hypot(dx, dy) > 2) ark3d.moved = true;
      ark3d.yaw -= dx * 0.0065;
      ark3d.pitch = Math.max(0.18, Math.min(1.25, ark3d.pitch + dy * 0.0055));
      ark3d.lastX = ev.clientX;
      ark3d.lastY = ev.clientY;
    });
    dom.addEventListener('pointerup', () => { ark3d.dragging = false; });
    dom.addEventListener('pointercancel', () => { ark3d.dragging = false; });
    dom.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      ark3d.anim = null;
      ark3d.dist = Math.max(13, Math.min(195, ark3d.dist * (1 + ev.deltaY * 0.0014)));
    }, { passive: false });
    dom.addEventListener('dblclick', () => resetArk3DOverview());

    ark3d.keyHandler = (ev) => {
      if (state.activeView !== 'stage' || state.stageTab === 'compare') return;
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (ev.key === 'Escape') {
        if (ark3d.activePlaceId) resetArk3DOverview();
        else if (ark3d.isExpanded) exitArk3DFullscreen();
      } else if ((ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') && ark3d.activePlaceId) {
        const curIdx = ark3d.places.findIndex(p => p.id === ark3d.activePlaceId);
        const step = ev.key === 'ArrowRight' ? 1 : -1;
        const nextIdx = (curIdx + step + ark3d.places.length) % ark3d.places.length;
        focusArk3DPlace(ark3d.places[nextIdx].id);
      }
    };
    window.addEventListener('keydown', ark3d.keyHandler);

    if (typeof ResizeObserver !== 'undefined') {
      ark3d.resizeObs = new ResizeObserver(() => resizeArk3DRenderer());
      ark3d.resizeObs.observe(host);
    }

    const tick = (ts) => {
      if (!ark3d.renderer || !ark3d.scene || !ark3d.camera) return;
      if (ark3d.anim) {
        const raw = Math.min(1, (ts - ark3d.anim.startTs) / ark3d.anim.dur);
        const e = ark3dEase(raw);
        const f = ark3d.anim.from, to = ark3d.anim.to;
        let dYaw = to.yaw - f.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        ark3d.yaw = f.yaw + dYaw * e;
        ark3d.pitch = f.pitch + (to.pitch - f.pitch) * e;
        ark3d.dist = f.dist + (to.dist - f.dist) * e;
        ark3d.target.x = f.tx + (to.tx - f.tx) * e;
        ark3d.target.y = f.ty + (to.ty - f.ty) * e;
        ark3d.target.z = f.tz + (to.tz - f.tz) * e;
        if (raw >= 1) ark3d.anim = null;
      } else if (ark3d.flyover && !ark3d.dragging) {
        ark3d.yaw += 0.0046;
        ark3d.pitch = 0.44 + Math.sin(ts * 0.00055) * 0.05;
      } else if (!ark3d.dragging && !ark3d.activePlaceId) {
        ark3d.yaw += 0.00055;
      }

      ark3d.waterTextures.forEach((wt, i) => {
        wt.offset.x = (ts * (0.000045 + i * 0.000012)) % 1;
        wt.offset.y = (ts * 0.000032) % 1;
      });
      ark3d.movingCars.forEach(car => {
        car.mesh.position[car.axis] += car.dir * car.speed;
        if (car.dir > 0 && car.mesh.position[car.axis] > car.max) car.mesh.position[car.axis] = car.min;
        if (car.dir < 0 && car.mesh.position[car.axis] < car.min) car.mesh.position[car.axis] = car.max;
      });
      ark3d.clouds.forEach(cl => {
        cl.group.position.x += cl.speed;
        if (cl.group.position.x > 110) cl.group.position.x = -110;
      });
      // Animate floating category landmark gems gently above rooftops
      if (ark3d.regionalBeacons.length) {
        const tSec = ts * 0.0022;
        for (let i = 0; i < ark3d.regionalBeacons.length; i++) {
          const bcn = ark3d.regionalBeacons[i];
          if (!bcn.group || !bcn.group.visible || !bcn.gem) continue;
          bcn.gem.position.y = bcn.baseY + Math.sin(tSec + bcn.phase) * 0.48;
          bcn.gem.rotation.y = tSec * 0.65 + bcn.phase;
        }
      }
      // Animate glowing pulse beads streaming along the active 3D street route!
      if (ark3d.activeRouteCurve && ark3d.activeRouteBeads.length) {
        const baseT = (ts * 0.00024) % 1;
        const cnt = ark3d.activeRouteBeads.length;
        for (let i = 0; i < cnt; i++) {
          const u = (baseT + i / cnt) % 1;
          const pt = ark3d.activeRouteCurve.getPointAt(u);
          ark3d.activeRouteBeads[i].position.set(pt.x, pt.y + 0.14, pt.z);
          const sc = 0.78 + Math.sin(u * Math.PI) * 0.52;
          ark3d.activeRouteBeads[i].scale.setScalar(sc);
        }
      }
      if (ark3d.rainSystem && ark3d.rainSystem.mesh.visible) {
        const pos = ark3d.rainSystem.geo.attributes.position.array;
        for (let i = 0; i < ark3d.rainSystem.count; i++) {
          const idx = i * 6;
          pos[idx + 1] -= 0.72;
          pos[idx + 4] -= 0.72;
          if (pos[idx + 1] < 0.2) {
            const ny = 48 + (i % 8);
            pos[idx + 1] = ny;
            pos[idx + 4] = ny - 1.35;
          }
        }
        ark3d.rainSystem.geo.attributes.position.needsUpdate = true;
      }

      const cp = Math.cos(ark3d.pitch), sp = Math.sin(ark3d.pitch);
      ark3d.camera.position.set(
        ark3d.target.x + ark3d.dist * cp * Math.sin(ark3d.yaw),
        ark3d.target.y + ark3d.dist * sp,
        ark3d.target.z + ark3d.dist * cp * Math.cos(ark3d.yaw)
      );
      ark3d.camera.lookAt(ark3d.target.x, ark3d.target.y, ark3d.target.z);

      const needle = document.getElementById('ark3d-compass-needle');
      if (needle) {
        const deg = (-ark3d.yaw * 180 / Math.PI).toFixed(1);
        needle.style.transform = `rotate(${deg}deg)`;
      }

      ark3d.renderer.render(ark3d.scene, ark3d.camera);
      updateArk3DMarkers(host.clientWidth || 960, host.clientHeight || 540);
      ark3d.raf = requestAnimationFrame(tick);
    };
    ark3d.raf = requestAnimationFrame(tick);
  }).catch((err) => {
    console.warn('[Ark3D]', err);
    const ld = document.getElementById('ark3d-loading');
    if (ld) {
      ld.classList.remove('hidden');
      ld.textContent = 'Não foi possível carregar o motor 3D.';
    }
  });
}

function renderStageExplore3DTab(body) {
  const empObj = state?.drawerEmp;
  if (!body || !empObj) return;
  mountArk3DExperienceInto(body, empObj);
  if (typeof syncStageFooterCta === 'function') syncStageFooterCta();
  if (typeof syncStageSaveBtn === 'function') syncStageSaveBtn();
}
