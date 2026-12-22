/* ============================================================================
   Ark · Regras oficiais e contas (arquivo único)

   Toda taxa, faixa ou alíquota usada pelo app fica AQUI, com fonte e data.
   Para atualizar uma regra, mude o valor, a fonte e `conferidoEm`, e rode
   `node --test tests/`. As contas são puras (sem DOM) para poderem ser testadas.
   ============================================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ArkRegras = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const REGRAS = {
    conferidoEm: '2026-12-22',

    // Taxas "a partir de" para financiamento imobiliário, % a.a. + TR.
    bancos: {
      fonte: 'Levantamento MySide de 18/12/2026 (taxas "a partir de")',
      lista: [
        { id: 'caixa', nome: 'Caixa', taxaAa: 10.26 },
        { id: 'santander', nome: 'Santander', taxaAa: 12.49 },
        { id: 'itau', nome: 'Itaú', taxaAa: 12.89 },
        { id: 'bradesco', nome: 'Bradesco', taxaAa: 15.00 }
      ]
    },

    // Selic de 13,75% (Copom de 09/12/2026); o CDI costuma ficar 0,10 p.p. abaixo.
    cdi: { fonte: 'Copom de 09/12/2026', selicAa: 13.75, cdiAa: 13.65, irLongoPrazo: 0.15 },

    // Limites por valor do imóvel. O enquadramento no MCMV também depende da renda da família.
    credito: {
      fonte: 'MCMV: regras em vigor desde 22/04/2026 (O Povo, IstoÉ Dinheiro). SFH/FGTS: teto de R$ 2,25 milhões',
      mcmvFaixa3: { tetoImovel: 400000, rendaMax: 9600, taxaMaxAa: 8.16 },
      mcmvFaixa4: { tetoImovel: 600000, rendaMax: 13000 },
      sfhTeto: 2250000
    },

    // Tabela mensal do IRPF 2026 e redução da reforma do IR.
    ir: {
      fonte: 'Tabela mensal do IRPF 2026 (CRC-SP)',
      descontoSimplificado: 607.20,
      faixas: [
        { ate: 2428.80, aliq: 0, deduzir: 0 },
        { ate: 2826.65, aliq: 0.075, deduzir: 182.16 },
        { ate: 3751.05, aliq: 0.15, deduzir: 394.16 },
        { ate: 4664.68, aliq: 0.225, deduzir: 675.49 },
        { ate: Infinity, aliq: 0.275, deduzir: 908.73 }
      ],
      isentoAte: 5000,
      reducaoAte: 7350,
      reducaoMax: 312.89,
      reducaoBase: 978.62,
      reducaoFator: 0.133145
    },

    // ITBI de Santo André: 2%, com 0,5% sobre a parte financiada pelo SFH até 25.700 FMPs.
    itbiSantoAndre: {
      fonte: 'Câmara de Santo André, lei do ITBI atualizada pela Lei 10.706/2023; FMP: Repórter Diário',
      aliquota: 0.02,
      aliquotaSfh: 0.005,
      limiteFmp: 25700,
      fmpPorAno: { 2026: 5.8138, 2027: 6.0830 }
    }
  };

  const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

  function cdiLiquidoAa() {
    return Math.round(REGRAS.cdi.cdiAa * (1 - REGRAS.cdi.irLongoPrazo) * 10) / 10;
  }

  function taxaPadraoAa() {
    return Math.min(...REGRAS.bancos.lista.map(b => b.taxaAa));
  }

  /** IR mensal sobre a renda tributável informada, supondo que seja a única renda da pessoa. */
  function irMensal(renda, baseCalculo) {
    const r = num(renda);
    const base = Math.max(0, (baseCalculo === undefined ? r : num(baseCalculo)) - REGRAS.ir.descontoSimplificado);
    if (base <= 0) return 0;
    const f = REGRAS.ir.faixas.find(x => base <= x.ate);
    let imposto = base * f.aliq - f.deduzir;
    if (r <= REGRAS.ir.isentoAte) imposto -= REGRAS.ir.reducaoMax;
    else if (r <= REGRAS.ir.reducaoAte) imposto -= REGRAS.ir.reducaoBase - REGRAS.ir.reducaoFator * r;
    return Math.max(0, Math.round(imposto * 100) / 100);
  }

  /** Linha de crédito provável, só pelo valor do imóvel. */
  function linhaCredito(preco) {
    const p = num(preco), c = REGRAS.credito;
    if (p <= 0) return { id: 'indefinida' };
    if (p <= c.mcmvFaixa3.tetoImovel) return { id: 'mcmv3', rendaMax: c.mcmvFaixa3.rendaMax, taxaAa: c.mcmvFaixa3.taxaMaxAa };
    if (p <= c.mcmvFaixa4.tetoImovel) return { id: 'mcmv4', rendaMax: c.mcmvFaixa4.rendaMax, taxaAa: taxaPadraoAa() };
    if (p <= c.sfhTeto) return { id: 'sfh', taxaAa: taxaPadraoAa() };
    return { id: 'sfi', taxaAa: taxaPadraoAa() };
  }

  function semAcento(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function ehSantoAndre(cidade) {
    return !cidade || semAcento(cidade).includes('santo andre');
  }

  /** ITBI total em R$. `aliquota` é a da cidade; Santo André tem desconto na parte financiada pelo SFH. */
  function calcItbi({ preco, financiado = 0, cidade, aliquota, ano }) {
    const p = Math.max(0, num(preco));
    if (!ehSantoAndre(cidade)) {
      const a = num(aliquota) || 0.03;
      return { total: Math.round(p * a), aliquota: a, desconto: 0 };
    }
    const r = REGRAS.itbiSantoAndre;
    const cheio = p * r.aliquota;
    let desconto = 0;
    if (financiado > 0 && p <= REGRAS.credito.sfhTeto) {
      const anos = Object.keys(r.fmpPorAno).map(Number).sort((x, y) => x - y);
      const alvo = ano || new Date().getFullYear();
      const fmp = r.fmpPorAno[alvo] || r.fmpPorAno[alvo < anos[0] ? anos[0] : anos[anos.length - 1]];
      const parte = Math.min(num(financiado), p, r.limiteFmp * fmp);
      desconto = parte * (r.aliquota - r.aliquotaSfh);
    }
    return { total: Math.round(cheio - desconto), aliquota: r.aliquota, desconto: Math.round(desconto) };
  }

  function distanciaM(aLat, aLng, bLat, bLng) {
    if (![aLat, aLng, bLat, bLng].every(v => typeof v === 'number' && Number.isFinite(v))) return null;
    const rad = Math.PI / 180, R = 6371000;
    const dLat = (bLat - aLat) * rad, dLng = (bLng - aLng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
    return Math.round(2 * R * Math.asin(Math.sqrt(Math.min(1, h))));
  }

  /** Só vale medir distância quando a posição é do endereço, não do centro do bairro. */
  function temPosicaoPrecisa(e) {
    return !!e && ['exata_osm', 'rua_osm', 'anuncio'].includes(e.geo)
      && typeof e.lat === 'number' && typeof e.lng === 'number';
  }

  /**
   * Comparáveis: somente imóveis que existem no catálogo. Nunca completa a lista com exemplos.
   * Distância é a real, em linha reta, ou null quando falta o endereço de um dos dois.
   */
  function selecionarComparaveis(alvo, catalogo, { raioM = 1500, max = 4 } = {}) {
    if (!alvo || !Array.isArray(catalogo) || !ehSantoAndre(alvo.cidade)) return [];
    const area = num(alvo.m2Min), alvoPreciso = temPosicaoPrecisa(alvo);
    return catalogo
      .filter(x => x && x !== alvo && x.nome !== alvo.nome && num(x.pm2) > 0 && num(x.preco) > 0 && ehSantoAndre(x.cidade)
        && !(x.qa && /^custom-/.test(String(x.qa.id || ''))) && !(x.qa && x.qa._needsConfirmation))
      .map(x => ({
        x,
        distM: alvoPreciso && temPosicaoPrecisa(x) ? distanciaM(alvo.lat, alvo.lng, x.lat, x.lng) : null
      }))
      .filter(({ x, distM }) => distM === null ? x.slug === alvo.slug : distM <= raioM)
      .sort((u, v) => peso(u) - peso(v))
      .slice(0, max)
      .map(({ x, distM }) => ({
        nome: x.nome, bairro: x.bairro || '', distM,
        preco: x.preco, area: x.m2Min || null, pm2: x.pm2, est: x.est || 'pronto',
        deltaVsTargetPct: num(alvo.pm2) > 0 ? Number((((alvo.pm2 - x.pm2) / x.pm2) * 100).toFixed(1)) : null,
        url: x.url || '', source: 'Catálogo Ark (preço anunciado)'
      }));

    function peso({ x, distM }) {
      return (distM === null ? 800 : distM) + (area > 0 && x.m2Min ? Math.abs(x.m2Min - area) * 8 : 0);
    }
  }

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
  function escapar(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"'`]/g, c => ESC[c]);
  }

  /** Texto vindo de fora (link, anúncio, histórico): sem marcação, sem controle e com tamanho limitado. */
  function textoSeguro(s, max = 160) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/<[^>]*>?/g, ' ')
      .replace(/[<>"`\\]/g, '')
      .replace(/'/g, '’')
      .replace(/&(?=[#a-z])/gi, '& ') // impede que "&#39;" volte a virar aspas dentro de um atributo
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, max);
  }

  function urlSegura(u) {
    try {
      const x = new URL(String(u || ''));
      if (x.protocol !== 'https:' && x.protocol !== 'http:') return '';
      return x.href.replace(/["`<>\\]/g, encodeURIComponent).replace(/'/g, '%27').replace(/&(?=#|[a-z]+;)/gi, '%26');
    } catch (_) { return ''; }
  }

  /** Limpa, em profundidade, os textos de um imóvel que veio de fora do app. */
  function limparImovel(v, chave = '', nivel = 0) {
    if (typeof v === 'string') {
      if (/^(url|sourceUrl)$/i.test(chave)) return urlSegura(v);
      if (/^(src|origSrc|image|img)$/i.test(chave)) return /^(assets\/|data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$)/i.test(v) ? v.replace(/["'<>`]/g, '') : urlSegura(v);
      return textoSeguro(v, 2000);
    }
    if (!v || typeof v !== 'object') return v;
    if (nivel > 8) return null;
    if (Array.isArray(v)) return v.map(x => limparImovel(x, chave, nivel + 1));
    const out = {};
    Object.keys(v).forEach(k => {
      if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') out[textoSeguro(k, 60)] = limparImovel(v[k], k, nivel + 1);
    });
    return out;
  }

  return {
    REGRAS, cdiLiquidoAa, taxaPadraoAa, irMensal, linhaCredito, calcItbi, distanciaM,
    temPosicaoPrecisa, selecionarComparaveis, ehSantoAndre, escapar, textoSeguro, urlSegura, limparImovel
  };
});
