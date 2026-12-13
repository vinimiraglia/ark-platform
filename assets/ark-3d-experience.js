/* ============ ARK v11.0 — INTERACTIVE 3D PROPERTY & NEIGHBORHOOD DIORAMA (INSPIRED BY CATSKILLS 3D EXPERIENCE) ============ */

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
  yaw: 0.68,
  pitch: 0.46,
  dist: 42,
  target: { x: 0, y: 3.5, z: 0 },
  // Smooth camera transition
  anim: null,
  // Pointer interaction
  dragging: false,
  moved: false,
  lastX: 0,
  lastY: 0,
  // Scene dynamic refs for Day / Sunset / Night transitions
  lights: {},
  emissiveMats: [],
  lampLights: [],
  waterMesh: null,
  skyDomeMat: null,
  resizeObs: null,
  keyHandler: null,
  tourPlaying: false,
  tourTimer: null,
  flyover: false,
  overview: { yaw: 0.64, pitch: 0.49, dist: 46, target: { x: 0, y: 3.5, z: 0 } }
};

function ensureThreeLoaded() {
  if (typeof window.THREE !== 'undefined') return Promise.resolve(window.THREE);
  if (ark3d.loadingThree) return ark3d.loadingThree;
  ark3d.loadingThree = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    const src = typeof arkAssetSrc === 'function' ? arkAssetSrc('assets/three.min.js') : 'assets/three.min.js';
    s.src = src + '?v=11.0';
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
  return (h >>> 0) / 4294967295;
}

function ark3dEase(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/* --- PROCEDURAL ARCHITECTURAL TEXTURES (ZERO EXTERNAL ASSETS REQUIRED) --- */
function makeWindowFacadeTexture(T, cols, rows, seedStr, warmTint) {
  const cw = 256, ch = 512;
  const c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1d222b';
  ctx.fillRect(0, 0, cw, ch);

  const padX = cw / Math.max(2, cols);
  const padY = ch / Math.max(3, rows);
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const h = ark3dHash(`${seedStr}-${r}-${col}`);
      const x = col * padX + padX * 0.14;
      const y = r * padY + padY * 0.22;
      const w = padX * 0.72;
      const hh = padY * 0.56;
      if (h > 0.36) {
        const lum = 0.65 + (h - 0.36) * 0.55;
        ctx.fillStyle = warmTint
          ? `rgba(${Math.round(255 * lum)}, ${Math.round(205 * lum)}, ${Math.round(135 * lum)}, 1)`
          : `rgba(${Math.round(185 * lum)}, ${Math.round(218 * lum)}, ${Math.round(255 * lum)}, 1)`;
      } else {
        ctx.fillStyle = '#0f141d';
      }
      ctx.fillRect(x, y, w, hh);
    }
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  return tex;
}

function makeGrassGroundTexture(T) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3f5236';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = ark3dHash('gx' + i) * 512;
    const y = ark3dHash('gy' + i) * 512;
    const v = ark3dHash('gv' + i);
    ctx.fillStyle = v > 0.6 ? 'rgba(92, 118, 70, 0.32)' : v > 0.3 ? 'rgba(54, 72, 44, 0.32)' : 'rgba(116, 134, 82, 0.22)';
    ctx.fillRect(x, y, 3, 3);
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

