/* ============ ARK EM QUADRADINHOS ============
   Desenhos feitos de quadrados. Cada quadrado carrega um dado: um pedaço da cidade, R$ 500 do m²,
   1% do preço ou R$ 100 de alta. */

const ARK_PX = { tinta: '#1F1F1F', creme: '#FFF8E0', claro: '#FFE9A8', rampa: ['#FFD900', '#FFAF00', '#FF8205', '#FA500F', '#E10500'] };

/* Santo André em 30 x 34 quadradinhos: cada um pertence ao bairro que ocupa a maior parte dele */
const ARK_PX_MAPA = {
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

function arkPxCaminho(cels) {
  return cels.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('');
}

function arkPxSvg(w, h, camadas, rotulo, estilo = '') {
  return `<svg viewBox="0 0 ${w} ${h}" ${rotulo ? `role="img" aria-label="${ArkRegras.escapar(rotulo)}"` : 'aria-hidden="true"'} shape-rendering="crispEdges" preserveAspectRatio="xMidYMax slice" style="display:block;${estilo}">`
    + camadas.filter(([, c]) => c.length).map(([cor, c]) => `<path fill="${cor}" d="${arkPxCaminho(c)}"/>`).join('') + '</svg>';
}

function arkPxCorPreco(p) {
  const r = ARK_PX.rampa;
  return p < 5300 ? ARK_PX.claro : p < 6000 ? r[0] : p < 6700 ? r[1] : p < 7600 ? r[2] : p < 9000 ? r[3] : r[4];
}

function arkPxLogo(larg = 35) {
  const r = ARK_PX.rampa;
  return arkPxSvg(7, 4, [[r[1], [[3, 0]]], [r[2], [[2, 1], [3, 1], [4, 1]]], [r[3], [1, 2, 3, 4, 5].map(x => [x, 2])], [r[4], [0, 1, 2, 3, 4, 5, 6].map(x => [x, 3])]], '', `width:${larg}px;height:${larg * 4 / 7}px;flex:none`);
}

/* Prédio ilustrativo: o nome do imóvel define sempre o mesmo desenho */
function arkPxPredio(nome, estilo) {
  let s = 7;
  for (const ch of String(nome || 'ark')) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const sorteio = n => { s = (s * 1103515245 + 12345) >>> 0; return (s >>> 16) % n; };
  const W = 24, H = 14, r = ARK_PX.rampa, ceu = [[], [], [], []], predio = [], janela = [];
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
    const yy = y + (Math.floor(x / 3) % 2);
    ceu[yy < 4 ? 0 : yy < 8 ? 1 : yy < 11 ? 2 : 3].push([x, y]);
  }
  // Quatro composições de quarteirão; altura e largura variam dentro de cada uma
  const torres = [
    [[1, 4 + sorteio(2), 7 + sorteio(4)], [8, 7, 1 + sorteio(3)], [18, 4, 6 + sorteio(4)]],
    [[4, 5, 3 + sorteio(3)], [11, 7, 1 + sorteio(4)]],
    [[2, 7, 1 + sorteio(3)], [11, 5, 5 + sorteio(4)], [18, 5, 8 + sorteio(3)]],
    [[3, 5, 6 + sorteio(4)], [10, 5, 3 + sorteio(3)], [15, 7, 1 + sorteio(2)]],
  ][sorteio(4)];
  const ocupado = x => Math.min(H, ...torres.filter(t => x < t[0] + t[1] && x + 4 > t[0]).map(t => t[2]));
  const livre = [19, 18, 1, 13, 0].map(x => [x, ocupado(x)]).sort((a, b) => b[1] - a[1])[0];
  const sol = [livre[0], Math.max(0, Math.min(6, livre[1] - 5 + sorteio(2)))], disco = [];
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) if (!((x === 0 || x === 3) && (y === 0 || y === 3))) disco.push([sol[0] + x, sol[1] + y]);
  torres.forEach(([x0, w, topo]) => {
    for (let x = x0; x < x0 + w && x < W; x++) for (let y = topo; y < H; y++) {
      const dentro = x > x0 && x < x0 + w - 1 && (x - x0) % 2 === 1 && (y - topo) % 2 === 1 && y < H - 1;
      (dentro && sorteio(4) ? janela : predio).push([x, y]);
    }
  });
  return arkPxSvg(W, H, [[r[0], ceu[0]], [r[1], ceu[1]], [r[2], ceu[2]], [r[3], ceu[3]], [ARK_PX.creme, disco], [ARK_PX.tinta, predio], [r[0], janela]], '', estilo || 'width:100%;aspect-ratio:24/14');
}

