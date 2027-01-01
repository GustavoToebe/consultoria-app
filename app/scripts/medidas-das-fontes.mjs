// Gera src/aluno/cartao/estilos/medidasDasFontes.ts: o avanço de cada letra (em milésimos de em), lido do TTF. O SVG não mede
// texto; com a tabela, o título cabe na largura igual no navegador, no Android e no teste. Fonte nova: entre em FONTES e rode
// `node scripts/medidas-das-fontes.mjs` em app/.
import { readFileSync, writeFileSync } from 'node:fs';

const PASTA = new URL('../assets/estilos/fontes/', import.meta.url);
const FONTES = {
  CinzelRegular: 'cinzel-400', CinzelSemi: 'cinzel-600', NewRocker: 'new-rocker-400', VT323: 'vt323-400', PlayfairItalica: 'playfair-display-900-italic',
  DynaPuff: 'dynapuff-700', BagelFatOne: 'bagel-fat-one-400', SpaceMono: 'space-mono-700', Unbounded: 'unbounded-900',
};
const LETRAS = [...Array(95).keys()].map((i) => String.fromCharCode(32 + i)).join('') + 'ÁÀÂÃÉÊÍÓÔÕÚÜÇÑáàâãéêíóôõúüçñºª°×·…–—';

function medir(arquivo) {
  const b = readFileSync(new URL(`${arquivo}.ttf`, PASTA));
  const tabela = {};
  for (let i = 0; i < b.readUInt16BE(4); i++) tabela[b.toString('latin1', 12 + i * 16, 16 + i * 16)] = b.readUInt32BE(12 + i * 16 + 8);
  const em = b.readUInt16BE(tabela.head + 18);
  const metricas = b.readUInt16BE(tabela.hhea + 34);
  const avanco = (g) => b.readUInt16BE(tabela.hmtx + Math.min(g, metricas - 1) * 4);
  const cmaps = [...Array(b.readUInt16BE(tabela.cmap + 2)).keys()].map((i) => tabela.cmap + b.readUInt32BE(tabela.cmap + 4 + i * 8 + 4));
  const quatro = cmaps.find((o) => b.readUInt16BE(o) === 4);
  const n = b.readUInt16BE(quatro + 6) / 2;
  const glifo = (c) => {
    for (let i = 0; i < n; i++) {
      const [fim, inicio] = [b.readUInt16BE(quatro + 14 + i * 2), b.readUInt16BE(quatro + 16 + n * 2 + i * 2)];
      if (c > fim) continue;
      if (c < inicio) return 0;
      const delta = b.readUInt16BE(quatro + 16 + n * 4 + i * 2);
      const onde = quatro + 16 + n * 6 + i * 2;
      const salto = b.readUInt16BE(onde);
      if (!salto) return (c + delta) & 0xffff;
      const g = b.readUInt16BE(onde + salto + (c - inicio) * 2);
      return g ? (g + delta) & 0xffff : 0;
    }
    return 0;
  };
  const semDesenho = [];
  const larguras = [...LETRAS].map((l) => {
    const g = glifo(l.codePointAt(0));
    if (!g) semDesenho.push(l);
    return g ? Math.round((avanco(g) * 1000) / em) : 600;
  });
  if (semDesenho.length) console.log(`${arquivo}: sem desenho para ${semDesenho.join(' ')}`);
  return larguras;
}

const linhas = Object.entries(FONTES).map(([familia, arquivo]) => `  ${familia}: [${medir(arquivo).join(',')}],`);
writeFileSync(
  new URL('../src/aluno/cartao/estilos/medidasDasFontes.ts', import.meta.url),
  `// Gerado por scripts/medidas-das-fontes.mjs: não edite à mão.\nexport const LETRAS_MEDIDAS = ${JSON.stringify(LETRAS)};\n\n/** O avanço de cada letra de \`LETRAS_MEDIDAS\`, em milésimos do tamanho da fonte. */\nexport const AVANCOS = {\n${linhas.join('\n')}\n} as const;\n`,
);
