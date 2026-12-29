/* ============ MAPA 3D DO RELATÓRIO ============
   Maquete da vizinhança real do imóvel: prédios, ruas, relevo, parques e água de assets/data/cidade
   (gerado por scripts/build_cidade_3d.py). Fora da área coberta tenta o OpenStreetMap ao vivo e,
   sem resposta, avisa que não há prédios para mostrar. Nada aqui é inventado.
   1 unidade = 1 metro; x cresce para leste, z para o sul; a origem é o imóvel. */

const ARK3D_POI_CATS = {
  school:      { label: 'Escolas',       singular: 'Escola',    color: '#3B82F6', icon: '<path d="M12 3 2 8l10 5 8-4v6h2V8L12 3Zm-6 8.3V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.7l-6 3-6-3Z"/>' },
  gym:         { label: 'Academias',     singular: 'Academia',  color: '#22C55E', icon: '<path d="M5 7h2v10H5V7Zm12 0h2v10h-2V7ZM2 9.5h2v5H2v-5Zm18 0h2v5h-2v-5ZM8 11h8v2H8v-2Z"/>' },
  supermarket: { label: 'Mercados',      singular: 'Mercado',   color: '#F97316', icon: '<path d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM3 4h2.2l2.3 9.2A2 2 0 0 0 9.4 15h8.2a2 2 0 0 0 1.9-1.4L21 7H7.2l-.6-2.2A1 1 0 0 0 5.6 4H3Z"/>' },
  mall:        { label: 'Shoppings',     singular: 'Shopping',  color: '#A855F7', icon: '<path d="M7 7V6a5 5 0 0 1 10 0v1h3l-1 13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 7h3Zm2 0h6V6a3 3 0 0 0-6 0v1Z"/>' },
  hospital:    { label: 'Hospitais',     singular: 'Hospital',  color: '#EF4444', icon: '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6V4Z"/>' }
};
const ARK3D_PIN_EXTRA = {
  hero: { color: '#F59E0B', icon: '<path d="M12 3 3 10.5h2.5V20h5.5v-5.5h2V20h5.5v-9.5H21L12 3Z"/>' },
  comp: { color: '#0EA5E9', icon: '<path d="M4 20V5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v5h3a1 1 0 0 1 1 1v9h-5v-3h-2v3H4Zm3-13v2h2V7H7Zm4 0v2h2V7h-2Zm-4 4v2h2v-2H7Zm4 0v2h2v-2h-2Zm-4 4v2h2v-2H7Z"/>' }
};
const ARK3D_POI_CAT_ORDER = ['school', 'gym', 'supermarket', 'mall', 'hospital'];
const ARK3D_RAIO = 700;
const ARK3D_COR = {
  sky: 0x3a314c, fog: 0x463b5c, amber: 0xffb86c, beacon: 0xffbe63,
  haste: 0xcabde0, rim: 0x3b314e, borda: 0x7b6b96, rota: 0x38bdf8, rotaBorda: 0xffffff
};
const ARK3D_CASAS_BAIXAS = [0xa8523d, 0xb7b0c8, 0xb68d74, 0x8e473c, 0xcac3da, 0x57586f];
const ARK3D_CASAS_ALTAS  = [0x47495e, 0x9c4b39, 0x5f6078, 0xb4adc5, 0x8c4a3e, 0x505268];
const ark3dCor = c => new window.THREE.Color(c).convertSRGBToLinear();
const ARK3D_LARGURA = [0, 15, 12, 10, 7.5, 4, 1.6, 2.4];

const ark3d = {
  loadingThree: null, raf: 0, renderer: null, scene: null, camera: null, container: null,
  emp: null, places: [], regionalCatalogStats: null, activePlaceId: null, activeCategory: 'all',
  yaw: .6, pitch: .54, dist: 900, target: { x: 0, y: 0, z: 0 }, anim: null, overview: null,
  isExpanded: false, abort: null, cidade: null, visivel: true, rota: null
};

function ensureThreeLoaded() {
  if (typeof window.THREE !== 'undefined') return Promise.resolve(window.THREE);
  if (ark3d.loadingThree) return ark3d.loadingThree;
  ark3d.loadingThree = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = ark3dUrl('assets/three.min.js') + '?v=13.0';
    s.async = true;
    s.onload = () => (window.THREE ? resolve(window.THREE) : reject(new Error('THREE unavailable')));
    s.onerror = () => { ark3d.loadingThree = null; reject(new Error('Falha ao carregar Three.js')); };
    document.head.appendChild(s);
  });
  return ark3d.loadingThree;
}