function arkPxPoente(estilo) {
  const cores = [ARK_PX.creme, ...ARK_PX.rampa], cam = cores.map(c => [c, []]);
  for (let x = 0; x < 48; x++) for (let y = 0; y < 6; y++) cam[Math.max(0, Math.min(5, y + [0, 1, 0, -1, 1, 0, 0, 1][Math.floor(x / 2) % 8]))][1].push([x, y]);
  return arkPxSvg(48, 6, cam, '', estilo);
}

/* Coluna de gráfico feita de quadrados, de baixo para cima */
function arkPxColuna(x, base, larg, alt, cor) {
  const lado = 7, vao = 1.5, cols = Math.max(1, Math.floor((larg + vao) / (lado + vao))), lins = Math.max(1, Math.round(alt / (lado + vao)));
  let d = '';
  for (let l = 0; l < lins; l++) for (let c = 0; c < cols; c++) d += `M${(x + c * (lado + vao)).toFixed(1)} ${(base - l * (lado + vao) - lado).toFixed(1)}h${lado}v${lado}h-${lado}z`;
  return `<path d="${d}" fill="${cor}"/>`;
}

/* --- INÍCIO: mapa de preços --- */
function arkPxRenderMapa() {
  const el = document.getElementById('ark-px-mapa');
  if (!el || !DATA?.bairros) return;
  const formas = DATA.bairros.filter(b => ARK_PX_MAPA[b.slug]).map(b =>
    `<path d="${ARK_PX_MAPA[b.slug]}" fill="${arkPxCorPreco(b.pm2Ref || b.pm2)}" data-slug="${b.slug}" onclick="arkPxEscolher('${b.slug}')" onmouseenter="arkPxEscolher('${b.slug}')"><title>${ArkRegras.escapar(b.name)}</title></path>`).join('');
  el.innerHTML = `<svg viewBox="0 0 30 34" role="img" aria-label="Mapa de Santo André em quadradinhos. Quanto mais vermelho, mais caro o metro quadrado." shape-rendering="crispEdges">${formas}</svg><button type="button" id="ark-px-tag"></button>`;
  const vals = DATA.bairros.map(b => b.pm2Ref || b.pm2);
  const esc = document.getElementById('ark-px-escala');
  if (esc) {
    const mes = DATA.bairros.find(b => b.pm2Mes)?.pm2Mes || '';
    esc.innerHTML = `<div class="ark-px-rampa" aria-hidden="true">${[ARK_PX.claro, ...ARK_PX.rampa].map(c => `<span style="background:${c}"></span>`).join('')}</div>
      <div class="ark-px-entre"><span>${fmtBRL(Math.min(...vals))}/m²</span><span>${fmtBRL(Math.max(...vals))}/m²</span></div>
      <p>Preço pedido por bairro${mes ? ', ' + mes : ''}. Fonte: <a href="https://acorridadosbairros.com.br/sp/santo-andre/" target="_blank" rel="noopener">A Corrida dos Bairros</a>. Toque num quadradinho para ver o bairro.</p>`;
  }
  arkPxEscolher('jardim');
}

function arkPxEscolher(slug) {
  const b = DATA.bairros.find(x => x.slug === slug), tag = document.getElementById('ark-px-tag');
  if (!b || !tag) return;
  document.querySelectorAll('#ark-px-mapa path').forEach(p => p.classList.toggle('is-on', p.dataset.slug === slug));
  const cx = document.querySelector(`#ark-px-mapa path[data-slug="${slug}"]`).getBBox();
  tag.style.left = `${Math.min(62, Math.max(0, (cx.x + cx.width / 2) / 30 * 100))}%`;
  tag.style.top = `${Math.min(86, (cx.y + cx.height) / 34 * 100)}%`;
  tag.innerHTML = `<strong>${ArkRegras.escapar(b.name)}</strong><br>${fmtBRL(b.pm2Ref || b.pm2)}/m²<br><u>Ver bairro</u>`;
  tag.onclick = () => { enterDashboard(); selectBairro(slug); window.scrollTo(0, 0); };
}

/* --- ANÁLISE: três blocos em quadradinhos --- */
function arkPxGrade(total, cols, cor) {
  return `<div class="ark-px-grade" aria-hidden="true" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${Array.from({ length: total }, (_, i) => `<span style="background:${cor(i)}"></span>`).join('')}</div>`;
}