function makeRoadTexture(T) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#252932';
  ctx.fillRect(0, 0, 256, 512);
  // Subtle asphalt grain
  for (let i = 0; i < 1800; i++) {
    const x = ark3dHash('rx' + i) * 256;
    const y = ark3dHash('ry' + i) * 512;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }
  // Dashed center line
  ctx.fillStyle = 'rgba(235, 238, 245, 0.35)';
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(125, y, 6, 32);
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(1, 5);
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
  const floors = isHouse ? 2 : Math.max(6, Math.min(18, Math.round(9 + ark3dHash(seed) * 9)));
  const heroH = isHouse ? 4.4 : (2.6 + floors * 0.85);

  const places = [];

  // 1. Hero Property — Main Entrance / Architecture
  places.push({
    id: 'hero-main',
    kind: 'hero',
    badge: 'Imóvel analisado',
    name: cleanName,
    distLabel: `${empObj.m2Min || 65} m² · ${estLabel(empObj.est)}`,
    note: `${fmtBRL(empObj.preco)} (${fmtBRL(empObj.pm2)}/m²). Alvo justo Ark em ${fmtBRL(a.neg.anchorOffer)} com Nota ${a.lead.score.toFixed(1).replace('.', ',')}/10.`,
    secondary: `${empObj.end || empObj.bairro} · ${empObj.bairro}, ${empObj.cidade || 'Santo André'}`,
    photo: mainPhoto,
    anchor: [0, heroH + 2.2, 0],
    cam: { yaw: 0.62, pitch: 0.34, dist: isHouse ? 16 : Math.max(20, heroH * 1.45), target: { x: 0, y: heroH * 0.48, z: 0 } },
    actionLabel: 'Simular proposta →',
    actionFn: () => setStageTab('proposta')
  });

  // 2. Rooftop / Leisure Deck or Garden
  places.push({
    id: 'hero-lazer',
    kind: 'amenity',
    badge: isHouse ? 'Quintal & Deck' : 'Lazer & Cobertura',
    name: isHouse ? 'Área externa & Deck' : 'Cobertura & Piscina',
    distLabel: `Cond. est. ${fmtBRL(a.cnd.condMes)}/mês`,
    note: isHouse
      ? `Área externa privativa com potencial de valorização e reserva estimada de ${fmtK(a.arq.reformaTotal)} para acabamento.`
      : `Torre com ~${floors} pavimentos estimados e área de lazer. Condomínio representa ${Math.round(a.cnd.pesoSobreAlug)}% do aluguel estimado.`,
    secondary: `Walk Score ${a.walk.score}/100 · ${a.walk.label}`,
    photo: secondPhoto,
    anchor: isHouse ? [-5.2, 2.2, -3.5] : [3.2, heroH * 0.45, 3.8],
    cam: isHouse
      ? { yaw: -2.2, pitch: 0.36, dist: 14, target: { x: -4.2, y: 1.4, z: -3.2 } }
      : { yaw: 2.35, pitch: 0.56, dist: 14, target: { x: 0, y: heroH - 0.3, z: -0.6 } },
    actionLabel: 'Ver custos & reforma →',
    actionFn: () => setStageTab('dots')
  });

  // 3. Real Nearby POIs from empObj.near (Parks, Stations, Shopping, Hospitals)
  const rawNear = (Array.isArray(empObj.near) && empObj.near.length)
    ? empObj.near.slice(0, 3)
    : [
        [b?.st_m || 750, b?.st || 'Estação / Eixo de Transporte', 'Mobilidade'],
        [420, `Parque / Praça ${empObj.bairro || 'Central'}`, 'Parque / Praça'],
        [580, `Comércio & Serviços ${empObj.bairro || ''}`, 'Serviços']
      ];

  const poiSlots = [
    { x: -13.5, z: 13.5, yaw: -0.78, pitch: 0.36, dist: 16 },
    { x: -15.0, z: -5.5, yaw: -2.05, pitch: 0.36, dist: 16 },
    { x: 16.0, z: -10.0, yaw: 0.90, pitch: 0.36, dist: 16 }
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
    const anchorY = isPark ? 4.2 : isTransit ? 4.6 : 6.4;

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
      cam: { yaw: slot.yaw, pitch: slot.pitch, dist: slot.dist, target: { x: slot.x, y: anchorY * 0.45, z: slot.z } },
      actionLabel: 'Ver checklist de visita →',
      actionFn: () => setStageTab('visita')
    });
  });

  // 4. Real Comparable Neighbor Building from DATA.emps in the same neighborhood!
  const compEmp = (DATA?.emps || []).find(x => x !== empObj && x.slug === empObj.slug)
    || (DATA?.emps || []).find(x => x !== empObj && x.cidade === empObj.cidade);

  if (compEmp) {
    const compName = (compEmp.nome || 'Vizinho').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
    const diffPm2 = empObj.pm2 - compEmp.pm2;
    const compPhotos = typeof getPropertyPhotos === 'function' ? getPropertyPhotos(compEmp) : [];
    const compH = Math.max(6, Math.min(14, 7 + Math.round(ark3dHash(compName) * 6)));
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
      slotX: 15.0,
      slotZ: 12.0,
      compH,
      anchor: [15.0, compH + 1.2, 12.0],
      cam: { yaw: 0.72, pitch: 0.36, dist: 19, target: { x: 15.0, y: compH * 0.5, z: 12.0 } },
      actionLabel: 'Comparar lado a lado →',
      actionFn: () => {
        if (typeof addCompareEmpObject === 'function') addCompareEmpObject(compEmp);
        setStageTab('compare');
      }
    });
  }

  return { places, isHouse, floors, heroH };
}

