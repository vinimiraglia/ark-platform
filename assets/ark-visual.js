/* ============ VISUAL DA ARK ============
   Ilustrações dos itens analisados e abertura da tela inicial. */

// Rampa de preço: claro é barato, intenso é caro (Paleta PORTO ROCHA · Nike Run)
const ARK_VIS = { claro: '#E6E3DA', rampa: ['#D2FF00', '#FFD426', '#FF8200', '#FE4100', '#111111'] };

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

/* ============ ILUSTRAÇÕES ============
   Linguagem visual PORTO ROCHA · Nike Run: malhas finas em preto, nós quadrados, blocos em Volt Yellow e Volt Orange.
   Cada item analisado tem a sua. No relatório elas recebem os números do imóvel. */
const VIS = { v: '#111111', l: '#D2FF00', c: '#FE4100' };
const arkVisSorte = s => () => { s = (s * 1103515245 + 12345) >>> 0; return (s >>> 16) / 65536; };
const arkVisNo = (x, y, l = 10) => `<rect class="no" x="${x - l / 2}" y="${y - l / 2}" width="${l}" height="${l}" fill="${VIS.v}"/>`;
const arkVisTraco = (d, op = 1, larg = 1, mais = '') => `<path d="${d}" fill="none" stroke="${VIS.v}" stroke-width="${larg}" stroke-opacity="${op}" ${mais}/>`;

function arkVisGrade(x, y, w, h, p) {
  let d = '';
  for (let a = 0; a <= w + .1; a += p) d += `M${x + a} ${y}v${h}`;
  for (let b = 0; b <= h + .1; b += p) d += `M${x} ${y + b}h${w}`;
  return d;
}
function arkVisPontos(n, semente, onde, t = 2.4) {
  const r = arkVisSorte(semente);
  let d = '';
  for (let i = 0; i < n; i++) { const [x, y] = onde(r); d += `M${x.toFixed(1)} ${y.toFixed(1)}h${t}v${t}h-${t}z`; }
  return `<path d="${d}" fill="${VIS.v}"/>`;
}
function arkVisQuadrados(cx, cy, de, ate, p) {
  let d = '';
  for (let s = de; s <= ate; s += p) d += `M${cx - s} ${cy - s}h${s * 2}v${s * 2}h${-s * 2}z`;
  return d;
}
const arkVisBloco = (x, y, w, h, cor) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${cor}"/>`;

/* Camadas de uma curva, do Volt Yellow ao Volt Orange */
function arkVisCamadas(topo, n, passo, base, x0, x1) {
  let s = '';
  for (let k = 0; k < n; k++) {
    const p = k / (n - 1), m = (a, b) => Math.round(a + (b - a) * p), cor = `rgb(${m(210, 254)},${m(255, 65)},${m(0, 0)})`;
    let d = '';
    for (let x = x0; x <= x1; x += 8) d += `${x === x0 ? 'M' : 'L'}${x} ${(topo(x) + k * passo + Math.sin(x / 38 + k * .9) * Math.min(k, 6) * 1.6).toFixed(1)}`;
    s += `<path d="${d}L${x1} ${base}L${x0} ${base}z" fill="${cor}" stroke="${VIS.v}" stroke-opacity="${k ? .38 : 1}" stroke-width="${k ? 1 : 3}"/>`;
  }
  return s;
}

