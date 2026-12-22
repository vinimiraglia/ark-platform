const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../assets/ark-regras.js');

test('linha de crédito segue os tetos de 2026', () => {
  assert.equal(R.linhaCredito(400000).id, 'mcmv3');
  assert.equal(R.linhaCredito(400001).id, 'mcmv4');
  assert.equal(R.linhaCredito(600000).id, 'mcmv4');
  assert.equal(R.linhaCredito(600001).id, 'sfh');
  assert.equal(R.linhaCredito(2250000).id, 'sfh');
  assert.equal(R.linhaCredito(2250001).id, 'sfi');
  for (const p of [300000, 500000, 900000, 3000000]) assert.ok(R.linhaCredito(p).taxaAa > 0);
});

test('ITBI de Santo André: 2%, com 0,5% na parte financiada até o limite', () => {
  assert.equal(R.calcItbi({ preco: 600000, financiado: 0, cidade: 'Santo André', ano: 2026 }).total, 12000);
  const fin = R.calcItbi({ preco: 600000, financiado: 480000, cidade: 'Santo André', ano: 2026 });
  assert.equal(Math.round(fin.total), 9759);
  assert.equal(Math.round(fin.total + fin.desconto), 12000);
});

test('IR mensal: isento até R$ 5.000 e nunca negativo', () => {
  for (const v of [0, 2000, 5000]) assert.equal(R.irMensal(v), 0);
  assert.ok(R.irMensal(6000) > 0);
  let antes = 0;
  for (let v = 5000; v < 15000; v += 50) { const ir = R.irMensal(v); assert.ok(ir >= antes - 0.01, `cai em ${v}`); antes = ir; }
});

test('texto e links de fora não carregam código', () => {
  const t = R.textoSeguro(`<img src=x onerror=alert(1)>Casa ' " &#39; \`x\``);
  assert.ok(!/[<>"'`]|&#/.test(t), t);
  assert.equal(R.urlSegura('javascript:alert(1)'), '');
  assert.ok(!/["'<>]|&#/.test(R.urlSegura(`https://a.com/?q='"<b>&#39;`)));
  assert.match(R.urlSegura('https://a.com/imovel?id=1&pg=2'), /^https:\/\/a\.com\/imovel\?id=1&pg=2$/);
});

test('imóvel recebido por link é limpo por inteiro', () => {
  const s = JSON.stringify(R.limparImovel({ nome: '<b>x</b>', qa: { signals: [{ tag: '<script>1</script>' }] }, preco: 5 }));
  assert.ok(!s.includes('<'), s);
});

test('comparáveis vêm só do catálogo e respeitam o raio', () => {
  const base = { slug: 'a', pm2: 8000, preco: 400000, m2Min: 50, geo: 'exata_osm' };
  const alvo = { ...base, nome: 'Alvo', lat: -23.66, lng: -46.53 };
  const cat = [
    { ...base, nome: 'Alvo', lat: -23.66, lng: -46.53 },
    { ...base, nome: 'Perto', lat: -23.661, lng: -46.53 },
    { ...base, nome: 'Longe', slug: 'b', lat: -23.76, lng: -46.53 },
  ];
  assert.deepEqual(R.selecionarComparaveis(alvo, cat).map((c) => (c.emp || c).nome), ['Perto']);
  assert.equal(R.selecionarComparaveis(alvo, []).length, 0);
});
