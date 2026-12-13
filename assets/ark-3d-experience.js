/* ============ ARK v12.0 — STUDIO-GRADE INTERACTIVE 3D ARCHITECTURAL DIORAMA (SORA BAY × CATSKILLS 3D) ============ */

const ark3d = {
  loadingThree: null,
  raf: 0,
  renderer: null,
  scene: null,
  camera: null,
  container: null,
  emp: null,
  places: [],
  activePlaceId: null,
  skyMode: 'sunset', // 'day' | 'sunset' | 'night'
  // Camera orbit state
  yaw: 0.66,
  pitch: 0.44,
  dist: 44,
  target: { x: 0, y: 4.0, z: 0 },
  // Smooth camera transition
  anim: null,
  // Pointer interaction
  dragging: false,
  moved: false,
  lastX: 0,
  lastY: 0,
  // Scene dynamic refs
  lights: {},
  emissiveMats: [],
  lampLights: [],
  waterTextures: [],
  movingCars: [],
  clouds: [],
  skyDomeMat: null,
  resizeObs: null,
  keyHandler: null,
  tourPlaying: false,
  tourTimer: null,
  flyover: false,
  overview: { yaw: 0.66, pitch: 0.44, dist: 44, target: { x: 0, y: 4.0, z: 0 } }
};

function ensureThreeLoaded() {
  if (typeof window.THREE !== 'undefined') return Promise.resolve(window.THREE);
  if (ark3d.loadingThree) return ark3d.loadingThree;
  ark3d.loadingThree = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    const src = typeof arkAssetSrc === 'function' ? arkAssetSrc('assets/three.min.js') : 'assets/three.min.js';
    s.src = src + '?v=12.0';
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

/* --- PROCEDURAL STUDIO TEXTURES --- */
function makeArchFacadeTextures(T, cols, rows, seedStr, theme = 'hero') {
  const w = 512, h = 512;
  const colC = document.createElement('canvas');
  colC.width = w; colC.height = h;
  const ctx = colC.getContext('2d');

  const emC = document.createElement('canvas');
  emC.width = w; emC.height = h;
  const ectx = emC.getContext('2d');

  // Base architectural wall tone
  const wallBg = theme === 'hero' ? '#262b35'
    : theme === 'comp' ? '#1e2838'
    : theme === 'sand' ? '#3a3734'
    : theme === 'slate' ? '#242a34'
    : '#2b303a';

  ctx.fillStyle = wallBg;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical architectural concrete/panel joints
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < cols; i++) {
    ctx.fillRect(Math.round((i / cols) * w), 0, 2, h);
  }

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  const cellW = w / cols;
  const cellH = h / rows;

  for (let r = 0; r < rows; r++) {
    // Slab spandrel band
    ctx.fillStyle = theme === 'hero' ? 'rgba(236, 234, 228, 0.14)' : 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(0, r * cellH, w, Math.max(2, cellH * 0.13));

    for (let c = 0; c < cols; c++) {
      const rnd = ark3dHash(`${seedStr}-${r}-${c}`);
      const rnd2 = ark3dHash(`${seedStr}-t-${r}-${c}`);
      const padX = cellW * (theme === 'hero' ? 0.11 : 0.15);
      const padY = cellH * 0.18;
      const wx = c * cellW + padX;
      const wy = r * cellH + padY;
      const ww = cellW - padX * 2;
      const wh = cellH - padY * 1.65;

      // Dark aluminum window frame
      ctx.fillStyle = '#11151d';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      const litThreshold = theme === 'hero' ? 0.42 : theme === 'comp' ? 0.52 : 0.64;
      const isLit = rnd > litThreshold;

      if (isLit) {
        // Warm interior gradient (brighter ceiling, cozy amber floor)
        const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        const warm = rnd2 > 0.35;
        if (theme === 'comp' && rnd2 < 0.45) {
          g.addColorStop(0, '#9ad4ff');
          g.addColorStop(1, '#4c84b8');
        } else if (warm) {
          g.addColorStop(0, '#fff2d2');
          g.addColorStop(0.55, '#f6cb86');
          g.addColorStop(1, '#c98e4c');
        } else {
          g.addColorStop(0, '#fffaea');
          g.addColorStop(1, '#d8c5a0');
        }
        ctx.fillStyle = g;
        ctx.fillRect(wx, wy, ww, wh);

        // Subtle interior curtain / mullion silhouette for depth
        ctx.fillStyle = 'rgba(28, 22, 18, 0.22)';
        if (rnd2 > 0.5) ctx.fillRect(wx, wy, ww * 0.24, wh);
        ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);

        // Emissive map for warm architectural glow
        const eg = ectx.createLinearGradient(wx, wy, wx, wy + wh);
        if (theme === 'comp' && rnd2 < 0.45) {
          eg.addColorStop(0, '#78beff');
          eg.addColorStop(1, '#315d8c');
        } else {
          eg.addColorStop(0, '#ffe3ad');
          eg.addColorStop(1, '#9c6730');
        }
        ectx.fillStyle = eg;
        ectx.fillRect(wx, wy, ww, wh);
        ectx.fillStyle = 'rgba(0,0,0,0.35)';
        ectx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
      } else {
        // Unlit reflective architectural glass (sky reflection gradient)
        const dg = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
        dg.addColorStop(0, '#33445a');
        dg.addColorStop(0.5, '#1b2636');
        dg.addColorStop(1, '#101824');
        ctx.fillStyle = dg;
        ctx.fillRect(wx, wy, ww, wh);
        // Subtle diagonal sky specular reflection
        ctx.fillStyle = 'rgba(170, 215, 255, 0.14)';
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + ww * 0.55, wy);
        ctx.lineTo(wx + ww * 0.2, wy + wh);
        ctx.lineTo(wx, wy + wh);
        ctx.closePath();
        ctx.fill();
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
  ctx.fillStyle = '#9c6e46';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const shade = 0.88 + ((y * 13) % 10) * 0.022;
    ctx.fillStyle = `rgb(${Math.round(160 * shade)}, ${Math.round(112 * shade)}, ${Math.round(72 * shade)})`;
    ctx.fillRect(0, y, 256, 14);
    ctx.fillStyle = 'rgba(42, 24, 12, 0.35)';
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
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#20b6df');
  g.addColorStop(0.5, '#38d3f2');
  g.addColorStop(1, '#1a9ec8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(215, 250, 255, 0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    const rx = (i * 47) % 256;
    const ry = (i * 83) % 256;
    ctx.beginPath();
    ctx.ellipse(rx, ry, 28 + (i % 4) * 8, 12 + (i % 3) * 5, (i % 5) * 0.4, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(2, 2);
  if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
  return tex;
}

function makeUrbanGroundTexture(T) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3d4f3d';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle organic turf variation
  for (let i = 0; i < 420; i++) {
    const x = (i * 97) % 512;
    const y = (i * 61) % 512;
    const r = 10 + (i % 24);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(92, 122, 76, 0.14)' : i % 3 === 1 ? 'rgba(42, 60, 44, 0.16)' : 'rgba(116, 140, 92, 0.08)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(9, 9);
  if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
  return tex;
}

function makeAsphaltTexture(T) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#242933';
  ctx.fillRect(0, 0, 256, 512);
  // Fine asphalt grain
  for (let i = 0; i < 700; i++) {
    const x = (i * 71) % 256;
    const y = (i * 113) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }
  // Subtle edge shoulder lines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(10, 0, 3, 512);
  ctx.fillRect(243, 0, 3, 512);
  // Crisp dashed center divider
  ctx.fillStyle = 'rgba(246, 212, 128, 0.52)';
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(125, y, 6, 30);
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(1, 14);
  if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
  return tex;
}

function makeSidewalkTexture(T) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#aeb4bc';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(65, 72, 84, 0.18)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(4, 4);
  if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
  return tex;
}

function makeSkyDomeTexture(T, mode) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, c.height);
  if (mode === 'day') {
    g.addColorStop(0.00, '#3a7bd5');
    g.addColorStop(0.28, '#6ca9eb');
    g.addColorStop(0.46, '#b7daf7');
    g.addColorStop(0.55, '#dcecf9');
    g.addColorStop(1.00, '#c2d8ea');
  } else if (mode === 'night') {
    g.addColorStop(0.00, '#03060e');
    g.addColorStop(0.32, '#071126');
    g.addColorStop(0.50, '#102245');
    g.addColorStop(0.58, '#162b4d');
    g.addColorStop(1.00, '#080e1a');
  } else {
    g.addColorStop(0.00, '#161734');
    g.addColorStop(0.24, '#342c54');
    g.addColorStop(0.40, '#8d4c63');
    g.addColorStop(0.49, '#e07f5e');
    g.addColorStop(0.55, '#f8be86');
    g.addColorStop(0.66, '#5c4152');
    g.addColorStop(1.00, '#2a2232');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle solar/lunar glow on horizon
  if (mode === 'sunset') {
    const sg = ctx.createRadialGradient(230, 260, 8, 230, 260, 190);
    sg.addColorStop(0, 'rgba(255, 236, 196, 0.85)');
    sg.addColorStop(0.32, 'rgba(255, 168, 102, 0.42)');
    sg.addColorStop(1, 'rgba(255, 120, 80, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, c.width, c.height);
  } else if (mode === 'day') {
    const sg = ctx.createRadialGradient(240, 150, 12, 240, 150, 160);
    sg.addColorStop(0, 'rgba(255, 254, 242, 0.80)');
    sg.addColorStop(0.4, 'rgba(255, 250, 224, 0.25)');
    sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, c.width, c.height);
  } else if (mode === 'night') {
    for (let i = 0; i < 260; i++) {
      const sx = (i * 97 + 13) % c.width;
      const sy = (i * 43 + 7) % 210;
      const a = 0.22 + ((i * 19) % 10) * 0.075;
      ctx.fillStyle = `rgba(218, 236, 255, ${a.toFixed(2)})`;
      const sz = i % 7 === 0 ? 2 : 1.2;
      ctx.fillRect(sx, sy, sz, sz);
    }
    const mg = ctx.createRadialGradient(740, 145, 5, 740, 145, 80);
    mg.addColorStop(0, 'rgba(220, 238, 255, 0.72)');
    mg.addColorStop(0.35, 'rgba(110, 175, 255, 0.22)');
    mg.addColorStop(1, 'rgba(82, 178, 255, 0)');
    ctx.fillStyle = mg;
    ctx.fillRect(0, 0, c.width, c.height);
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
  const floors = isHouse ? 2 : Math.max(7, Math.min(16, Math.round(9 + ark3dHash(seed) * 7)));
  const heroH = isHouse ? 4.8 : (3.1 + floors * 0.92);

  const places = [];

  // 1. Hero Property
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
    cam: { yaw: 0.62, pitch: 0.32, dist: isHouse ? 16 : Math.max(22, heroH * 1.55), target: { x: 0, y: heroH * 0.46, z: 0 } },
    actionLabel: 'Simular proposta →',
    actionFn: () => setStageTab('proposta')
  });

  // 2. Rooftop / Leisure Deck or Garden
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
    anchor: isHouse ? [-4.6, 2.0, -2.8] : [3.2, heroH * 0.56, 3.4],
    cam: isHouse
      ? { yaw: -2.25, pitch: 0.36, dist: 14, target: { x: -3.8, y: 1.4, z: -2.6 } }
      : { yaw: 2.35, pitch: 0.58, dist: 14.5, target: { x: 0, y: heroH - 0.2, z: -0.4 } },
    actionLabel: 'Ver custos & reforma →',
    actionFn: () => {
      const el = document.getElementById('ark-resumo-dados-anchor');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  // 3. Real Nearby POIs from empObj.near
  const rawNear = (Array.isArray(empObj.near) && empObj.near.length)
    ? empObj.near.slice(0, 3)
    : [
        [b?.st_m || 750, b?.st || 'Estação / Eixo de Transporte', 'Mobilidade'],
        [420, `Parque / Praça ${empObj.bairro || 'Central'}`, 'Parque / Praça'],
        [580, `Comércio & Serviços ${empObj.bairro || ''}`, 'Serviços']
      ];

  const poiSlots = [
    { x: -14.5, z: 14.0, yaw: -0.78, pitch: 0.36, dist: 16 },
    { x: -15.5, z: -6.0, yaw: -2.05, pitch: 0.36, dist: 16 },
    { x: 16.5, z: -10.5, yaw: 0.90, pitch: 0.36, dist: 16 }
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
    const anchorY = isPark ? 4.1 : isTransit ? 4.6 : 6.6;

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

  // 4. Real Comparable Neighbor Building
  const compEmp = (DATA?.emps || []).find(x => x !== empObj && x.slug === empObj.slug)
    || (DATA?.emps || []).find(x => x !== empObj && x.cidade === empObj.cidade);

  if (compEmp) {
    const compName = (compEmp.nome || 'Vizinho').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
    const diffPm2 = empObj.pm2 - compEmp.pm2;
    const compPhotos = typeof getPropertyPhotos === 'function' ? getPropertyPhotos(compEmp) : [];
    const compH = Math.max(6.5, Math.min(13.5, 7.2 + Math.round(ark3dHash(compName) * 6)));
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
      slotX: 16.0,
      slotZ: 13.0,
      compH,
      anchor: [16.0, compH + 1.4, 13.0],
      cam: { yaw: 0.72, pitch: 0.34, dist: 19.5, target: { x: 16.0, y: compH * 0.48, z: 13.0 } },
      actionLabel: 'Comparar lado a lado →',
      actionFn: () => {
        if (typeof addCompareEmpObject === 'function') addCompareEmpObject(compEmp);
        setStageTab('compare');
      }
    });
  }

  return { places, isHouse, floors, heroH };
}