const ARK_VIS_FIGURAS = {
  // Preço justo: dois quadrados que não se alinham, o pedido e o justo
  preco() {
    return arkVisTraco(arkVisGrade(0, 0, 160, 320, 10), .55) + arkVisBloco(480, 0, 160, 160, VIS.l)
      + arkVisPontos(260, 5, r => [482 + r() * 154, 2 + r() * 154]) + arkVisTraco(arkVisGrade(480, 160, 160, 160, 32), .8)
      + arkVisBloco(160, 0, 320, 320, '#fff') + arkVisTraco(arkVisQuadrados(320, 160, 14, 158, 6), .55)
      + `<g class="gira">${arkVisTraco(arkVisQuadrados(320, 160, 14, 134, 6), .5)}</g>`
      + arkVisPontos(520, 9, r => { const a = (r() * 2 - 1) * 150, b = (r() + r() + r() - 1.5) * 13; return r() < .5 ? [320 + a, 160 + b] : [320 + b, 160 + a]; }, 2)
      + arkVisNo(160, 160) + arkVisNo(480, 160) + arkVisNo(320, 160, 14);
  },
  // Metro quadrado do imóvel contra a média da região, em largura proporcional
  metro({ valor, media }) {
    const t = Math.max(valor, media), a = 600 * valor / t, b = 600 * media / t;
    let h = '', i = '';
    for (let x = 4; x < a; x += 5) h += `M${x} 64v84`;
    for (let x = -20; x < a - 24; x += 7) i += `M${Math.max(x, 0)} 148L${x + 24} 64`;
    return arkVisTraco(arkVisGrade(0, 0, 640, 320, 32), .28) + arkVisBloco(0, 64, a, 84, '#fff') + arkVisTraco(h, .9, 1.4) + arkVisTraco(i, .45)
      + arkVisTraco(`M0 64h${a}v84h${-a}`, 1, 1.5) + arkVisBloco(0, 176, b, 84, VIS.l) + arkVisPontos(Math.round(b * .55), 3, r => [r() * (b - 4), 178 + r() * 79])
      + arkVisTraco(`M0 176h${b}v84h${-b}`, 1, 1.5) + arkVisTraco(`M${b} 40V280`, 1, 1.5, 'stroke-dasharray="5 5"')
      + arkVisNo(a, 64) + arkVisNo(a, 148) + arkVisNo(b, 176) + arkVisNo(b, 260);
  },
  // Entrada: a parte em ciano é a porcentagem que sai do bolso
  custo({ pct = 20 } = {}) {
    const w = 640 * pct / 100;
    return arkVisTraco(arkVisGrade(0, 0, 640, 320, 8), .32) + arkVisBloco(0, 0, w, 320, VIS.c) + arkVisTraco(arkVisGrade(0, 0, w, 320, 32), .9)
      + arkVisTraco(`M${w} 0V320`, 1, 2) + arkVisPontos(300, 21, r => [w + r() * r() * 170, 40 + r() * 240])
      + arkVisNo(w, 60) + arkVisNo(w, 160, 14) + arkVisNo(w, 260);
  },
  // Região: o imóvel no centro e cada local na distância real
  regiao({ perto } = {}) {
    const lista = (perto && perto.length ? perto : [[300], [420], [520], [640], [760], [880], [1000], [560]]).slice(0, 12), max = Math.max(...lista.map(l => l[0]));
    let aneis = '', liga = '', nos = '';
    for (let r = 12; r <= 330; r += 9) aneis += `M${320 - r} 160a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;
    lista.forEach((l, i) => {
      const a = i * 2.399 + .5, d = 34 + l[0] / max * 78, x = +(320 + Math.cos(a) * d * 1.9).toFixed(1), y = +(160 + Math.sin(a) * d).toFixed(1);
      liga += `M320 160L${x} ${y}`; nos += arkVisNo(x, y, 11);
    });
    return arkVisBloco(0, 0, 150, 320, VIS.c) + arkVisTraco(arkVisGrade(0, 0, 150, 320, 30), .8) + arkVisBloco(150, 0, 340, 320, VIS.l)
      + arkVisPontos(620, 14, r => [152 + r() * 334, r() * 318]) + `<g class="pulsa">${arkVisTraco(aneis, .4)}</g>` + arkVisTraco(liga, 1, 2) + nos + arkVisNo(320, 160, 20);
  },
  // Valorização: a curva de cima é o índice; as camadas são só desenho
  valor({ serie } = {}) {
    const v = serie || [0, 1, 1.4, 1.2, 2.4, 3, 2.8, 4.2, 5, 4.8, 6.4, 7], mn = Math.min(...v), mx = Math.max(...v);
    const topo = x => { const q = x / 600 * (v.length - 1), i = Math.min(v.length - 2, Math.floor(q)), y = v[i] + (v[i + 1] - v[i]) * Math.min(1, q - i); return 220 - (y - mn) / (mx - mn || 1) * 150; };
    let l = '';
    for (let y = 10; y < 320; y += 10) l += `M0 ${y}H640`;
    return arkVisTraco(l, .35) + arkVisCamadas(topo, 11, 15, 330, 0, 600) + arkVisTraco('M600 0V320', 1, 1.5) + arkVisTraco(arkVisGrade(600, 0, 40, 320, 40), .8)
      + arkVisNo(0, topo(0), 12) + arkVisNo(600, topo(600), 16);
  },
  // Proposta: muitas linhas que se fecham em um ponto
  proposta() {
    let d = '', e = '';
    for (let i = 0; i <= 44; i++) { const y = i * 320 / 44; d += `M0 ${y.toFixed(1)}C200 ${y.toFixed(1)} 260 160 420 160`; }
    for (let i = 0; i <= 12; i++) e += `M420 160C500 160 520 ${40 + i * 20} 640 ${40 + i * 20}`;
    return arkVisBloco(0, 0, 110, 320, VIS.c) + arkVisBloco(530, 0, 110, 320, VIS.l) + arkVisTraco(d, .6) + arkVisTraco(e, .6)
      + arkVisPontos(300, 31, r => { const t = r(); return [180 + t * 240, 160 + (r() + r() - 1) * (1 - t) * 90]; }) + arkVisTraco('M110 0V320M530 0V320', 1, 1.5)
      + arkVisNo(110, 80) + arkVisNo(530, 240) + arkVisNo(420, 160, 20);
  },
  // Comparáveis: altura proporcional ao preço do m²; o limão é este imóvel
  comps({ lista }) {
    const mx = Math.max(...lista.map(l => l.v)), p = 640 / lista.length;
    return arkVisTraco(arkVisGrade(0, 0, 640, 320, 32), .28) + lista.map((l, i) => {
      const x = i * p + p * .16, w = p * .68, h = 210 * l.v / mx, y = 270 - h;
      let r = '';
      for (let b = y + 6; b < 270; b += 6) r += `M${x} ${b.toFixed(1)}h${w}`;
      return arkVisBloco(x, y, w, h, l.este ? VIS.l : '#fff') + (l.este ? arkVisPontos(Math.round(h), i + 2, q => [x + 1 + q() * (w - 5), y + 2 + q() * (h - 5)]) : arkVisTraco(r, .7))
        + arkVisTraco(`M${x} 270V${y}h${w}V270`, 1, 1.5) + arkVisNo(x, y, 9) + arkVisNo(x + w, y, 9);
    }).join('') + arkVisTraco('M0 270H640', 1, 1.5);
  },
  comparar() {
    return arkVisBloco(60, 50, 220, 220, VIS.c) + arkVisBloco(360, 50, 220, 220, VIS.l) + arkVisTraco(arkVisGrade(60, 50, 220, 220, 22), .8) + arkVisTraco(arkVisQuadrados(470, 160, 5, 110, 7), .8)
      + arkVisTraco('M0 160H640', 1, 1.5) + arkVisPontos(240, 8, r => [282 + r() * 76, 160 + (r() + r() - 1) * 40]) + [[60, 50], [280, 50], [60, 270], [280, 270], [360, 50], [580, 50], [360, 270], [580, 270], [320, 160]].map(q => arkVisNo(...q, 12)).join('');
  },
  // Notas por tópico: cada faixa vai até a nota
  nota({ notas } = {}) {
    const n = notas || [7, 5, 8, 6, 9, 7, 6, 8], p = 240 / n.length, mx = Math.max(...n);
    return arkVisTraco(arkVisGrade(0, 0, 640, 320, 64), .3) + n.map((v, i) => {
      const w = 64 * v * .97, y = 40 + i * p;
      let d = '';
      for (let k = 3; k < p - 6; k += 4) d += `M0 ${(y + k).toFixed(1)}H${w}`;
      return arkVisBloco(0, y + 2, w, p - 7, v === mx ? VIS.l : i % 2 ? '#fff' : VIS.c) + arkVisTraco(d, .75) + arkVisNo(w, y + p / 2 - 1.5, 11);
    }).join('');
  },
  // Saldo devedor ano a ano: hachura é o que já foi pago
  saldo({ anos = 30, juros = 10.26, sac = false } = {}) {
    const n = Math.max(2, Math.min(40, Math.round(anos))), i = Math.max(.01, juros) / 100, p = 640 / n;
    let s = arkVisTraco(arkVisGrade(0, 0, 640, 320, 8), .22), topo = '', h = '';
    for (let k = 0; k < n; k++) {
      const resta = sac ? 1 - k / n : ((1 + i) ** n - (1 + i) ** k) / ((1 + i) ** n - 1), y = 270 - 215 * resta, x = k * p;
      s += arkVisBloco(x, y, p, 270 - y, VIS.c); topo += `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}h${p.toFixed(1)}`; h += `M${x.toFixed(1)} 270V${y.toFixed(1)}`;
    }
    return s + arkVisTraco(h, .8) + arkVisTraco(topo + 'V270M0 270H640', 1, 2) + arkVisNo(0, 55, 14) + arkVisNo(640, 270, 14);
  },
  // Riscos: pontos soltos em volta e um foco
  risco() {
    return arkVisTraco(arkVisGrade(0, 0, 640, 320, 40), .75) + arkVisBloco(360, 80, 120, 120, VIS.l) + arkVisBloco(120, 160, 80, 80, VIS.c)
      + arkVisPontos(900, 77, r => [420 + (r() + r() + r() - 1.5) * 260, 140 + (r() + r() + r() - 1.5) * 190]) + arkVisTraco('M360 80h120v120h-120zM120 160h80v80h-80z', 1, 1.5)
      + [[360, 80], [480, 80], [360, 200], [480, 200], [120, 160], [200, 240]].map(q => arkVisNo(...q, 12)).join('');
  },
  // Visita: a planta do imóvel
  visita() {
    return arkVisTraco(arkVisGrade(0, 0, 640, 320, 16), .22) + arkVisBloco(128, 48, 384, 224, '#fff') + arkVisBloco(128, 48, 160, 112, VIS.l) + arkVisBloco(384, 160, 128, 112, VIS.c)
      + arkVisPontos(150, 4, r => [130 + r() * 154, 50 + r() * 106]) + arkVisTraco(arkVisGrade(384, 160, 128, 112, 16), .7)
      + arkVisTraco('M128 48h384v224h-384zM288 48v72M288 160H128M288 160v40M288 240v32M384 48v56M384 144v128M384 160h128', 1, 3)
      + arkVisTraco('M288 120a40 40 0 0 1 40 40h-40M288 200a40 40 0 0 0 40 40h-40M384 104a40 40 0 0 0-40 40h40', .9, 1.2)
      + [[128, 48], [512, 48], [128, 272], [512, 272], [288, 160], [384, 160]].map(q => arkVisNo(...q, 12)).join('');
  },
  // Custo do mês: cada faixa tem a largura da sua parte
  mensal({ partes }) {
    const t = partes.reduce((s, v) => s + v, 0) || 1; let x = 0;
    return partes.map((v, i) => {
      const w = 640 * v / t, a = x; x += w;
      return (i === 0 ? arkVisBloco(a, 0, w, 320, VIS.c) + arkVisTraco(arkVisGrade(a, 0, w, 320, 32), .8) : i === 1 ? arkVisBloco(a, 0, w, 320, VIS.l) + arkVisPontos(Math.round(w * 1.3), 12, r => [a + 1 + r() * Math.max(1, w - 4), r() * 316]) : arkVisTraco(arkVisGrade(a, 0, w, 320, 8), .55))
        + arkVisTraco(`M${a.toFixed(1)} 0V320`, i ? 1 : 0, 2) + (i ? arkVisNo(a, 90 + i * 70, 13) : '');
    }).join('');
  },
  // Faixa justa em limão; as linhas são a abertura, o preço justo e o pedido
  faixa({ min, max, alvo, pedido, abre }) {
    const v = [min, max, alvo, pedido, abre], a = Math.min(...v), b = Math.max(...v), X = q => 70 + (q - a) / (b - a || 1) * 500, l = X(min), w = Math.max(6, X(max) - l);
    return arkVisTraco(arkVisGrade(0, 0, 640, 320, 16), .24) + arkVisBloco(l, 60, w, 200, VIS.l) + arkVisPontos(Math.round(w * 1.4), 19, r => [l + 1 + r() * (w - 4), 62 + r() * 194]) + arkVisTraco(`M${l} 60h${w}v200h${-w}z`, 1, 1.5)
      + arkVisTraco('M0 160H640', 1, 1.5) + arkVisTraco(`M${X(abre)} 60V260`, .9, 1.5, 'stroke-dasharray="5 5"') + arkVisTraco(`M${X(pedido)} 0V320`, 1, 2) + arkVisNo(X(abre), 160, 12) + arkVisNo(X(pedido), 160, 16)
      + arkVisTraco(arkVisQuadrados(X(alvo), 160, 12, 48, 6), .8) + arkVisNo(X(alvo), 160, 18);
  },
  // Um mês de diárias: em limão, as noites ocupadas
  estadia({ pct = 60 } = {}) {
    const n = Math.round(30 * pct / 100); let s = '';
    for (let i = 0; i < 30; i++) { const x = (i % 10) * 64, y = Math.floor(i / 10) * 106.7; if (i < n) s += arkVisBloco(x, y, 64, 106.7, VIS.l) + arkVisPontos(26, i + 3, r => [x + 5 + r() * 52, y + 5 + r() * 94]); }
    return s + arkVisTraco(arkVisGrade(0, 0, 640, 320.1, 64).replace(/M0 \d+(\.\d+)?h640/g, '') + 'M0 106.7H640M0 213.4H640', 1, 1.5) + arkVisNo((n % 10) * 64, Math.floor(n / 10) * 106.7, 14);
  },
  // Documentos: folhas empilhadas e o selo
  papel() {
    const folha = (x, y, cor) => { let l = ''; for (let k = 26; k < 210; k += 12) l += `M${x + 20} ${y + k}h${k % 36 === 2 ? 90 : 150}`; return arkVisBloco(x, y, 190, 240, cor) + arkVisTraco(l, .6) + arkVisTraco(`M${x} ${y}h190v240h-190z`, 1, 1.5) + arkVisNo(x, y, 10) + arkVisNo(x + 190, y + 240, 10); };
    return arkVisTraco(arkVisGrade(0, 0, 640, 320, 32), .28) + folha(150, 24, VIS.c) + folha(215, 40, '#fff') + folha(280, 56, '#fff') + arkVisBloco(400, 200, 110, 80, VIS.l) + arkVisTraco(arkVisQuadrados(455, 240, 5, 34, 6), .9) + arkVisTraco('M400 200h110v80h-110z', 1, 1.5);
  }
};

function arkVisFig(tipo, dados, legenda = '') {
  const svg = `<svg viewBox="0 0 640 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${ARK_VIS_FIGURAS[tipo](dados)}</svg>`;
  return `<figure class="ark-vis-fig"><div class="ark-vis-quadro">${svg}</div>${legenda ? `<figcaption>${legenda}</figcaption>` : ''}</figure>`;
}