function arkPxBlocosImovel(e, b) {
  const r = ARK_PX.rampa, ref = Math.round(e.regMed || b.pm2Ref || b.pm2 || 0), pm2 = Math.round(e.pm2 || 0);
  if (!ref || !pm2) return '';
  const passo = Math.max(pm2, ref) > 24000 ? 1000 : 500, cols = 12;
  const nE = Math.max(1, Math.round(pm2 / passo)), nR = Math.max(1, Math.round(ref / passo)), tot = Math.ceil(Math.max(nE, nR) / cols) * cols;
  const dif = Math.round((pm2 / ref - 1) * 100);
  const titulo = Math.abs(dif) <= 3 ? 'O metro quadrado está na média da região' : `O metro quadrado está ${Math.abs(dif)}% ${dif > 0 ? 'acima' : 'abaixo'} da média da região`;
  const linha = (a, v) => `<div class="ark-px-linha"><span>${a}</span><strong>${v}</strong></div>`;
  const pct = Math.max(0, Math.min(100, Math.round(state.simEntradaPct ?? 20))), ent = Math.round(e.preco * pct / 100);

  let alta = '';
  const serie = (DATA.fipezap?.serie || []).filter(s => s[1] > 0).slice(-24);
  if (ArkRegras.ehSantoAndre(e.cidade) && serie.length === 24) {
    const v = serie.map(s => s[1]), base = Math.floor(Math.min(...v) / 100) * 100 - 400, H = Math.max(1, Math.round((Math.max(...v) - base) / 100)) + 1;
    const cam = r.map(c => [c, []]);
    v.forEach((p, x) => { for (let k = 0; k <= Math.round((p - base) / 100); k++) if (k < H) cam[Math.min(4, Math.floor(k / H * 5))][1].push([x, H - 1 - k]); });
    const sobe = Math.round((v[23] / v[0] - 1) * 100), mes = m => formatArkYmShort(m);
    alta = `<section class="ark-px-sec"><h2>O preço em Santo André ${sobe >= 0 ? 'subiu' : 'caiu'} ${Math.abs(sobe)}% em dois anos</h2>
      ${arkPxSvg(24, H, cam, 'Preço médio do metro quadrado em Santo André nos últimos 24 meses', `width:100%;aspect-ratio:24/${H}`)}
      <div class="ark-px-entre"><span>${mes(serie[0][0])}<br><strong>${fmtBRL(Math.round(v[0]))}/m²</strong></span><span style="text-align:right">${mes(serie[23][0])}<br><strong>${fmtBRL(Math.round(v[23]))}/m²</strong></span></div>
      <p>Índice FipeZAP. Cada quadradinho vale R$ 100, a partir de ${fmtBRL(base)}.</p></section>`;
  }
  return `<div id="ark-px-imovel">
    ${arkPxPredio(e.nome, 'width:100%;aspect-ratio:24/9')}
    <section class="ark-px-sec"><h2>${titulo}</h2>
      ${linha('Este imóvel', fmtBRL(pm2) + '/m²')}${arkPxGrade(tot, cols, i => i >= nE ? '#EFEAD8' : i >= nR ? r[4] : r[2])}
      ${linha('Média da região', fmtBRL(ref) + '/m²')}${arkPxGrade(tot, cols, i => i < nR ? r[2] : '#EFEAD8')}
      <p>Cada quadradinho vale cerca de ${fmtBRL(passo)}.${nE > nR ? ' Os vermelhos são o que passa da média.' : ''}</p></section>
    <section class="ark-px-sec is-creme"><h2>${pct ? `Do preço, ${pct}% saem do seu bolso na entrada` : 'Compra sem entrada'}</h2>
      ${arkPxGrade(100, 20, i => i < pct ? r[3] : '#FFE295')}
      <div class="ark-px-leg"><i style="background:${r[3]}"></i><span>Entrada</span><strong>${fmtBRL(ent)}</strong></div>
      <div class="ark-px-leg"><i style="background:#FFE295"></i><span>Financiado</span><strong>${fmtBRL(e.preco - ent)}</strong></div>
      <p>Cada quadradinho é 1% do preço. ITBI e cartório vêm por fora.</p></section>
    ${alta}</div>`;
}

function arkPxMontar() {
  document.querySelectorAll('[data-ark-px]').forEach(el => {
    const t = el.dataset.arkPx;
    el.innerHTML = t === 'logo' ? arkPxLogo() : arkPxPoente('width:100%;height:100%');
  });
}