const ark3dUrl = p => (typeof arkAssetSrc === 'function' ? arkAssetSrc(p) : p);
const ark3dEase = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const ark3dDist = m => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m)} m`);
const ark3dEsc = t => ArkRegras.escapar(String(t || ''));

function ark3dHaversineM(lat1, lng1, lat2, lng2) {
  const g = Math.PI / 180, a = Math.sin((lat2 - lat1) * g / 2) ** 2 + Math.cos(lat1 * g) * Math.cos(lat2 * g) * Math.sin((lng2 - lng1) * g / 2) ** 2;
  return 2 * 6371000 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

/* ---------- DADOS DA CIDADE ---------- */
function ark3dIndiceCidade() {
  if (!ark3d.indice) ark3d.indice = fetch(ark3dUrl('assets/data/cidade/indice.json') + '?v=1').then(r => (r.ok ? r.json() : null)).catch(() => null);
  return ark3d.indice;
}

function ark3dLerBloco(buf, ox, oz, u) {
  const n = new DataView(buf).getUint32(0, true), d = new Int16Array(buf, 4, n);
  const nomes = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4 + n * 2)));
  const [np, nv, na, ne] = d;
  let i = 4;
  const relevo = d.subarray(i, i += ne * ne);
  const pontos = k => { const p = new Array(k); for (let a = 0; a < k; a++, i += 2) p[a] = [d[i] * u + ox, d[i + 1] * u + oz]; return p; };
  const predios = [], vias = [], areas = [];
  for (let a = 0; a < np; a++) { const h = d[i++] / 4, k = d[i++]; predios.push({ h, p: pontos(k) }); }
  for (let a = 0; a < nv; a++) { const c = d[i++], nome = d[i++], k = d[i++]; vias.push({ c, nome: nome ? nomes[nome - 1] : '', p: pontos(k) }); }
  for (let a = 0; a < na; a++) { const t = d[i++], k = d[i++]; areas.push({ t, p: pontos(k) }); }
  return { predios, vias, areas, relevo, ne };
}

/* Devolve null quando o ponto está fora da área coberta */
async function ark3dCarregarCidade(lat, lng, signal) {
  const I = await ark3dIndiceCidade();
  if (!I) return null;
  const px = (lng - I.lon0) * I.kx, pz = (I.lat1 - lat) * I.ky, R = ARK3D_RAIO;
  if (px < R || pz < R || px > I.nx * I.tam - R || pz > I.ny * I.tam - R) return null;
  const blocos = new Map(), pedidos = [];
  for (let a = Math.floor((px - R) / I.tam); a <= Math.floor((px + R) / I.tam); a++) for (let b = Math.floor((pz - R) / I.tam); b <= Math.floor((pz + R) / I.tam); b++) {
    pedidos.push(fetch(ark3dUrl(`assets/data/cidade/${a}_${b}.bin`) + '?v=1', { signal }).then(r => { if (!r.ok) throw new Error('bloco'); return r.arrayBuffer(); })
      .then(buf => blocos.set(`${a}_${b}`, ark3dLerBloco(buf, a * I.tam - px, b * I.tam - pz, I.u))));
  }
  await Promise.all(pedidos);
  const bruto = (x, z) => {
    const gx = Math.max(px - R, Math.min(px + R, x + px)), gz = Math.max(pz - R, Math.min(pz + R, z + pz)), a = Math.floor(gx / I.tam), b = Math.floor(gz / I.tam), t = blocos.get(`${a}_${b}`);
    if (!t) return 0;
    const n = t.ne, u = (gx / I.tam - a) * (n - 1), v = (gz / I.tam - b) * (n - 1), i = Math.min(n - 2, Math.floor(u)), j = Math.min(n - 2, Math.floor(v)), fu = u - i, fv = v - j, e = t.relevo;
    return ((e[j * n + i] * (1 - fu) + e[j * n + i + 1] * fu) * (1 - fv) + (e[(j + 1) * n + i] * (1 - fu) + e[(j + 1) * n + i + 1] * fu) * fv) / 10;
  };
  const zero = bruto(0, 0), C = { predios: [], vias: [], areas: [], altitude: zero, alt: (x, z) => bruto(x, z) - zero, fonte: 'base' };
  blocos.forEach(t => { C.predios.push(...t.predios); C.vias.push(...t.vias); C.areas.push(...t.areas); });
  return C;
}

/* Outras cidades: o que o OpenStreetMap tiver desenhado, sem relevo */
async function ark3dCidadeAoVivo(lat, lng, signal) {
  const q = `[out:json][timeout:12];(way["building"](around:420,${lat},${lng});way["highway"](around:${ARK3D_RAIO},${lat},${lng});way["leisure"~"park|garden|pitch"](around:${ARK3D_RAIO},${lat},${lng});way["natural"="water"](around:${ARK3D_RAIO},${lat},${lng}););out geom tags 6000;`;
  const kx = 111320 * Math.cos(lat * Math.PI / 180), CL = { motorway: 1, trunk: 1, primary: 1, secondary: 2, tertiary: 3, service: 5, pedestrian: 5, footway: 6, path: 6, steps: 6, cycleway: 6 };
  for (const url of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
    if (signal.aborted) return null;
    const corta = new AbortController(), t = setTimeout(() => corta.abort(), 9000), sai = () => corta.abort();
    signal.addEventListener('abort', sai, { once: true });
    try {
      const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), signal: corta.signal });
      if (!r.ok) continue;
      const C = { predios: [], vias: [], areas: [], altitude: null, alt: () => 0, fonte: 'osm' };
      ((await r.json()).elements || []).forEach(e => {
        if (!e.geometry || e.geometry.length < 2) return;
        const g = e.tags || {}, p = e.geometry.map(c => [(c.lon - lng) * kx, -(c.lat - lat) * 110750]);
        if (g.highway) { C.vias.push({ c: CL[g.highway.replace('_link', '')] || 4, nome: g.name || '', p }); return; }
        p.pop();
        if (p.length < 3) return;
        if (g.building) {
          if (ark3dArea(p) < 0) p.reverse();
          C.predios.push({ h: parseFloat(g.height) || (parseFloat(g['building:levels']) || 2) * 3, p });
        } else C.areas.push({ t: g.natural ? 2 : g.leisure === 'pitch' ? 3 : 1, p });
      });
      if (C.vias.length) return C;
    } catch (_) { /* tenta o próximo servidor */ } finally { clearTimeout(t); signal.removeEventListener('abort', sai); }
  }
  return null;
}

const ark3dArea = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const ark3dCentro = p => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };
function ark3dDentro(p, x, z) {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
  return d;
}

/* O prédio que contém o ponto ou, se o ponto cai na calçada, o mais próximo */
function ark3dPredioEm(C, x, z, limite = 32) {
  let melhor = null, menor = limite;
  for (const b of C.predios) {
    if (Math.abs(b.c[0] - x) > 140 || Math.abs(b.c[1] - z) > 140) continue;
    if (ark3dDentro(b.p, x, z)) return b;
    for (let i = 0; i < b.p.length; i++) {
      const a = b.p[i], q = b.p[(i + 1) % b.p.length], dx = q[0] - a[0], dz = q[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
      if (d < menor) { menor = d; melhor = b; }
    }
  }
  return melhor;
}

/* ---------- CAMINHO A PÉ PELAS RUAS ---------- */
function ark3dGrafo(C) {
  if (C.grafo) return C.grafo;
  const ids = new Map(), nos = [], liga = [];
  const no = p => { const k = `${Math.round(p[0] * 25)}_${Math.round(p[1] * 25)}`; let i = ids.get(k); if (i === undefined) { i = nos.length; ids.set(k, i); nos.push(p); liga.push([]); } return i; };
  for (const v of C.vias) if (v.c < 7) for (let i = 1; i < v.p.length; i++) {
    const a = no(v.p[i - 1]), b = no(v.p[i]), d = Math.hypot(nos[a][0] - nos[b][0], nos[a][1] - nos[b][1]);
    if (a !== b) { liga[a].push([b, d]); liga[b].push([a, d]); }
  }
  // Fica só a maior parte conectada: um trecho solto não leva a lugar nenhum
  const grupo = new Int32Array(nos.length).fill(-1); let maior = 0, qual = -1;
  for (let i = 0, g = 0; i < nos.length; i++) if (grupo[i] < 0) {
    const fila = [i]; grupo[i] = g; let n = 0;
    while (fila.length) { const a = fila.pop(); n++; for (const [b] of liga[a]) if (grupo[b] < 0) { grupo[b] = g; fila.push(b); } }
    if (n > maior) { maior = n; qual = g; }
    g++;
  }
  return (C.grafo = { nos, liga, ok: i => grupo[i] === qual });
}

function ark3dCaminho(C, x, z) {
  const { nos, liga, ok } = ark3dGrafo(C);
  const perto = (a, b) => { let m = -1, d = 120; for (let i = 0; i < nos.length; i++) if (ok(i)) { const q = Math.hypot(nos[i][0] - a, nos[i][1] - b); if (q < d) { d = q; m = i; } } return m; };
  const ini = perto(0, 0), fim = perto(x, z);
  if (ini < 0 || fim < 0) return null;
  const custo = new Float64Array(nos.length).fill(Infinity), veio = new Int32Array(nos.length).fill(-1), fila = [[0, ini]];
  custo[ini] = 0;
  while (fila.length) {
    const [c, a] = fila[0], ult = fila.pop();
    if (fila.length) { fila[0] = ult; for (let i = 0; ;) { let k = i * 2 + 1; if (k >= fila.length) break; if (k + 1 < fila.length && fila[k + 1][0] < fila[k][0]) k++; if (fila[k][0] >= fila[i][0]) break; [fila[i], fila[k]] = [fila[k], fila[i]]; i = k; } }
    if (a === fim) break;
    if (c > custo[a]) continue;
    for (const [b, d] of liga[a]) if (c + d < custo[b]) {
      custo[b] = c + d; veio[b] = a; fila.push([c + d, b]);
      for (let i = fila.length - 1; i > 0;) { const p = (i - 1) >> 1; if (fila[p][0] <= fila[i][0]) break; [fila[i], fila[p]] = [fila[p], fila[i]]; i = p; }
    }
  }
  if (!Number.isFinite(custo[fim])) return null;
  const pts = [[x, z]];
  for (let i = fim; i >= 0; i = veio[i]) pts.push(nos[i]);
  pts.push([0, 0]); pts.reverse();
  let m = 0;
  for (let i = 1; i < pts.length; i++) m += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return { pts, metros: m };
}

/* ---------- DESENHO ---------- */
/* Tudo que cresce do chão usa a mesma conta, inclusive a sombra e as arestas */
const ARK3D_CRESCE = `attribute vec2 aBase; uniform float uCresce; varying float vCresce;
float arkCresce(float y){ vCresce = smoothstep(0.0, 1.0, clamp(uCresce * 1.9 - aBase.y * 0.9, 0.0, 1.0)); return aBase.x + (y - aBase.x) * vCresce; }
`;

function ark3dMalhaPredios(T, C, uni) {
  const pos = [], nor = [], cor = [], base = [], fac = [], lin = [], linBase = [], linCor = [];
  const R = ARK3D_RAIO, alt = C.alt;
  const palBaixa = ARK3D_CASAS_BAIXAS.map(h => ark3dCor(h).toArray());
  const palAlta  = ARK3D_CASAS_ALTAS.map(h => ark3dCor(h).toArray());
  const corEste  = ark3dCor(0xf6e2c2).toArray();
  const corComp  = ark3dCor(0x5cc0f2).toArray();
  C.predios.forEach((b, n) => {
    const p = b.p, atraso = Math.hypot(b.c[0], b.c[1]) / R;
    const chao = alt(b.c[0], b.c[1]);
    let baixo = chao; for (const q of p) baixo = Math.min(baixo, alt(q[0], q[1]));
    baixo -= .4; const cima = chao + b.h;
    b.topo = cima;
    const pal = b.h >= 15 ? palAlta : palBaixa;
    const c = b.destaque === 'este' ? corEste : b.destaque === 'comp' ? corComp : pal[(n * 7 + Math.round(b.h * 3)) % pal.length];
    const poe = (x, y, z, nx, ny, nz, u) => { pos.push(x, y, z); nor.push(nx, ny, nz); cor.push(c[0], c[1], c[2]); base.push(baixo, atraso); fac.push(u, y - chao, b.h); };
    let u = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], q = p[(i + 1) % p.length], dx = q[0] - a[0], dz = q[1] - a[1], l = Math.hypot(dx, dz);
      if (l < .01) continue;
      const nx = dz / l, nz = -dx / l;
      poe(a[0], baixo, a[1], nx, 0, nz, u); poe(a[0], cima, a[1], nx, 0, nz, u); poe(q[0], cima, q[1], nx, 0, nz, u + l);
      poe(a[0], baixo, a[1], nx, 0, nz, u); poe(q[0], cima, q[1], nx, 0, nz, u + l); poe(q[0], baixo, q[1], nx, 0, nz, u + l);
      lin.push(a[0], cima, a[1], q[0], cima, q[1], a[0], baixo, a[1], a[0], cima, a[1]);
      const f = b.destaque === 'este' ? 2 : b.destaque === 'comp' ? 1 : 0;
      for (let k = 0; k < 4; k++) { linBase.push(baixo, atraso); linCor.push(f); }
      u += l;
    }
    const v2 = p.map(q => new T.Vector2(q[0], q[1]));
    for (const t of T.ShapeUtils.triangulateShape(v2, [])) {
      const [A, B, D] = t.map(i => p[i]), sinal = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]);
      for (const q of sinal > 0 ? [A, D, B] : [A, B, D]) poe(q[0], cima, q[1], 0, 1, 0, -1);
    }
  });
  const attr = (a, n) => new T.Float32BufferAttribute(a, n);
  const g = new T.BufferGeometry();
  g.setAttribute('position', attr(pos, 3)); g.setAttribute('normal', attr(nor, 3)); g.setAttribute('color', attr(cor, 3)); g.setAttribute('aBase', attr(base, 2)); g.setAttribute('aFac', attr(fac, 3));
  const cresce = (sh, extra) => {
    sh.uniforms.uCresce = uni.cresce;
    sh.vertexShader = ARK3D_CRESCE + extra + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y = arkCresce(position.y);' + (extra ? ' vFac = aFac;' : ''));
  };
  const mat = new T.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = sh => {
    cresce(sh, '\nattribute vec3 aFac; varying vec3 vFac;\n');
    // Janelas iluminadas em âmbar quente ao entardecer + oclusão de base roxo-crepúsculo
    sh.fragmentShader = 'varying vec3 vFac;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 arkEmissive = vec3(0.0);
      if (vFac.x >= 0.0) {
        float alto = smoothstep(6.0, 13.0, vFac.z), passo = mix(3.3, 2.5, alto);
        vec2 q = vec2(vFac.x / passo, vFac.y / 3.0), w = max(fwidth(q), 1e-4), f = fract(q);
        float some = clamp(1.45 - max(w.x, w.y) * 2.0, 0.0, 1.0);
        vec2 pad = mix(vec2(0.22, 0.28), vec2(0.14, 0.26), alto);
        vec2 a = smoothstep(pad - w, pad + w, f) * (1.0 - smoothstep((1.0 - pad) - w, (1.0 - pad) + w, f));
        float jan = a.x * a.y * step(0.8, vFac.y) * step(vFac.y, vFac.z - 0.5);
        vec2 cell = floor(q) + vec2(floor(vFac.z * 1.9), 0.0);
        float rnd = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        float rnd2 = fract(sin(dot(cell, vec2(39.346, 11.135))) * 24634.6345);
        float acesa = step(0.46, rnd);
        vec3 vidroEscuro = vec3(0.09, 0.08, 0.16);
        diffuseColor.rgb = mix(diffuseColor.rgb, vidroEscuro, jan * some * mix(0.65, 0.90, alto));
        vec3 corLuz = mix(vec3(1.18, 0.68, 0.24), vec3(1.25, 0.88, 0.48), rnd2);
        arkEmissive = corLuz * jan * acesa * some * mix(0.58, 1.02, alto);
        float laje = 1.0 - smoothstep(0.035, 0.035 + w.y * 1.2, min(f.y, 1.0 - f.y));
        diffuseColor.rgb *= 1.0 - laje * some * 0.15 * alto;
        diffuseColor.rgb *= mix(0.56, 1.0, smoothstep(-1.0, 12.0, vFac.y));
      } else {
        diffuseColor.rgb *= vec3(0.95, 0.94, 1.03);
      }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += arkEmissive;');
  };
  const m = new T.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  m.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  m.customDepthMaterial.onBeforeCompile = sh => cresce(sh, '');
  const gl = new T.BufferGeometry();
  gl.setAttribute('position', attr(lin, 3)); gl.setAttribute('aBase', attr(linBase, 2)); gl.setAttribute('aForte', attr(linCor, 1));
  const l = new T.LineSegments(gl, new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uCresce: uni.cresce, uLonge: uni.longe },
    vertexShader: ARK3D_CRESCE + `attribute float aForte; uniform float uLonge; varying float vA; varying float vF;
      void main(){ vec4 v = modelViewMatrix * vec4(position.x, arkCresce(position.y), position.z, 1.0); vF = aForte; vA = vCresce * mix(0.28, 0.05, smoothstep(90.0, uLonge, -v.z)); gl_Position = projectionMatrix * v; gl_Position.z -= 0.0004 * gl_Position.w; }`,
    fragmentShader: `varying float vA; varying float vF;
      void main(){
        vec3 cor = vF > 1.5 ? vec3(1.0, 0.78, 0.36) : vF > 0.5 ? vec3(0.45, 0.85, 1.0) : vec3(0.16, 0.12, 0.26);
        float al = vF > 1.5 ? 0.92 : vF > 0.5 ? 0.78 : vA;
        gl_FragColor = vec4(cor, al);
      }`
  }));
  l.frustumCulled = false;
  return [m, l];
}

/* Chão visto de cima no crepúsculo golden-hour: calçadas lavanda-malva, asfalto escuro, gramados esmeralda, água ciano e postes âmbar */
function ark3dTexturaChao(T, C, renderer) {
  const S = Math.min(renderer.capabilities.maxTextureSize, window.innerWidth < 900 ? 3072 : 4096), R = ARK3D_RAIO, k = S / (2 * R), cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d'), X = x => (x + R) * k;
  const forma = p => { g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(X(q[0]), X(q[1])) : g.moveTo(X(q[0]), X(q[1])))); };
  g.fillStyle = '#786E87'; g.fillRect(0, 0, S, S); g.lineJoin = g.lineCap = 'round';
  // Textura de gramado esmeralda rico (parques)
  const grama = document.createElement('canvas'); grama.width = grama.height = Math.max(16, Math.round(14 * k));
  const h = grama.getContext('2d'); h.fillStyle = '#3B9840'; h.fillRect(0, 0, grama.width, grama.height);
  h.fillStyle = 'rgba(104, 214, 82, 0.22)'; h.fillRect(0, 0, grama.width * .5, grama.height * .5);
  h.fillStyle = 'rgba(28, 92, 40, 0.16)'; h.fillRect(grama.width * .5, grama.height * .5, grama.width * .5, grama.height * .5);
  const verdeParque = g.createPattern(grama, 'repeat');
  // Textura listrada de campo esportivo (quadras/campos)
  const campo = document.createElement('canvas'); campo.width = campo.height = Math.max(16, Math.round(16 * k));
  const hc = campo.getContext('2d'); hc.fillStyle = '#4CB847'; hc.fillRect(0, 0, campo.width, campo.height);
  hc.fillStyle = '#3B9A3C'; hc.fillRect(0, 0, campo.width * .5, campo.height);
  const verdeCampo = g.createPattern(campo, 'repeat');
  for (const t of [4, 1, 3, 2]) for (const a of C.areas) if (a.t === t) {
    forma(a.p); g.closePath();
    g.fillStyle = t === 1 ? verdeParque : t === 2 ? '#48C8F2' : t === 3 ? verdeCampo : '#8B809C';
    g.fill();
    if (t === 3) { g.strokeStyle = '#A14D42'; g.lineWidth = 2.6 * k; g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = .7 * k; g.stroke(); }
    else if (t === 2) { g.strokeStyle = 'rgba(135, 228, 255, 0.55)'; g.lineWidth = 1.4 * k; g.stroke(); }
    else { g.strokeStyle = t === 4 ? 'rgba(92, 82, 110, 0.36)' : 'rgba(34, 102, 46, 0.45)'; g.lineWidth = .8 * k; g.stroke(); }
  }
  const ordem = [6, 5, 4, 3, 2, 1], via = (c, cor, mais) => { g.strokeStyle = cor; g.lineWidth = (ARK3D_LARGURA[c] + mais) * k; for (const v of C.vias) if (v.c === c) { forma(v.p); g.stroke(); } };
  // Calçada/meio-fio suave em lavanda escura + asfalto aveludado ameixa-grafite
  ordem.forEach(c => c < 6 && via(c, '#615772', 2.0));
  g.setLineDash([2.4 * k, 2.8 * k]); g.lineCap = 'butt'; via(6, 'rgba(220, 198, 226, 0.36)', -.5); g.setLineDash([]); g.lineCap = 'round';
  ordem.forEach(c => c < 6 && via(c, c < 3 ? '#342E42' : c === 3 ? '#3D364D' : '#4A425C', 0));
  g.setLineDash([5 * k, 6 * k]); g.lineCap = 'butt'; via(1, 'rgba(248, 240, 255, 0.38)', -14.2); via(2, 'rgba(244, 234, 255, 0.25)', -11.3);
  g.setLineDash([]); via(7, '#584E6E', -1.2); g.setLineDash([.9 * k, 3 * k]); via(7, '#9A8EB2', 2.2); g.setLineDash([]);
  // Luzes quentes de postes dourado-âmbar ao longo das avenidas e cruzamentos (custo zero por quadro)
  const lamp = document.createElement('canvas'); lamp.width = lamp.height = 96;
  const lg = lamp.getContext('2d'), grd = lg.createRadialGradient(48, 48, 0, 48, 48, 48);
  grd.addColorStop(0, 'rgba(255, 228, 168, 0.58)');
  grd.addColorStop(0.28, 'rgba(255, 174, 88, 0.30)');
  grd.addColorStop(0.62, 'rgba(255, 134, 62, 0.10)');
  grd.addColorStop(1, 'rgba(255, 110, 48, 0)');
  lg.fillStyle = grd; lg.fillRect(0, 0, 96, 96);
  g.save();
  g.globalCompositeOperation = 'lighter';
  const luz = (x, z, r) => { const d = r * k; g.drawImage(lamp, X(x) - d, X(z) - d, d * 2, d * 2); };
  for (const v of C.vias) {
    if (v.c > 4) continue;
    const passo = v.c === 1 ? 24 : v.c === 2 ? 28 : v.c === 3 ? 36 : 56;
    const raio  = v.c === 1 ? 25 : v.c === 2 ? 21 : v.c === 3 ? 16 : 11;
    let sobra = passo * .4;
    for (let i = 1; i < v.p.length; i++) {
      const a = v.p[i - 1], b = v.p[i], dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz);
      if (d < .5) continue;
      let t = sobra;
      while (t < d) {
        const px = a[0] + dx * t / d, pz = a[1] + dz * t / d;
        if (Math.hypot(px, pz) < R - 12) luz(px, pz, raio);
        t += passo;
      }
      sobra = t - d;
    }
  }
  luz(0, 0, 32);
  g.restore();
  // Nomes das vias em branco luminoso com contorno suave escuro
  const postos = [];
  g.textAlign = 'center'; g.textBaseline = 'middle';
  C.vias.filter(v => v.nome && v.c < 5).map(v => {
    let l = 0, m = null;
    for (let i = 1; i < v.p.length; i++) { const a = v.p[i - 1], b = v.p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > l) { l = d; m = [a, b]; } }
    return { v, l, m };
  }).filter(o => o.l > 26).sort((a, b) => a.v.c - b.v.c || b.l - a.l).forEach(({ v, l, m }) => {
    const nome = v.nome.replace(/^Rua /, 'R. ').replace(/^Avenida /, 'Av. ').replace(/^Travessa /, 'Tv. ').replace(/^Alameda /, 'Al. '), cx = (m[0][0] + m[1][0]) / 2, cz = (m[0][1] + m[1][1]) / 2;
    if (Math.hypot(cx, cz) > R - 30 || postos.some(q => Math.hypot(q[1] - cx, q[2] - cz) < (q[0] === nome ? 240 : 24))) return;
    const t = v.c < 3 ? 7.4 : v.c === 3 ? 6.4 : 5.2;
    g.font = `600 ${t * k}px "Inter Tight", Inter, sans-serif`;
    if (g.measureText(nome).width / k > l * 1.15) return;
    let a = Math.atan2(m[1][1] - m[0][1], m[1][0] - m[0][0]);
    if (a > Math.PI / 2) a -= Math.PI; if (a <= -Math.PI / 2) a += Math.PI;
    postos.push([nome, cx, cz]);
    g.save(); g.translate(X(cx), X(cz)); g.rotate(a);
    g.strokeStyle = 'rgba(24, 18, 38, 0.88)'; g.lineWidth = 2.2 * k; g.strokeText(nome, 0, .3 * k);
    g.fillStyle = v.c < 4 ? 'rgba(255, 250, 255, 0.92)' : 'rgba(228, 218, 242, 0.78)'; g.fillText(nome, 0, .3 * k);
    g.restore();
  });
  // Cinco minutos a pé, em linha reta
  g.strokeStyle = 'rgba(255, 212, 160, 0.42)'; g.lineWidth = 1.4 * k; g.setLineDash([7 * k, 5 * k]); g.beginPath(); g.arc(X(0), X(0), 390 * k, 0, 7); g.stroke(); g.setLineDash([]);
  const tx = new T.CanvasTexture(cv); tx.encoding = T.sRGBEncoding; tx.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tx;
}

function ark3dMalhaChao(T, C, renderer) {
  const R = ARK3D_RAIO, A = 44, S = 144, pos = [], uv = [], idx = [], grupo = new T.Group();
  let min = 0;
  for (let i = 0; i <= A; i++) for (let j = 0; j < S; j++) { const r = R * i / A, a = j / S * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, y = C.alt(x, z); min = Math.min(min, y); pos.push(x, y, z); uv.push((x + R) / (2 * R), 1 - (z + R) / (2 * R)); }
  for (let i = 0; i < A; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + (j + 1) % S, c = a + S, d = b + S; idx.push(a, b, c, b, d, c); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const curva = (sh, forca, passo) => {
    sh.vertexShader = 'varying float vAlt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAlt = position.y;');
    sh.fragmentShader = 'varying float vAlt;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float cn = (vAlt + ${(C.altitude || 0).toFixed(2)}) / ${passo.toFixed(1)}, cw = fwidth(cn), cl = 1.0 - smoothstep(cw * 0.6, cw * 1.6, abs(fract(cn - 0.5) - 0.5));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.16, 0.30), cl * ${forca.toFixed(2)} * clamp(1.0 - cw * 2.0, 0.0, 1.0));`);
  };
  const m = new T.MeshLambertMaterial({ map: ark3dTexturaChao(T, C, renderer) });
  if (C.altitude !== null) m.onBeforeCompile = sh => curva(sh, .16, 5);
  const chao = new T.Mesh(g, m); chao.receiveShadow = true; grupo.add(chao);
  // Corte lateral do terreno em ameixa-crepúsculo
  const fundo = min - 34, lp = [], li = [];
  for (let j = 0; j <= S; j++) { const a = j / S * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R; lp.push(x, C.alt(x, z), z, x, fundo, z); }
  for (let j = 0; j < S; j++) { const a = j * 2; li.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lp, 3)); lg.setIndex(li);
  const lm = new T.MeshBasicMaterial({ color: ark3dCor(ARK3D_COR.rim), side: T.DoubleSide }); lm.onBeforeCompile = sh => curva(sh, .45, 5);
  grupo.add(new T.Mesh(lg, lm));
  const borda = []; for (let j = 0; j < S; j++) { const a = j / S * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R; borda.push(new T.Vector3(x, C.alt(x, z) + .3, z)); }
  grupo.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(borda), new T.LineBasicMaterial({ color: ark3dCor(ARK3D_COR.borda) })));
  // Malha suave sob a maquete fundindo com o crepúsculo
  const malha = new T.Mesh(new T.PlaneGeometry(R * 9, R * 9), new T.ShaderMaterial({ transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 p; void main(){ vec2 q = p / 100.0, w = fwidth(q), f = abs(fract(q - 0.5) - 0.5); float l = max(1.0 - smoothstep(w.x * 0.5, w.x * 1.5, f.x), 1.0 - smoothstep(w.y * 0.5, w.y * 1.5, f.y)), d = length(p) / ${R}.0;
      float s = (1.0 - smoothstep(0.96, 1.32, d)) * 0.24; gl_FragColor = vec4(0.56, 0.48, 0.72, max(l * 0.16 * (1.0 - smoothstep(1.15, 3.2, d)), s)); }` }));
  malha.rotation.x = -Math.PI / 2; malha.position.y = fundo - 1; grupo.add(malha);
  return grupo;
}

/* Copas arredondadas em verde-esmeralda vibrante nos parques e arborização ilustrativa das avenidas */
function ark3dArvores(T, C) {
  const sorte = (s => () => { s = (s * 1103515245 + 12345) >>> 0; return (s >>> 16) / 65536; })(77), pts = [];
  for (const a of C.areas) if (a.t === 1 && pts.length < 1300) {
    const xs = a.p.map(q => q[0]), zs = a.p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    for (let i = Math.min(850, Math.round((x1 - x0) * (z1 - z0) / 88)); i > 0; i--) { const x = x0 + sorte() * (x1 - x0), z = z0 + sorte() * (z1 - z0); if (Math.hypot(x, z) < ARK3D_RAIO - 8 && ark3dDentro(a.p, x, z)) pts.push([x, z]); }
  }
  // Arborização ao longo das avenidas (calçadas fora de prédios) para o contraste verde × luz âmbar
  for (const v of C.vias) {
    if (v.c > 3 || pts.length >= 1800) continue;
    const off = ARK3D_LARGURA[v.c] * .5 + 3.4, passo = v.c <= 2 ? 28 : 36;
    for (let i = 1; i < v.p.length && pts.length < 1800; i++) {
      const a = v.p[i - 1], b = v.p[i], dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz);
      if (d < 14) continue;
      const nx = -dz / d * off, nz = dx / d * off;
      for (let t = passo * .5; t < d - 6 && pts.length < 1800; t += passo) {
        const sgn = sorte() < .5 ? 1 : -1, x = a[0] + dx * t / d + nx * sgn, z = a[1] + dz * t / d + nz * sgn;
        if (Math.hypot(x, z) < ARK3D_RAIO - 14 && !ark3dPredioEm(C, x, z, 2.5)) pts.push([x, z]);
      }
    }
  }
  if (!pts.length) return null;
  const n = Math.min(1800, pts.length), m = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshLambertMaterial(), n), M = new T.Matrix4(), cores = [0x54c644, 0x6ed952, 0x3ea83b, 0x2e8636].map(ark3dCor);
  for (let i = 0; i < n; i++) { const [x, z] = pts[Math.floor(i * pts.length / n)], r = 2.5 + sorte() * 2.3; M.makeScale(r, r * 1.08, r); M.setPosition(x, C.alt(x, z) + r * 1.05, z); m.setMatrixAt(i, M); m.setColorAt(i, cores[Math.floor(sorte() * 4)]); }
  m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
  return m;
}

/* Faróis âmbar e lanternas rubi correndo nas avenidas */
function ark3dFluxo(T, C) {
  const trilhas = C.vias.filter(v => v.c <= 3).map(v => { let t = 0; const s = v.p.map((q, i) => (i ? (t += Math.hypot(q[0] - v.p[i - 1][0], q[1] - v.p[i - 1][1])) : 0)); return { p: v.p, s, t }; }).filter(v => v.t > 70 && v.p.every(q => Math.hypot(q[0], q[1]) < ARK3D_RAIO - 6));
  if (!trilhas.length) return null;
  const total = trilhas.reduce((s, v) => s + v.t, 0), itens = [];
  trilhas.forEach((v, k) => { for (let i = 0, n = Math.max(1, Math.round(v.t / total * 160)); i < n; i++) itens.push({ v, d: v.t * i / n + k * 13, s: (i % 2 ? 1 : -1) * (8 + (i * 7 + k) % 6) }); });
  const g = new T.BufferGeometry(), pos = new Float32Array(itens.length * 3), cols = new Float32Array(itens.length * 3);
  const cFrente = ark3dCor(0xffe08a), cTras = ark3dCor(0xff6b7a);
  itens.forEach((o, i) => { const c = o.s > 0 ? cFrente : cTras; cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b; });
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('color', new T.BufferAttribute(cols, 3));
  const m = new T.Points(g, new T.PointsMaterial({ vertexColors: true, size: 2.8 * Math.min(2, window.devicePixelRatio || 1), sizeAttenuation: false })); m.frustumCulled = false;
  return { m, anda(seg) {
    itens.forEach((o, i) => {
      const d = (((o.d + o.s * seg) % o.v.t) + o.v.t) % o.v.t; let j = 1; while (j < o.v.s.length - 1 && o.v.s[j] < d) j++;
      const a = o.v.p[j - 1], b = o.v.p[j], f = (d - o.v.s[j - 1]) / (o.v.s[j] - o.v.s[j - 1] || 1), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, lado = o.s > 0 ? 2.6 : -2.6, x = a[0] + dx * f - dz / l * lado, z = a[1] + dz * f + dx / l * lado;
      pos[i * 3] = x; pos[i * 3 + 1] = C.alt(x, z) + 1.6; pos[i * 3 + 2] = z;
    });
    g.attributes.position.needsUpdate = true;
  } };
}

function ark3dMontarCena(T, C, renderer) {
  const cena = new T.Scene();
  cena.background = new T.Color(ARK3D_COR.sky);
  cena.fog = new T.FogExp2(ARK3D_COR.fog, 0.00036);
  const uni = { cresce: { value: 0 }, longe: { value: 1100 } };
  C.uni = uni;
  // Iluminação golden-hour: céu lilás-crepúsculo + sol baixo dourado + preenchimento violeta
  cena.add(new T.HemisphereLight(0xd6c4ec, 0x352a4a, .92));
  const sol = new T.DirectionalLight(0xffb978, 1.18), R = ARK3D_RAIO;
  sol.position.set(-680, 520, 460); sol.castShadow = true;
  sol.shadow.mapSize.setScalar(window.innerWidth < 900 ? 2048 : 4096);
  Object.assign(sol.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 50, far: 2200 }); sol.shadow.bias = -.0006; sol.shadow.normalBias = .9; sol.shadow.radius = 2.6;
  cena.add(sol);
  const fill = new T.DirectionalLight(0x948cd8, .34); fill.position.set(540, 340, -480); cena.add(fill);
  cena.add(ark3dMalhaChao(T, C, renderer));
  if (C.predios.length) cena.add(...ark3dMalhaPredios(T, C, uni));
  const arv = ark3dArvores(T, C); if (arv) cena.add(arv);
  C.fluxo = ark3dFluxo(T, C); if (C.fluxo) cena.add(C.fluxo.m);
  // Anéis dourados luminosos sobre o imóvel analisado
  C.sinal = new T.Group();
  const anel = (s, op) => {
    const pts = []; for (let k = 0; k < 32; k++) { const a = k / 32 * Math.PI * 2; pts.push(new T.Vector3(Math.cos(a) * s, 0, Math.sin(a) * s)); }
    return new T.LineLoop(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: ark3dCor(ARK3D_COR.beacon), transparent: true, opacity: op }));
  };
  for (let i = 0; i < 3; i++) C.sinal.add(anel(5 + i * 5.5, .9 - i * .24));
  C.sinal.position.set(0, (C.este ? C.este.topo : 0) + 7, 0); if (C.este) { C.sinal.position.x = C.este.c[0]; C.sinal.position.z = C.este.c[1]; }
  cena.add(C.sinal);
  C.hastes = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: ark3dCor(ARK3D_COR.haste), transparent: true, opacity: .55 })); C.hastes.frustumCulled = false; cena.add(C.hastes);
  C.caminho = new T.Group(); cena.add(C.caminho);
  return cena;
}

/* ---------- LUGARES ---------- */
async function resolveExactLatLngForOSM(empObj, signal) {
  if (empObj?.volumetria && typeof empObj.volumetria.lat === 'number' && typeof empObj.volumetria.lng === 'number') {
    return { lat: empObj.volumetria.lat, lng: empObj.volumetria.lng };
  }
  if (ArkRegras.temPosicaoPrecisa(empObj)) return { lat: empObj.lat, lng: empObj.lng };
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
  if (typeof resolvePropertyLatLng === 'function') return { ...resolvePropertyLatLng(empObj), aprox: true };
  return { lat: -23.6639, lng: -46.5383, aprox: true };
}

function ark3dLugar(o) {
  const C = ark3d.cidade, R = ARK3D_RAIO, d = Math.hypot(o.x, o.z), fora = d > R - 20, f = fora ? (R + 14) / d : 1, x = o.x * f, z = o.z * f;
  const b = !fora && C ? ark3dPredioEm(C, x, z, 20) : null, chao = C ? C.alt(x, z) : 0;
  return { ...o, real: [o.x, o.z], x, z, fora, chao, anchor: [x, (b ? b.topo : chao) + (o.kind === 'hero' ? 34 : fora ? 26 : 22), z] };
}

function ark3dLugaresBase(empObj, b, a, xz) {
  const ok = typeof isPropertyCoreVerified !== 'function' || isPropertyCoreVerified(empObj), limpa = n => String(n || 'Imóvel').replace(/\s*\(QA\s*#\d+\)/i, '').trim();
  const este = ark3d.cidade && ark3d.cidade.este, precisa = ark3d.precisa;
  const lugares = [{
    id: 'hero-main', kind: 'hero', badge: 'Imóvel analisado', name: limpa(empObj.nome), shortDist: ok ? `${fmtBRL(empObj.pm2)}/m²` : '', principal: true,
    note: ok ? `${fmtBRL(empObj.preco)} por ${empObj.m2Min} m². O alvo para fechar é ${fmtBRL(a.neg.anchorOffer)} e a nota é ${a.lead.score.toFixed(1).replace('.', ',')} de 10.` : 'Informe o preço e a área para ver o alvo e a nota.',
    secondary: !precisa ? 'Não temos o número exato deste endereço: o ponto fica na rua ou no bairro.' : este ? 'O prédio iluminado em dourado é o que fica neste endereço no mapa. Lançamentos podem ainda não aparecer.' : 'Ainda não há prédio registrado neste endereço no mapa.',
    x: este ? este.c[0] : 0, z: este ? este.c[1] : 0, actionLabel: 'Simular proposta', actionFn: () => setStageTab('proposta')
  }];
  if (ok) ArkRegras.selecionarComparaveis(empObj, DATA?.emps || [], { max: 8 }).forEach(c => {
    const e = DATA.emps.find(x => x.nome === c.nome);
    if (!e || !ArkRegras.temPosicaoPrecisa(e) || lugares.length > 3) return;
    const [x, z] = xz(e.lat, e.lng), dif = empObj.pm2 - e.pm2;
    if (Math.hypot(x, z) > ARK3D_RAIO - 30 || Math.hypot(x, z) < 12) return;
    lugares.push({
      id: 'comp-' + (lugares.length - 1), kind: 'comp', badge: 'Comparável', name: limpa(e.nome), shortDist: `${fmtBRL(e.pm2)}/m²`, principal: true, x, z, distM: Math.hypot(x, z),
      note: `${fmtBRL(e.preco)} por ${e.m2Min} m². ${dif > 0 ? `O metro quadrado aqui custa ${fmtBRL(dif)} a menos que o do imóvel analisado.` : `O imóvel analisado custa ${fmtBRL(-dif)} a menos por metro quadrado.`}`,
      secondary: ark3dEsc(`${e.end || e.bairro} · ${estLabel(e.est)}`), actionLabel: 'Comparar lado a lado',
      actionFn: () => { if (typeof addCompareEmpObject === 'function') addCompareEmpObject(e); setStageTab('compare'); }
    });
  });
  return lugares;
}

function loadLocalPOICatalog() {
  if (!ark3d.poiCatalogPromise) ark3d.poiCatalogPromise = fetch(ark3dUrl('assets/ark-pois.json') + '?v=15.0').then(r => (r.ok ? r.json() : null)).then(j => (j && Array.isArray(j.pois) ? j.pois : [])).catch(() => []);
  return ark3d.poiCatalogPromise;
}

async function ark3dCarregarLocais(empObj, lat, lng, xz, signal) {
  const achados = [], vistos = new Set();
  const poe = (kind, name, addr, la, lo, mais = {}) => {
    if (!ARK3D_POI_CATS[kind] || !name || !Number.isFinite(la) || !Number.isFinite(lo)) return;
    const distM = Math.round(ark3dHaversineM(lat, lng, la, lo)), chave = `${kind}:${name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '').slice(0, 14)}`;
    if (distM > 3800 || distM < 15 || vistos.has(chave)) return;
    vistos.add(chave); achados.push({ kind, name: name.trim(), addr: addr || '', lat: la, lng: lo, distM, ...mais });
  };
  (await loadLocalPOICatalog()).forEach(p => poe(p.kind, p.name, p.addr, Number(p.lat), Number(p.lng), { rating: p.rating, reviews: p.reviews, desc: p.desc }));
  (Array.isArray(empObj?.qa?.osmPois) ? empObj.qa.osmPois : []).forEach(p => {
    const t = `${p.cat || ''} ${p.name || ''}`, k = /shopping|mall/i.test(t) ? 'mall' : /hospital|maternidade|pronto/i.test(t) ? 'hospital' : /mercado|hortifruti|coop|carrefour/i.test(t) ? 'supermarket' : /academia|fitness|smart\s*fit|pilates|crossfit/i.test(t) ? 'gym' : /escola|col[ée]gio|faculdade|universidade|educa/i.test(t) ? 'school' : null;
    if (k) poe(k, p.name, p.addr, Number(p.lat), Number(p.lng));
  });
  if (ARK3D_POI_CAT_ORDER.some(c => achados.filter(x => x.kind === c).length < 2)) {
    const guarda = `ark_pois_osm_${lat.toFixed(3)}_${lng.toFixed(3)}`; let lista = null;
    try { lista = JSON.parse(sessionStorage.getItem(guarda)); } catch (_) { /* sem cache */ }
    if (!lista) {
      const q = `[out:json][timeout:7];(nwr["amenity"~"^(school|college|university)$"](around:1500,${lat},${lng});nwr["leisure"="fitness_centre"](around:1500,${lat},${lng});nwr["shop"~"^(supermarket|hypermarket|mall)$"](around:2200,${lat},${lng});nwr["amenity"~"^(hospital|clinic)$"](around:2200,${lat},${lng}););out center tags 60;`;
      const corta = new AbortController(), t = setTimeout(() => corta.abort(), 6000), sai = () => corta.abort(); signal.addEventListener('abort', sai, { once: true });
      try {
        const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q), signal: corta.signal });
        if (r.ok) { lista = (await r.json()).elements || []; try { sessionStorage.setItem(guarda, JSON.stringify(lista)); } catch (_) { /* cheio */ } }
      } catch (_) { /* segue com o catálogo local */ } finally { clearTimeout(t); signal.removeEventListener('abort', sai); }
    }
    (lista || []).forEach(e => {
      const g = e.tags || {}, c = e.center || e, k = g.shop === 'mall' ? 'mall' : /^(hospital|clinic)$/.test(g.amenity) ? 'hospital' : g.shop ? 'supermarket' : g.leisure ? 'gym' : g.amenity ? 'school' : null;
      if (k) poe(k, (g.name || '').trim(), [g['addr:street'], g['addr:housenumber']].filter(Boolean).join(', '), Number(c.lat), Number(c.lon));
    });
  }
  if (signal.aborted) return [];
  const byCat = {}; let total = 0; const saida = [];
  ARK3D_POI_CAT_ORDER.forEach(cat => {
    const l = achados.filter(c => c.kind === cat).sort((a, b) => a.distM - b.distM); total += l.length;
    byCat[cat] = { count: l.length, nearest: l[0] || null, top: l.slice(0, 3) };
    l.slice(0, 8).forEach((o, i) => {
      const [x, z] = xz(o.lat, o.lng), min = o.distM <= 1500 ? `${Math.max(1, Math.round(o.distM / 78))} min a pé` : `${Math.max(2, Math.round(o.distM / 420))} min de carro`;
      saida.push({ id: `reg-${cat}-${i}`, kind: cat, badge: ARK3D_POI_CATS[cat].singular, name: o.name, distM: o.distM, shortDist: ark3dDist(o.distM), tempo: min, principal: i === 0, x, z,
        note: ark3dEsc(o.desc || ''), secondary: ark3dEsc([o.addr, o.rating ? `Nota ${String(o.rating).replace('.', ',')}${o.reviews ? ` em ${o.reviews} avaliações` : ''}` : ''].filter(Boolean).join(' · ')) });
    });
  });
  ark3d.regionalCatalogStats = { total, radiusKm: 3.8, byCat };
  return saida;
}

/* ---------- ETIQUETAS E FILTROS ---------- */
const ark3dMostra = pl => pl.id === ark3d.activePlaceId || pl.kind === 'hero' || (ark3d.activeCategory === 'all' ? pl.principal : pl.kind === ark3d.activeCategory);

function rebuildArk3DMarkersAndFilters() {
  const host = document.getElementById('ark3d-markers');
  if (host) {
    host.innerHTML = ark3d.places.map(pl => {
      const meta = ARK3D_POI_CATS[pl.kind] || ARK3D_PIN_EXTRA[pl.kind] || ARK3D_PIN_EXTRA.comp;
      const cls = `ark3d-marker is-${pl.kind === 'hero' ? 'este' : pl.kind === 'comp' ? 'comp' : 'local'} is-cat-${pl.kind} ${pl.id === ark3d.activePlaceId ? 'is-active' : ''}`;
      const nomeCurto = pl.name.length > 24 ? pl.name.slice(0, 23).trim() + '…' : pl.name;
      return `<button type="button" class="${cls}" style="--pin-c:${meta.color}" data-place-id="${pl.id}" onclick="focusArk3DPlace('${pl.id}')" aria-label="${ark3dEsc(pl.name)}"><span class="ark3d-etq"><b>${ark3dEsc(nomeCurto)}</b>${pl.shortDist ? `<span>${pl.shortDist}${pl.fora ? ' ↗' : ''}</span>` : ''}</span><span class="ark3d-pin-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor">${meta.icon}</svg></span></button>`;
    }).join('');
    ark3d.etq = ark3d.places.map(pl => { const el = host.querySelector(`[data-place-id="${pl.id}"]`); return { pl, el, w: el.firstChild.offsetWidth, h: el.firstChild.offsetHeight }; });
  }
  const filtros = document.getElementById('ark3d-cat-filters'), st = ark3d.regionalCatalogStats;
  if (filtros) filtros.innerHTML = [['all', 'Tudo', 0, ''], ...ARK3D_POI_CAT_ORDER.map(c => [c, ARK3D_POI_CATS[c].label, st ? st.byCat[c].count : 0, ARK3D_POI_CATS[c].color])]
    .map(([c, t, n, cor]) => `<button type="button" class="ark3d-cat-chip ${ark3d.activeCategory === c ? 'is-active' : ''}" aria-pressed="${ark3d.activeCategory === c}" onclick="setArk3DCategoryFilter('${c}')">${cor ? `<i class="ark3d-cat-dot" style="background:${cor}"></i>` : ''}${t}${n ? ` <span>${n}</span>` : ''}</button>`).join('');
  ark3dHastes();
  ark3d.sujo = true;
  if (ark3d.camera && ark3d.container && ark3d.container.clientWidth) {
    updateArk3DMarkers(ark3d.container.clientWidth, ark3d.container.clientHeight);
  }
  if (ark3d.emp) renderArkRegionAnalysisPanel(ark3d.emp);
}

function ark3dHastes() {
  const C = ark3d.cidade;
  if (!C || !C.hastes) return;
  const p = [];
  ark3d.places.forEach(pl => { if (ark3dMostra(pl)) p.push(pl.x, pl.chao, pl.z, ...pl.anchor); });
  C.hastes.geometry.setAttribute('position', new window.THREE.Float32BufferAttribute(p, 3));
}

function setArk3DCategoryFilter(cat) {
  ark3d.activeCategory = cat && cat !== 'all' && ark3d.activeCategory !== cat ? cat : 'all';
  const atual = ark3d.places.find(p => p.id === ark3d.activePlaceId);
  if (atual) resetArk3DOverview(); else if (ark3d.overview) flyArk3DCameraTo({ ...ark3d.overview, yaw: ark3d.yaw }, 700);
  rebuildArk3DMarkersAndFilters();
}

function updateArk3DMarkers(W, H) {
  if (!ark3d.etq) return;
  const v = ark3d.v || (ark3d.v = new window.THREE.Vector3()), postos = [], lista = [];
  for (const o of ark3d.etq) {
    const { pl, el } = o; let x = 0, y = 0, ok = ark3dMostra(pl);
    if (ok) { v.set(...pl.anchor).project(ark3d.camera); x = (v.x * .5 + .5) * W; y = (-v.y * .5 + .5) * H; ok = v.z < 1 && x > 4 && x < W - 4 && y > 6 && y < H - 4; }
    if (!ok) { if (o.on !== 0) { el.style.visibility = 'hidden'; o.on = 0; } continue; }
    lista.push({ o, x, y, k: pl.id === ark3d.activePlaceId ? 0 : pl.kind === 'hero' ? 1 : pl.kind === 'comp' ? 3 : 2 });
  }
  lista.sort((a, b) => a.k - b.k || (a.o.pl.distM || 0) - (b.o.pl.distM || 0));
  for (const { o, x, y } of lista) {
    const w = o.w, h = o.h, dx = Math.max(w / 2 + 6 - x, Math.min(0, W - (y - h < 146 ? 62 : 6) - w / 2 - x)), r = [x + dx - w / 2 - 4, y - h - 22, x + dx + w / 2 + 4, y + 12];
    const cabe = r[1] > 4 && !postos.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    postos.push(cabe ? r : [x - 13, y - 13, x + 13, y + 13]);
    o.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    if (o.dx !== dx) { o.el.style.setProperty('--dx', `${dx.toFixed(1)}px`); o.dx = dx; }
    const on = cabe ? 2 : 1;
    if (o.on !== on) { o.el.style.visibility = 'visible'; o.el.classList.toggle('so-no', !cabe); o.on = on; }
  }
}

/* ---------- FOCO, ROTA E CÂMERA ---------- */
function flyArk3DCameraTo(d, dur = 900) {
  let dy = (d.yaw - ark3d.yaw) % (Math.PI * 2); if (dy > Math.PI) dy -= Math.PI * 2; if (dy < -Math.PI) dy += Math.PI * 2;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) dur = 1;
  ark3d.anim = { t0: performance.now(), dur, de: { yaw: ark3d.yaw, pitch: ark3d.pitch, dist: ark3d.dist, ...ark3d.target }, a: { yaw: ark3d.yaw + dy, pitch: d.pitch, dist: d.dist, ...d.target } };
  ark3d.mexeu = performance.now();
}

function clearArk3DRoute() {
  ark3d.rota = null;
  const g = ark3d.cidade && ark3d.cidade.caminho;
  if (g) while (g.children.length) { const m = g.children[0]; g.remove(m); m.geometry.dispose(); m.material.dispose(); }
}

function showArk3DRouteToPlace(pl) {
  clearArk3DRoute();
  const T = window.THREE, C = ark3d.cidade;
  if (!T || !C || !C.caminho || pl.fora || !C.vias.length) return null;
  const r = ark3dCaminho(C, ...pl.real);
  if (!r) return null;
  // Uma fita sobre o terreno, a cada 6 metros (borda branca + núcleo azul Apple Maps)
  const p = [];
  for (let i = 1; i < r.pts.length; i++) { const [a, b] = [r.pts[i - 1], r.pts[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)); for (let k = i > 1 ? 1 : 0; k <= n; k++) p.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  const fita = (larg, alto, cor, op, frente) => {
    const v = [], ix = [];
    p.forEach((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * larg, nz = dx / l * larg, y = C.alt(q[0], q[1]) + alto; v.push(q[0] - nx, y, q[1] - nz, q[0] + nx, y, q[1] + nz); if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: ark3dCor(cor), side: T.DoubleSide, transparent: true, opacity: op, depthTest: !frente, depthWrite: false })); m.renderOrder = frente ? 1 : 2; m.frustumCulled = false; C.caminho.add(m); return m;
  };
  ark3d.rota = { t0: performance.now(), n: p.length, fitas: [fita(4.4, 1.0, 0x161124, .34, true), fita(4.2, 1.25, ARK3D_COR.rotaBorda, .96), fita(2.7, 1.55, ARK3D_COR.rota, 1)] };
  return r;
}

function focusArk3DPlace(id) {
  const pl = ark3d.places.find(x => x.id === id);
  if (!pl) return;
  ark3d.activePlaceId = id;
  const rota = pl.kind === 'hero' ? (clearArk3DRoute(), null) : showArk3DRouteToPlace(pl), est = ark3d.enquadra || 1;
  if (pl.kind === 'hero') flyArk3DCameraTo({ yaw: ark3d.yaw + .5, pitch: .46, dist: 310 * est, target: { x: pl.x, y: pl.chao + 34, z: pl.z } }, 1200);
  else if (pl.fora) flyArk3DCameraTo({ yaw: Math.atan2(-pl.x, -pl.z), pitch: .56, dist: 860 * est, target: { x: pl.x * .45, y: 0, z: pl.z * .45 } }, 1200);
  else { const d = Math.hypot(pl.x, pl.z); flyArk3DCameraTo({ yaw: Math.atan2(pl.x, pl.z) + 1.15, pitch: .66, dist: Math.max(360, d * 2.35) * est, target: { x: pl.x / 2, y: pl.chao / 2, z: pl.z / 2 } }, 1200); }
  rebuildArk3DMarkersAndFilters();
  const card = document.getElementById('ark3d-detail-card');
  if (!card) return;
  const linha = pl.kind === 'hero' ? pl.shortDist : rota ? `${Math.max(1, Math.round(rota.metros / 78))} min a pé, ${ark3dDist(rota.metros)} pelas ruas` : pl.tempo ? `${pl.tempo}, ${pl.shortDist} em linha reta` : ark3dDist(pl.distM);
  card.innerHTML = `<button type="button" onclick="resetArk3DOverview()" class="ark3d-fecha" aria-label="Fechar">✕</button><p class="ark3d-card-tipo">${pl.badge}</p><h3>${ark3dEsc(pl.name)}</h3><p class="ark3d-card-dist">${linha}</p>${pl.note ? `<p>${pl.note}</p>` : ''}${pl.secondary ? `<p class="ark3d-card-sec">${pl.secondary}</p>` : ''}${pl.actionFn ? `<button type="button" class="ark-vis-botao">${pl.actionLabel}</button>` : ''}`;
  if (pl.actionFn) card.querySelector('.ark-vis-botao').onclick = () => { exitArk3DFullscreen(); pl.actionFn(); };
  card.classList.remove('hidden');
  ark3d.cartao = ark3d.container ? (ark3d.container.clientWidth > 760 ? 175 : Math.min(card.offsetHeight + 12, ark3d.container.clientHeight * .7) / 2) : 0;
}

function resetArk3DOverview() {
  clearArk3DRoute();
  ark3d.activePlaceId = null; ark3d.cartao = 0;
  if (ark3d.overview) flyArk3DCameraTo(ark3d.overview, 1000);
  document.getElementById('ark3d-detail-card')?.classList.add('hidden');
  rebuildArk3DMarkersAndFilters();
}

function zoomArk3D(f) { flyArk3DCameraTo({ yaw: ark3d.yaw, pitch: ark3d.pitch, dist: Math.max(70, Math.min(2400, ark3d.dist * f)), target: { ...ark3d.target } }, 320); }

function resizeArk3DRenderer() {
  const h = ark3d.container;
  if (!ark3d.renderer || !h || !h.clientWidth || !h.clientHeight) return;
  ark3d.renderer.setSize(h.clientWidth, h.clientHeight, false);
  ark3d.camera.aspect = h.clientWidth / h.clientHeight; ark3d.camera.updateProjectionMatrix();
  ark3dEnquadrar(); ark3d.sujo = true;
}

function ark3dEnquadrar() {
  const a = ark3d.camera.aspect, antes = ark3d.enquadra;
  ark3d.enquadra = Math.max(1, 1.12 / a);
  ark3d.overview = { yaw: .62, pitch: .49, dist: (a < .9 ? 690 : a > 1.8 ? 710 : 790) * ark3d.enquadra, target: { x: 0, y: 0, z: a < 1 ? 0 : 20 } };
  if (antes && antes !== ark3d.enquadra && !ark3d.anim) ark3d.dist *= ark3d.enquadra / antes;
}

function ark3dExpandir(sim) {
  const w = document.getElementById('ark3d-wrapper'), b = document.getElementById('ark3d-full-btn');
  ark3d.isExpanded = sim;
  document.body.classList.toggle('ark-map-expanded-lock', sim);
  w?.classList.toggle('is-expanded', sim);
  if (b) { b.setAttribute('aria-pressed', sim); b.setAttribute('aria-label', sim ? 'Sair da tela cheia' : 'Abrir em tela cheia'); b.textContent = sim ? '✕' : '⤢'; }
  requestAnimationFrame(resizeArk3DRenderer);
}
function exitArk3DFullscreen() { if (ark3d.isExpanded) ark3dExpandir(false); }
function toggleArk3DFullscreen() { ark3dExpandir(!ark3d.isExpanded); }

function stopArk3DExperience() {
  exitArk3DFullscreen();
  if (ark3d.abort) ark3d.abort.abort();
  if (ark3d.raf) cancelAnimationFrame(ark3d.raf);
  if (ark3d.resizeObs) ark3d.resizeObs.disconnect();
  if (ark3d.verObs) ark3d.verObs.disconnect();
  if (ark3d.keyHandler) window.removeEventListener('keydown', ark3d.keyHandler);
  if (ark3d.scene) ark3d.scene.traverse(o => { o.geometry?.dispose?.(); if (o.material) { o.material.map?.dispose?.(); o.material.dispose?.(); } o.customDepthMaterial?.dispose?.(); o.shadow?.map?.dispose?.(); });
  if (ark3d.renderer) { ark3d.renderer.dispose(); ark3d.renderer.forceContextLoss?.(); }
  Object.assign(ark3d, { abort: null, raf: 0, resizeObs: null, verObs: null, keyHandler: null, renderer: null, scene: null, camera: null, cidade: null, rota: null, etq: null, anim: null, enquadra: 0, regionalCatalogStats: null });
}

/* Um dedo gira; no relatório o arrasto vertical continua rolando a página. Dois dedos aproximam e movem. */
function ark3dControles(dom) {
  const ptr = new Map(); let ant = null;
  const move = (dx, dy) => {
    const k = ark3d.dist * .0011, c = Math.cos(ark3d.yaw), s = Math.sin(ark3d.yaw), t = ark3d.target, lim = ARK3D_RAIO * .85;
    t.x += -dx * k * c - dy * k * s; t.z += dx * k * s - dy * k * c;
    const d = Math.hypot(t.x, t.z); if (d > lim) { t.x *= lim / d; t.z *= lim / d; }
  };
  dom.addEventListener('pointerdown', e => { ptr.set(e.pointerId, [e.clientX, e.clientY]); ant = null; ark3d.anim = null; dom.setPointerCapture?.(e.pointerId); });
  dom.addEventListener('pointermove', e => {
    const a = ptr.get(e.pointerId); if (!a) return;
    const dx = e.clientX - a[0], dy = e.clientY - a[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); ark3d.mexeu = performance.now();
    if (ptr.size === 1) {
      if (e.buttons & 2 || e.shiftKey) move(dx, dy);
      else { ark3d.yaw -= dx * .006; ark3d.pitch = Math.max(.16, Math.min(1.45, ark3d.pitch + dy * .005)); }
      return;
    }
    const [p, q] = [...ptr.values()], n = { d: Math.hypot(p[0] - q[0], p[1] - q[1]), a: Math.atan2(q[1] - p[1], q[0] - p[0]), x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2 };
    if (ant) { ark3d.dist = Math.max(70, Math.min(2400, ark3d.dist * ant.d / (n.d || 1))); let g = n.a - ant.a; if (g > Math.PI) g -= Math.PI * 2; if (g < -Math.PI) g += Math.PI * 2; ark3d.yaw += g; move(n.x - ant.x, n.y - ant.y); }
    ant = n;
  });
  const solta = e => { ptr.delete(e.pointerId); ant = null; };
  dom.addEventListener('pointerup', solta); dom.addEventListener('pointercancel', solta);
  dom.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  dom.addEventListener('contextmenu', e => e.preventDefault());
  dom.addEventListener('wheel', e => { e.preventDefault(); ark3d.anim = null; ark3d.mexeu = performance.now(); ark3d.dist = Math.max(70, Math.min(2400, ark3d.dist * Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * .0016))); }, { passive: false });
  dom.addEventListener('dblclick', resetArk3DOverview);
}

function ark3dQuadro(ts) {
  const C = ark3d.cidade, u = C.uni;
  if (u.cresce.value < 1) { if (!C.t0) C.t0 = ts; u.cresce.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : Math.min(1, (ts - C.t0) / 2200); ark3d.renderer.shadowMap.needsUpdate = true; }
  const an = ark3d.anim;
  if (an) {
    const f = Math.min(1, Math.max(0, (ts - an.t0) / an.dur)), e = ark3dEase(f), i = k => an.de[k] + (an.a[k] - an.de[k]) * e;
    ark3d.yaw = i('yaw'); ark3d.pitch = i('pitch'); ark3d.dist = i('dist'); ark3d.target = { x: i('x'), y: i('y'), z: i('z') };
    if (f >= 1) ark3d.anim = null;
  } else if (!ark3d.activePlaceId && ts - (ark3d.mexeu || 0) > 2500) ark3d.yaw += .0006;
  if (C.fluxo) C.fluxo.anda(ts / 1000);
  C.sinal.children.forEach((l, i) => { l.rotation.y = ts / 5200 + Math.sin(ts / 2600 + i * .5) * .35; });
  const r = ark3d.rota;
  if (r) { const n = Math.ceil(Math.min(1, (ts - r.t0) / 1500) * (r.n - 1)) * 6; r.fitas.forEach(m => m.geometry.setDrawRange(0, Math.max(0, n))); }
  u.longe.value = Math.max(500, ark3d.dist * 1.1);
  const t = ark3d.target, cp = Math.cos(ark3d.pitch), c = ark3d.camera;
  c.position.set(t.x + ark3d.dist * cp * Math.sin(ark3d.yaw), Math.max(t.y + ark3d.dist * Math.sin(ark3d.pitch), C.alt(t.x + ark3d.dist * cp * Math.sin(ark3d.yaw), t.z + ark3d.dist * cp * Math.cos(ark3d.yaw)) + 12), t.z + ark3d.dist * cp * Math.cos(ark3d.yaw));
  // Com o cartão aberto, o centro da cena sobe para a parte livre do mapa
  const W = ark3d.container.clientWidth, H = ark3d.container.clientHeight, larga = W > 760, alvo = ark3d.cartao || 0;
  ark3d.desl = Math.abs(alvo - (ark3d.desl || 0)) < .5 ? alvo : (ark3d.desl || 0) + (alvo - (ark3d.desl || 0)) * (an ? .09 : 1);
  c.setViewOffset(W, H, larga ? -ark3d.desl : 0, larga ? 0 : ark3d.desl, W, H);
  c.near = Math.max(2, ark3d.dist * .04); c.far = ark3d.dist + 5200; c.updateProjectionMatrix(); c.lookAt(t.x, t.y, t.z); c.updateMatrixWorld();
  ark3d.renderer.render(ark3d.scene, c);
  updateArk3DMarkers(W, H);
}

/* ---------- MONTAGEM ---------- */
async function mountArk3DExperienceInto(targetEl, empObj) {
  if (!targetEl || !empObj) return;
  stopArk3DExperience();
  const b = getBairro(empObj.slug), a = computeDotsAnalysis(empObj, b), ctrl = new AbortController();
  Object.assign(ark3d, { emp: empObj, places: [], activePlaceId: null, activeCategory: 'all', cartao: 0, desl: 0, abort: ctrl, visivel: true, sujo: true });
  targetEl.innerHTML = `
    <div id="ark3d-wrapper" class="ark3d-wrapper">
      <div id="ark3d-stage" class="ark3d-stage">
        <div id="ark3d-canvas-host" class="ark3d-canvas-host"></div>
        <div id="ark3d-markers" class="ark3d-markers"></div>
        <div class="ark3d-botoes">
          <button type="button" id="ark3d-full-btn" onclick="toggleArk3DFullscreen()" aria-label="Abrir em tela cheia" aria-pressed="false">⤢</button>
          <button type="button" onclick="zoomArk3D(.66)" aria-label="Aproximar">+</button>
          <button type="button" onclick="zoomArk3D(1.5)" aria-label="Afastar">−</button>
        </div>
        <aside id="ark3d-detail-card" class="ark3d-card hidden" aria-live="polite"></aside>
        <div id="ark3d-loading" class="ark3d-aviso">Montando a vizinhança…</div>
      </div>
      <div id="ark3d-cat-filters" class="ark3d-cat-bar"></div>
      <p id="ark3d-creditos" class="ark3d-creditos"></p>
    </div>
    <section id="ark-region-analysis-panel" class="ark-region-panel" aria-label="Análise da região"></section>`;
  rebuildArk3DMarkersAndFilters();
  const aviso = t => { const el = document.getElementById('ark3d-loading'); if (el) { el.textContent = t || ''; el.classList.toggle('hidden', !t); } };
  try {
    const [T, ll] = await Promise.all([ensureThreeLoaded(), resolveExactLatLngForOSM(empObj, ctrl.signal)]);
    if (ctrl.signal.aborted) return;
    const lat = Number(ll.lat), lng = Number(ll.lng), kx = 111320 * Math.cos(-23.68 * Math.PI / 180), xz = (la, lo) => [(lo - lng) * kx, -(la - lat) * 110750];
    ark3d.precisa = !ll.aprox && empObj.geo !== 'rua_osm';
    const C = (await ark3dCarregarCidade(lat, lng, ctrl.signal).catch(() => null)) || (ctrl.signal.aborted ? null : await ark3dCidadeAoVivo(lat, lng, ctrl.signal)) || { predios: [], vias: [], areas: [], altitude: null, alt: () => 0, fonte: '' };
    if (ctrl.signal.aborted) return;
    const host = document.getElementById('ark3d-canvas-host');
    if (!host || state.activeView !== 'stage' || state.stageTab === 'compare') return;
    C.predios.forEach(p => { p.c = ark3dCentro(p.p); });
    C.predios = C.predios.filter(p => Math.hypot(p.c[0], p.c[1]) < ARK3D_RAIO - 12);
    ark3d.cidade = C;
    if (ark3d.precisa) C.este = ark3dPredioEm(C, 0, 0);
    if (C.este) C.este.destaque = 'este';
    const base = ark3dLugaresBase(empObj, b, a, xz);
    base.filter(l => l.kind === 'comp').forEach(l => { const p = ark3dPredioEm(C, l.x, l.z); if (p && !p.destaque) p.destaque = 'comp'; });

    let renderer;
    try { renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
    catch (_) { aviso('Este navegador não abre mapas em 3D.'); ark3d.cidade = null; return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
    host.appendChild(renderer.domElement);
    Object.assign(ark3d, { renderer, container: host, camera: new T.PerspectiveCamera(30, 1, 5, 6000), scene: ark3dMontarCena(T, C, renderer) });
    ark3d.places = base.map(ark3dLugar);
    resizeArk3DRenderer();
    Object.assign(ark3d, { yaw: ark3d.overview.yaw - .9, pitch: 1.05, dist: ark3d.overview.dist * 1.35, target: { x: 0, y: 0, z: 0 } });
    flyArk3DCameraTo(ark3d.overview, 2600);
    aviso(C.vias.length ? '' : 'Ainda não temos os prédios desta região em 3D. As distâncias são reais.');
    const cred = document.getElementById('ark3d-creditos'), lk = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`, osm = lk('https://www.openstreetmap.org/copyright', '© OpenStreetMap');
    if (cred) cred.innerHTML = C.fonte === 'base' ? `Prédios, ruas e relevo reais. O círculo tracejado marca 5 minutos a pé. As alturas são estimadas por satélite (2023) e as árvores são ilustrativas. Dados: ${osm}, Microsoft e ${lk('https://sites.research.google/gr/open-buildings/', 'Google Open Buildings')}, via ${lk('https://overturemaps.org', 'Overture Maps')}.` : C.fonte ? `Prédios e ruas: ${osm}.` : '';
    rebuildArk3DMarkersAndFilters();
    ark3dControles(renderer.domElement);
    ark3d.keyHandler = e => { if (e.key !== 'Escape' || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return; if (ark3d.activePlaceId) resetArk3DOverview(); else exitArk3DFullscreen(); };
    window.addEventListener('keydown', ark3d.keyHandler);
    if (typeof ResizeObserver !== 'undefined') { ark3d.resizeObs = new ResizeObserver(resizeArk3DRenderer); ark3d.resizeObs.observe(host); }
    if (typeof IntersectionObserver !== 'undefined') { ark3d.verObs = new IntersectionObserver(e => { ark3d.visivel = e[e.length - 1].isIntersecting; }); ark3d.verObs.observe(host); }
    let n = 0;
    const tique = ts => {
      if (!ark3d.renderer || ark3d.renderer !== renderer) return;
      ark3d.raf = requestAnimationFrame(tique);
      // Parado, desenha metade dos quadros; fora da tela, nenhum
      if (!ark3d.visivel || document.hidden || (++n % 2 && !ark3d.sujo && !ark3d.anim && !ark3d.rota && C.uni.cresce.value >= 1 && ts - (ark3d.mexeu || 0) > 2500)) return;
      ark3d.sujo = false; ark3dQuadro(ts);
    };
    ark3d.raf = requestAnimationFrame(tique);
    const locais = await ark3dCarregarLocais(empObj, lat, lng, xz, ctrl.signal);
    if (ctrl.signal.aborted) return;
    ark3d.places = [...base, ...locais].map(ark3dLugar);
    rebuildArk3DMarkersAndFilters();
  } catch (e) {
    if (ctrl.signal.aborted) return;
    console.warn('[Ark3D]', e);
    aviso('Não foi possível carregar o mapa 3D. Recarregue a página para tentar de novo.');
  }
}

function renderArkRegionAnalysisPanel(empObj) {
  const host = document.getElementById('ark-region-analysis-panel');
  if (!host || !empObj) return;
  const b = getBairro(empObj.slug) || {}, a = computeDotsAnalysis(empObj, b), nome = empObj.bairro || b.name || 'Região', todos = Array.isArray(DATA?.bairros) ? DATA.bairros : [];
  const V = (n, d = 1) => Number(n).toFixed(d).replace('.', ','), milhar = n => Number(n).toLocaleString('pt-BR');
  const media = todos.length ? todos.reduce((s, x) => s + (Number(x.renda) || 0), 0) / (todos.filter(x => Number(x.renda) > 0).length || 1) : 0, renda = Number(b.renda) || 0, dif = renda && media ? Math.round((renda / media - 1) * 100) : 0;
  const pm2 = Number(b.pm2) || Number(empObj.regMed) || 0, aluguel = Number(b.alug) || 0, verts = Number(b.verts) || 0, vac = typeof b.vac === 'number' ? b.vac : null, flood = Number(b.flood) || 0;
  const st = b.st_m ? (b.st_m >= 1000 ? `${V(b.st_m / 1000)} km` : `${b.st_m} m`) : '';
  host.innerHTML = `<div class="rel">
    <h2 class="ark-topic-title">Como é ${ark3dEsc(nome)}</h2>${b.tag ? `<p class="ark-topic-sub">${ark3dEsc(b.tag)}</p>` : ''}
    ${pm2 ? relConta({ titulo: 'Preço do m² no bairro', valor: fmtBRL(pm2), linhas: [aluguel ? ['Aluguel por m²', `R$ ${V(aluguel)}`] : null, aluguel ? ['Retorno bruto médio', `${V(aluguel * 12 / Math.max(1, Number(b.pm2Ref) || pm2) * 100)}% ao ano`, 1] : null], texto: b.pm2Tipo ? `Preço pedido em ${origemPreco(b)}${b.pm2Mes ? `, ${b.pm2Mes}` : ''}. Fonte: ${ArkRegras.escapar(b.pm2Fonte)}.${b.alugN ? ` Aluguel de ${b.alugN} anúncios.` : ' Aluguel estimado.'}` : '' }) : ''}
    ${Number(b.regMil) > 0 ? relConta({ titulo: 'Ocorrências por mil moradores', valor: String(b.regMil).replace('.', ','), linhas: [['Total em 12 meses', milhar(b.regN)], ['Posição, do menor para o maior', `${b.regPos}º de ${todos.length}`, 1]], texto: 'Áreas de comércio registram também casos de quem não mora ali. Fonte: <a href="https://crimebrasil.com.br/cidade/sp/santo-andre" target="_blank" rel="noopener">SSP-SP, por Crime Brasil</a>.' }) : relConta({ titulo: 'Segurança', texto: 'Ainda não temos as ocorrências da SSP para este bairro.' })}
    ${renda ? relConta({ titulo: 'Renda média', valor: fmtBRL(renda), un: '/mês', linhas: [['Comparada à média dos bairros', `${dif > 0 ? '+' : dif < 0 ? '−' : ''}${Math.abs(dif)}%`], Number(b.mediana) ? ['Renda mediana', fmtBRL(b.mediana)] : null, Number(b.pop) ? ['Moradores', milhar(b.pop), 1] : null] }) : ''}
    ${relConta({ titulo: 'Fazer tudo a pé', valor: a.walk.score, un: ' de 100', linhas: [b.st ? [ark3dEsc(b.st), `${b.st_min ? `${b.st_min} min` : ''}${st ? ` (${st})` : ''}`] : null, verts ? ['Torres no bairro', verts] : null, vac !== null ? ['Imóveis vagos', `${V(vac)}%`] : null, b.luos ? ['Zoneamento', ark3dEsc(b.luos)] : null, todos.includes(b) ? ['Alagamento', flood === 0 ? 'risco baixo' : flood === 1 ? 'atenção nos pontos baixos' : 'alerta em chuva forte', 1] : null] })}
  </div>`;
  if (typeof refreshArkDoorToDoorFromMap === 'function') refreshArkDoorToDoorFromMap();
}