/* --- BUILD STYLIZED TREE & CAR HELPERS --- */
function addStylizedTree(T, group, x, z, scale, variant) {
  const trunkMat = new T.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.92 });
  const trunk = new T.Mesh(new T.CylinderGeometry(0.14 * scale, 0.22 * scale, 1.8 * scale, 6), trunkMat);
  trunk.position.set(x, 0.9 * scale, z);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  if (variant === 'pine') {
    const leafColors = [0x2b4a2b, 0x345932, 0x243f26];
    const leafMat = new T.MeshStandardMaterial({ color: leafColors[Math.floor(ark3dHash('lc' + x + z) * 3)], roughness: 0.88 });
    for (let i = 0; i < 3; i++) {
      const cone = new T.Mesh(new T.ConeGeometry((1.35 - i * 0.28) * scale, (2.1 - i * 0.25) * scale, 7), leafMat);
      cone.position.set(x, (2.1 + i * 1.15) * scale, z);
      cone.castShadow = true;
      cone.receiveShadow = true;
      group.add(cone);
    }
  } else {
    const foliageColors = [0x4c6b39, 0x5d7a3f, 0x6e7d3c, 0x3e5c34];
    const mat = new T.MeshStandardMaterial({ color: foliageColors[Math.floor(ark3dHash('fc' + x + z) * 4)], roughness: 0.85 });
    const c1 = new T.Mesh(new T.DodecahedronGeometry(1.35 * scale, 1), mat);
    c1.position.set(x, 2.6 * scale, z);
    c1.castShadow = true; c1.receiveShadow = true;
    group.add(c1);
    const c2 = new T.Mesh(new T.DodecahedronGeometry(0.95 * scale, 1), mat);
    c2.position.set(x + 0.55 * scale, 2.9 * scale, z - 0.35 * scale);
    c2.castShadow = true;
    group.add(c2);
  }
}

function addStreetLamp(T, group, x, z, lampLights, emissiveMats) {
  const poleMat = new T.MeshStandardMaterial({ color: 0x272c35, metalness: 0.5, roughness: 0.5 });
  const pole = new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 3.6, 6), poleMat);
  pole.position.set(x, 1.8, z);
  pole.castShadow = true;
  group.add(pole);

  const bulbMat = new T.MeshStandardMaterial({ color: 0xffe4b5, emissive: 0xffc670, emissiveIntensity: 1.4, roughness: 0.2 });
  emissiveMats.push({ mat: bulbMat, day: 0.1, sunset: 1.6, night: 2.8 });
  const bulb = new T.Mesh(new T.SphereGeometry(0.18, 8, 8), bulbMat);
  bulb.position.set(x, 3.65, z);
  group.add(bulb);

  const pl = new T.PointLight(0xffcb80, 0.8, 12, 1.6);
  pl.position.set(x, 3.4, z);
  group.add(pl);
  lampLights.push(pl);
}

function addStylizedCar(T, group, x, z, rotY) {
  const car = new T.Group();
  car.position.set(x, 0.05, z);
  car.rotation.y = rotY;

  const bodyMat = new T.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.35, metalness: 0.25 });
  const roofMat = new T.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.4, metalness: 0.3 });
  const wheelMat = new T.MeshStandardMaterial({ color: 0x16181c, roughness: 0.85 });

  const body = new T.Mesh(new T.BoxGeometry(1.55, 0.62, 3.1), bodyMat);
  body.position.y = 0.55; body.castShadow = true; car.add(body);

  const cabin = new T.Mesh(new T.BoxGeometry(1.36, 0.55, 1.65), roofMat);
  cabin.position.set(0, 1.08, -0.15); cabin.castShadow = true; car.add(cabin);

  [[-0.78, 0.92], [0.78, 0.92], [-0.78, -0.92], [0.78, -0.92]].forEach(([wx, wz]) => {
    const w = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 0.2, 10), wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.28, wz);
    car.add(w);
  });
  group.add(car);
}