/* --- SCULPTED ARCHITECTURAL VEGETATION (MULTI-CLUSTER FOLIAGE & PALMS) --- */
function addSculptedTree(T, group, x, z, scale = 1, variant = 'canopy') {
  const tg = new T.Group();
  tg.position.set(x, 0, z);
  const seed = ark3dHash(`tr-${x.toFixed(1)}-${z.toFixed(1)}`);

  if (variant === 'palm') {
    const trunkMat = new T.MeshStandardMaterial({ color: 0x6f5844, roughness: 0.92 });
    const leafMat = new T.MeshStandardMaterial({ color: 0x4c7c48, roughness: 0.75 });
    const h = 3.2 * scale;
    const trunk = new T.Mesh(new T.CylinderGeometry(0.10 * scale, 0.18 * scale, h, 7), trunkMat);
    trunk.position.y = h / 2;
    trunk.rotation.z = (seed - 0.5) * 0.12;
    trunk.castShadow = true;
    tg.add(trunk);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + seed;
      const frond = new T.Mesh(new T.BoxGeometry(0.28 * scale, 0.06 * scale, 1.45 * scale), leafMat);
      frond.position.set(Math.sin(ang) * 0.65 * scale, h - 0.05 * scale, Math.cos(ang) * 0.65 * scale);
      frond.rotation.y = ang;
      frond.rotation.x = 0.42;
      frond.castShadow = true;
      tg.add(frond);
    }
    group.add(tg);
    return;
  }

  const trunkMat = new T.MeshStandardMaterial({ color: 0x5c4738, roughness: 0.92 });
  const trunkH = (variant === 'cypress' ? 0.9 : 1.35) * scale;
  const trunk = new T.Mesh(new T.CylinderGeometry(0.11 * scale, 0.18 * scale, trunkH, 7), trunkMat);
  trunk.position.y = trunkH / 2;
  trunk.castShadow = true;
  tg.add(trunk);

  if (variant === 'cypress') {
    const palette = [0x3b6340, 0x477349, 0x538252];
    for (let i = 0; i < 4; i++) {
      const m = new T.MeshStandardMaterial({ color: palette[i % palette.length], roughness: 0.85, flatShading: true });
      const r = (0.95 - i * 0.18) * scale;
      const cone = new T.Mesh(new T.ConeGeometry(r, 1.35 * scale, 7), m);
      cone.position.y = (1.15 + i * 0.72) * scale;
      cone.rotation.y = i * 0.5 + seed;
      cone.castShadow = true; cone.receiveShadow = true;
      tg.add(cone);
    }
  } else {
    // Organic multi-cluster sculpted architectural canopy
    const palette = [0x4c7344, 0x5d844b, 0x6c9152, 0x3f633a];
    const baseCol = palette[Math.floor(seed * palette.length) % palette.length];
    const mMain = new T.MeshStandardMaterial({ color: baseCol, roughness: 0.84, flatShading: true });
    const mHi = new T.MeshStandardMaterial({ color: palette[(Math.floor(seed * 4) + 1) % palette.length], roughness: 0.82, flatShading: true });
    const clusters = [
      [0, 2.05, 0, 0.95, mMain],
      [0.52, 1.85, 0.34, 0.66, mHi],
      [-0.48, 1.92, -0.28, 0.68, mMain],
      [0.14, 2.52, -0.18, 0.62, mHi],
      [-0.25, 1.72, 0.45, 0.56, mMain]
    ];
    clusters.forEach(([cx, cy, cz, cr, mat]) => {
      const puff = new T.Mesh(new T.IcosahedronGeometry(cr * scale, 1), mat);
      puff.position.set(cx * scale, cy * scale, cz * scale);
      puff.scale.y = 0.84;
      puff.castShadow = true; puff.receiveShadow = true;
      tg.add(puff);
    });
  }
  group.add(tg);
}

function addBushRow(T, group, coords) {
  const mat = new T.MeshStandardMaterial({ color: 0x456b40, roughness: 0.88, flatShading: true });
  coords.forEach(([x, z, r]) => {
    const b = new T.Mesh(new T.IcosahedronGeometry(r || 0.42, 1), mat);
    b.position.set(x, (r || 0.42) * 0.62, z);
    b.scale.set(1.15, 0.72, 1.15);
    b.castShadow = true; b.receiveShadow = true;
    group.add(b);
  });
}

function addStreetLamp(T, group, x, z, lampLights, emissiveMats, shortBollard = false) {
  const g = new T.Group();
  g.position.set(x, 0, z);
  const poleH = shortBollard ? 0.95 : 3.4;
  const pole = new T.Mesh(
    new T.CylinderGeometry(shortBollard ? 0.06 : 0.05, shortBollard ? 0.07 : 0.08, poleH, 8),
    new T.MeshStandardMaterial({ color: 0x1b2029, roughness: 0.45, metalness: 0.65 })
  );
  pole.position.y = poleH / 2;
  pole.castShadow = true;
  g.add(pole);

  const bulbMat = new T.MeshStandardMaterial({
    color: 0xfff3d4,
    emissive: 0xffc672,
    emissiveIntensity: 1.5,
    roughness: 0.2
  });
  emissiveMats.push({ mat: bulbMat, day: 0.08, sunset: 1.5, night: 2.8 });
  const bulb = new T.Mesh(
    shortBollard ? new T.CylinderGeometry(0.075, 0.075, 0.16, 8) : new T.SphereGeometry(0.16, 10, 10),
    bulbMat
  );
  bulb.position.y = poleH + (shortBollard ? 0.04 : 0.06);
  g.add(bulb);

  if (!shortBollard) {
    const pl = new T.PointLight(0xffbe68, 0.9, 13, 1.8);
    pl.position.set(x, poleH, z);
    group.add(pl);
    lampLights.push(pl);
  }
  group.add(g);
}