/* ============ BLOCOS DO RELATÓRIO ============
   Todo item do relatório usa estas peças: número grande, linhas finas e texto corrido. */
const relNum = (valor, un = '', id = '') => `<p class="rel-num"${id ? ` id="${id}"` : ''}>${valor}${un ? `<small>${un}</small>` : ''}</p>`;
const relLinhas = ls => `<dl class="rel-linhas">${ls.filter(Boolean).map(([k, v, forte]) => `<div${forte ? ' class="is-forte"' : ''}><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const relLista = (ls, cls = '') => `<ul class="rel-lista ${cls}">${ls.map(t => `<li>${t}</li>`).join('')}</ul>`;
const relOpcoes = (ls, rotulo) => `<div class="rel-opcoes" role="group" aria-label="${rotulo}">${ls.map(([t, acao, on]) => `<button type="button" class="${on ? 'is-active' : ''}" aria-pressed="${!!on}" onclick="${acao}">${t}</button>`).join('')}</div>`;
function relConta({ titulo, valor, un, id, linhas, texto, mais }) {
  return `<div class="rel-conta"><div><h3>${titulo}</h3>${valor ? relNum(valor, un, id) : ''}</div><div>${linhas ? relLinhas(linhas) : ''}${texto ? `<p>${texto}</p>` : ''}${mais || ''}</div></div>`;
}
function relCabeca(fig, titulo, sub) {
  return `<div class="ark-topic-header">${fig}<div><h2 class="ark-topic-title">${titulo}</h2>${sub ? `<p class="ark-topic-sub">${sub}</p>` : ''}</div></div>`;
}
/* Recorte quadrado do centro da ilustração, para listas */
const arkVisMini = (tipo, dados) => `<span class="rel-mini" aria-hidden="true"><svg viewBox="230 70 180 180">${ARK_VIS_FIGURAS[tipo](dados)}</svg></span>`;

