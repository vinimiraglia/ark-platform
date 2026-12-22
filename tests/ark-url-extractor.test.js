const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ URL, AbortController, setTimeout, clearTimeout, localStorage: { getItem: () => null, setItem() {} } });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../assets/ark-url-extractor.js'), 'utf8'), ctx);
const roda = (fn, ...a) => JSON.parse(JSON.stringify(ctx[fn](...a) ?? null));

const URL_LANCAMENTO = 'https://www.chavesnamao.com.br/lancamento/lancamento-na-av-portugal-proximo-ao-shopping-abc-apartamentos-de-150-a-343-m-com-ate-4-suites-e-6-vagas/id-48257576/';
const HTML = `<!doctype html><html><head><title>Lan&ccedil;amento na Av. Portugal, pr&oacute;ximo ao Shopping ABC | Apartamentos de 150 a 343 m&sup2; com at&eacute; 4 su&iacute;tes e 6 vagas - ID: 48257576 | Chaves na M&atilde;o</title>
<meta content="Comprar Apartamento na Avenida Portugal, 740, Centro em Santo Andr&#xE9; por R$ 2.225.000 com 3 a 4 quartos, 3 garagens e 150 m²" name="description"></head>
<body><h1>Apartamentos de 150 a 343 m²</h1><p>Na planta · a partir de</p><p>R$ 2.225.000</p><p>Similar: R$ 1.980.000</p>${' '.repeat(400)}</body></html>`;

test('lançamento com faixa de área: preço e menor unidade', () => {
  const r = roda('arkExtrairDeHtml', HTML, '48257576', URL_LANCAMENTO);
  assert.equal(r.preco, 2225000);
  assert.equal(r.area, 150);
  assert.equal(r.areaMax, 343);
  assert.equal(r.bairro, 'Centro');
  assert.equal(r.cidade, 'Santo André');
  assert.equal(r.end, 'Avenida Portugal, 740');
  assert.equal(r.est, 'lancamento');
});

test('o endereço do link já traz área, suítes, vagas e rua', () => {
  const r = roda('arkLerUrl', URL_LANCAMENTO);
  assert.deepEqual([r.area, r.areaMax, r.suites, r.vagas, r.end, r.est], [150, 343, 4, 6, 'Avenida Portugal', 'lancamento']);
  assert.equal(r.preco, undefined);
  assert.equal(roda('arkLerUrl', 'https://www.quintoandar.com.br/imovel/894787089/comprar/apartamento-2-quartos-vila-assuncao-santo-andre').quartos, 2);
});

test('área única, com decimal e sem confundir com outros números', () => {
  assert.deepEqual(roda('arkLerArea', 'Apartamento com 70,5 m² e 2 vagas'), { area: 70, areaMax: null });
  assert.deepEqual(roda('arkLerArea', 'de 45 até 62m2'), { area: 45, areaMax: 62 });
  assert.equal(roda('arkLerArea', 'R$ 500.000 a 300 metros do parque'), null);
});

for (const c of JSON.parse(fs.readFileSync(path.join(__dirname, 'casos_leitura.json'), 'utf8'))) {
  test(`leitor de texto: ${c.nome}`, () => {
    const a = roda('arkLerArea', c.texto);
    assert.equal(roda('arkLerPreco', c.texto) || null, c.preco);
    assert.equal(a ? a.area : null, c.area);
    if (c.areaMax) assert.equal(a.areaMax, c.areaMax);
  });
}

test('bairro sai do endereço escrito na página', () => {
  const r = roda('arkParseMetaAndText', 'Apartamento à venda', '', 'R$ 655.000\n71 m²\nRua dos Coqueiros, 120 - Vila Assunção, Santo André - SP');
  assert.deepEqual([r.preco, r.area, r.bairro, r.cidade], [655000, 71, 'Vila Assunção', 'Santo André']);
});