function addSleekCar(T, group, x, z, rotY, bodyColor, emissiveMats) {
  const cg = new T.Group();
  cg.position.set(x, 0.12, z);
  cg.rotation.y = rotY;

  const bodyMat = new T.MeshStandardMaterial({ color: bodyColor, roughness: 0.28, metalness: 0.55 });
  const glassMat = new T.MeshStandardMaterial({ color: 0x101824, roughness: 0.12, metalness: 0.8 });
  const tireMat = new T.MeshStandardMaterial({ color: 0x14171d, roughness: 0.9 });

  const base = new T.Mesh(new T.BoxGeometry(1.12, 0.36, 2.38), bodyMat);
  base.position.y = 0.26; base.castShadow = true;
  cg.add(base);

  const cabin = new T.Mesh(new T.BoxGeometry(0.96, 0.32, 1.24), glassMat);
  cabin.position.set(0, 0.56, -0.06); cabin.castShadow = true;
  cg.add(cabin);

  const roof = new T.Mesh(new T.BoxGeometry(0.92, 0.05, 1.04), bodyMat);
  roof.position.set(0, 0.73, -0.06);
  cg.add(roof);

  // Subtle headlights & tail lights
  const hlMat = new T.MeshStandardMaterial({ color: 0xfff7dd, emissive: 0xffe4a8, emissiveIntensity: 1.0 });
  const tlMat = new T.MeshStandardMaterial({ color: 0xff4b4b, emissive: 0xff2b2b, emissiveIntensity: 1.0 });
  emissiveMats.push({ mat: hlMat, day: 0.1, sunset: 1.4, night: 2.6 });
  emissiveMats.push({ mat: tlMat, day: 0.15, sunset: 1.2, night: 2.2 });

  const hl = new T.Mesh(new T.BoxGeometry(0.86, 0.08, 0.05), hlMat);
  hl.position.set(0, 0.28, 1.20);
  cg.add(hl);
  const tl = new T.Mesh(new T.BoxGeometry(0.86, 0.08, 0.05), tlMat);
  tl.position.set(0, 0.28, -1.20);
  cg.add(tl);

  [[-0.52, 0.68], [0.52, 0.68], [-0.52, -0.68], [0.52, -0.68]].forEach(([wx, wz]) => {
    const wh = new T.Mesh(new T.CylinderGeometry(0.18, 0.18, 0.12, 10), tireMat);
    wh.rotation.z = Math.PI / 2;
    wh.position.set(wx, 0.18, wz);
    cg.add(wh);
  });

  group.add(cg);
  return cg;
}

/* --- ARCHITECTURAL CONTEXT TOWER BUILDER (NO MORE PLAIN BROWN BOXES!) --- */
function addContextBuilding(T, scene, bx, bz, bw, bh, bd, theme, seed, emissiveMats) {
  const g = new T.Group();
  g.position.set(bx, 0, bz);

  // Sidewalk pad
  const pad = new T.Mesh(
    new T.BoxGeometry(bw + 1.8, 0.16, bd + 1.8),
    new T.MeshStandardMaterial({ color: 0x878f9a, roughness: 0.9 })
  );
  pad.position.y = 0.08; pad.receiveShadow = true;
  g.add(pad);

  // Podium base
  const podH = Math.min(2.2, bh * 0.24);
  const podMat = new T.MeshStandardMaterial({
    color: theme === 'sand' ? 0x3b3835 : 0x222731,
    roughness: 0.78
  });
  const pod = new T.Mesh(new T.BoxGeometry(bw + 0.5, podH, bd + 0.5), podMat);
  pod.position.y = podH / 2 + 0.16; pod.castShadow = true; pod.receiveShadow = true;
  g.add(pod);

  // Windowed architectural facade
  const cols = Math.max(3, Math.round(bw * 0.85));
  const rows = Math.max(3, Math.round((bh - podH) * 0.72));
  const tex = makeArchFacadeTextures(T, cols, rows, seed, theme);
  const bMat = new T.MeshStandardMaterial({
    map: tex.map,
    emissive: 0xffd59c,
    emissiveMap: tex.emissiveMap,
    emissiveIntensity: 0.65,
    roughness: 0.48,
    metalness: 0.25
  });
  emissiveMats.push({ mat: bMat, day: 0.05, sunset: 0.72, night: 1.45 });

  const roofMat = new T.MeshStandardMaterial({ color: 0x323946, roughness: 0.85 });
  const shaftH = bh - podH;
  const shaft = new T.Mesh(new T.BoxGeometry(bw, shaftH, bd), [bMat, bMat, roofMat, roofMat, bMat, bMat]);
  shaft.position.y = podH + shaftH / 2 + 0.16;
  shaft.castShadow = true; shaft.receiveShadow = true;
  g.add(shaft);

  // Architectural roof parapet + mechanical penthouse
  const crown = new T.Mesh(
    new T.BoxGeometry(bw + 0.24, 0.24, bd + 0.24),
    new T.MeshStandardMaterial({ color: 0x454e5d, roughness: 0.7 })
  );
  crown.position.y = bh + 0.24;
  g.add(crown);

  const mech = new T.Mesh(
    new T.BoxGeometry(bw * 0.42, 0.85, bd * 0.42),
    new T.MeshStandardMaterial({ color: 0x2c3340, roughness: 0.8 })
  );
  mech.position.set(bw * 0.12, bh + 0.72, -bd * 0.08);
  mech.castShadow = true;
  g.add(mech);

  scene.add(g);
}