/* --- BUILD FULL 3D NEIGHBORHOOD DIORAMA SCENE --- */
function buildArk3DScene(T, empObj, meta) {
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0x4b3549, 0.0068);

  ark3d.emissiveMats = [];
  ark3d.lampLights = [];

  // Atmospheric gradient sky dome
  ark3d.skyDomeMat = new T.MeshBasicMaterial({ side: T.BackSide, fog: false, depthWrite: false });
  const skyDome = new T.Mesh(new T.SphereGeometry(145, 32, 20), ark3d.skyDomeMat);
  scene.add(skyDome);

  // Lighting rig (dynamically tuned by Day / Sunset / Night)
  const hemi = new T.HemisphereLight(0xffdfb0, 0x2b3648, 0.85);
  scene.add(hemi);

  const sun = new T.DirectionalLight(0xffc98a, 1.65);
  sun.position.set(28, 24, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 1024;
  sun.shadow.mapSize.height = 1024;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 110;
  sun.shadow.camera.left = -38;
  sun.shadow.camera.right = 38;
  sun.shadow.camera.top = 38;
  sun.shadow.camera.bottom = -38;
  sun.shadow.bias = -0.0008;
  scene.add(sun);

  const rim = new T.DirectionalLight(0x52b2ff, 0.45);
  rim.position.set(-24, 14, -22);
  scene.add(rim);

  ark3d.lights = { hemi, sun, rim };

  // Ground terrain
  const grassTex = makeGrassGroundTexture(T);
  const ground = new T.Mesh(
    new T.CircleGeometry(95, 48),
    new T.MeshStandardMaterial({ map: grassTex, roughness: 0.94, metalness: 0.02 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Avenue Cross Roads & Sidewalks
  const roadTex = makeRoadTexture(T);
  const roadMat = new T.MeshStandardMaterial({ map: roadTex, roughness: 0.86 });
  const sidewalkMat = new T.MeshStandardMaterial({ color: 0x8e959e, roughness: 0.88 });

  const roadZ = new T.Mesh(new T.PlaneGeometry(5.6, 130), roadMat);
  roadZ.rotation.x = -Math.PI / 2; roadZ.position.set(9.2, 0.04, 0); roadZ.receiveShadow = true;
  scene.add(roadZ);

  const roadX = new T.Mesh(new T.PlaneGeometry(130, 5.6), roadMat);
  roadX.rotation.x = -Math.PI / 2; roadX.position.set(0, 0.05, 8.8); roadX.receiveShadow = true;
  scene.add(roadX);

  // Hero Lot Concrete Pad + Courtyard
  const lotPad = new T.Mesh(new T.BoxGeometry(12.2, 0.22, 12.2), sidewalkMat);
  lotPad.position.set(0, 0.11, 0); lotPad.receiveShadow = true;
  scene.add(lotPad);

  // Driveway apron
  const drive = new T.Mesh(new T.BoxGeometry(4.2, 0.14, 4.6), new T.MeshStandardMaterial({ color: 0x6f7782, roughness: 0.9 }));
  drive.position.set(2.4, 0.07, 6.2); drive.receiveShadow = true;
  scene.add(drive);
  addStylizedCar(T, scene, 2.5, 5.8, -0.35);

  // === HERO PROPERTY ARCHITECTURE ===
  const heroGroup = new T.Group();
  const seed = (empObj.nome || 'Ark') + '|' + (empObj.bairro || '');
  const darkSlateMat = new T.MeshStandardMaterial({ color: 0x242933, roughness: 0.72, metalness: 0.14 });
  const concreteMat = new T.MeshStandardMaterial({ color: 0xd6dbe2, roughness: 0.65, metalness: 0.06 });
  const woodMat = new T.MeshStandardMaterial({ color: 0x8a6142, roughness: 0.82 });
  const glassMat = new T.MeshStandardMaterial({ color: 0x74ceff, roughness: 0.15, metalness: 0.55, transparent: true, opacity: 0.45 });

  if (meta.isHouse) {
    // Modern 2-story Catskills-inspired architectural house
    const deck = new T.Mesh(new T.BoxGeometry(10.2, 0.35, 8.6), woodMat);
    deck.position.set(-0.6, 0.38, -0.5); deck.castShadow = true; deck.receiveShadow = true;
    heroGroup.add(deck);

    const lower = new T.Mesh(new T.BoxGeometry(6.8, 2.7, 5.4), darkSlateMat);
    lower.position.set(0.4, 1.85, 0); lower.castShadow = true; lower.receiveShadow = true;
    heroGroup.add(lower);

    const upper = new T.Mesh(new T.BoxGeometry(4.8, 2.3, 4.2), concreteMat);
    upper.position.set(-0.2, 4.1, -0.4); upper.castShadow = true; upper.receiveShadow = true;
    heroGroup.add(upper);

    // Warm glowing glass façade
    const winMat = new T.MeshStandardMaterial({ color: 0xfff0d4, emissive: 0xffb866, emissiveIntensity: 1.2, roughness: 0.2 });
    ark3d.emissiveMats.push({ mat: winMat, day: 0.2, sunset: 1.35, night: 2.3 });
    const frontWin = new T.Mesh(new T.BoxGeometry(4.6, 1.8, 0.15), winMat);
    frontWin.position.set(0.4, 1.85, 2.72); heroGroup.add(frontWin);
    const upWin = new T.Mesh(new T.BoxGeometry(3.4, 1.4, 0.15), winMat);
    upWin.position.set(-0.2, 4.1, 1.72); heroGroup.add(upWin);
  } else {
    // Contemporary High-Rise Condo Tower with Podium, Balconies & Rooftop Pool
    const podium = new T.Mesh(new T.BoxGeometry(9.6, 1.9, 8.8), darkSlateMat);
    podium.position.set(0, 1.15, 0); podium.castShadow = true; podium.receiveShadow = true;
    heroGroup.add(podium);

    // Warm glass entrance lobby
    const lobbyMat = new T.MeshStandardMaterial({ color: 0xffebc8, emissive: 0xffbe6b, emissiveIntensity: 1.3, roughness: 0.18 });
    ark3d.emissiveMats.push({ mat: lobbyMat, day: 0.25, sunset: 1.4, night: 2.5 });
    const lobby = new T.Mesh(new T.BoxGeometry(4.4, 1.4, 0.2), lobbyMat);
    lobby.position.set(0, 1.0, 4.42); heroGroup.add(lobby);

    // Tower shaft with illuminated architectural window texture
    const shaftH = Math.max(5.5, meta.heroH - 2.1);
    const winTex = makeWindowFacadeTexture(T, 5, Math.max(6, meta.floors), seed, true);
    const towerMat = new T.MeshStandardMaterial({
      color: 0xd8dee8,
      map: winTex,
      emissiveMap: winTex,
      emissive: new T.Color(0xffbd69),
      emissiveIntensity: 0.85,
      roughness: 0.48,
      metalness: 0.18
    });
    ark3d.emissiveMats.push({ mat: towerMat, day: 0.12, sunset: 0.95, night: 1.65 });

    const shaft = new T.Mesh(new T.BoxGeometry(6.4, shaftH, 5.4), towerMat);
    shaft.position.set(0, 2.1 + shaftH / 2, -0.3);
    shaft.castShadow = true; shaft.receiveShadow = true;
    heroGroup.add(shaft);

    // Architectural concrete balcony slabs every 2 floors + glass railings
    const slabCount = Math.min(8, Math.max(3, Math.floor(meta.floors / 2)));
    for (let s = 1; s <= slabCount; s++) {
      const sy = 2.1 + (shaftH * s) / (slabCount + 0.2);
      const slab = new T.Mesh(new T.BoxGeometry(6.95, 0.16, 6.05), concreteMat);
      slab.position.set(0, sy, -0.3); slab.castShadow = true;
      heroGroup.add(slab);
    }

    // Rooftop Deck + Glowing Sapphire Pool + Pergola
    const roofY = 2.1 + shaftH;
    const roofDeck = new T.Mesh(new T.BoxGeometry(6.6, 0.25, 5.6), woodMat);
    roofDeck.position.set(0, roofY + 0.12, -0.3);
    heroGroup.add(roofDeck);

    const waterMat = new T.MeshStandardMaterial({
      color: 0x3291ff,
      emissive: 0x52b2ff,
      emissiveIntensity: 0.55,
      roughness: 0.12,
      metalness: 0.25
    });
    ark3d.emissiveMats.push({ mat: waterMat, day: 0.22, sunset: 0.58, night: 1.05 });
    const pool = new T.Mesh(new T.BoxGeometry(3.4, 0.18, 1.8), waterMat);
    pool.position.set(-1.1, roofY + 0.26, -1.2);
    heroGroup.add(pool);
    ark3d.waterMesh = pool;

    // Rooftop crown beacon
    const crown = new T.Mesh(new T.BoxGeometry(2.4, 0.95, 2.0), darkSlateMat);
    crown.position.set(1.5, roofY + 0.65, 0.7); crown.castShadow = true;
    heroGroup.add(crown);

    // Subtle glass parapet around rooftop
    const parapet = new T.Mesh(new T.BoxGeometry(6.55, 0.55, 5.55), glassMat);
    parapet.position.set(0, roofY + 0.45, -0.3);
    heroGroup.add(parapet);
  }

  // Hero lobby warm point light
  const heroLight = new T.PointLight(0xffc070, 1.1, 16, 1.6);
  heroLight.position.set(0, 2.4, 5.5);
  heroGroup.add(heroLight);
  ark3d.lampLights.push(heroLight);
  scene.add(heroGroup);

  // === BUILD SURROUNDING REAL PLACES (PARKS, TRANSIT, ANCHORS, COMPARABLE NEIGHBOR) ===
  meta.places.forEach(pl => {
    if (pl.kind === 'park' && typeof pl.slotX === 'number') {
      const pg = new T.Group();
      const lawn = new T.Mesh(new T.CylinderGeometry(7.2, 7.6, 0.22, 24), new T.MeshStandardMaterial({ color: 0x3d6338, roughness: 0.92 }));
      lawn.position.set(pl.slotX, 0.11, pl.slotZ); lawn.receiveShadow = true; pg.add(lawn);
      const path = new T.Mesh(new T.RingGeometry(2.4, 3.4, 24), sidewalkMat);
      path.rotation.x = -Math.PI / 2; path.position.set(pl.slotX, 0.24, pl.slotZ); pg.add(path);
      const pond = new T.Mesh(new T.CylinderGeometry(1.7, 1.7, 0.25, 18), new T.MeshStandardMaterial({ color: 0x3c93ff, emissive: 0x2266cc, emissiveIntensity: 0.3, roughness: 0.15 }));
      pond.position.set(pl.slotX, 0.15, pl.slotZ); pg.add(pond);
      for (let t = 0; t < 11; t++) {
        const ang = (t / 11) * Math.PI * 2 + 0.2;
        const rad = 4.2 + (t % 3) * 1.1;
        addStylizedTree(T, pg, pl.slotX + Math.cos(ang) * rad, pl.slotZ + Math.sin(ang) * rad, 0.85 + (t % 3) * 0.25, t % 2 ? 'pine' : 'broad');
      }
      addStreetLamp(T, pg, pl.slotX + 2.8, pl.slotZ + 2.2, ark3d.lampLights, ark3d.emissiveMats);
      scene.add(pg);
    } else if (pl.kind === 'transit' && typeof pl.slotX === 'number') {
      const tg = new T.Group();
      const plat = new T.Mesh(new T.BoxGeometry(10.5, 0.35, 5.0), sidewalkMat);
      plat.position.set(pl.slotX, 0.18, pl.slotZ); plat.receiveShadow = true; tg.add(plat);
      const canopy = new T.Mesh(new T.BoxGeometry(9.6, 0.28, 3.8), darkSlateMat);
      canopy.position.set(pl.slotX, 3.2, pl.slotZ); canopy.castShadow = true; tg.add(canopy);
      [-3.8, 0, 3.8].forEach(ox => {
        const col = new T.Mesh(new T.CylinderGeometry(0.14, 0.16, 3.1, 8), concreteMat);
        col.position.set(pl.slotX + ox, 1.6, pl.slotZ); tg.add(col);
      });
      const signMat = new T.MeshStandardMaterial({ color: 0x52b2ff, emissive: 0x52b2ff, emissiveIntensity: 1.5, roughness: 0.2 });
      ark3d.emissiveMats.push({ mat: signMat, day: 0.6, sunset: 1.4, night: 2.2 });
      const strip = new T.Mesh(new T.BoxGeometry(8.8, 0.18, 0.25), signMat);
      strip.position.set(pl.slotX, 3.4, pl.slotZ + 1.85); tg.add(strip);
      scene.add(tg);
    } else if (pl.kind === 'anchor' && typeof pl.slotX === 'number') {
      const ag = new T.Group();
      const base = new T.Mesh(new T.BoxGeometry(9.5, 4.2, 7.6), new T.MeshStandardMaterial({ color: 0x353c48, roughness: 0.72 }));
      base.position.set(pl.slotX, 2.1, pl.slotZ); base.castShadow = true; base.receiveShadow = true; ag.add(base);
      const frontMat = new T.MeshStandardMaterial({ color: 0xffe5b8, emissive: 0xffc470, emissiveIntensity: 1.1, roughness: 0.25 });
      ark3d.emissiveMats.push({ mat: frontMat, day: 0.2, sunset: 1.15, night: 2.1 });
      const shopFront = new T.Mesh(new T.BoxGeometry(7.2, 1.8, 0.2), frontMat);
      shopFront.position.set(pl.slotX, 1.3, pl.slotZ + 3.85); ag.add(shopFront);
      scene.add(ag);
    } else if (pl.kind === 'comp' && typeof pl.slotX === 'number') {
      const ch = pl.compH || 10;
      const cTex = makeWindowFacadeTexture(T, 4, 9, pl.name, false);
      const cMat = new T.MeshStandardMaterial({
        color: 0x8f99a8,
        map: cTex,
        emissiveMap: cTex,
        emissive: new T.Color(0x9ecaff),
        emissiveIntensity: 0.45,
        roughness: 0.62
      });
      ark3d.emissiveMats.push({ mat: cMat, day: 0.08, sunset: 0.52, night: 1.1 });
      const cTower = new T.Mesh(new T.BoxGeometry(5.8, ch, 5.2), cMat);
      cTower.position.set(pl.slotX, ch / 2, pl.slotZ);
      cTower.castShadow = true; cTower.receiveShadow = true;
      scene.add(cTower);
    }
  });

  // Ambient neighborhood context blocks (outer ring, calm desaturated massing)
  const ctxMat = new T.MeshStandardMaterial({ color: 0x262c36, roughness: 0.85 });
  const ctxBlocks = [
    [-28, -2, 6, 8, 5], [-26, 24, 7, 6, 6], [28, -22, 6, 11, 5],
    [30, 4, 7, 7, 6], [2, -26, 8, 9, 5], [-4, 24, 6, 6, 5],
    [16, -28, 6, 7, 6], [-28, -24, 7, 6, 5]
  ];
  ctxBlocks.forEach(([bx, bz, bw, bh, bd]) => {
    const m = new T.Mesh(new T.BoxGeometry(bw, bh, bd), ctxMat);
    m.position.set(bx, bh / 2, bz); m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
  });

  // Street lamps & organic neighborhood trees framing the avenue
  addStreetLamp(T, scene, 5.8, 5.6, ark3d.lampLights, ark3d.emissiveMats);
  addStreetLamp(T, scene, 12.6, 5.6, ark3d.lampLights, ark3d.emissiveMats);
  addStreetLamp(T, scene, 5.8, -8.5, ark3d.lampLights, ark3d.emissiveMats);
  addStreetLamp(T, scene, -8.5, 5.6, ark3d.lampLights, ark3d.emissiveMats);

  const treeCoords = [
    [-7.5, -5.5, 1.0, 'pine'], [-8.2, 1.8, 0.9, 'broad'], [-6.5, 5.2, 0.85, 'broad'],
    [5.8, -5.2, 0.95, 'pine'], [4.2, -9.5, 1.1, 'broad'], [-2.5, -10.5, 1.0, 'pine'],
    [13.4, -3.5, 0.9, 'broad'], [13.2, 2.5, 0.85, 'pine'], [-12.5, 3.8, 1.05, 'pine'],
    [22.5, 2.5, 1.1, 'broad'], [-22.5, -6.5, 1.2, 'pine'], [8.5, 17.5, 1.0, 'broad'],
    [-10.5, 19.5, 1.1, 'pine'], [22.0, -4.5, 0.95, 'pine']
  ];
  treeCoords.forEach(([tx, tz, sc, kind]) => addStylizedTree(T, scene, tx, tz, sc, kind));

  return scene;
}

function makeSkyDomeTexture(T, mode) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, c.height);
  if (mode === 'day') {
    g.addColorStop(0.00, '#5a9be6');
    g.addColorStop(0.38, '#9ec9f4');
    g.addColorStop(0.55, '#d6e9fb');
    g.addColorStop(1.00, '#c8dcf0');
  } else if (mode === 'night') {
    g.addColorStop(0.00, '#04070f');
    g.addColorStop(0.42, '#0a142a');
    g.addColorStop(0.58, '#13264a');
    g.addColorStop(1.00, '#070b14');
  } else {
    g.addColorStop(0.00, '#1c1836');
    g.addColorStop(0.32, '#4a355c');
    g.addColorStop(0.48, '#c76e5c');
    g.addColorStop(0.56, '#f4a86e');
    g.addColorStop(1.00, '#3a2c3e');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  if (mode === 'night') {
    for (let i = 0; i < 160; i++) {
      const sx = ((i * 73) % 512);
      const sy = ((i * 37) % 115);
      const a = 0.25 + ((i * 19) % 10) * 0.07;
      ctx.fillStyle = `rgba(210, 232, 255, ${a.toFixed(2)})`;
      ctx.fillRect(sx, sy, (i % 5 === 0) ? 2 : 1, (i % 5 === 0) ? 2 : 1);
    }
  }
  const tex = new T.CanvasTexture(c);
  if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
  return tex;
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
      bg: 0xc8dcf0, fog: 0xd0e4f6, fogDens: 0.0052,
      hemiSky: 0xdff0ff, hemiGnd: 0x5c6e54, hemiInt: 1.05,
      sunCol: 0xfff6e5, sunInt: 1.9, sunPos: [26, 42, 22],
      rimCol: 0x8cc8ff, rimInt: 0.35, lampInt: 0.0
    },
    sunset: {
      bg: 0x3b2c44, fog: 0x4b3549, fogDens: 0.0068,
      hemiSky: 0xffc794, hemiGnd: 0x2c3342, hemiInt: 0.90,
      sunCol: 0xff9f5a, sunInt: 1.85, sunPos: [34, 15, 16],
      rimCol: 0x52b2ff, rimInt: 0.58, lampInt: 1.15
    },
    night: {
      bg: 0x070b14, fog: 0x0a1324, fogDens: 0.0085,
      hemiSky: 0x263a62, hemiGnd: 0x0c111a, hemiInt: 0.58,
      sunCol: 0x7cb6ff, sunInt: 0.68, sunPos: [-20, 30, -18],
      rimCol: 0x52b2ff, rimInt: 0.88, lampInt: 2.2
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

/* --- SMOOTH CAMERA FLY-TO & PLACE DETAIL CARD --- */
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
        // Complete loop cleanly back to aerial overview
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
    pitch: 0.34,
    dist: Math.max(28, ark3d.overview.dist * 0.78),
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

/* --- PROJECT 3D ANCHORS TO ARCHITECTURAL STEM PINS (SORA BAY + CATSKILLS 3D) --- */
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
    const minTop = isFocused ? 18 : 58;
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

  // Gentle 2D de-overlap pass so architectural stem pins stay crisp & readable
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
    item.el.style.opacity = hasFocus ? (item.isFocused ? '1' : '0.38') : '1';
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
}

/* --- MOUNT TAB: EXPLORAR 3D --- */
function renderStageExplore3DTab(body) {
  const empObj = state?.drawerEmp;
  if (!body || !empObj) return;
  stopArk3DExperience();

  const b = getBairro(empObj.slug);
  const a = computeDotsAnalysis(empObj, b);
  const meta = buildArk3DPlaces(empObj, b, a);
  const cleanName = (empObj.nome || 'Imóvel').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
  ark3d.emp = empObj;
  ark3d.places = meta.places;
  ark3d.activePlaceId = null;
  ark3d.overview = {
    yaw: 0.64,
    pitch: 0.49,
    dist: meta.isHouse ? 29 : Math.max(46, meta.heroH * 3.15),
    target: { x: 0, y: meta.heroH * 0.30, z: 0 }
  };
  ark3d.yaw = ark3d.overview.yaw;
  ark3d.pitch = ark3d.overview.pitch;
  ark3d.dist = ark3d.overview.dist;
  ark3d.target = { ...ark3d.overview.target };
  ark3d.anim = null;

  body.innerHTML = `
    <div class="space-y-4">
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

        <!-- Top-Right Day / Sunset / Night Pill + Fullscreen (Catskills + Sora Bay) -->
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

        <!-- Right Floating Compass + Vertical Zoom Controls (Sora Bay signature!) -->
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

        <!-- Bottom-Left Floating Frosted-Glass Place Detail Card (Catskills 3D signature!) -->
        <aside id="ark3d-detail-card" class="ark3d-glass ark3d-detail hidden" aria-live="polite"></aside>

        <!-- Bottom In-Stage Tour & Destinations Bar (Sora Bay signature!) -->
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

        <div id="ark3d-loading" class="ark3d-loading">Carregando cena 3D interativa...</div>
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

  if (typeof syncStageFooterCta === 'function') syncStageFooterCta();
  if (typeof syncStageSaveBtn === 'function') syncStageSaveBtn();

  ensureThreeLoaded().then(T => {
    const host = document.getElementById('ark3d-canvas-host');
    if (!host || state.stageTab !== 'explore3d') return;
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
      renderer.toneMappingExposure = 1.08;
    }
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const W = host.clientWidth || 960;
    const H = host.clientHeight || 540;
    renderer.setSize(W, H, false);

    const camera = new T.PerspectiveCamera(42, W / Math.max(1, H), 0.4, 240);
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
      ev.preventDefault();
      ark3d.anim = null;
      ark3d.dist = Math.max(10, Math.min(68, ark3d.dist * (1 + ev.deltaY * 0.0011)));
    }, { passive: false });
    dom.addEventListener('dblclick', () => resetArk3DOverview());

    // Keyboard Escape / Arrow cycling inside Explore 3D
    ark3d.keyHandler = (ev) => {
      if (state.activeView !== 'stage' || state.stageTab !== 'explore3d') return;
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (ev.key === 'Escape') resetArk3DOverview();
      else if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
        const curIdx = ark3d.places.findIndex(p => p.id === ark3d.activePlaceId);
        const step = ev.key === 'ArrowRight' ? 1 : -1;
        const nextIdx = curIdx < 0 ? 0 : (curIdx + step + ark3d.places.length) % ark3d.places.length;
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
        // Shortest angular path for yaw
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
        ark3d.yaw += 0.0052;
        ark3d.pitch = 0.34 + Math.sin(ts * 0.00055) * 0.05;
      } else if (!ark3d.dragging && !ark3d.activePlaceId) {
        ark3d.yaw += 0.00085;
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
  }).catch(() => {
    const ld = document.getElementById('ark3d-loading');
    if (ld) ld.textContent = 'Não foi possível carregar o motor 3D.';
  });
}
