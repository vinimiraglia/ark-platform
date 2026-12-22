/* ============ VISUAL DA ARK ============
   Relevo animado de Santo André e gráficos da análise. */

// Rampa de preço: claro é barato, escuro é caro
const ARK_VIS = { claro: '#D5F3EC', rampa: ['#A9E6DA', '#6FD6C4', '#1FB39B', '#0B7F74', '#083F3E'] };

/* Santo André numa malha de 30 x 34 células: cada uma pertence ao bairro que ocupa a maior parte dele */
const ARK_VIS_MAPA = {
  'vila-metalurgica': 'M8 0h2v1h-2zM7 1h4v1h-4zM6 2h5v1h-5zM7 3h4v1h-4zM8 4h3v1h-3zM9 5h1v1h-1z',
  'vila-camilopolis': 'M11 0h2v1h-2zM11 1h2v1h-2zM11 2h2v1h-2zM11 3h2v1h-2zM11 4h1v1h-1z',
  'jardim-santo-antonio': 'M13 3h1v1h-1zM12 4h3v1h-3zM12 5h3v1h-3z',
  'vila-lucinda': 'M14 3h3v1h-3zM15 4h2v1h-2z',
  'parque-novo-oratorio': 'M20 3h2v1h-2zM19 4h3v1h-3zM19 5h3v1h-3zM19 6h3v1h-3zM20 7h3v1h-3zM20 8h3v1h-3z',
  'campestre': 'M5 4h2v1h-2zM5 5h2v1h-2zM5 6h3v1h-3zM5 7h4v1h-4zM4 8h5v1h-5zM4 9h4v1h-4zM5 10h2v1h-2z',
  'parque-oratorio': 'M17 4h2v1h-2zM16 5h3v1h-3zM16 6h3v1h-3zM17 7h1v1h-1z',
  'santa-terezinha': 'M9 6h2v1h-2zM9 7h2v1h-2zM10 8h1v1h-1zM10 9h1v1h-1z',
  'parque-das-nacoes': 'M11 6h3v1h-3zM11 7h6v1h-6zM11 8h6v1h-6z',
  'parque-erasmo-assuncao': 'M18 7h2v1h-2zM18 8h2v1h-2zM19 9h2v1h-2z',
  'parque-capuava': 'M23 7h1v1h-1zM23 8h1v1h-1zM22 9h2v1h-2zM22 10h2v1h-2zM22 11h1v1h-1z',
  'vila-curuca': 'M17 8h1v1h-1zM13 9h5v1h-5zM13 10h4v1h-4z',
  'jardim': 'M8 9h1v1h-1zM7 10h3v1h-3zM6 11h5v1h-5zM7 12h4v1h-4zM9 13h1v1h-1z',
  'parque-joao-ramalho': 'M18 9h1v1h-1zM17 10h4v1h-4zM17 11h4v1h-4zM17 12h3v1h-3z',
  'vila-palmares': 'M1 10h1v1h-1zM0 11h3v1h-3zM1 12h2v1h-2zM1 13h1v1h-1z',
  'parque-jacatuba': 'M13 11h4v1h-4zM14 12h2v1h-2z',
  'vila-guiomar': 'M5 12h2v1h-2zM5 13h3v1h-3zM4 14h4v1h-4z',
  'jardim-alzira-franco': 'M20 12h2v1h-2zM19 13h3v1h-3z',
  'centro': 'M10 13h3v1h-3zM10 14h4v1h-4zM12 15h2v1h-2zM13 16h1v1h-1z',
  'vila-bastos': 'M9 14h1v1h-1zM10 15h1v1h-1z',
  'jardim-bela-vista': 'M8 15h2v1h-2zM8 16h3v1h-3zM8 17h2v1h-2z',
  'casa-branca': 'M14 15h1v1h-1zM14 16h2v1h-2z',
  'vila-valparaiso': 'M5 16h2v1h-2zM5 17h3v1h-3zM5 18h2v1h-2z',
  'vila-assuncao': 'M11 16h2v1h-2zM10 17h4v1h-4zM11 18h2v1h-2zM11 19h2v1h-2zM11 20h2v1h-2zM11 21h1v1h-1z',
  'vila-alzira': 'M14 17h1v1h-1zM13 18h3v1h-3zM13 19h2v1h-2zM13 20h2v1h-2zM12 21h2v1h-2zM12 22h1v1h-1z',
  'vila-homero-thon': 'M18 17h3v1h-3zM20 18h1v1h-1z',
  'parque-marajoara': 'M21 17h4v1h-4zM21 18h4v1h-4zM23 19h1v1h-1z',
  'vila-floresta': 'M7 18h1v1h-1zM4 19h4v1h-4zM5 20h1v1h-1z',
  'vila-gilda': 'M8 18h2v1h-2zM8 19h1v1h-1zM8 20h1v1h-1z',
  'vila-humaita': 'M19 18h1v1h-1zM18 19h2v1h-2zM18 20h3v1h-3z',
  'paraiso': 'M9 19h2v1h-2zM9 20h1v1h-1z',
  'vila-pires': 'M15 19h2v1h-2zM15 20h3v1h-3zM16 21h3v1h-3zM16 22h2v1h-2z',
  'cidade-sao-jorge': 'M24 19h2v1h-2zM24 20h3v1h-3zM25 21h1v1h-1z',
  'vila-scarpelli': 'M6 20h1v1h-1zM5 21h3v1h-3zM5 22h2v1h-2z',
  'jardim-stella': 'M8 21h2v1h-2zM7 22h3v1h-3zM7 23h3v1h-3zM8 24h1v1h-1z',
  'vila-helena': 'M14 21h2v1h-2zM14 22h2v1h-2zM15 23h2v1h-2z',
  'vila-linda': 'M13 22h1v1h-1zM12 23h3v1h-3zM12 24h4v1h-4zM12 25h2v1h-2z',
  'jardim-cristiane': 'M10 23h2v1h-2zM9 24h3v1h-3zM11 25h1v1h-1z',
  'jardim-ipanema': 'M18 23h3v1h-3zM18 24h3v1h-3zM19 25h1v1h-1z',
  'jardim-do-estadio': 'M14 25h3v1h-3zM14 26h3v1h-3zM14 27h2v1h-2zM14 28h1v1h-1z',
  'condominio-maracana': 'M21 25h3v1h-3zM21 26h3v1h-3zM22 27h1v1h-1z',
  'jardim-las-vegas': 'M10 26h2v1h-2zM9 27h3v1h-3zM10 28h3v1h-3zM11 29h1v1h-1z',
  'jardim-alvorada': 'M12 26h2v1h-2zM12 27h2v1h-2zM13 28h1v1h-1z',
  'jardim-telles-de-menezes': 'M17 26h1v1h-1zM16 27h2v1h-2zM17 28h1v1h-1z',
  'vila-suica': 'M20 26h1v1h-1zM19 27h3v1h-3zM19 28h1v1h-1z',
  'jardim-santa-cristina': 'M15 28h2v1h-2zM14 29h2v1h-2z',
  'jardim-santo-andre-cdhu': 'M21 28h1v1h-1zM20 29h2v1h-2zM20 30h2v1h-2zM20 31h3v1h-3zM21 32h2v1h-2zM21 33h2v1h-2z',
  'jardim-santo-andre': 'M19 29h1v1h-1zM19 30h1v1h-1zM20 32h1v1h-1z',
  'sitio-dos-vianas': 'M15 30h1v1h-1zM15 31h2v1h-2zM15 32h1v1h-1z',
  'vila-joao-ramalho': 'M19 31h1v1h-1zM18 32h2v1h-2zM17 33h2v1h-2z',
  'jardim-cipreste': 'M14 32h1v1h-1zM14 33h3v1h-3z'
};

