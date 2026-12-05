// Monta a pasta do D01 (montagem de treino, dieta e mobilidade) a partir de quadros dos outros fluxos.
// Uso: node e2e/marketing/montar-d01.mjs [--pasta capturas/videos]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const arg = process.argv.indexOf('--pasta');
const raiz = path.resolve(arg > 0 ? process.argv[arg + 1] : path.join(aqui, '../../../capturas/videos'));

// [prefixo da pasta, quantos quadros (null = todos)], na ordem do vídeo: treino, dieta, mobilidade, aluno.
const PARTES = [
  ['P01-', null],
  ['P03-', null],
  ['P06-', null],
  ['P07-', null],
  ['A01-', 1],
  ['A05-', 1],
  ['A06-', 1],
];

const destino = path.join(raiz, 'D01-montagem-treino-dieta-mobilidade');
fs.rmSync(destino, { recursive: true, force: true });
fs.mkdirSync(destino, { recursive: true });

const quadros = [];
let ausentes = [];
for (const [prefixo, quantos] of PARTES) {
  const pasta = fs.readdirSync(raiz).find((n) => n.startsWith(prefixo) && fs.existsSync(path.join(raiz, n, 'fluxo.json')));
  if (!pasta) {
    ausentes.push(prefixo.slice(0, -1));
    continue;
  }
  const fluxo = JSON.parse(fs.readFileSync(path.join(raiz, pasta, 'fluxo.json'), 'utf8'));
  const usados = quantos ? fluxo.quadros.slice(0, quantos) : fluxo.quadros;
  for (const q of usados) {
    const n = String(quadros.length + 1).padStart(2, '0');
    const nome = `${n}-${fluxo.id.toLowerCase()}-${q.arquivo.replace(/^\d+-/, '')}`;
    fs.copyFileSync(path.join(raiz, pasta, q.arquivo), path.join(destino, nome));
    // viewport próprio no quadro quando a janela difere da do fluxo do D01 (painel 1920×1080 @2)
    const viewport = q.viewport ?? fluxo.viewport;
    quadros.push({
      ...q,
      arquivo: nome,
      descricao: `[${fluxo.id}] ${q.descricao}`,
      viewport,
    });
  }
}
if (ausentes.length) {
  console.error(`D01: faltam os fluxos ${ausentes.join(', ')}; nada gravado.`);
  fs.rmSync(destino, { recursive: true, force: true });
  process.exit(1);
}
const base = { largura: 1920, altura: 1080, escala: 2 };
const doFluxo = (q) => q.viewport.largura === base.largura && q.viewport.altura === base.altura && q.viewport.escala === base.escala;
const final = quadros.map((q) => {
  const { viewport, ...resto } = q;
  return doFluxo(q) ? resto : { ...resto, viewport };
});
fs.writeFileSync(
  path.join(destino, 'fluxo.json'),
  `${JSON.stringify({ id: 'D01', titulo: 'Montagem de treino, dieta e mobilidade', superficie: 'misto', viewport: base, tema: 'escuro', quadros: final }, null, 2)}\n`,
);
console.log(`D01: ${final.length} quadros em ${destino}`);