/* Faixa de abertura do relatório e do painel: a mesma malha da tela inicial, em tira */
function arkVisFaixa() {
  return `<svg viewBox="0 0 1280 96" preserveAspectRatio="xMinYMid slice" aria-hidden="true">${arkVisTraco(arkVisGrade(0, 0, 96, 96, 8), .6)}${arkVisBloco(96, 0, 96, 96, VIS.c)}${arkVisTraco(arkVisGrade(96, 0, 96, 96, 24), .9)}
    ${arkVisTraco(arkVisQuadrados(240, 48, 4, 48, 4), .6)}${arkVisBloco(288, 0, 72, 96, VIS.l)}${arkVisPontos(150, 6, r => [290 + r() * 67, r() * 93])}
    ${arkVisCamadas(x => 40 - Math.sin((x - 360) / 60) * 22 - Math.sin((x - 360) / 23) * 5, 8, 9, 100, 360, 680)}${arkVisTraco(arkVisGrade(680, 0, 288, 96, 32), .8)}${arkVisBloco(968, 0, 96, 96, VIS.c)}
    ${arkVisTraco(arkVisGrade(968, 0, 96, 96, 12), .7)}${arkVisTraco(arkVisQuadrados(1112, 48, 4, 48, 4), .6)}${arkVisBloco(1160, 0, 120, 96, VIS.l)}${arkVisPontos(240, 16, r => [1162 + r() * 115, r() * 93])}
    ${arkVisTraco('M0 .5H1280M0 95.5H1280', 1)}${[96, 192, 240, 288, 360, 680, 968, 1112, 1160].map(x => arkVisNo(x, x === 240 || x === 1112 ? 48 : x % 192 ? 5 : 91)).join('')}</svg>`;
}