function arkVisCorPreco(p) {
  const r = ARK_VIS.rampa;
  return p < 5300 ? ARK_VIS.claro : p < 6000 ? r[0] : p < 6700 ? r[1] : p < 7600 ? r[2] : p < 9000 ? r[3] : r[4];
}

function arkVisLogo(larg = 24) {
  return `<svg viewBox="0 0 18 16" width="${larg}" height="${Math.round(larg * 16 / 18)}" aria-hidden="true" style="display:block;flex:none"><path d="M9 0l9 16H0z" fill="currentColor"/></svg>`;
}

/* Relevo ilustrativo dos cartões: o nome do imóvel define sempre o mesmo desenho */
function arkVisRelevo(nome, estilo = 'width:100%;aspect-ratio:16/10') {
  let s = 7;
  for (const ch of String(nome || 'ark')) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const sorteio = () => { s = (s * 1103515245 + 12345) >>> 0; return (s >>> 16) / 65536; };
  const W = 320, H = 200, picos = Array.from({ length: 4 }, () => [30 + sorteio() * 260, .15 + sorteio() * .8, 22 + sorteio() * 40, 26 + sorteio() * 62]);
  let linhas = '', pontos = '';
  for (let l = 0; l < 17; l++) {
    const p = l / 16, y0 = 62 + p * 132;
    let d = '';
    for (let x = 0; x <= W; x += 8) {
      let h = Math.sin(x / 34 + l * .7) * 2;
      for (const [cx, cl, larg, alt] of picos) h += alt * Math.exp(-(((x - cx) / larg) ** 2) - (((p - cl) / .2) ** 2));
      const y = y0 - h;
      d += `${x ? 'L' : 'M'}${x} ${y.toFixed(1)}`;
      if (h > 16 && (x / 8 + l) % 2 === 0) pontos += `M${x - 1} ${(y - 1).toFixed(1)}h2v2h-2z`;
    }
    linhas += `<path d="${d}L${W} ${H + 4}L0 ${H + 4}z" fill="#050B0C" stroke="#2BC4B0" stroke-opacity="${(.25 + p * .6).toFixed(2)}"/>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="display:block;background:#050B0C;${estilo}">${linhas}<path d="${pontos}" fill="#7CF29A"/></svg>`;
}

function arkVisColuna(x, base, larg, alt, cor) {
  return `<rect x="${x.toFixed(1)}" y="${(base - alt).toFixed(1)}" width="${larg.toFixed(1)}" height="${alt.toFixed(1)}" rx="4" fill="${cor}"/>`;
}

/* --- INÍCIO: relevo de Santo André ---
   A altura de cada ponto é o preço pedido do m² no bairro. Em volta da cidade, um mar que ondula. */
const arkVisCena = { bairro: null, giro: .55, alvo: .55, t: 0, raf: 0, pontos: [] };

function arkVisMalha() {
  const F = 2, M = 16, W = (30 + M * 2) * F, H = (34 + M * 2) * F, dono = new Array(W * H).fill(null), alt = new Float32Array(W * H);
  const precos = DATA.bairros.map(b => b.pm2Ref || b.pm2), min = Math.min(...precos), max = Math.max(...precos);
  for (const b of DATA.bairros) {
    const v = .18 + ((b.pm2Ref || b.pm2) - min) / (max - min || 1) * .82;
    for (const m of (ARK_VIS_MAPA[b.slug] || '').matchAll(/M(\d+) (\d+)h(\d+)/g)) {
      for (let x = (+m[1] + M) * F; x < (+m[1] + +m[3] + M) * F; x++) for (let y = (+m[2] + M) * F; y < (+m[2] + 1 + M) * F; y++) { dono[y * W + x] = b.slug; alt[y * W + x] = v; }
    }
  }
  // Suaviza as divisas para o relevo não virar degrau
  for (let k = 0; k < 2; k++) {
    const a = alt.slice();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; alt[i] = (a[i] * 4 + a[i - 1] + a[i + 1] + a[i - W] + a[i + W]) / 8; }
  }
  return { W, H, dono, alt };
}

