/* global __dirname */
// Gera o barrel `src/ui/lucideUsados.ts` só com os ícones do lucide que o app importa. O Metro não faz tree-shaking: sem isto o
// pacote inteiro (~1,7 MB) entra no bundle da web. `metro.config.js` redireciona 'lucide-react-native' para esse arquivo.
// Uso: `node scripts/icones-lucide.cjs` (grava); `gerar()` é usado pelo teste `src/ui/lucideUsados.test.ts` (confere se está em dia).
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const BARREL_DO_PACOTE = path.join(RAIZ, 'node_modules/lucide-react-native/dist/esm/lucide-react-native.mjs');
const DESTINO = path.join(RAIZ, 'src/ui/lucideUsados.ts');

function arquivosDeCodigo(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') arquivosDeCodigo(p, acc); }
    else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.|\.apoioTeste\./.test(e.name) && p !== DESTINO) acc.push(p);
  }
  return acc;
}

function gerar() {
  // nome do ícone (e apelidos) -> arquivo do ícone no pacote
  const arquivoDe = new Map();
  for (const linha of fs.readFileSync(BARREL_DO_PACOTE, 'utf8').split('\n')) {
    const m = /^export \{ (.+) \} from '\.\/icons\/([^']+)\.mjs';/.exec(linha);
    if (!m) continue;
    for (const parte of m[1].split(',')) arquivoDe.set(parte.trim().replace(/^default as /, ''), m[2]);
  }
  const usados = new Set();
  const desconhecidos = new Set();
  for (const arq of arquivosDeCodigo(path.join(RAIZ, 'src'))) {
    const src = fs.readFileSync(arq, 'utf8');
    for (const m of src.matchAll(/import\s+(type\s+)?\{([^}]*)\}\s*from\s*['"]lucide-react-native['"]/g)) {
      if (m[1]) continue;
      for (let parte of m[2].split(',')) {
        parte = parte.trim();
        if (!parte || parte.startsWith('type ')) continue;
        const nome = parte.split(/\s+as\s+/)[0].trim();
        if (arquivoDe.has(nome)) usados.add(nome);
        else desconhecidos.add(nome);
      }
    }
  }
  const linhas = [...usados].sort().map((n) => `export { default as ${n} } from 'lucide-react-native/icons/${arquivoDe.get(n)}';`);
  const texto = `// GERADO por scripts/icones-lucide.cjs (rode \`node scripts/icones-lucide.cjs\` ao importar um ícone novo): só os ícones usados, para o bundle\n// da web não levar o pacote inteiro. Não editar à mão.\n${linhas.join('\n')}\n`;
  return { texto, desconhecidos: [...desconhecidos].sort() };
}

module.exports = { gerar, DESTINO };
if (require.main === module) {
  const { texto, desconhecidos } = gerar();
  fs.writeFileSync(DESTINO, texto);
  console.log(`${texto.split('\n').length - 3} ícones; sem arquivo de ícone (tipos?):`, desconhecidos.join(', ') || '-');
}