/* --- BUILD STUDIO-GRADE 3D NEIGHBORHOOD DIORAMA SCENE --- */
function buildArk3DScene(T, empObj, meta) {
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0x4b3549, 0.0062);

  ark3d.emissiveMats = [];
  ark3d.lampLights = [];
  ark3d.waterTextures = [];
  ark3d.movingCars = [];
  ark3d.clouds = [];

  // Gradient atmospheric sky dome
  ark3d.skyDomeMat = new T.MeshBasicMaterial({ side: T.BackSide, fog: false, depthWrite: false });
  const skyDome = new T.Mesh(new T.SphereGeometry(175, 40, 24), ark3d.skyDomeMat);
  scene.add(skyDome);

  // Soft translucent high clouds
  const cloudMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const cg = new T.Group();
    const ang = (i / 6) * Math.PI * 2;
    const rad = 54 + (i % 3) * 16;
    cg.position.set(Math.cos(ang) * rad, 32 + (i % 2) * 6, Math.sin(ang) * rad);
    for (let k = 0; k < 3; k++) {
      const puff = new T.Mesh(new T.SphereGeometry(4.2 + k * 1.1, 10, 8), cloudMat);
      puff.position.set((k - 1) * 4.5, (k % 2) * 0.8, 0);
      puff.scale.set(1.6, 0.38, 1.0);
      cg.add(puff);
    }
    scene.add(cg);
    ark3d.clouds.push({ group: cg, speed: 0.006 + (i % 3) * 0.002 });
  }

  // Calibrated Studio Lighting Rig
  const hemi = new T.HemisphereLight(0xffd7a8, 0x263142, 0.92);
  scene.add(hemi);

  const sun = new T.DirectionalLight(0xffb16b, 1.9);
  sun.position.set(36, 22, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 4;
  sun.shadow.camera.far = 135;
  sun.shadow.camera.left = -46;
  sun.shadow.camera.right = 46;
  sun.shadow.camera.top = 46;
  sun.shadow.camera.bottom = -46;
  sun.shadow.bias = -0.0005;
  sun.shadow.radius = 2.4;
  scene.add(sun);

  const rim = new T.DirectionalLight(0x52b2ff, 0.58);
  rim.position.set(-28, 16, -24);
  scene.add(rim);

  ark3d.lights = { hemi, sun, rim, cloudMat };

  // Wide Seamless Urban Ground (extends smoothly into horizon fog!)
  const grassTex = makeUrbanGroundTexture(T);
  const ground = new T.Mesh(
    new T.PlaneGeometry(340, 340),
    new T.MeshStandardMaterial({ map: grassTex, roughness: 0.95, metalness: 0.02 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Avenue Roads & Crosswalks
  const roadTex = makeAsphaltTexture(T);
  const roadMat = new T.MeshStandardMaterial({ map: roadTex, roughness: 0.78, metalness: 0.06 });
  const sidewalkTex = makeSidewalkTexture(T);
  const sidewalkMat = new T.MeshStandardMaterial({ map: sidewalkTex, color: 0xb7bdc7, roughness: 0.86 });

  const roadZ = new T.Mesh(new T.PlaneGeometry(6.2, 220), roadMat);
  roadZ.rotation.x = -Math.PI / 2; roadZ.position.set(9.4, 0.04, 0); roadZ.receiveShadow = true;
  scene.add(roadZ);

  const roadX = new T.Mesh(new T.PlaneGeometry(220, 6.2), roadMat);
  roadX.rotation.x = -Math.PI / 2; roadX.position.set(0, 0.05, 9.2); roadX.receiveShadow = true;
  scene.add(roadX);

  // Intersection Asphalt Patch + Painted Crosswalks (4 sides)
  const crossPatch = new T.Mesh(new T.PlaneGeometry(6.6, 6.6), new T.MeshStandardMaterial({ color: 0x242933, roughness: 0.82 }));
  crossPatch.rotation.x = -Math.PI / 2; crossPatch.position.set(9.4, 0.06, 9.2); crossPatch.receiveShadow = true;
  scene.add(crossPatch);

  const stripeMat = new T.MeshBasicMaterial({ color: 0xdde3ec, transparent: true, opacity: 0.65 });
  for (let s = -2.2; s <= 2.21; s += 0.88) {
    // North & South crosswalks across roadZ
    const nS = new T.Mesh(new T.PlaneGeometry(0.42, 1.5), stripeMat);
    nS.rotation.x = -Math.PI / 2; nS.position.set(9.4 + s, 0.075, 5.2); scene.add(nS);
    const sS = nS.clone(); sS.position.set(9.4 + s, 0.075, 13.2); scene.add(sS);
    // West & East crosswalks across roadX
    const wS = new T.Mesh(new T.PlaneGeometry(1.5, 0.42), stripeMat);
    wS.rotation.x = -Math.PI / 2; wS.position.set(5.4, 0.075, 9.2 + s); scene.add(wS);
    const eS = wS.clone(); eS.position.set(13.4, 0.075, 9.2 + s); scene.add(eS);
  }

  // Hero Urban Lot Raised Sidewalk Plinth + Architectural Courtyard
  const lotPad = new T.Mesh(new T.BoxGeometry(12.6, 0.24, 12.6), sidewalkMat);
  lotPad.position.set(0, 0.12, 0); lotPad.receiveShadow = true;
  scene.add(lotPad);

  // Porte-cochère Driveway Apron
  const drive = new T.Mesh(new T.BoxGeometry(4.4, 0.14, 4.4), new T.MeshStandardMaterial({ color: 0x5c6472, roughness: 0.85 }));
  drive.position.set(2.2, 0.08, 6.4); drive.receiveShadow = true;
  scene.add(drive);

  // Shared Studio Architectural Materials
  const woodTex = makeWoodDeckTexture(T);
  const woodMat = new T.MeshStandardMaterial({ map: woodTex, roughness: 0.72 });
  const warmConcrete = new T.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.68 });
  const darkMetal = new T.MeshStandardMaterial({ color: 0x1b202b, roughness: 0.35, metalness: 0.68 });
  const glassRailMat = new T.MeshStandardMaterial({
    color: 0x7dd4ff,
    roughness: 0.08,
    metalness: 0.55,
    transparent: true,
    opacity: 0.44
  });
  const poolTex = makeWaterCausticsTexture(T);
  ark3d.waterTextures.push(poolTex);
  const poolMat = new T.MeshStandardMaterial({
    map: poolTex,
    color: 0x45d6ff,
    emissive: 0x1e8ec6,
    emissiveIntensity: 0.65,
    roughness: 0.12,
    metalness: 0.35
  });
  ark3d.emissiveMats.push({ mat: poolMat, day: 0.22, sunset: 0.68, night: 1.35 });

  // === HERO PROPERTY ARCHITECTURE ===
  const heroGroup = new T.Group();
  const seed = (empObj.nome || 'ark') + (empObj.bairro || '');

  if (meta.isHouse) {
    // Luxury Modernist L-Shaped House with Cantilevered Wood Volume & Pool Deck
    const plinth = new T.Mesh(new T.BoxGeometry(9.6, 0.36, 7.6), warmConcrete);
    plinth.position.set(0.4, 0.38, 0.2); plinth.receiveShadow = true; heroGroup.add(plinth);

    const gf = new T.Mesh(new T.BoxGeometry(7.2, 2.5, 5.2), warmConcrete);
    gf.position.set(0.6, 1.8, 0.6); gf.castShadow = true; gf.receiveShadow = true; heroGroup.add(gf);

    // Panoramic glowing living room glass wall
    const livingGlass = new T.MeshStandardMaterial({
      color: 0xffe4b4, emissive: 0xffc674, emissiveIntensity: 0.9, roughness: 0.12, metalness: 0.4
    });
    ark3d.emissiveMats.push({ mat: livingGlass, day: 0.12, sunset: 0.95, night: 1.75 });
    const gPane = new T.Mesh(new T.BoxGeometry(5.8, 2.05, 5.34), livingGlass);
    gPane.position.set(0.4, 1.7, 0.6); heroGroup.add(gPane);

    // Cantilevered upper floor in warm wood slats & concrete frame
    const uf = new T.Mesh(new T.BoxGeometry(7.8, 2.35, 4.6), woodMat);
    uf.position.set(-0.2, 4.2, 0.1); uf.castShadow = true; uf.receiveShadow = true; heroGroup.add(uf);

    const uFrame = new T.Mesh(new T.BoxGeometry(8.2, 0.26, 5.0), warmConcrete);
    uFrame.position.set(-0.2, 5.45, 0.1); uFrame.castShadow = true; heroGroup.add(uFrame);

    const uGlass = new T.Mesh(new T.BoxGeometry(4.8, 1.55, 4.72), livingGlass);
    uGlass.position.set(0.2, 4.2, 0.1); heroGroup.add(uGlass);

    // Backyard Wood Deck + Glowing Pool
    const deck = new T.Mesh(new T.BoxGeometry(6.8, 0.22, 4.8), woodMat);
    deck.position.set(-4.2, 0.34, -2.6); deck.receiveShadow = true; heroGroup.add(deck);
    const pool = new T.Mesh(new T.BoxGeometry(4.2, 0.18, 2.4), poolMat);
    pool.position.set(-4.4, 0.44, -2.7); heroGroup.add(pool);
  } else {
    // Signature Contemporary High-Rise Condo Tower (Layered Podium + Balconies + Wood Brise + Infinity Pool Rooftop)
    const podH = 2.85;
    const pod = new T.Mesh(
      new T.BoxGeometry(8.8, podH, 8.2),
      new T.MeshStandardMaterial({ color: 0x202530, roughness: 0.62, metalness: 0.18 })
    );
    pod.position.y = podH / 2 + 0.24; pod.castShadow = true; pod.receiveShadow = true;
    heroGroup.add(pod);

    // Double-height glowing lobby glass + architectural columns
    const lobbyMat = new T.MeshStandardMaterial({
      color: 0xffebc4, emissive: 0xffc778, emissiveIntensity: 0.95, roughness: 0.12, metalness: 0.42
    });
    ark3d.emissiveMats.push({ mat: lobbyMat, day: 0.14, sunset: 0.95, night: 1.85 });
    const lobby = new T.Mesh(new T.BoxGeometry(5.6, 2.25, 0.24), lobbyMat);
    lobby.position.set(0, 1.48, 4.08);
    heroGroup.add(lobby);

    // Sleek cantilevered wood-lined entrance canopy (Marquise)
    const canopy = new T.Mesh(new T.BoxGeometry(6.2, 0.24, 2.1), darkMetal);
    canopy.position.set(0, 2.68, 4.75); canopy.castShadow = true;
    heroGroup.add(canopy);
    const canopyUnder = new T.Mesh(new T.BoxGeometry(5.8, 0.08, 1.8), woodMat);
    canopyUnder.position.set(0, 2.53, 4.72);
    heroGroup.add(canopyUnder);

    // Lobby columns + front reflecting pool
    [-2.5, -0.85, 0.85, 2.5].forEach(cx => {
      const col = new T.Mesh(new T.BoxGeometry(0.20, 2.45, 0.28), warmConcrete);
      col.position.set(cx, 1.45, 4.22); col.castShadow = true; heroGroup.add(col);
    });
    const frontPool = new T.Mesh(new T.BoxGeometry(3.2, 0.12, 1.4), poolMat);
    frontPool.position.set(-2.9, 0.28, 4.95);
    heroGroup.add(frontPool);

    // Main Tower Shaft with High-Def Multi-Tone Windows
    const shaftH = meta.heroH - podH;
    const tW = 6.5, tD = 5.9;
    const fac = makeArchFacadeTextures(T, 6, Math.max(6, Math.round(meta.floors * 0.85)), seed, 'hero');
    const shaftMat = new T.MeshStandardMaterial({
      map: fac.map,
      emissive: 0xffd596,
      emissiveMap: fac.emissiveMap,
      emissiveIntensity: 0.85,
      roughness: 0.36,
      metalness: 0.28
    });
    ark3d.emissiveMats.push({ mat: shaftMat, day: 0.06, sunset: 0.88, night: 1.65 });
    const shaftTopMat = new T.MeshStandardMaterial({ color: 0x262d38, roughness: 0.8 });
    const shaft = new T.Mesh(new T.BoxGeometry(tW, shaftH, tD), [shaftMat, shaftMat, shaftTopMat, shaftTopMat, shaftMat, shaftMat]);
    shaft.position.y = podH + shaftH / 2 + 0.24;
    shaft.castShadow = true; shaft.receiveShadow = true;
    heroGroup.add(shaft);

    // Articulated Corner Concrete Pilasters + Vertical Wood Brise Accent
    [[-tW / 2, -tD / 2], [tW / 2, -tD / 2], [-tW / 2, tD / 2], [tW / 2, tD / 2]].forEach(([px, pz]) => {
      const pil = new T.Mesh(new T.BoxGeometry(0.42, shaftH + 0.2, 0.42), warmConcrete);
      pil.position.set(px, podH + shaftH / 2 + 0.24, pz); pil.castShadow = true; heroGroup.add(pil);
    });
    // Vertical Cumaru Wood Brise Slats on right facade strip
    for (let s = 0; s < 5; s++) {
      const slat = new T.Mesh(new T.BoxGeometry(0.08, shaftH - 0.6, 0.24), woodMat);
      slat.position.set(tW / 2 + 0.14, podH + shaftH / 2 + 0.24, -1.6 + s * 0.72);
      slat.castShadow = true;
      heroGroup.add(slat);
    }

    // Real 3D Gourmet Balconies (White Slab + Translucent Blue-Green Glass Railing)
    const bandCount = Math.min(8, Math.max(4, Math.floor(meta.floors / 2)));
    for (let i = 1; i <= bandCount; i++) {
      const fy = podH + 0.24 + (shaftH / (bandCount + 0.4)) * i;
      const slab = new T.Mesh(new T.BoxGeometry(tW + 0.85, 0.18, tD + 0.85), warmConcrete);
      slab.position.y = fy; slab.castShadow = true; slab.receiveShadow = true;
      heroGroup.add(slab);

      // Front & Side glass balcony balustrades
      const railF = new T.Mesh(new T.BoxGeometry(tW + 0.72, 0.46, 0.06), glassRailMat);
      railF.position.set(0, fy + 0.30, (tD + 0.76) / 2);
      heroGroup.add(railF);
      const railB = railF.clone(); railB.position.z = -(tD + 0.76) / 2; heroGroup.add(railB);
      const railL = new T.Mesh(new T.BoxGeometry(0.06, 0.46, tD + 0.72), glassRailMat);
      railL.position.set(-(tW + 0.76) / 2, fy + 0.30, 0); heroGroup.add(railL);
      const railR = railL.clone(); railR.position.x = (tW + 0.76) / 2; heroGroup.add(railR);
    }

    // Magazine-Quality Rooftop Leisure Deck + Infinity Pool + Wood Pergola + Loungers
    const roofY = meta.heroH + 0.34;
    const rSlab = new T.Mesh(new T.BoxGeometry(tW + 0.9, 0.28, tD + 0.9), warmConcrete);
    rSlab.position.y = roofY - 0.12; rSlab.castShadow = true; heroGroup.add(rSlab);

    const rDeck = new T.Mesh(new T.BoxGeometry(tW + 0.3, 0.14, tD + 0.3), woodMat);
    rDeck.position.y = roofY + 0.08; rDeck.receiveShadow = true; heroGroup.add(rDeck);

    // Rooftop Infinity Pool
    const rPoolRim = new T.Mesh(new T.BoxGeometry(3.9, 0.24, 2.35), warmConcrete);
    rPoolRim.position.set(-1.1, roofY + 0.18, -0.8); heroGroup.add(rPoolRim);
    const rPool = new T.Mesh(new T.BoxGeometry(3.6, 0.22, 2.05), poolMat);
    rPool.position.set(-1.1, roofY + 0.24, -0.8); heroGroup.add(rPool);

    // Rooftop Sky Lounge + Wood Pergola Beams
    const loungeGlass = new T.Mesh(new T.BoxGeometry(2.1, 1.35, 2.2), lobbyMat);
    loungeGlass.position.set(1.75, roofY + 0.80, -0.8); heroGroup.add(loungeGlass);
    const loungeRoof = new T.Mesh(new T.BoxGeometry(2.5, 0.16, 2.6), darkMetal);
    loungeRoof.position.set(1.75, roofY + 1.52, -0.8); loungeRoof.castShadow = true; heroGroup.add(loungeRoof);

    // Pergola over front rooftop terrace
    for (let b = 0; b < 5; b++) {
      const beam = new T.Mesh(new T.BoxGeometry(0.10, 0.12, 1.9), woodMat);
      beam.position.set(-1.6 + b * 0.65, roofY + 1.32, 1.55);
      beam.castShadow = true; heroGroup.add(beam);
    }
    // Minimalist white sun loungers
    [-1.8, -1.0, -0.2].forEach(lx => {
      const ch = new T.Mesh(new T.BoxGeometry(0.42, 0.14, 1.05), warmConcrete);
      ch.position.set(lx, roofY + 0.22, 1.5); heroGroup.add(ch);
    });

    // Panoramic Rooftop Glass Parapet
    const pF = new T.Mesh(new T.BoxGeometry(tW + 0.78, 0.68, 0.06), glassRailMat);
    pF.position.set(0, roofY + 0.36, (tD + 0.78) / 2); heroGroup.add(pF);
    const pB = pF.clone(); pB.position.z = -(tD + 0.78) / 2; heroGroup.add(pB);
    const pL = new T.Mesh(new T.BoxGeometry(0.06, 0.68, tD + 0.78), glassRailMat);
    pL.position.set(-(tW + 0.78) / 2, roofY + 0.36, 0); heroGroup.add(pL);
    const pR = pL.clone(); pR.position.x = (tW + 0.78) / 2; heroGroup.add(pR);

    // Subtle Sapphire Crown Accent Line (Ark signature!)
    const crownGlow = new T.MeshStandardMaterial({ color: 0x74ceff, emissive: 0x52b2ff, emissiveIntensity: 1.4 });
    ark3d.emissiveMats.push({ mat: crownGlow, day: 0.3, sunset: 1.4, night: 2.3 });
    const cStrip = new T.Mesh(new T.BoxGeometry(2.54, 0.07, 2.64), crownGlow);
    cStrip.position.set(1.75, roofY + 1.62, -0.8);
    heroGroup.add(cStrip);
  }
  scene.add(heroGroup);

  // Sculpted Front Landscaping & Palms around Hero Lot
  addSculptedTree(T, scene, -5.2, 4.9, 0.92, 'palm');
  addSculptedTree(T, scene, 5.2, 4.8, 0.88, 'palm');
  addSculptedTree(T, scene, -5.2, -4.6, 0.95, 'canopy');
  addBushRow(T, scene, [
    [-4.2, 5.2, 0.38], [-3.4, 5.2, 0.34], [3.6, 5.2, 0.38], [4.4, 5.2, 0.34],
    [-5.4, 1.5, 0.42], [-5.4, 0.2, 0.38], [-5.4, -1.2, 0.40]
  ]);

  // Parked Resident Car in Porte-Cochère
  addSleekCar(T, scene, 2.2, 5.8, 0.14, 0xf2f4f8, ark3d.emissiveMats);

  // Subtle Moving Avenue Traffic (3 sleek vehicles gliding smoothly)
  const car1 = addSleekCar(T, scene, 8.0, -32, 0, 0x3b82f6, ark3d.emissiveMats);
  const car2 = addSleekCar(T, scene, 10.8, 34, Math.PI, 0xe2e8f0, ark3d.emissiveMats);
  const car3 = addSleekCar(T, scene, -38, 10.6, Math.PI / 2, 0x94a3b8, ark3d.emissiveMats);
  ark3d.movingCars.push(
    { mesh: car1, axis: 'z', dir: 1, min: -46, max: 46, speed: 0.075 },
    { mesh: car2, axis: 'z', dir: -1, min: -46, max: 46, speed: 0.068 },
    { mesh: car3, axis: 'x', dir: 1, min: -46, max: 46, speed: 0.062 }
  );

  // === SURROUNDING REAL PLACES FROM empObj.near & COMPARABLE NEIGHBOR ===
  meta.places.forEach((pl) => {
    if (pl.kind === 'hero' || pl.kind === 'amenity') return;
    const gx = pl.slotX || 0, gz = pl.slotZ || 0;

    if (pl.kind === 'park') {
      const pg = new T.Group();
      pg.position.set(gx, 0, gz);
      // Raised manicured park lawn island + stone walkway ring
      const lawn = new T.Mesh(
        new T.CylinderGeometry(6.8, 7.1, 0.22, 32),
        new T.MeshStandardMaterial({ color: 0x4b7444, roughness: 0.92 })
      );
      lawn.position.y = 0.11; lawn.receiveShadow = true; pg.add(lawn);

      const walkRing = new T.Mesh(
        new T.RingGeometry(2.6, 3.65, 32),
        new T.MeshStandardMaterial({ color: 0xc9c4b8, roughness: 0.88 })
      );
      walkRing.rotation.x = -Math.PI / 2; walkRing.position.y = 0.24; walkRing.receiveShadow = true;
      pg.add(walkRing);

      // Reflecting pond with animated caustics
      const pondTex = makeWaterCausticsTexture(T);
      ark3d.waterTextures.push(pondTex);
      const pondMat = new T.MeshStandardMaterial({
        map: pondTex, color: 0x48c9f0, emissive: 0x166494, emissiveIntensity: 0.42, roughness: 0.15, metalness: 0.4
      });
      ark3d.emissiveMats.push({ mat: pondMat, day: 0.18, sunset: 0.45, night: 0.85 });
      const pond = new T.Mesh(new T.CylinderGeometry(2.55, 2.55, 0.16, 28), pondMat);
      pond.position.y = 0.19; pg.add(pond);

      // Park Wooden Viewing Deck + Warm Bollard Lamps
      const pDeck = new T.Mesh(new T.BoxGeometry(2.2, 0.16, 1.4), woodMat);
      pDeck.position.set(2.4, 0.28, 0.2); pg.add(pDeck);

      [[-3.8, -3.2, 1.15, 'canopy'], [-4.6, 1.6, 1.0, 'cypress'], [3.9, -3.5, 1.2, 'cypress'],
       [4.4, 2.2, 1.05, 'canopy'], [0.4, -4.8, 1.0, 'canopy'], [-2.4, 4.4, 0.95, 'palm'], [2.9, 4.1, 0.92, 'canopy']
      ].forEach(([tx, tz, sc, kind]) => addSculptedTree(T, pg, tx, tz, sc, kind));

      addStreetLamp(T, pg, 3.3, 1.5, ark3d.lampLights, ark3d.emissiveMats, true);
      addStreetLamp(T, pg, -3.2, -1.4, ark3d.lampLights, ark3d.emissiveMats, true);
      addStreetLamp(T, pg, 0.5, 3.6, ark3d.lampLights, ark3d.emissiveMats, false);
      scene.add(pg);
    } else if (pl.kind === 'transit') {
      const sg = new T.Group();
      sg.position.set(gx, 0, gz);
      const plat = new T.Mesh(new T.BoxGeometry(9.6, 0.34, 4.4), sidewalkMat);
      plat.position.y = 0.17; plat.receiveShadow = true; sg.add(plat);

      const canopyRoof = new T.Mesh(
        new T.BoxGeometry(8.8, 0.26, 3.6),
        new T.MeshStandardMaterial({ color: 0xe6ecf4, roughness: 0.42, metalness: 0.35 })
      );
      canopyRoof.position.y = 2.95; canopyRoof.castShadow = true; sg.add(canopyRoof);

      const glassBack = new T.Mesh(new T.BoxGeometry(7.6, 2.2, 0.08), glassRailMat);
      glassBack.position.set(0, 1.5, -1.4); sg.add(glassBack);

      const stripMat = new T.MeshStandardMaterial({ color: 0x74ceff, emissive: 0x52b2ff, emissiveIntensity: 1.6 });
      ark3d.emissiveMats.push({ mat: stripMat, day: 0.4, sunset: 1.5, night: 2.5 });
      const strip = new T.Mesh(new T.BoxGeometry(8.6, 0.12, 0.14), stripMat);
      strip.position.set(0, 2.95, 1.82); sg.add(strip);

      [-3.4, 0, 3.4].forEach(px => {
        const col = new T.Mesh(new T.CylinderGeometry(0.11, 0.13, 2.75, 10), darkMetal);
        col.position.set(px, 1.5, 0); col.castShadow = true; sg.add(col);
      });
      scene.add(sg);
    } else if (pl.kind === 'comp') {
      const compH = pl.compH || 10;
      const cg = new T.Group();
      cg.position.set(gx, 0, gz);

      const cPad = new T.Mesh(new T.BoxGeometry(9.2, 0.22, 8.6), sidewalkMat);
      cPad.position.y = 0.11; cPad.receiveShadow = true; cg.add(cPad);

      const cPod = new T.Mesh(new T.BoxGeometry(7.2, 2.2, 6.6), new T.MeshStandardMaterial({ color: 0x1c2230, roughness: 0.65 }));
      cPod.position.y = 1.32; cPod.castShadow = true; cg.add(cPod);

      const cFac = makeArchFacadeTextures(T, 5, Math.max(5, Math.round(compH * 0.72)), pl.name, 'comp');
      const cMat = new T.MeshStandardMaterial({
        map: cFac.map,
        emissive: 0x8cc8ff,
        emissiveMap: cFac.emissiveMap,
        emissiveIntensity: 0.75,
        roughness: 0.28,
        metalness: 0.45
      });
      ark3d.emissiveMats.push({ mat: cMat, day: 0.08, sunset: 0.78, night: 1.55 });

      const cRoof = new T.MeshStandardMaterial({ color: 0x263144, roughness: 0.78 });
      const cTower = new T.Mesh(new T.BoxGeometry(5.6, compH - 2.0, 5.2), [cMat, cMat, cRoof, cRoof, cMat, cMat]);
      cTower.position.y = 2.4 + (compH - 2.0) / 2;
      cTower.castShadow = true; cTower.receiveShadow = true;
      cg.add(cTower);

      // Dark architectural parapet + penthouse + slim violet accent crown strip
      const cParapet = new T.Mesh(new T.BoxGeometry(5.85, 0.36, 5.45), new T.MeshStandardMaterial({ color: 0x262e3d, roughness: 0.72 }));
      cParapet.position.y = compH + 0.48; cParapet.castShadow = true; cg.add(cParapet);
      const cDeck = new T.Mesh(new T.BoxGeometry(5.3, 0.08, 4.9), new T.MeshStandardMaterial({ color: 0x1b212d, roughness: 0.85 }));
      cDeck.position.y = compH + 0.67; cg.add(cDeck);
      const cMech = new T.Mesh(new T.BoxGeometry(2.2, 0.95, 1.9), new T.MeshStandardMaterial({ color: 0x2f3849, roughness: 0.78 }));
      cMech.position.set(-0.6, compH + 1.12, -0.5); cMech.castShadow = true; cg.add(cMech);
      const cHalo = new T.MeshStandardMaterial({ color: 0xc084fc, emissive: 0xa855f7, emissiveIntensity: 1.15 });
      ark3d.emissiveMats.push({ mat: cHalo, day: 0.25, sunset: 1.15, night: 2.0 });
      const cTrim = new T.Mesh(new T.BoxGeometry(2.26, 0.07, 1.96), cHalo);
      cTrim.position.set(-0.6, compH + 1.62, -0.5);
      cg.add(cTrim);

      addSculptedTree(T, cg, -4.1, 3.6, 0.85, 'palm');
      addSculptedTree(T, cg, 4.1, -3.4, 0.9, 'canopy');
      scene.add(cg);
    } else {
      // Urban Commercial / Service Anchor
      addContextBuilding(T, scene, gx, gz, 6.2, 6.4, 5.4, 'sand', pl.name, ark3d.emissiveMats);
    }
  });

  // === ARCHITECTURAL CITY CONTEXT BLOCKS (REAL WINDOWED TOWERS, ZERO PLAIN BOXES) ===
  const ctxTowers = [
    [-28, -4, 6.4, 9.5, 5.4, 'slate'],
    [-27, 24, 7.2, 7.2, 6.0, 'sand'],
    [29, -22, 6.2, 12.2, 5.4, 'slate'],
    [31, 4, 7.0, 8.2, 5.8, 'sand'],
    [1, -26, 7.8, 10.4, 5.6, 'slate'],
    [-5, 26, 6.6, 7.6, 5.4, 'sand'],
    [18, -28, 6.4, 8.8, 5.8, 'slate'],
    [-28, -23, 7.0, 7.4, 5.4, 'sand'],
    [29, 25, 6.8, 9.6, 5.8, 'slate'],
    [-16, -29, 6.2, 11.0, 5.2, 'slate']
  ];
  ctxTowers.forEach(([bx, bz, bw, bh, bd, theme], idx) => {
    addContextBuilding(T, scene, bx, bz, bw, bh, bd, theme, `ctx-${idx}-${seed}`, ark3d.emissiveMats);
  });

  // Avenue Streetlamps & Boulevard Palms / Sculpted Trees
  [[5.8, 5.6], [13.0, 5.6], [5.8, -8.5], [-8.5, 5.6], [13.0, -14.5], [-10.5, 13.0]].forEach(([lx, lz]) => {
    addStreetLamp(T, scene, lx, lz, ark3d.lampLights, ark3d.emissiveMats, false);
  });

  const treeCoords = [
    [-7.8, -5.2, 1.0, 'cypress'], [-8.2, 2.2, 0.92, 'canopy'], [-6.6, 5.4, 0.88, 'palm'],
    [5.8, -5.6, 0.95, 'palm'], [4.2, -10.2, 1.08, 'canopy'], [-2.6, -11.0, 0.96, 'cypress'],
    [13.6, -3.5, 0.92, 'palm'], [13.4, 2.4, 0.90, 'palm'], [-12.2, 3.6, 1.02, 'cypress'],
    [22.8, 2.2, 1.12, 'canopy'], [-22.5, -6.5, 1.15, 'cypress'], [8.6, 18.2, 1.0, 'palm'],
    [-10.2, 20.4, 1.08, 'canopy'], [22.4, -4.6, 0.98, 'cypress']
  ];
  treeCoords.forEach(([tx, tz, sc, kind]) => addSculptedTree(T, scene, tx, tz, sc, kind));

  return scene;
}

/* --- APPLY DAY / SUNSET / NIGHT ATMOSPHERE --- */
function setArk3DSkyMode(mode) {
  ark3d.skyMode = (mode === 'day' || mode === 'night') ? mode : 'sunset';
  ['day', 'sunset', 'night'].forEach(k => {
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
      bg: 0xc2d8ea, fog: 0xd4e6f5, fogDens: 0.0046,
      hemiSky: 0xe6f3ff, hemiGnd: 0x56694f, hemiInt: 1.08,
      sunCol: 0xfff6e5, sunInt: 1.95, sunPos: [28, 44, 22],
      rimCol: 0x8cc8ff, rimInt: 0.36, lampInt: 0.0, cloudOp: 0.24
    },
    sunset: {
      bg: 0x453147, fog: 0x5c3e4f, fogDens: 0.0058,
      hemiSky: 0xffcda0, hemiGnd: 0x2b3244, hemiInt: 0.94,
      sunCol: 0xffa65c, sunInt: 1.92, sunPos: [36, 16, 18],
      rimCol: 0x52b2ff, rimInt: 0.62, lampInt: 1.25, cloudOp: 0.14
    },
    night: {
      bg: 0x070d1a, fog: 0x0b152a, fogDens: 0.0074,
      hemiSky: 0x284170, hemiGnd: 0x0c121e, hemiInt: 0.60,
      sunCol: 0x7cb6ff, sunInt: 0.72, sunPos: [-22, 32, -18],
      rimCol: 0x52b2ff, rimInt: 0.92, lampInt: 2.35, cloudOp: 0.03
    }
  };
  const pr = presets[ark3d.skyMode];
  ark3d.scene.background = new T.Color(pr.bg);
  ark3d.scene.fog = new T.FogExp2(pr.fog, pr.fogDens);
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
  ark3d.lampLights.forEach(pl => { pl.intensity = pr.lampInt; });
  ark3d.emissiveMats.forEach(item => {
    item.mat.emissiveIntensity = item[ark3d.skyMode] ?? 1.0;
  });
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

function ark3dKindIcon(kind) {
  if (kind === 'park') return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path stroke-linecap="round" stroke-linejoin="round" d="M12 3l5 7h-3l4 6H6l4-6H7l5-7zM12 16v5"/></svg>';
  if (kind === 'transit') return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="5" y="4" width="14" height="13" rx="3"/><path stroke-linecap="round" d="M5 12h14M9 17l-2 3m8-3l2 3"/></svg>';
  if (kind === 'amenity') return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path stroke-linecap="round" stroke-linejoin="round" d="M2 8q2.5-2.5 5 0t5 0 5 0 5 0M2 14q2.5-2.5 5 0t5 0 5 0 5 0M2 19q2.5-2.5 5 0t5 0 5 0 5 0"/></svg>';
  if (kind === 'comp') return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path stroke-linecap="round" stroke-linejoin="round" d="M3 21h18M6 21V6h7v15m0-10h5v10"/></svg>';
  if (kind === 'anchor') return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path stroke-linecap="round" stroke-linejoin="round" d="M12 21s7-5.5 7-11a7 7 0 10-14 0c0 5.5 7 11 7 11z"/><circle cx="12" cy="10" r="2.2"/></svg>';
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
    pitch: 0.32,
    dist: Math.max(28, ark3d.overview.dist * 0.76),
    target: { x: 0, y: ark3d.overview.target.y * 1.15, z: 0 }
  }, 950);
  syncArk3DControlsUI();
}

