// Divide os specs do e2e em partes pela duração medida (`e2e-tempos.json`), e não pela contagem de testes.
//   node scripts/e2e-partes.mjs <parte> <total>      um filtro do `playwright test` por linha
//   node scripts/e2e-partes.mjs --conferir <total>   falha se algum spec que o Playwright enxerga não cair em uma parte
// Spec sem tempo medido entra com a mediana dos medidos: roda do mesmo jeito. Spec maior que uma parte inteira ganha
// partes só dele, fatiadas por teste com o `--shard` do Playwright (o guarda de faixa vazia já vem em 8 arquivos).
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const APP = fileURLToPath(new URL('..', import.meta.url));
export const TEMPOS = fileURLToPath(new URL('e2e-tempos.json', import.meta.url));

export const listarSpecs = () =>
  readdirSync(resolve(APP, 'e2e'), { recursive: true })
    .map((a) => `e2e/${a.replaceAll('\\', '/')}`)
    .filter((a) => /\.(spec|test)\.[cm]?[jt]sx?$/.test(a));

export function dividir(specs, tempos, total) {
  const medidos = Object.values(tempos).filter((t) => t > 0).sort((a, b) => a - b);
  const mediana = medidos[medidos.length >> 1] ?? 1;
  // O mínimo de 1 s espalha os specs só de capturas (pulados, 0 s) em vez de juntar todos na mesma parte.
  const peso = (a) => Math.max(1, tempos[a] ?? mediana);
  const alvo = specs.reduce((soma, a) => soma + peso(a), 0) / total;
  const fatiadas = [];
  const inteiros = [];
  // O mais demorado primeiro. A ordem é a mesma em todas as máquinas.
  for (const arquivo of [...specs].sort((a, b) => peso(b) - peso(a) || (a < b ? -1 : 1))) {
    // Para cima: arredondar para o mais perto deixava as fatias do guarda até 50% acima da média (30 min contra 19).
    const fatias = Math.ceil(peso(arquivo) / alvo);
    if (fatias < 2) inteiros.push(arquivo);
    else
      for (let i = 1; i <= fatias; i++)
        fatiadas.push({ arquivos: [arquivo], segundos: peso(arquivo) / fatias, fatia: `${i}/${fatias}` });
  }
  const partes = Array.from({ length: total - fatiadas.length }, () => ({ arquivos: [], segundos: 0 }));
  // Os demais, sempre na parte mais leve.
  for (const arquivo of inteiros) {
    const menor = partes.reduce((m, p) => (p.segundos < m.segundos ? p : m));
    menor.arquivos.push(arquivo);
    menor.segundos += peso(arquivo);
  }
  return [...fatiadas, ...partes];
}

// O `playwright test` lê o argumento como regex sobre o caminho: escapado e preso no fim, pega só aquele arquivo.
export const filtro = (arquivo) => `${arquivo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;

function conferir(partes, tempos) {
  const lista = spawnSync('npx playwright test --list --reporter=json', {
    cwd: APP,
    shell: true,
    encoding: 'utf8',
    maxBuffer: 2 ** 29,
  });
  const relatorio = JSON.parse(lista.stdout);
  if (lista.status !== 0) {
    const erros = relatorio.errors.slice(0, 5).map((e) => e.message);
    throw new Error(`o Playwright não listou os specs:\n${erros.join('\n')}`);
  }
  const vistos = relatorio.suites.map((s) => `e2e/${s.file.replaceAll('\\', '/')}`);
  const filtros = partes.flatMap((p) => p.arquivos.map((a) => ({ regex: new RegExp(filtro(a), 'i'), fatia: p.fatia })));
  // Cada spec em uma parte só; o fatiado, em todas as fatias de 1/n a n/n.
  const errados = vistos.filter((v) => {
    const achados = filtros.filter((f) => f.regex.test(v)).map((f) => f.fatia ?? '1/1');
    const n = achados.length;
    return !n || new Set(achados).size !== n || !achados.every((f) => f.endsWith(`/${n}`));
  });
  if (!vistos.length || errados.length) {
    throw new Error(`specs fora da divisão (ou repetidos): ${errados.join(', ') || 'o Playwright não listou nenhum'}`);
  }
  const semTempo = vistos.filter((v) => tempos[v] === undefined);
  console.log(`${vistos.length} specs em ${partes.length} partes; ${semTempo.length} sem tempo medido`);
  if (semTempo.length) console.log(semTempo.join('\n'));
  partes.forEach((p, i) => {
    const oQue = p.fatia ? `fatia ${p.fatia} de ${p.arquivos[0]}` : `${p.arquivos.length} specs`;
    console.log(`parte ${i + 1}: ${oQue}, ~${(p.segundos / 2 / 60).toFixed(1)} min com 2 workers`);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [primeiro, segundo] = process.argv.slice(2);
  const total = Number(segundo);
  const tempos = JSON.parse(readFileSync(TEMPOS, 'utf8'));
  const partes = dividir(listarSpecs(), tempos, total);
  if (primeiro === '--conferir') conferir(partes, tempos);
  else {
    const parte = partes[Number(primeiro) - 1];
    // Lista vazia faria o `playwright test` rodar a suíte inteira.
    if (!parte?.arquivos.length) throw new Error(`parte ${primeiro} de ${segundo} sem specs`);
    console.log([...parte.arquivos.map(filtro), ...(parte.fatia ? [`--shard=${parte.fatia}`] : [])].join('\n'));
  }
}