function arkVisColuna(x, base, larg, alt, cor) {
  return `<rect x="${x.toFixed(1)}" y="${(base - alt).toFixed(1)}" width="${larg.toFixed(1)}" height="${alt.toFixed(1)}" fill="${cor}"/>`;
}

/* ============ TELA INICIAL ============
   Malhas em volta e Santo André em camadas: quanto mais alto o bairro, mais caro o m². */
const arkVisCena = { bairro: null, t: 0, raf: 0, pontos: [] };
const ARK_VIS_F = 4, ARK_VIS_M = 2, ARK_VIS_NIVEIS = 14;

function arkVisTerreno() {
  const F = ARK_VIS_F, M = ARK_VIS_M, W = (30 + M * 2) * F, H = (34 + M * 2) * F;
  let alt = new Float32Array(W * H);
  const dono = new Array(W * H).fill(null), precos = DATA.bairros.map(b => b.pm2Ref || b.pm2), min = Math.min(...precos), max = Math.max(...precos);
  for (const b of DATA.bairros) {
    const v = .2 + ((b.pm2Ref || b.pm2) - min) / (max - min || 1) * .8;
    for (const m of (ARK_VIS_MAPA[b.slug] || '').matchAll(/M(\d+) (\d+)h(\d+)/g))
      for (let x = (+m[1] + M) * F; x < (+m[1] + +m[3] + M) * F; x++) for (let y = (+m[2] + M) * F; y < (+m[2] + 1 + M) * F; y++) { dono[y * W + x] = b.slug; alt[y * W + x] = v; }
  }
  for (let k = 0; k < 7; k++) {
    const a = alt; alt = new Float32Array(W * H);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; alt[i] = (a[i] * 2 + a[i - 1] + a[i + 1] + a[i - W] + a[i + W]) / 6; }
  }
  // Contorno de cada nível: uma forma cheia e a linha da borda
  const niveis = [];
  for (let n = 0; n < ARK_VIS_NIVEIS; n++) {
    const c = .09 + n / ARK_VIS_NIVEIS * .84, cheio = new Path2D(), borda = new Path2D();
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
      const v = [alt[y * W + x], alt[y * W + x + 1], alt[(y + 1) * W + x + 1], alt[(y + 1) * W + x]], q = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
      if (v[0] < c && v[1] < c && v[2] < c && v[3] < c) continue;
      const pts = [], corte = [];
      for (let k = 0; k < 4; k++) {
        const a = v[k], b = v[(k + 1) % 4], p = q[k], r = q[(k + 1) % 4];
        if (a >= c) pts.push(p);
        if ((a >= c) !== (b >= c)) { const f = (c - a) / (b - a), z = [p[0] + (r[0] - p[0]) * f, p[1] + (r[1] - p[1]) * f]; pts.push(z); corte.push(z); }
      }
      pts.forEach((p, k) => k ? cheio.lineTo(p[0], p[1]) : cheio.moveTo(p[0], p[1])); cheio.closePath();
      for (let k = 0; k + 1 < corte.length; k += 2) { borda.moveTo(...corte[k]); borda.lineTo(...corte[k + 1]); }
    }
    niveis.push([cheio, borda]);
  }
  const centro = {};
  for (let i = 0; i < dono.length; i += 1) if (dono[i]) { const o = centro[dono[i]] || (centro[dono[i]] = [0, 0, 0]); o[0] += i % W; o[1] += Math.floor(i / W); o[2]++; }
  for (const k in centro) {
    const [sx, sy, n] = centro[k]; let melhor = 1e9, r = 0;
    for (let i = 0; i < dono.length; i++) if (dono[i] === k) { const d = (i % W - sx / n) ** 2 + (Math.floor(i / W) - sy / n) ** 2; if (d < melhor) { melhor = d; r = i; } }
    centro[k] = r;
  }
  return { W, H, alt, dono, niveis, centro };
}