function arkVisDesenhar() {
  const cv = document.querySelector('#ark-vis-mapa canvas'), c = arkVisCena, m = c.malha;
  if (!cv || !m) return;
  const g = cv.getContext('2d'), k = cv.width / cv.clientWidth, w = cv.clientWidth, h = cv.clientHeight;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.fillStyle = '#050B0C'; g.fillRect(0, 0, w, h);
  const cos = Math.cos(c.giro), sen = Math.sin(c.giro), esc = Math.max(Math.min(w * 1.55, h * 2.5), w * .95), px = new Float32Array(m.W * m.H), py = new Float32Array(m.W * m.H), crista = new Float32Array(m.W * m.H);
  c.pontos = [];
  for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) {
    const i = y * m.W + x, u = (x - m.W / 2) / m.H, v = (y - m.H / 2) / m.H, d = Math.hypot(u, v);
    const X = u * cos - v * sen, Z = u * sen + v * cos;
    const onda = Math.sin(d * 24 - c.t * 1.4) * .009 + Math.sin(u * 15 + v * 6 + c.t) * .007 + Math.max(0, d - .3) * .16 * (1 + Math.sin(u * 8 - v * 5 + c.t * .5));
    const alt = m.dono[i] ? m.alt[i] * .17 : onda;
    crista[i] = onda;
    const f = 1.5 / (1.5 - Z * .75);
    px[i] = w / 2 + X * esc * f; py[i] = h * .6 + (Z * .52 - alt) * esc * f * .92;
  }
  // Quatro traços por quadro: mar, crista das ondas, cidade e bairro escolhido
  const lotes = [[], [], [], []], terra = i => m.dono[i] !== null, on = i => c.bairro && m.dono[i] === c.bairro;
  const liga = (a, b) => {
    if ((px[a] < 0 && px[b] < 0) || (px[a] > w && px[b] > w) || (py[a] > h && py[b] > h)) return;
    lotes[on(a) && on(b) ? 3 : terra(a) || terra(b) ? 2 : crista[a] > .05 ? 1 : 0].push(a, b);
  };
  for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) {
    const i = y * m.W + x;
    // No mar basta uma linha a cada duas
    if (x + 1 < m.W && (y % 2 === 0 || terra(i) || terra(i + 1))) liga(i, i + 1);
    if (y + 1 < m.H && (x % 2 === 0 || terra(i) || terra(i + m.W))) liga(i, i + m.W);
  }
  [['rgba(36,142,150,.38)', .6], ['rgba(64,214,232,.6)', .7], ['rgba(43,196,176,.6)', .7], ['#FFFFFF', 1.3]].forEach(([cor, larg], n) => {
    g.beginPath();
    for (let q = 0; q < lotes[n].length; q += 2) { g.moveTo(px[lotes[n][q]], py[lotes[n][q]]); g.lineTo(px[lotes[n][q + 1]], py[lotes[n][q + 1]]); }
    g.strokeStyle = cor; g.lineWidth = larg; g.stroke();
  });
  let topo = null;
  for (let i = 0; i < px.length; i++) if (terra(i)) {
    c.pontos.push(i);
    const r = on(i) ? 2.6 : 1 + m.alt[i] * 1.5;
    g.fillStyle = on(i) ? '#FFFFFF' : `rgba(124,242,154,${(.3 + m.alt[i] * .7).toFixed(2)})`;
    g.fillRect(px[i] - r / 2, py[i] - r / 2, r, r);
    if (on(i) && (!topo || py[i] < topo[1])) topo = [px[i], py[i]];
  }
  c.px = px; c.py = py;
  const tag = document.getElementById('ark-vis-tag');
  if (topo && tag) {
    const tw = tag.offsetWidth, th = tag.offsetHeight, tx = Math.max(12, Math.min(w - tw - 12, topo[0] - tw / 2)), ty = Math.max(12, topo[1] - th - 26);
    tag.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px)`;
    if (ty + th < topo[1]) { g.beginPath(); g.moveTo(topo[0], topo[1] - 2); g.lineTo(topo[0], ty + th); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1; g.stroke(); }
  }
}

function arkVisRenderMapa() {
  const el = document.getElementById('ark-vis-mapa');
  if (!el || !DATA?.bairros) return;
  const c = arkVisCena, parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  c.malha = c.malha || arkVisMalha();
  if (!el.querySelector('canvas')) {
    el.innerHTML = '<canvas role="img" aria-label="Relevo de Santo André. Quanto mais alto o bairro, mais caro o metro quadrado."></canvas><button type="button" id="ark-vis-tag"></button>';
    const cv = el.querySelector('canvas');
    const ajustar = () => { const k = Math.min(2, devicePixelRatio || 1); if (!cv.clientWidth) return; cv.width = Math.round(cv.clientWidth * k); cv.height = Math.round(cv.clientHeight * k); arkVisDesenhar(); };
    new ResizeObserver(ajustar).observe(cv);
    const perto = ev => {
      const r = cv.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      let melhor = null, dist = 900;
      for (const i of c.pontos) { const d = (c.px[i] - x) ** 2 + (c.py[i] - y) ** 2; if (d < dist) { dist = d; melhor = c.malha.dono[i]; } }
      if (melhor && melhor !== c.bairro) arkVisEscolher(melhor);
    };
    cv.addEventListener('click', perto);
    cv.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse') perto(ev); });
    let antes = 0;
    const passo = agora => {
      c.raf = requestAnimationFrame(passo);
      if (agora - antes < 40) return;
      const dt = Math.min(.1, (agora - antes) / 1000); antes = agora;
      c.t += dt; c.giro = .5 + Math.sin(c.t * .12) * .22;
      arkVisDesenhar();
    };
    // Só anima enquanto está na tela
    new IntersectionObserver(([e]) => {
      cancelAnimationFrame(c.raf);
      if (e.isIntersecting && !parado) c.raf = requestAnimationFrame(passo);
    }).observe(cv);
  }
  const vals = DATA.bairros.map(b => b.pm2Ref || b.pm2), esc = document.getElementById('ark-vis-escala');
  if (esc) {
    const mes = DATA.bairros.find(b => b.pm2Mes)?.pm2Mes || '';
    esc.innerHTML = `Santo André em relevo: quanto mais alto o bairro, mais caro o metro quadrado, de ${fmtBRL(Math.min(...vals))} a ${fmtBRL(Math.max(...vals))}. Toque para escolher um bairro. Preço pedido${mes ? ', ' + mes : ''}. Fonte: <a href="https://acorridadosbairros.com.br/sp/santo-andre/" target="_blank" rel="noopener">A Corrida dos Bairros</a>.`;
  }
  arkVisEscolher(c.bairro || 'jardim');
}

function arkVisEscolher(slug) {
  const b = DATA.bairros.find(x => x.slug === slug), tag = document.getElementById('ark-vis-tag');
  if (!b || !tag) return;
  arkVisCena.bairro = slug;
  tag.innerHTML = `<strong>${ArkRegras.escapar(b.name)}</strong><span>${fmtBRL(b.pm2Ref || b.pm2)}/m²</span><u>Ver bairro</u>`;
  tag.onclick = () => { enterDashboard(); selectBairro(slug); window.scrollTo(0, 0); };
  arkVisDesenhar();
}

/* --- ANÁLISE: três gráficos --- */
function arkVisLinhaTempo(v) {
  const W = 600, H = 220, min = Math.min(...v), max = Math.max(...v), y = p => 14 + (1 - (p - min) / (max - min || 1)) * (H - 40), x = i => 8 + i / (v.length - 1) * (W - 16);
  const d = v.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p).toFixed(1)}`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Preço médio do metro quadrado em Santo André nos últimos 24 meses" style="display:block;width:100%">
    <path d="${d}L${x(v.length - 1)} ${H}L${x(0)} ${H}z" fill="${ARK_VIS.claro}" opacity=".6"/><path d="${d}" fill="none" stroke="${ARK_VIS.rampa[3]}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(v.length - 1)}" cy="${y(v[v.length - 1])}" r="6" fill="#000"/></svg>`;
}

function arkVisBlocosImovel(e, b) {
  const r = ARK_VIS.rampa, ref = Math.round(e.regMed || b.pm2Ref || b.pm2 || 0), pm2 = Math.round(e.pm2 || 0);
  if (!ref || !pm2) return '';
  const dif = Math.round((pm2 / ref - 1) * 100), topo = Math.max(pm2, ref);
  const titulo = Math.abs(dif) <= 3 ? 'O metro quadrado está na média da região' : `O metro quadrado está ${Math.abs(dif)}% ${dif > 0 ? 'acima' : 'abaixo'} da média da região`;
  const barra = (a, v, cor) => `<div class="ark-vis-linha"><span>${a}</span><strong>${fmtBRL(v)}/m²</strong></div><div class="ark-vis-barra" aria-hidden="true"><i style="width:${(v / topo * 100).toFixed(1)}%;background:${cor}"></i></div>`;
  const pct = Math.max(0, Math.min(100, Math.round(state.simEntradaPct ?? 20))), ent = Math.round(e.preco * pct / 100);
  let alta = '';
  const serie = (DATA.fipezap?.serie || []).filter(s => s[1] > 0).slice(-24);
  if (ArkRegras.ehSantoAndre(e.cidade) && serie.length === 24) {
    const v = serie.map(s => s[1]), sobe = Math.round((v[23] / v[0] - 1) * 100), mes = m => formatArkYmShort(m);
    alta = `<section class="ark-vis-sec"><h2>O preço em Santo André ${sobe >= 0 ? 'subiu' : 'caiu'} ${Math.abs(sobe)}% em dois anos</h2>
      ${arkVisLinhaTempo(v)}
      <div class="ark-vis-entre"><span>${mes(serie[0][0])}<br><strong>${fmtBRL(Math.round(v[0]))}/m²</strong></span><span style="text-align:right">${mes(serie[23][0])}<br><strong>${fmtBRL(Math.round(v[23]))}/m²</strong></span></div>
      <p>Índice FipeZAP. A escala começa no menor valor do período.</p></section>`;
  }
  return `<div id="ark-vis-imovel">
    <section class="ark-vis-sec"><h2>${titulo}</h2>
      ${barra('Este imóvel', pm2, '#000000')}${barra('Média da região', ref, r[2])}</section>
    <section class="ark-vis-sec"><h2>${pct ? `Do preço, ${pct}% saem do seu bolso na entrada` : 'Compra sem entrada'}</h2>
      <div class="ark-vis-barra is-alta" aria-hidden="true"><i style="width:${pct}%;background:${r[3]}"></i></div>
      <div class="ark-vis-leg"><i style="background:${r[3]}"></i><span>Entrada</span><strong>${fmtBRL(ent)}</strong></div>
      <div class="ark-vis-leg"><i style="background:#E5E5E5"></i><span>Financiado</span><strong>${fmtBRL(e.preco - ent)}</strong></div>
      <p>ITBI e cartório vêm por fora.</p></section>
    ${alta}</div>`;
}

function arkVisMontar() {
  document.querySelectorAll('[data-ark-vis="logo"]').forEach(el => { el.innerHTML = arkVisLogo(); });
}