function zoomArk3D(factor) {
  ark3d.anim = null;
  ark3d.dist = Math.max(11, Math.min(68, ark3d.dist * factor));
}

function toggleArk3DFullscreen() {
  const stage = document.getElementById('ark3d-stage');
  if (!stage) return;
  if (document.fullscreenElement) {
    document.exitFullscreen?.().catch?.(() => {});
  } else {
    stage.requestFullscreen?.().catch?.(() => {});
  }
}

function focusArk3DPlace(placeId, opts = {}) {
  const pl = ark3d.places.find(x => x.id === placeId);
  if (!pl) return;
  if (!opts.fromTour) stopArk3DTour(false);
  else ark3d.flyover = false;

  ark3d.activePlaceId = pl.id;
  flyArk3DCameraTo(pl.cam, 880);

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
    const kindColor = pl.kind === 'park' ? '#34D399' : pl.kind === 'transit' ? '#52B2FF' : pl.kind === 'comp' ? '#C084FC' : '#52B2FF';
    card.innerHTML = `
      <button type="button" onclick="resetArk3DOverview()" class="ark3d-detail-close" aria-label="Fechar detalhes">✕</button>
      ${pl.photo ? `
        <div class="ark3d-detail-photo">
          <img src="${pl.photo}" onerror="this.parentElement.style.display='none'" alt="${pl.name}" />
        </div>
      ` : ''}
      <div class="ark3d-detail-copy">
        <div class="flex items-center gap-2 text-[11px] font-medium" style="color:${kindColor}">
          <span class="w-1.5 h-1.5 rounded-full" style="background:${kindColor}"></span>
          <span>${pl.badge}</span>
          <span class="text-white/30">·</span>
          <span class="text-white/75 tabular">${pl.distLabel}</span>
        </div>
        <h3 class="text-[20px] font-medium text-white tracking-[-0.025em] leading-tight mt-1 pr-6">${pl.name}</h3>
        <p class="text-[12.5px] text-white/80 leading-relaxed mt-2">${pl.note}</p>
        <p class="text-[11.5px] text-white/50 mt-1.5">${pl.secondary || ''}</p>
        <div class="flex items-center gap-2.5 flex-wrap mt-3.5">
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

  ark3d.places.forEach(pl => {
    const el = document.querySelector(`.ark3d-marker[data-place-id="${pl.id}"]`);
    if (!el) return;
    v.set(pl.anchor[0], pl.anchor[1], pl.anchor[2]);
    v.project(ark3d.camera);
    if (v.z > 1 || v.z < -1) {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      return;
    }
    const sx = (v.x * 0.5 + 0.5) * W;
    const sy = (-v.y * 0.5 + 0.5) * H;
    const isFocused = ark3d.activePlaceId === pl.id;
    const padX = Math.min(78, W * 0.17);
    const bottomLimit = hasFocus ? H - 24 : H - 84;
    const minTop = isFocused ? 12 : 58;
    const inView = sx > 14 && sx < W - 14 && sy > minTop && sy < bottomLimit;
    const inTopLeftHud = hasFocus && !isFocused && sx < 96 && sy < 88;
    const inTopRightHud = !isFocused && sx > W - 270 && sy < 88;
    const inRightAside = !isFocused && sx > W - 78 && sy > H * 0.28 && sy < H * 0.72;
    if (!inView || inTopLeftHud || inTopRightHud || inRightAside) {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      return;
    }
    visible.push({
      pl,
      el,
      isFocused,
      x: Math.max(padX, Math.min(W - padX, sx)),
      y: Math.max(isFocused ? 68 : 76, Math.min(bottomLimit, sy)),
      w: el.offsetWidth || 160,
      h: el.offsetHeight || 58
    });
  });

  visible.sort((a, b) => (a.isFocused ? -1 : b.isFocused ? 1 : a.y - b.y));
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < visible.length; i++) {
      for (let j = i + 1; j < visible.length; j++) {
        const A = visible[i], B = visible[j];
        const minDX = (A.w + B.w) * 0.48 + 10;
        const minDY = 46;
        const dx = B.x - A.x;
        const dy = B.y - A.y;
        if (Math.abs(dx) < minDX && Math.abs(dy) < minDY) {
          const pushY = (minDY - Math.abs(dy)) * 0.55 + 2;
          if (dy >= 0) {
            if (!A.isFocused) A.y = Math.max(76, A.y - pushY * 0.45);
            B.y = Math.min(H - 84, B.y + pushY * 0.75);
          } else {
            B.y = Math.max(76, B.y - pushY * 0.75);
            if (!A.isFocused) A.y = Math.min(H - 84, A.y + pushY * 0.45);
          }
        }
      }
    }
  }

  visible.forEach(item => {
    item.el.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    item.el.style.opacity = hasFocus ? (item.isFocused ? '1' : '0.36') : '1';
    item.el.style.pointerEvents = 'auto';
  });
}

function stopArk3DExperience() {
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
}

/* --- MOUNT STUDIO 3D DIORAMA INTO ANY CONTAINER (FIRST THING ON RESULT PAGE!) --- */
function mountArk3DExperienceInto(targetEl, empObj) {
  if (!targetEl || !empObj) return;
  stopArk3DExperience();

  const b = getBairro(empObj.slug);
  const a = computeDotsAnalysis(empObj, b);
  const meta = buildArk3DPlaces(empObj, b, a);
  const cleanName = (empObj.nome || 'Imóvel').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
  ark3d.emp = empObj;
  ark3d.places = meta.places;
  ark3d.activePlaceId = null;
  ark3d.overview = {
    yaw: 0.66,
    pitch: 0.44,
    dist: meta.isHouse ? 29 : Math.max(46, meta.heroH * 3.05),
    target: { x: 0, y: meta.heroH * 0.30, z: 0 }
  };
  ark3d.yaw = ark3d.overview.yaw;
  ark3d.pitch = ark3d.overview.pitch;
  ark3d.dist = ark3d.overview.dist;
  ark3d.target = { ...ark3d.overview.target };
  ark3d.anim = null;

  targetEl.innerHTML = `
    <div class="space-y-3">
      <div id="ark3d-stage" class="ark3d-stage" data-sky="${ark3d.skyMode}">
        <div id="ark3d-canvas-host" class="ark3d-canvas-host"></div>
        <div class="ark3d-shade" aria-hidden="true"></div>

        <div id="ark3d-markers" class="ark3d-markers">
          ${meta.places.map(pl => {
            const dotColor = pl.kind === 'park' ? '#34D399' : pl.kind === 'transit' ? '#52B2FF' : pl.kind === 'comp' ? '#C084FC' : '#52B2FF';
            return `
              <button type="button" class="ark3d-marker" data-place-id="${pl.id}" style="--pin-accent:${dotColor};" onclick="focusArk3DPlace('${pl.id}')">
                <span class="ark3d-pin-pill">
                  <span class="ark3d-pin-ico" style="color:${dotColor};">${ark3dKindIcon(pl.kind)}</span>
                  <span class="ark3d-marker-name">${pl.name.slice(0, 26)}</span>
                </span>
                <span class="ark3d-pin-stem" aria-hidden="true"></span>
                <span class="ark3d-pin-anchor" aria-hidden="true"></span>
              </button>
            `;
          }).join('')}
        </div>

        <!-- Top-Left Back to Overview Glass Button -->
        <button type="button" id="ark3d-back-btn" onclick="resetArk3DOverview()" class="ark3d-glass ark3d-back hidden" title="Voltar à visão geral" aria-label="Voltar à visão geral">
          ←
        </button>

        <!-- Top-Right Day / Sunset / Night Pill + Fullscreen -->
        <div class="ark3d-top-tools">
          <div class="ark3d-glass ark3d-time-pill" role="group" aria-label="Horário do dia">
            <button type="button" id="ark3d-time-day" onclick="setArk3DSkyMode('day')" class="ark3d-time-btn ${ark3d.skyMode === 'day' ? 'is-active' : ''}" title="Dia">
              ☀ <span class="hidden sm:inline">Dia</span>
            </button>
            <button type="button" id="ark3d-time-sunset" onclick="setArk3DSkyMode('sunset')" class="ark3d-time-btn ${ark3d.skyMode === 'sunset' ? 'is-active' : ''}" title="Pôr do sol">
              ◐ <span class="hidden sm:inline">Pôr do sol</span>
            </button>
            <button type="button" id="ark3d-time-night" onclick="setArk3DSkyMode('night')" class="ark3d-time-btn ${ark3d.skyMode === 'night' ? 'is-active' : ''}" title="Noite">
              ☾ <span class="hidden sm:inline">Noite</span>
            </button>
          </div>
          <button type="button" id="ark3d-full-btn" onclick="toggleArk3DFullscreen()" class="ark3d-glass ark3d-circle-btn" title="Tela cheia" aria-label="Tela cheia">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/></svg>
          </button>
        </div>

        <!-- Right Floating Live Compass + Vertical Zoom Pill -->
        <aside class="ark3d-aside" aria-label="Controles de câmera 3D">
          <button type="button" id="ark3d-compass" onclick="resetArk3DOverview()" class="ark3d-glass ark3d-circle-btn" title="Alinhar ao Norte / Visão geral" aria-label="Resetar câmera">
            <svg class="w-6 h-6" viewBox="0 0 32 32">
              <g id="ark3d-compass-needle" style="transform-origin:16px 16px;">
                <path fill="#52B2FF" d="M16 4l4.5 12L16 14.5 11.5 16z"/>
                <path fill="rgba(255,255,255,0.45)" d="M16 28l4.5-10L16 19.5 11.5 18z"/>
              </g>
            </svg>
          </button>
          <div class="ark3d-glass ark3d-zoom-pill">
            <button type="button" id="ark3d-zoom-in" onclick="zoomArk3D(0.84)" title="Aproximar" aria-label="Aproximar">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" d="M12 5v14M5 12h14"/></svg>
            </button>
            <button type="button" id="ark3d-zoom-out" onclick="zoomArk3D(1.18)" title="Afastar" aria-label="Afastar">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" d="M5 12h14"/></svg>
            </button>
          </div>
        </aside>

        <!-- Bottom-Left Floating Frosted-Glass Place Detail Card -->
        <aside id="ark3d-detail-card" class="ark3d-glass ark3d-detail hidden" aria-live="polite"></aside>

        <!-- Bottom In-Stage Tour & Destinations Bar -->
        <footer id="ark3d-footer-hud" class="ark3d-footer-hud">
          <div class="ark3d-footer-caption">
            <div class="ark3d-footer-loc">
              <svg class="w-3.5 h-3.5 text-[#52B2FF]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 21s7-5.5 7-11a7 7 0 10-14 0c0 5.5 7 11 7 11z"/><circle cx="12" cy="10" r="2.2"/></svg>
              <span>${empObj.bairro || 'Entorno'}, ${empObj.cidade || 'Santo André'}</span>
            </div>
            <div class="ark3d-footer-actions">
              <button type="button" id="ark3d-tour-btn" onclick="toggleArk3DTour()" class="ark3d-tour-primary">
                <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4v16l14-8z"/></svg>
                <span>Tour guiado</span>
              </button>
              <button type="button" id="ark3d-fly-btn" onclick="toggleArk3DFlyover()" class="ark3d-glass ark3d-fly-pill">
                <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path stroke-linecap="round" stroke-linejoin="round" d="M21 3L3 10l8 3 3 8 7-18z"/></svg>
                <span>Sobrevoar</span>
              </button>
            </div>
          </div>
          <nav class="ark3d-glass ark3d-nav-dock hidden lg:flex" aria-label="Destinos 3D">
            <button type="button" class="ark3d-nav-chip is-active" data-place-id="__overview__" onclick="resetArk3DOverview()">Visão geral</button>
            ${meta.places.slice(0, 4).map(pl => `
              <button type="button" class="ark3d-nav-chip" data-place-id="${pl.id}" onclick="focusArk3DPlace('${pl.id}')">${pl.kind === 'hero' ? cleanName.slice(0, 14) : pl.kind === 'amenity' ? 'Lazer' : pl.name.slice(0, 15)}</button>
            `).join('')}
          </nav>
        </footer>

        <div id="ark3d-loading" class="ark3d-loading">Carregando maquete 3D interativa...</div>
      </div>

      <!-- Full Quick-Jump Places Bar below 3D Canvas -->
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <div class="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          ${meta.places.map(pl => `
            <button type="button" data-place-id="${pl.id}" onclick="focusArk3DPlace('${pl.id}')" class="ark3d-dock-chip ark-pill-dark px-3 py-1.5 text-[12px] whitespace-nowrap">
              <span>${pl.name.slice(0, 24)}</span>
              <span class="text-white/45 text-[11px] tabular">${pl.distLabel.split('·')[0].trim()}</span>
            </button>
          `).join('')}
        </div>
        <span class="text-[12px] text-[#7A7A82] hidden md:inline">Arraste para girar · Scroll ou +/− para zoom · Clique nos pins ou inicie o Tour</span>
      </div>
    </div>
  `;

  ensureThreeLoaded().then(T => {
    const host = document.getElementById('ark3d-canvas-host');
    if (!host || state.activeView !== 'stage') return;
    if (state.stageTab !== 'dots' && state.stageTab !== 'explore3d') return;
    document.getElementById('ark3d-loading')?.classList.add('hidden');

    let renderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch (_) {
      host.innerHTML = `<div class="flex items-center justify-center h-full text-[13px] text-[#7A7A82] p-6 text-center">Seu navegador não habilitou WebGL para a visualização 3D interativa.</div>`;
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    if (T.ACESFilmicToneMapping) {
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
    }
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const W = host.clientWidth || 960;
    const H = host.clientHeight || 540;
    renderer.setSize(W, H, false);

    const camera = new T.PerspectiveCamera(40, W / Math.max(1, H), 0.4, 280);
    const scene = buildArk3DScene(T, empObj, meta);
    ark3d.renderer = renderer;
    ark3d.scene = scene;
    ark3d.camera = camera;
    ark3d.container = host;
    setArk3DSkyMode(ark3d.skyMode);

    // Orbit + Zoom + Double-click Reset Pointer Controls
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
      ark3d.pitch = Math.max(0.14, Math.min(1.22, ark3d.pitch + dy * 0.0055));
      ark3d.lastX = ev.clientX;
      ark3d.lastY = ev.clientY;
    });
    dom.addEventListener('pointerup', () => { ark3d.dragging = false; });
    dom.addEventListener('pointercancel', () => { ark3d.dragging = false; });
    dom.addEventListener('wheel', (ev) => {
      if (!ev.ctrlKey && !document.fullscreenElement) return; // allow natural page scroll unless pinch/ctrl/fullscreen!
      ev.preventDefault();
      ark3d.anim = null;
      ark3d.dist = Math.max(10, Math.min(68, ark3d.dist * (1 + ev.deltaY * 0.0014)));
    }, { passive: false });
    dom.addEventListener('dblclick', () => resetArk3DOverview());

    // Keyboard Escape / Arrow cycling inside 3D
    ark3d.keyHandler = (ev) => {
      if (state.activeView !== 'stage' || (state.stageTab !== 'dots' && state.stageTab !== 'explore3d')) return;
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (ev.key === 'Escape' && ark3d.activePlaceId) resetArk3DOverview();
      else if ((ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') && ark3d.activePlaceId) {
        const curIdx = ark3d.places.findIndex(p => p.id === ark3d.activePlaceId);
        const step = ev.key === 'ArrowRight' ? 1 : -1;
        const nextIdx = (curIdx + step + ark3d.places.length) % ark3d.places.length;
        focusArk3DPlace(ark3d.places[nextIdx].id);
      }
    };
    window.addEventListener('keydown', ark3d.keyHandler);

    if (typeof ResizeObserver !== 'undefined') {
      ark3d.resizeObs = new ResizeObserver(() => {
        if (!ark3d.renderer || !ark3d.camera || !host) return;
        const nw = host.clientWidth || 960;
        const nh = host.clientHeight || 540;
        ark3d.renderer.setSize(nw, nh, false);
        ark3d.camera.aspect = nw / Math.max(1, nh);
        ark3d.camera.updateProjectionMatrix();
      });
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
        ark3d.yaw += 0.0048;
        ark3d.pitch = 0.32 + Math.sin(ts * 0.00055) * 0.05;
      } else if (!ark3d.dragging && !ark3d.activePlaceId) {
        ark3d.yaw += 0.00075;
      }

      // Live Subtle Scene Motion (water caustics shimmer, gliding traffic, drifting clouds)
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
        if (cl.group.position.x > 85) cl.group.position.x = -85;
      });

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
  }).catch(() => {
    const ld = document.getElementById('ark3d-loading');
    if (ld) ld.textContent = 'Não foi possível carregar o motor 3D.';
  });
}

function renderStageExplore3DTab(body) {
  const empObj = state?.drawerEmp;
  if (!body || !empObj) return;
  mountArk3DExperienceInto(body, empObj);
  if (typeof syncStageFooterCta === 'function') syncStageFooterCta();
  if (typeof syncStageSaveBtn === 'function') syncStageSaveBtn();
}