function arkVisDesenhar() {
  const cv = document.querySelector('#ark-vis-mapa canvas'), c = arkVisCena, m = c.malha;
  if (!cv || !m || !cv.clientWidth) return;
  const g = cv.getContext('2d'), k = cv.width / cv.clientWidth, w = cv.clientWidth, h = cv.clientHeight, cel = w < 700;
  const base = () => g.setTransform(k, 0, 0, k, 0, 0), V = a => `rgba(17,17,17,${a})`;
  base(); g.fillStyle = '#F1EFE8'; g.fillRect(0, 0, w, h); g.lineWidth = 1;
  const x1 = Math.round(w * (cel ? .13 : .16)), s = Math.round(cel ? w * .6 : Math.min(h * .8, w * .42)), x2 = x1 + s, y2 = s;
  const grade = (x, y, gw, gh, p, a) => {
    g.save(); g.beginPath(); g.rect(x, y, gw, gh); g.clip(); g.beginPath();
    for (let i = 0; i <= gw; i += p) { g.moveTo(x + i + .5, y); g.lineTo(x + i + .5, y + gh); }
    for (let i = 0; i <= gh; i += p) { g.moveTo(x, y + i + .5); g.lineTo(x + gw, y + i + .5); }
    g.strokeStyle = V(a); g.stroke(); g.restore();
  };
  const bloco = (x, y, bw, bh, cor) => { g.fillStyle = cor; g.fillRect(x, y, bw, bh); };
  grade(0, 0, x1, y2 * .66, cel ? 6 : 8, .22);
  bloco(0, y2 * .66, x1, y2 * .34, VIS.c); grade(0, y2 * .66, x1, y2 * .34, cel ? 16 : 28, .45);
  // Quadrados que giram uns sobre os outros
  g.save(); g.beginPath(); g.rect(x1, 0, s, s); g.clip(); g.translate(x1 + s / 2, s / 2);
  const p = cel ? 4 : 6;
  for (const giro of [0, .24 + Math.sin(c.t * .22) * .2]) {
    g.save(); g.rotate(giro); g.beginPath();
    for (let r = p * 2; r < s / 2 * (giro ? .84 : 1); r += p) g.rect(-r, -r, r * 2, r * 2);
    g.strokeStyle = V(.24); g.stroke(); g.restore();
  }
  g.fillStyle = VIS.v;
  const sorte = arkVisSorte(9), n = cel ? 620 : 1500;
  for (let i = 0; i < n; i++) {
    const a = (sorte() * 2 - 1), f = sorte() * 6.28, b = (sorte() + sorte() + sorte() - 1.5) * s * .05 * (1 + .25 * Math.sin(c.t * .9 + f)), q = a * s * .5 + Math.sin(c.t * .5 + f) * 3, t = cel ? 1.6 : 2;
    if (Math.abs(a) < .05) continue;
    sorte() < .5 ? g.fillRect(q, b, t, t) : g.fillRect(b, q, t, t);
  }
  g.restore();
  // Bloco Volt Yellow, malha larga e linhas
  const lw = Math.round(cel ? w - x2 : w * .13), lh = Math.round(s * .36);
  bloco(x2, 0, lw, lh, VIS.l); g.fillStyle = VIS.v;
  for (let i = 0, r = arkVisSorte(44); i < (cel ? 170 : 420); i++) { const f = r() * 6.28; g.fillRect(x2 + 3 + r() * (lw - 8) + Math.sin(c.t * .6 + f) * 1.5, 3 + r() * (lh - 8) + Math.cos(c.t * .5 + f) * 1.5, 2, 2); }
  if (!cel) grade(x2 + lw, 0, w - x2 - lw, lh, 40, .24);
  g.beginPath(); for (let y = lh; y < (cel ? h : h * .84); y += cel ? 8 : 10) { if (cel && y < y2) { g.moveTo(x2, y + .5); } else if (cel) g.moveTo(0, y + .5); else g.moveTo(x2, y + .5); g.lineTo(w, y + .5); } g.strokeStyle = V(.16); g.stroke();
  if (!cel) { grade(x1 + s * .55, y2, w * .3, h - y2, 40, .24); grade(0, y2, x1, h - y2, 40, .18); }
  g.beginPath(); g.moveTo(0, y2 + .5); g.lineTo(w, y2 + .5); g.moveTo(x1 + .5, 0); g.lineTo(x1 + .5, y2); g.moveTo(x2 + .5, 0); g.lineTo(x2 + .5, y2); g.moveTo(x2, lh + .5); g.lineTo(w, lh + .5); g.strokeStyle = VIS.v; g.lineWidth = 1.2; g.stroke();
  const no = (x, y, l = cel ? 8 : 12) => { g.fillStyle = VIS.v; g.fillRect(x - l / 2, y - l / 2, l, l); };
  [[x1, y2], [x2, y2], [x2, lh], [x2 + lw, lh], [x1 + s / 2, s / 2], [x1, y2 * .66]].forEach(q => no(...q));
  // Santo André em camadas: Off-White Bone -> Volt Yellow -> Volt Orange
  const e = (cel ? w * .92 : Math.min(w * .5, h * .92)) / m.H, cx = cel ? w * .5 : w * .76, cy = cel ? y2 + (h - y2) * .62 : h * .63, ang = -.62, sobe = (cel ? 6.2 : 9.5);
  const A = Math.cos(ang) * e, B = Math.sin(ang) * e, Y = .66, ox = m.W / 2, oy = m.H / 2;
  const pos = (x, y, z) => [cx + (x - ox) * A - (y - oy) * B, cy + ((x - ox) * B + (y - oy) * A) * Y - z];
  c.pos = pos; c.sobe = sobe;
  // O desenho da cidade é pesado: fica pronto em uma imagem e só é refeito quando o tamanho muda
  const chave = `${cv.width}x${cv.height}`;
  if (c.chave !== chave) {
    const [lx, ly] = [w * .5, h * .6], x0 = Math.max(0, cx - lx), y0 = Math.max(0, cy - ly), of = document.createElement('canvas');
    of.width = Math.ceil((w - x0) * k); of.height = Math.ceil((h - y0) * k);
    const o = of.getContext('2d'), tom = (a, b, f) => Math.round(a + (b - a) * f);
    for (let l = 0; l < m.niveis.length; l++) {
      const t = l / Math.max(1, m.niveis.length - 1);
      const cor = t < 0.48
        ? [tom(230, 210, t / 0.48), tom(226, 255, t / 0.48), tom(216, 0, t / 0.48)]
        : [tom(210, 254, (t - 0.48) / 0.52), tom(255, 65, (t - 0.48) / 0.52), 0];
      const ajusta = z => { const [tx, ty] = pos(0, 0, z); o.setTransform(k * A, k * B * Y, -k * B, k * A * Y, k * (tx - x0), k * (ty - y0)); };
      o.fillStyle = `rgb(${cor.map(v => Math.round(v * .68)).join()})`;
      for (let z = 0; z < sobe - 1; z += 2) { ajusta(l * sobe + z); o.fill(m.niveis[l][0]); }
      ajusta((l + 1) * sobe - 1); o.fillStyle = `rgb(${cor.join()})`; o.fill(m.niveis[l][0]);
      o.strokeStyle = V(.52); o.lineWidth = .8 / e; o.stroke(m.niveis[l][1]);
    }
    c.chave = chave; c.cidade = [of, x0, y0];
  }
  g.drawImage(c.cidade[0], c.cidade[1], c.cidade[2], c.cidade[0].width / k, c.cidade[0].height / k);
  base();
  // Bairro escolhido: um nó Volt Orange e a etiqueta
  const tag = document.getElementById('ark-vis-tag'), i = m.centro[c.bairro];
  if (i !== undefined && tag) {
    const [x, y] = pos(i % m.W, Math.floor(i / m.W), arkVisAltura(m.alt[i]) * sobe), tw = tag.offsetWidth, th = tag.offsetHeight;
    const tx = Math.max(10, Math.min(w - tw - 10, x - tw / 2)), ty = Math.max(10, Math.min(y - th - 34, (cel ? y2 + 14 : h)));
    if (y - ty - th > 6) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, ty + th); g.strokeStyle = '#000'; g.lineWidth = 1.6; g.stroke(); }
    g.fillStyle = '#000'; g.fillRect(x - 6, y - 6, 12, 12);
    g.fillStyle = '#FE4100'; g.fillRect(x - 3, y - 3, 6, 6);
    tag.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px)`;
  }
}
const arkVisAltura = v => Math.max(0, Math.min(ARK_VIS_NIVEIS, Math.floor((v - .09) / .84 * ARK_VIS_NIVEIS) + 1));

function arkVisRenderMapa() {
  const el = document.getElementById('ark-vis-mapa');
  if (!el || !DATA?.bairros) return;
  const c = arkVisCena, parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  c.malha = c.malha || arkVisTerreno();
  if (!el.querySelector('canvas')) {
    el.innerHTML = '<canvas role="img" aria-label="Santo André em camadas. Quanto mais alto o bairro, mais caro o metro quadrado."></canvas><button type="button" id="ark-vis-tag"></button>';
    const cv = el.querySelector('canvas');
    const ajustar = () => { const k = Math.min(2, devicePixelRatio || 1); if (!cv.clientWidth) return; cv.width = Math.round(cv.clientWidth * k); cv.height = Math.round(cv.clientHeight * k); arkVisDesenhar(); };
    new ResizeObserver(ajustar).observe(cv);
    const perto = ev => {
      const r = cv.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, m = c.malha;
      if (!c.pos) return;
      let melhor = null, frente = -1e9, dist = 900, vizinho = null;
      // Cada ponto é uma coluna, do topo até a base: vale a coluna mais à frente sob o dedo
      for (let i = 0; i < m.dono.length; i++) if (m.dono[i]) {
        const cx = i % m.W, cy = Math.floor(i / m.W), z = arkVisAltura(m.alt[i]) * c.sobe, [px, py] = c.pos(cx, cy, z), d = (px - x) ** 2 + (py - y) ** 2;
        if (Math.abs(px - x) < 2.5 && py <= y + 1.5 && y <= py + z && py + z > frente) { frente = py + z; melhor = m.dono[i]; }
        if (d < dist) { dist = d; vizinho = m.dono[i]; }
      }
      melhor = melhor || vizinho;
      if (melhor && melhor !== c.bairro) arkVisEscolher(melhor);
    };
    cv.addEventListener('click', perto);
    cv.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse') perto(ev); });
    let antes = 0;
    const passo = agora => {
      c.raf = requestAnimationFrame(passo);
      if (agora - antes < 40) return;
      c.t += Math.min(.1, (agora - antes) / 1000); antes = agora;
      arkVisDesenhar();
    };
    // Só anima enquanto está na tela
    new IntersectionObserver(([e]) => { cancelAnimationFrame(c.raf); if (e.isIntersecting && !parado) c.raf = requestAnimationFrame(passo); }).observe(cv);
  }
  const vals = DATA.bairros.map(b => b.pm2Ref || b.pm2), esc = document.getElementById('ark-vis-escala');
  if (esc) {
    const mes = DATA.bairros.find(b => b.pm2Mes)?.pm2Mes || '';
    esc.innerHTML = `Santo André em camadas: quanto mais alto o bairro, mais caro o metro quadrado, de ${fmtBRL(Math.min(...vals))} a ${fmtBRL(Math.max(...vals))}. Toque para escolher um bairro. Preço pedido${mes ? ', ' + mes : ''}. Fonte: <a href="https://acorridadosbairros.com.br/sp/santo-andre/" target="_blank" rel="noopener">A Corrida dos Bairros</a>.`;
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

/* ============ RELATÓRIO: os três primeiros blocos ============ */
function arkVisBlocosImovel(e, b) {
  const ref = Math.round(e.regMed || b.pm2Ref || b.pm2 || 0), pm2 = Math.round(e.pm2 || 0);
  if (!ref || !pm2) return '';
  const dif = Math.round((pm2 / ref - 1) * 100);
  const titulo = Math.abs(dif) <= 3 ? 'O metro quadrado está na média da região' : `O metro quadrado está ${Math.abs(dif)}% ${dif > 0 ? 'acima' : 'abaixo'} da média da região`;
  const linha = (cls, a, v) => `<div class="ark-vis-leg"><i class="${cls}"></i><span>${a}</span><strong>${v}</strong></div>`;
  const pct = Math.max(0, Math.min(100, Math.round(state.simEntradaPct ?? 20))), ent = Math.round(e.preco * pct / 100);
  let alta = '';
  const serie = (DATA.fipezap?.serie || []).filter(s => s[1] > 0).slice(-24);
  if (ArkRegras.ehSantoAndre(e.cidade) && serie.length === 24) {
    const v = serie.map(s => s[1]), sobe = Math.round((v[23] / v[0] - 1) * 100), mes = m => formatArkYmShort(m);
    alta = `<section class="ark-vis-sec">${arkVisFig('valor', { serie: v })}<h2 class="ark-topic-title">O preço em Santo André ${sobe >= 0 ? 'subiu' : 'caiu'} ${Math.abs(sobe)}% em dois anos</h2>
      <div class="ark-vis-entre"><span>${mes(serie[0][0])}<br><strong>${fmtBRL(Math.round(v[0]))}/m²</strong></span><span style="text-align:right">${mes(serie[23][0])}<br><strong>${fmtBRL(Math.round(v[23]))}/m²</strong></span></div>
      <p>A linha de cima é o índice FipeZAP e começa no menor valor do período.</p></section>`;
  }
  return `<div id="ark-vis-imovel">
    <section class="ark-vis-sec">${arkVisFig('metro', { valor: pm2, media: ref })}<h2 class="ark-topic-title">${titulo}</h2>
      ${linha('is-linhas', 'Este imóvel', `${fmtBRL(pm2)}/m²`)}${linha('is-limao', 'Média da região', `${fmtBRL(ref)}/m²`)}</section>
    <section class="ark-vis-sec">${arkVisFig('custo', { pct })}<h2 class="ark-topic-title">${pct ? `Do preço, ${pct}% saem do seu bolso na entrada` : 'Compra sem entrada'}</h2>
      ${linha('is-ciano', 'Entrada', fmtBRL(ent))}${linha('is-malha', 'Financiado', fmtBRL(e.preco - ent))}
      <p>ITBI e cartório vêm por fora.</p></section>
    ${alta}</div>`;
}

function arkVisMontar() {
  document.querySelectorAll('[data-ark-vis="logo"]').forEach(el => { el.innerHTML = arkVisLogo(); });
  document.querySelectorAll('[data-ark-vis="faixa"]').forEach(el => { if (!el.firstChild) el.innerHTML = arkVisFaixa(); });
  document.querySelectorAll('[data-ark-fig]').forEach(el => { if (!el.firstChild) el.innerHTML = arkVisFig(el.dataset.arkFig); });
}
