// Lista os testes de unidade, de tela e Java afetados por uma branch, para ninguém escolher de cabeça. Na dúvida, inclui.
//   node scripts/testes-afetados.mjs              a branch atual, com o que ainda não foi commitado
//   node scripts/testes-afetados.mjs <branch> [base]   outra branch, contra a origin/main (ou a base dada)
//   node scripts/testes-afetados.mjs --test-proprio   confere o próprio script
//   node scripts/testes-afetados.mjs --e2e <ramo> <base>   o que o e2e.yml roda num PR em rascunho (formato GITHUB_OUTPUT)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url)).replaceAll('\\', '/').replace(/\/$/, '');
// Mudou um destes: não dá para saber quem é afetado.
const APP_INTEIRO = /^app\/(package(-lock)?\.json|app\.(json|config\.[jt]s)|tsconfig[^/]*\.json|metro\.config\.js|babel\.config\.js|global\.css|playwright\.config\.ts|jest\.[^/]+\.(js|ts))$/;
const API_INTEIRA = /^api\/(pom\.xml|src\/main\/resources\/(db\/|application[^/]*\.(yml|properties))|src\/test\/resources\/)/;
const EXTENSOES = ['', '.ts', '.tsx', '.web.ts', '.web.tsx', '.native.ts', '.native.tsx', '.js', '.mjs', '.json', '/index.ts', '/index.tsx'];

