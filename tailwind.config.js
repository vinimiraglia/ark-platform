// Performance: gera no build o CSS do Tailwind que antes era montado no navegador pelo script do CDN.
// O HTML é lido sem o bloco <style id="ark-tw-static"> para que o próprio CSS gerado não vire conteúdo.
// scripts/tailwind-safelist.json guarda todas as classes que já existiam no CSS estático, para nada sumir.
const fs = require('fs');
const path = require('path');

const html = fs
  .readFileSync(path.join(__dirname, 'dashboard_insights.html'), 'utf8')
  .replace(/<style id="ark-tw-static">[\s\S]*?<\/style>/, '');

module.exports = {
  content: {
    relative: true,
    files: [{ raw: html, extension: 'html' }, './assets/ark-*.js'],
  },
  safelist: require('./scripts/tailwind-safelist.json'),
  theme: { extend: {} },
  plugins: [],
};
