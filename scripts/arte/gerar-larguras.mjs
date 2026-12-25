// Gera a tabela de larguras das fontes da arte (`node scripts/arte/gerar-larguras.mjs`), a mesma nos dois lados: a API desenha
// e o app mostra a prévia com ela, então o texto quebra e encolhe igual nos dois. Trocou ou incluiu uma fonte em
// api/src/main/resources/arte/fontes/ (copiada de @expo-google-fonts)? Ajuste FONTES e gere de novo. Os JSON são versionados.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const PASTA = `${RAIZ}/api/src/main/resources/arte/fontes`;

/** Os códigos de `Consultoria.Fonte` (a fonte do nome da marca), TEXTO, a fonte de texto do app, e as duas só dos posts. */
const FONTES = {
  TEXTO: 'Geist_600SemiBold', PADRAO: 'Geist_700Bold', METAL: 'MetalMania_400Regular', ESPORTIVA: 'BebasNeue_400Regular',
  CONDENSADA: 'Oswald_700Bold', BLOCO: 'Anton_400Regular', IMPACTO: 'ArchivoBlack_400Regular', VELOCIDADE: 'SairaExtraCondensed_700Bold',
  TECNICA: 'RussoOne_400Regular', MILITAR: 'BlackOpsOne_400Regular', GOTICA: 'UnifrakturMaguntia_400Regular',
  PINCEL: 'PermanentMarker_400Regular', UNIVERSITARIA: 'Graduate_400Regular', ELEGANTE: 'PlayfairDisplay_900Black',
  ARREDONDADA: 'Righteous_400Regular', FUTURISTA: 'Orbitron_800ExtraBold', QUADRINHOS: 'Bangers_400Regular',
  TEXTO_LEVE: 'Geist_400Regular', SERIFADA: 'PlayfairDisplay_500Medium',
};

const faixa = (de, ate) => Array.from({ length: ate - de + 1 }, (_, i) => String.fromCharCode(de + i)).join('');
/** ASCII, Latin-1 e a pontuação comum em português. */
const CARACTERES = `${faixa(0x20, 0x7e)}${faixa(0xa1, 0xac)}${faixa(0xae, 0xff)}–—‘’“”•…→`;

function lerFonte(arquivo) {
  const b = readFileSync(`${PASTA}/${arquivo}.ttf`);
  const tabelas = {};
  for (let i = 0; i < b.readUInt16BE(4); i++) {
    const p = 12 + i * 16;
    tabelas[b.toString('latin1', p, p + 4)] = b.readUInt32BE(p + 8);
  }
  const upm = b.readUInt16BE(tabelas.head + 18);
  const locaLonga = b.readInt16BE(tabelas.head + 50) === 1;
  const metricas = b.readUInt16BE(tabelas.hhea + 34);
  let cmap = null;
  for (let i = 0; i < b.readUInt16BE(tabelas.cmap + 2); i++) {
    const sub = tabelas.cmap + b.readUInt32BE(tabelas.cmap + 4 + i * 8 + 4);
    if (b.readUInt16BE(sub) === 4) cmap = sub;
  }
  if (!cmap) throw new Error(`${arquivo}: sem cmap formato 4`);
  const segs = b.readUInt16BE(cmap + 6) / 2;
  const glifo = (codigo) => {
    for (let s = 0; s < segs; s++) {
      if (codigo > b.readUInt16BE(cmap + 14 + s * 2)) continue;
      const inicio = b.readUInt16BE(cmap + 16 + segs * 2 + s * 2);
      if (codigo < inicio) return 0;
      const delta = b.readUInt16BE(cmap + 16 + segs * 4 + s * 2);
      const posicao = cmap + 16 + segs * 6 + s * 2;
      const desvio = b.readUInt16BE(posicao);
      if (!desvio) return (codigo + delta) & 0xffff;
      const g = b.readUInt16BE(posicao + desvio + (codigo - inicio) * 2);
      return g ? (g + delta) & 0xffff : 0;
    }
    return 0;
  };
  const em1000 = (v) => Math.round((v * 1000) / upm);
  const largura = (c) => {
    const g = glifo(c.charCodeAt(0));
    return g ? em1000(b.readUInt16BE(tabelas.hmtx + Math.min(g, metricas - 1) * 4)) : 0;
  };
  // Altura do H: centraliza o texto pela letra, não pela caixa da fonte (que varia muito entre elas).
  const h = glifo(72);
  const inicioDoH = tabelas.glyf + (locaLonga ? b.readUInt32BE(tabelas.loca + h * 4) : b.readUInt16BE(tabelas.loca + h * 2) * 2);
  return { arquivo: `${arquivo}.ttf`, capitular: em1000(b.readInt16BE(inicioDoH + 8)), larguras: [...CARACTERES].map(largura) };
}

const saida = { caracteres: CARACTERES, fontes: Object.fromEntries(Object.entries(FONTES).map(([codigo, arquivo]) => [codigo, lerFonte(arquivo)])) };
const linhas = Object.entries(saida.fontes).map(([codigo, f]) => `    ${JSON.stringify(codigo)}: ${JSON.stringify(f)}`);
const json = `{\n  "caracteres": ${JSON.stringify(saida.caracteres)},\n  "fontes": {\n${linhas.join(',\n')}\n  }\n}\n`;
for (const destino of ['api/src/main/resources/arte/larguras-das-fontes.json', 'app/src/dominio/largurasDasFontes.json']) writeFileSync(`${RAIZ}/${destino}`, json);
for (const [codigo, f] of Object.entries(saida.fontes)) {
  const faltam = [...CARACTERES].filter((_, i) => !f.larguras[i]).join('');
  console.log(codigo.padEnd(14), 'capitular', f.capitular, faltam ? `sem: ${faltam}` : '');
}