/** Importações que valem em execução (`import type` não muda comportamento). */
export function importacoes(arquivo, fonte, existe) {
  const alvos = [];
  for (const m of fonte.matchAll(/(?:^\s*(?:import|export)\s+(?!type\s)[^'";]*?from\s*|^\s*import\s*|\bimport\(\s*|\brequire\(\s*)['"]([^'"]+)['"]/gm)) {
    const de = m[1];
    const base = de.startsWith('.') ? posix.join(posix.dirname(arquivo), de)
      : de.startsWith('@/assets/') ? `app/assets/${de.slice(9)}` : de.startsWith('@/') ? `app/src/${de.slice(2)}` : null;
    if (!base) continue;
    const achados = EXTENSOES.map((e) => base + e).filter(existe);
    alvos.push(...achados);
  }
  return alvos;
}

/** Quem importa cada arquivo. */
export function quemUsa(mudados, fontes) {
  const usadoPor = new Map();
  const existe = (a) => fontes.has(a) || mudados.includes(a);
  for (const [arquivo, fonte] of fontes) {
    for (const alvo of importacoes(arquivo, fonte, existe)) {
      if (!usadoPor.has(alvo)) usadoPor.set(alvo, new Set());
      usadoPor.get(alvo).add(arquivo);
    }
  }
  return usadoPor;
}

/** Os arquivos mudados e todos os que os usam, direta ou indiretamente. */
export function afetados(mudados, fontes, usadoPor = quemUsa(mudados, fontes)) {
  // Em largura: o valor é o número de passos até o arquivo mudado.
  const vistos = new Map(mudados.map((a) => [a, 0]));
  for (const [a, passos] of vistos) {
    for (const quem of usadoPor.get(a) ?? []) if (!vistos.has(quem)) vistos.set(quem, passos + 1);
  }
  return vistos;
}

/** O endereço de um arquivo do Expo Router (`app/src/app/...`); `_layout` vale para tudo abaixo dele. */
export function rotaDe(arquivo) {
  if (!arquivo.startsWith('app/src/app/') || /\.test\.tsx?$/.test(arquivo)) return null;
  const partes = arquivo.slice('app/src/app/'.length).replace(/(\.web|\.native)?\.tsx?$/, '').split('/').filter((p) => !/^\(.*\)$/.test(p));
  const layout = partes.at(-1) === '_layout';
  if (layout || partes.at(-1) === 'index') partes.pop();
  return { partes, layout };
}

/** O spec cita o endereço (ou a lista de onde se chega a ele clicando)? */
export function citaRota(fonte, { partes, layout }) {
  if (!partes.length) return layout || /goto\(\s*['"`]\/(['"`?#])/.test(fonte);
  const pedaco = (p) => (p.startsWith('[') ? String.raw`(?:\$\{[^}]+\}|[^/'"\x60?\s\\]+)` : p.replace(/[.*+^$()|]/g, '\\$&'));
  const fim = layout ? String.raw`(?=['"\x60?#/\\])` : String.raw`(?=['"\x60?#\\]|/['"\x60?#])`;
  const casa = (lista) => new RegExp(`\\\\?/${lista.map(pedaco).join('\\\\?/')}${fim}`).test(fonte);
  // Também o endereço de cima, em rota aninhada: o spec pode abrir a lista (ou a tela de antes) e chegar clicando.
  return casa(partes) || (partes.length > 2 && casa(partes.slice(0, -1)));
}

const memoria = new WeakMap(); // o mesmo spec é consultado uma vez por arquivo mudado
function lembrar(fontes, chave, calcular) {
  if (!memoria.has(fontes)) memoria.set(fontes, new Map());
  const prontos = memoria.get(fontes);
  if (!prontos.has(chave)) prontos.set(chave, calcular());
  return prontos.get(chave);
}

/** O spec junto dos auxiliares que ele importa: muitos abrem a tela por uma função, sem citar o endereço. */
export const comAuxiliares = (spec, fontes) => lembrar(fontes, spec, () => {
  const vistos = new Set([spec]);
  for (const a of vistos) {
    for (const alvo of importacoes(a, fontes.get(a) ?? '', (x) => fontes.has(x))) if (alvo.startsWith('app/e2e/')) vistos.add(alvo);
  }
  return [...vistos];
});

const alcanca = (spec, arquivoDaRota, fontes) => comAuxiliares(spec, fontes)
  .some((a) => lembrar(fontes, `${a}>${arquivoDaRota}`, () => citaRota(fontes.get(a), rotaDe(arquivoDaRota))));

// Palavras que estão em tudo e não dizem qual é a peça.
const GENERICAS = new Set(['aluno', 'alunos', 'treinador', 'index', 'cartao', 'tela', 'folha', 'lista', 'spec', 'test', 'layout', 'painel']);
export const palavrasDe = (arquivo) => posix.basename(arquivo).replace(/\..*$/, '').split(/(?=[A-Z])|[-_[\]]/)
  .map((p) => p.toLowerCase()).filter((p) => p.length >= 4 && !GENERICAS.has(p));

/**
 * Direto: o spec mudou (ou o auxiliar dele), ou abre uma tela a até 2 passos da mudança e tem no nome uma palavra da peça.
 * Possível: chega à tela mudada por um caminho mais longo, ou só passa por ela. Os possíveis ficam para a CI.
 */
export function separarTelas(specs, mudados, v, fontes) {
  const rotas = [...v].map(([arquivo, passos]) => ({ arquivo, passos })).filter((r) => rotaDe(r.arquivo));
  const palavras = new Set(mudados.flatMap(palavrasDe));
  const diretos = [];
  const possiveis = [];
  for (const s of specs) {
    const citadas = rotas.filter((r) => alcanca(s, r.arquivo, fontes));
    if (v.get(s) <= 1 || (citadas.some((r) => r.passos <= 2) && palavrasDe(s).some((p) => palavras.has(p)))) diretos.push(s);
    else if (v.has(s) || citadas.length) possiveis.push(s);
  }
  return { diretos, possiveis };
}

/** Classes Java de teste ligadas às classes mudadas: pelo nome, pelo pacote e pelo endereço dos controllers. */
export function testesJava(mudados, principais, testes) {
  const nomeDe = (a) => posix.basename(a, '.java');
  const cita = (fonte, nome) => new RegExp(`\\b${nome}\\b`).test(fonte);
  let classes = new Set(mudados);
  for (let nivel = 0; nivel < 2; nivel++) {
    const nomes = [...classes].map(nomeDe);
    for (const [a, fonte] of principais) if (nomes.some((n) => cita(fonte, n))) classes.add(a);
  }
  const nomes = [...classes].map(nomeDe);
  const enderecos = [...classes].flatMap((a) => [...(principais.get(a) ?? '').matchAll(/@RequestMapping\(\s*(?:path\s*=\s*)?"([^"{]{4,})/g)].map((m) => m[1]));
  const pacotes = new Set(mudados.map((a) => posix.dirname(a).replace('src/main/', 'src/test/')));
  return [...testes].filter(([a, fonte]) => /Test\.java$/.test(a)
    && (mudados.includes(a) || pacotes.has(posix.dirname(a)) || nomes.some((n) => cita(fonte, n)) || enderecos.some((e) => fonte.includes(e)))).map(([a]) => a);
}

// Rodada reduzida do e2e (PR em rascunho). Falha fechada: o que não se sabe mapear roda a suíte inteira.
// O Caddyfile local entra porque o servidor dos testes de tela manda a CSP dele em todas as respostas.
const TUDO_NA_E2E = /^(\.github\/workflows\/e2e[^/]*\.yml|\.github\/actions\/metro-cache\/.*|scripts\/testes-afetados\.mjs|deploy-local\/Caddyfile)$/;
const SPEC = /^app\/e2e\/.*\.spec\.tsx?$/;
const SO_JEST = /^app\/(jest\.[^/]+\.(js|ts)|src\/.*\.test\.tsx?)$/;
const PARTES_DA_SUITE = Number(process.env.E2E_PARTES || 32); // a variável do repositório (e2e.yml a valida e passa)
const MAXIMO_DE_PARTES = 16; // rodada reduzida: não entra na fila da suíte inteira
/** Arquivo só de tipos não muda o que a tela faz (o typecheck o cobre). */
export const soTipos = (fonte) => /^export (type|interface)\b/m.test(fonte)
  && !/^(import\s*['"]|export (?!type\b|interface\b)|(const|let|var|function|class|enum|async)\b)/m.test(fonte);

export function escolherE2e(mudados, fontes, tempos = {}) {
  const inteira = (motivo) => ({ modo: 'completa', motivo, partes: PARTES_DA_SUITE, specs: [] });
  if (!mudados.length) return inteira('diff vazio');
  const global = mudados.find((a) => (APP_INTEIRO.test(a) && !SO_JEST.test(a)) || TUDO_NA_E2E.test(a));
  if (global) return inteira(global);
  // Ficam de fora: texto, o jest (roda no "Testar e publicar"), o e2e-api (tem workflow próprio), spec apagado, tipos, os
  // guias em PDF e as Novidades geradas (o e2e exporta com as fictícias).
  const sementes = mudados.filter((a) => a.startsWith('app/') && !a.endsWith('.md') && !SO_JEST.test(a)
    && !/^app\/(e2e-api\/|public\/guias\/|src\/novidades\/gerado\/)/.test(a) && !(SPEC.test(a) && !fontes.has(a)) && !soTipos(fontes.get(a) ?? ''));
  const todos = [...fontes.keys()].filter((a) => SPEC.test(a));
  const usadoPor = quemUsa(sementes, fontes);
  const escolhidos = new Set();
  for (const a of sementes) {
    const { diretos, possiveis } = separarTelas(todos, [a], afetados([a], fontes, usadoPor), fontes);
    if (!diretos.length && !possiveis.length) return inteira(`${a} não mapeado`);
    for (const s of [...diretos, ...possiveis]) escolhidos.add(s);
  }
  if (escolhidos.size && escolhidos.size === todos.length) return inteira('a mudança alcança todos os specs');
  const specs = [...escolhidos].map((a) => a.slice('app/'.length)).sort();
  const segundos = specs.reduce((soma, a) => soma + (tempos[a] ?? 60), 0);
  // Cerca de 10 min de teste por parte, com 2 workers.
  const partes = specs.length ? Math.min(MAXIMO_DE_PARTES, Math.ceil(segundos / 1200) || 1) : 0;
  return { modo: 'reduzida', motivo: `${specs.length} de ${todos.length} specs, cerca de ${Math.round(segundos)} s de teste em ${partes} partes`, partes, specs };
}

function proprioE2e() {
  const fontes = new Map([
    ['app/src/dominio/x.ts', 'export const x = 1;'],
    ['app/src/api/tipos.ts', 'export type A = string;\nexport interface B { a: A }'],
    ['app/src/solto.ts', 'export const y = 1;'],
    ['app/src/app/_layout.tsx', "import '../global';"],
    ['app/src/global.ts', 'registrar();'],
    ['app/src/app/treinador/agenda.tsx', "import { x } from '../../dominio/x';"],
    ['app/src/app/treinador/outra.tsx', ''],
    ['app/e2e/agenda.spec.ts', "import './apoio';\ngoto('/treinador/agenda')"],
    ['app/e2e/outra.spec.ts', "goto('/treinador/outra')"],
    ['app/e2e/apoio.ts', ''],
  ]);
  const so = (...m) => escolherE2e(m, fontes);
  assert.deepEqual([so().modo, so().partes], ['completa', PARTES_DA_SUITE], 'diff vazio');
  for (const global of ['app/package.json', 'app/package-lock.json', 'app/global.css', 'app/playwright.config.ts', '.github/workflows/e2e-suite.yml', 'scripts/testes-afetados.mjs', 'deploy-local/Caddyfile']) {
    assert.equal(so('app/src/app/treinador/agenda.tsx', global).modo, 'completa', global);
  }
  assert.equal(so('app/jest.setup.ts').partes, 0, 'configuração do jest');
  for (const a of ['app/src/solto.ts', 'app/src/apagado.ts', 'app/assets/marca/logo.png', 'app/e2e/servidor.mjs', 'app/scripts/e2e-partes.mjs']) {
    assert.equal(so('app/src/app/treinador/agenda.tsx', a).modo, 'completa', `${a}: não mapeado`);
  }
  assert.equal(so('app/src/global.ts').modo, 'completa', 'alcança todos');
  const r = so('app/src/app/treinador/agenda.tsx');
  assert.deepEqual([r.modo, r.specs, r.partes], ['reduzida', ['e2e/agenda.spec.ts'], 1], 'uma tela: só o spec dela');
  assert.deepEqual(so('app/src/dominio/x.ts', 'app/src/api/tipos.ts', 'docs/a.md', 'api/pom.xml').specs, ['e2e/agenda.spec.ts']);
  assert.deepEqual(so('app/e2e/apoio.ts').specs, ['e2e/agenda.spec.ts'], 'auxiliar: quem o importa');
  assert.deepEqual(so('app/e2e/outra.spec.ts').specs, ['e2e/outra.spec.ts'], 'o próprio spec');
  assert.equal(so('app/src/dominio/x.test.ts').partes, 0, 'só jest: nenhum spec');
  assert.ok(!soTipos('export type A = 1;\nexport const b = 2;') && !soTipos("import './efeito';\nexport type A = 1;"));
}

/** Formato do GITHUB_OUTPUT; o motivo vai para o log. */
function paraOWorkflow({ modo, motivo, partes, specs }) {
  console.error(`e2e ${modo}: ${motivo}\n${specs.join('\n')}`);
  console.log(`modo=${modo}\ntotal=${partes}\npartes=${JSON.stringify(Array.from({ length: partes }, (_, i) => i + 1))}\nspecs=${specs.join(' ')}`);
}

function proprio() {
  const fontes = new Map([
    ['app/src/dominio/colunas.ts', ''],
    ['app/src/treinador/Blocos.tsx', "import { a } from '../dominio/colunas';"],
    ['app/src/app/treinador/alunos/[id].tsx', "import { Blocos } from '../../../treinador/Blocos';"],
    ['app/src/dominio/colunas.test.ts', "import { a } from './colunas';"],
    ['app/src/outro.ts', "import type { A } from './dominio/colunas';"],
  ]);
  const v = afetados(['app/src/dominio/colunas.ts'], fontes);
  assert.ok(v.has('app/src/app/treinador/alunos/[id].tsx') && v.has('app/src/dominio/colunas.test.ts'));
  assert.ok(!v.has('app/src/outro.ts'), 'import type não conta');
  assert.equal(v.get('app/src/app/treinador/alunos/[id].tsx'), 2);
  const sp = separarTelas(['app/e2e/ficha-x.spec.ts', 'app/e2e/convites.spec.ts', 'app/e2e/agenda.spec.ts'], ['app/src/treinador/BlocosDaFicha.tsx'],
    new Map([['app/src/treinador/BlocosDaFicha.tsx', 0], ['app/src/app/treinador/alunos/[id].tsx', 1]]),
    new Map([['app/e2e/ficha-x.spec.ts', "goto('/treinador/alunos/abc')"], ['app/e2e/convites.spec.ts', "goto('/treinador/alunos/abc')"], ['app/e2e/agenda.spec.ts', "goto('/treinador/agenda')"]]));
  assert.deepEqual(sp, { diretos: ['app/e2e/ficha-x.spec.ts'], possiveis: ['app/e2e/convites.spec.ts'] });
  const rota = rotaDe('app/src/app/treinador/alunos/[id].tsx');
  assert.ok(citaRota('page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`)', rota));
  assert.ok(citaRota("page.goto('/treinador/alunos')", rota), 'a lista leva à ficha');
  const salvar = rotaDe('app/src/app/aluno/sessao/[uid]/salvar.tsx');
  assert.ok(citaRota("page.goto('/aluno/sessao/sx?data=2026-10-19')", salvar), 'a tela de antes leva ao salvar');
  assert.ok(!citaRota("page.goto('/aluno/sessao/sx/sxe1')", salvar), 'tela irmã não conta');
  assert.ok(!citaRota("page.goto('/treinador')", rotaDe('app/src/app/treinador/agenda.tsx')), 'só rota aninhada aceita o pai');
  assert.ok(!citaRota("page.goto('/treinador/agenda')", rota));
  assert.ok(!citaRota("page.goto('/treinador/alunos')", rotaDe('app/src/app/treinador/index.tsx')));
  assert.ok(citaRota("page.goto('/treinador/agenda')", rotaDe('app/src/app/treinador/_layout.tsx')), 'layout vale para baixo');
  const e2e = new Map([['app/e2e/a.spec.ts', "import { abrir } from './apoio';"], ['app/e2e/apoio.ts', "page.goto('/treinador/agenda')"]]);
  assert.ok(alcanca('app/e2e/a.spec.ts', 'app/src/app/treinador/agenda.tsx', e2e), 'endereço no auxiliar');
  const java = testesJava(['api/src/main/java/x/a/ContaService.java'],
    new Map([['api/src/main/java/x/a/ContaService.java', 'class ContaService {}'],
      ['api/src/main/java/x/b/ContaController.java', '@RequestMapping("/contas") class ContaController { ContaService s; }']]),
    new Map([['api/src/test/java/x/b/RotaIntegrationTest.java', 'get("/contas")'], ['api/src/test/java/x/c/OutroTest.java', 'nada']]));
  assert.deepEqual(java, ['api/src/test/java/x/b/RotaIntegrationTest.java']);
  proprioE2e();
  console.log('ok');
}

/** `git cat-file --batch`: cada resposta é um cabeçalho com o tamanho, o conteúdo e uma quebra de linha. */
function lerDoGit(ramo, nomes) {
  const saida = execFileSync('git', ['-C', RAIZ, 'cat-file', '--batch'], { input: nomes.map((a) => `${ramo}:${a}\n`).join(''), maxBuffer: 1 << 29 });
  const fontes = new Map();
  let i = 0;
  for (const nome of nomes) {
    const fim = saida.indexOf(10, i);
    const tamanho = Number(saida.toString('utf8', i, fim).split(' ')[2]);
    if (Number.isNaN(tamanho)) { i = fim + 1; continue; }
    fontes.set(nome, saida.toString('utf8', fim + 1, fim + 1 + tamanho));
    i = fim + tamanho + 2;
  }
  return fontes;
}

function principal(ramo, base = 'origin/main', soE2e = false) {
  const git = (...a) => execFileSync('git', ['-C', RAIZ, '-c', 'core.quotepath=off', ...a], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n').filter(Boolean);
  const mudados = new Set(git('diff', '--name-only', '--no-renames', `${base}...${ramo ?? 'HEAD'}`));
  if (!ramo) for (const a of [...git('diff', '--name-only', '--no-renames', 'HEAD'), ...git('ls-files', '--others', '--exclude-standard')]) mudados.add(a);
  // Os arquivos da branch pedida vêm do próprio git, numa chamada só; os da atual, do disco.
  const ler = (pasta, filtro) => {
    const nomes = (ramo ? git('ls-tree', '-r', '--name-only', ramo, '--', pasta)
      : [...new Set(git('ls-files', '--cached', '--others', '--exclude-standard', '--', pasta))]).filter((a) => filtro.test(a));
    if (ramo) return lerDoGit(ramo, nomes);
    return new Map(nomes.flatMap((a) => {
      try { return [[a, readFileSync(`${RAIZ}/${a}`, 'utf8')]]; } catch { return []; } // apagado e ainda não commitado
    }));
  };
  const fontesDoApp = () => new Map([...ler('app/src', /\.[cm]?[jt]sx?$/), ...ler('app/e2e', /\.[cm]?[jt]sx?$/)]);
  if (soE2e) {
    const tempos = JSON.parse(readFileSync(`${RAIZ}/app/scripts/e2e-tempos.json`, 'utf8'));
    return paraOWorkflow(escolherE2e([...mudados], fontesDoApp(), tempos));
  }
  const lista = [...mudados].filter((a) => !a.endsWith('.md'));
  const doApp = lista.filter((a) => a.startsWith('app/'));
  const imprimir = (titulo, itens) => console.log(`\n== ${titulo}: ${itens.length}\n${itens.sort().join('\n')}`);
  console.log(`Arquivos mudados (sem .md): ${lista.length}`);

  if (doApp.length) {
    const fontes = fontesDoApp();
    const specs = [...fontes.keys()].filter((a) => a.startsWith('app/e2e/') && /\.spec\.tsx?$/.test(a));
    const unidades = [...fontes.keys()].filter((a) => a.startsWith('app/src/') && /\.test\.tsx?$/.test(a));
    const tudo = doApp.find((a) => APP_INTEIRO.test(a));
    const v = afetados(doApp, fontes);
    const { diretos, possiveis } = tudo ? { diretos: [], possiveis: specs } : separarTelas(specs, doApp, v, fontes);
    imprimir('Unidade (jest)', tudo ? unidades : unidades.filter((a) => v.has(a)));
    imprimir('Telas DIRETAS (rode no PC)', diretos);
    imprimir('Telas possíveis (ficam para a CI do PR em rascunho)', possiveis);
    if (tudo) console.log(`\nTudo por causa de ${tudo}.`);
  }

  if (lista.some((a) => a.startsWith('api/'))) {
    const tudo = lista.find((a) => API_INTEIRA.test(a));
    const testes = ler('api/src/test/java', /\.java$/);
    const principais = ler('api/src/main/java', /\.java$/);
    const java = lista.filter((a) => a.startsWith('api/') && a.endsWith('.java'));
    // Outro recurso (texto, modelo): vale para as classes que citam o nome do arquivo.
    for (const r of lista.filter((a) => a.startsWith('api/src/main/resources/'))) {
      const nome = posix.basename(r);
      for (const [a, fonte] of principais) if (fonte.includes(nome)) java.push(a);
    }
    const achados = tudo ? [...testes.keys()].filter((a) => /Test\.java$/.test(a)) : testesJava(java, principais, testes);
    imprimir('Java', achados.map((a) => posix.basename(a, '.java')));
    if (tudo) console.log(`\nTodas por causa de ${tudo}: mvn verify (a CI do PR em rascunho roda).`);
  }

  if (lista.some((a) => a.startsWith('desktop/'))) console.log('\n== Desktop: cargo test em desktop/src-tauri');
  const fora = lista.filter((a) => !/^(app|api|desktop|docs)\//.test(a));
  if (fora.length) console.log(`\n== Sem teste ligado automaticamente, confira à mão:\n${fora.join('\n')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argumentos = process.argv.slice(2);
  const soE2e = argumentos[0] === '--e2e';
  const [ramo, base] = soE2e ? argumentos.slice(1) : argumentos;
  if (ramo === '--test-proprio') proprio();
  else principal(ramo, base, soE2e);
}
