import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

import type { SessoesConcluidasResponse } from '../src/api/tipos';
import { fazerSerie, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * A web troca de versão sozinha (28/12, `docs/planos/web-atualiza-sozinha-28-12.md`), com o Service Worker de verdade e um
 * "deploy" de verdade: cada teste sobe o próprio servidor sobre o export e muda a versão no HTML, no `/version.json` e no
 * `sw.js`. Só dados fictícios.
 */
test.use({ serviceWorkers: 'allow', contextOptions: { reducedMotion: 'reduce' } });

const RAIZ = resolve(`dist-e2e-${process.env.E2E_PORTA ?? 8099}`);
const TIPOS: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const HOJE = new Date('2026-10-19T12:00:00-03:00');

interface Deploy {
  url: string;
  original: string;
  /** A versão publicada agora. */
  versao: string;
  /** HTML preso numa versão antiga (CDN ou navegador teimoso); nulo = o da versão publicada. */
  html: string | null;
  /** Demora dos pacotes (conexão lenta). */
  atraso: number;
  /** Caminhos pedidos ao servidor: prova que houve tentativa de baixar. */
  pedidos: string[];
  servidor: Server;
}

async function publicar(): Promise<Deploy> {
  const original = /"versao":"([0-9a-f]{12})"/.exec(readFileSync(join(RAIZ, 'version.json'), 'utf8'))![1]!;
  const d = { original, versao: original, html: null, atraso: 0, pedidos: [] as string[] } as Deploy;
  d.servidor = createServer((req, res) => {
    const caminho = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    d.pedidos.push(caminho);
    const arquivo = normalize(join(RAIZ, caminho));
    const servido = arquivo.startsWith(RAIZ) && existsSync(arquivo) && statSync(arquivo).isFile() ? arquivo : join(RAIZ, 'index.html');
    let corpo: Buffer | string = readFileSync(servido);
    const html = servido.endsWith('index.html');
    if (html || /(version\.json|sw\.js)$/.test(servido)) corpo = corpo.toString('utf8').replaceAll(original, html ? d.html ?? d.versao : d.versao);
    const responder = () => {
      res.writeHead(200, { 'Content-Type': TIPOS[extname(servido)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(corpo);
    };
    if (d.atraso && caminho.startsWith('/_expo/')) setTimeout(responder, d.atraso);
    else responder();
  });
  await new Promise<void>((ok) => d.servidor.listen(0, '127.0.0.1', ok));
  // `localhost`, como o resto dos specs: a API falsa aborta qualquer outro nome de máquina.
  d.url = `http://localhost:${(d.servidor.address() as { port: number }).port}`;
  return d;
}

let deploy: Deploy;
test.beforeEach(async ({ page }) => {
  deploy = await publicar();
  await page.clock.install({ time: HOJE });
  await page.addInitScript(() => {
    try { localStorage.setItem('treinos:semAbertura', '1'); } catch { /* quadro sem armazenamento */ }
  });
});
test.afterEach(() => {
  deploy.servidor.closeAllConnections();
  deploy.servidor.close();
});

const barra = (page: Page) => page.getByTestId('barra-atualizacao-pwa');
const emUso = (page: Page) => page.locator('meta[name="overtraining-version"]').getAttribute('content');

function contarCargas(page: Page) {
  const contagem = { n: 0 };
  page.on('load', () => { contagem.n += 1; });
  return contagem;
}

const MINUTO = 60_000;

/**
 * Pula o relógio sem `clock.fastForward`: ele corre junto com o timer de tempo real do próprio relógio falso e às vezes a
 * hora volta o salto inteiro, parando os `setInterval` do app (Playwright 1.56.1).
 */
async function passarTempo(page: Page, ms: number) {
  await page.clock.setSystemTime((await page.evaluate(() => Date.now())) + ms);
}

/** O app vai para o segundo plano, o tempo passa e ele volta. */
async function segundoPlano(page: Page, ms = 3 * MINUTO) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await passarTempo(page, ms);
  await page.evaluate(() => {
    delete (document as unknown as { hidden?: boolean }).hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

/** Volta o foco: o app confere o `/version.json` (sem ser um momento de trocar). */
const conferir = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));

/** A pessoa já começou a usar: a abertura deixa de valer como momento de trocar. */
const tocar = (page: Page) => page.mouse.click(2, 2);

async function comSw(page: Page) {
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 15_000 }).toBe(true);
}

const ROTAS_DO_TREINADOR = {
  'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
  'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
  'GET /alunos': { corpo: { itens: [], total: 0 } },
};

async function treinador(page: Page) {
  const api = await simularApi(page, { ...(await sessao(page, TREINADOR)), ...ROTAS_DO_TREINADOR });
  await page.goto(`${deploy.url}/treinador/alunos/novo`);
  await expect(page.getByRole('heading', { name: 'Novo aluno', level: 1 })).toBeVisible();
  await comSw(page);
  return api;
}

/** O que está no aparelho: chaves do app no localStorage, cookies e um registro no IndexedDB de mídia. */
const guardado = async (page: Page, context: BrowserContext) => ({
  // Sem as duas variações de animação sorteadas a cada abertura (`abertura/medidas`): não são dado da pessoa.
  local: await page.evaluate(() => Object.fromEntries(Object.keys(localStorage)
    .filter((k) => k.startsWith('treinos:') && k !== 'treinos:carregamento:ultimo' && k !== 'treinos:abertura:ultima')
    .map((k) => [k, localStorage.getItem(k)]))),
  cookies: (await context.cookies()).map((c) => `${c.name}=${c.value}`),
  midias: await page.evaluate(() => new Promise<string[]>((ok) => {
    const pedido = indexedDB.open('treinos-midias', 1);
    pedido.onupgradeneeded = () => void pedido.result.createObjectStore('midias');
    pedido.onsuccess = () => {
      const chaves = pedido.result.transaction('midias').objectStore('midias').getAllKeys();
      chaves.onsuccess = () => { pedido.result.close(); ok(chaves.result.map(String)); };
    };
  })),
});

test('aberta por dias e duas versões seguidas: troca na volta e na próxima tela, sem perder nada, nas duas abas', async ({ page, context }) => {
  const { errosDaPagina } = await treinador(page);
  await context.addCookies([{ name: 'sessao_ficticia', value: 'abc', url: deploy.url }]);
  await page.evaluate(() => new Promise<void>((ok) => {
    localStorage.setItem('treinos:ficticio:preferencias', '{"tema":"CLARO"}');
    const pedido = indexedDB.open('treinos-midias', 1);
    pedido.onupgradeneeded = () => void pedido.result.createObjectStore('midias');
    pedido.onsuccess = () => {
      const t = pedido.result.transaction('midias', 'readwrite');
      t.objectStore('midias').put({ usuarioId: 'ficticio', guardadaEm: Date.now() }, 'blob:ficticio');
      t.oncomplete = () => { pedido.result.close(); ok(); };
    };
  }));
  const antes = await guardado(page, context);
  const outra = await context.newPage();
  await simularApi(outra, { ...(await sessao(outra, TREINADOR)), ...ROTAS_DO_TREINADOR });
  await outra.goto(`${deploy.url}/treinador/alunos`);
  await expect(outra.getByRole('heading', { name: 'Alunos', level: 1 })).toBeVisible();
  await tocar(outra);
  await tocar(page);

  // Dois dias parado em segundo plano, com deploy no meio.
  deploy.versao = 'aaaaaaaaaaaa';
  const recarregou = page.waitForEvent('load');
  await segundoPlano(page, 48 * 60 * MINUTO);
  await recarregou;
  await expect.poll(() => emUso(page)).toBe('aaaaaaaaaaaa');
  await expect(page).toHaveURL(`${deploy.url}/treinador/alunos/novo`);
  await expect(page.getByRole('heading', { name: 'Novo aluno', level: 1 })).toBeVisible();
  await expect(barra(page)).toHaveCount(0);
  const depois = await guardado(page, context);
  expect(depois.local).toMatchObject(antes.local);
  expect(depois.cookies).toEqual(antes.cookies);
  expect(depois.midias).toEqual(['blob:ficticio']);

  await segundoPlano(outra);
  await expect.poll(() => emUso(outra)).toBe('aaaaaaaaaaaa');
  await expect(outra.getByRole('heading', { name: 'Alunos', level: 1 })).toBeVisible();

  // Segundo deploy: a próxima troca de tela abre o destino já na versão nova.
  await passarTempo(page, 6 * MINUTO);
  await tocar(page);
  deploy.versao = 'bbbbbbbbbbbb';
  await conferir(page);
  const deNovo = page.waitForEvent('load');
  await page.getByRole('link', { name: 'Alunos', exact: true }).first().click();
  await deNovo;
  await expect.poll(() => emUso(page)).toBe('bbbbbbbbbbbb');
  await expect(page).toHaveURL(`${deploy.url}/treinador/alunos`);
  await expect(page.getByRole('heading', { name: 'Alunos', level: 1 })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('overtraining:trocaDeVersao'))).toBeNull();
  expect(errosDaPagina).toEqual([]);
});

test('na abertura, a versão velha que veio do cache troca antes de a pessoa usar', async ({ page }) => {
  await treinador(page);
  deploy.versao = 'aaaaaaaaaaaa';
  deploy.html = deploy.original;
  await page.reload();
  await expect.poll(() => emUso(page)).toBe(deploy.original);
  const recarregou = page.waitForEvent('load');
  deploy.html = null;
  await conferir(page);
  await recarregou;
  await expect.poll(() => emUso(page)).toBe('aaaaaaaaaaaa');
});

test('editor com alteração não troca; a barra só aparece depois de 30 minutos e nada se perde', async ({ page }) => {
  const { errosDaPagina } = await treinador(page);
  const nome = page.getByLabel('Nome', { exact: true });
  await nome.fill('Aluno Fictício da Versão');
  const cargas = contarCargas(page);
  deploy.versao = 'aaaaaaaaaaaa';
  await segundoPlano(page);
  await page.waitForTimeout(3000);
  await expect(barra(page)).toHaveCount(0);
  await passarTempo(page, 31 * MINUTO);
  await expect(barra(page)).toBeVisible();
  await page.screenshot({ path: 'test-results/troca-automatica-barra.png' });
  expect(cargas.n).toBe(0);
  await expect(nome).toHaveValue('Aluno Fictício da Versão');
  expect(errosDaPagina).toEqual([]);
});

test('envio em curso segura a troca; quando termina, troca sozinho', async ({ page }) => {
  await treinador(page);
  let soltar!: () => void;
  const presa = new Promise<void>((ok) => { soltar = ok; });
  await page.route('**/api/foto-ficticia', async (rota) => { await presa; await json(rota, {}); });
  await tocar(page);
  await page.evaluate(() => { void fetch('/api/foto-ficticia', { method: 'POST', body: new FormData() }); });
  const cargas = contarCargas(page);
  deploy.versao = 'aaaaaaaaaaaa';
  await segundoPlano(page);
  await page.waitForTimeout(3000);
  expect(cargas.n).toBe(0);
  soltar();
  await expect.poll(() => emUso(page)).toBe('aaaaaaaaaaaa');
});

test('sem internet só troca na volta; HTML velho ou conexão lenta com a pessoa usando não recarregam nem entram em laço', async ({ page, context }) => {
  const { errosDaPagina } = await treinador(page);
  await tocar(page);
  const cargas = contarCargas(page);
  const caches = () => page.evaluate(() => window.caches.keys());
  const antes = await caches();
  const paginas = () => deploy.pedidos.filter((c) => c.startsWith('/treinador')).length;
  const pacotes = () => deploy.pedidos.filter((c) => c.startsWith('/_expo/')).length;

  deploy.versao = 'aaaaaaaaaaaa';
  // O app precisa saber da versão nova antes de a rede cair.
  const resposta = page.waitForResponse(/version\.json/);
  await conferir(page);
  await (await resposta).finished();
  await context.setOffline(true);
  await segundoPlano(page);
  await page.waitForTimeout(3000);
  expect(cargas.n).toBe(0);
  expect(await caches()).toEqual(antes);
  await expect(page.getByRole('heading', { name: 'Novo aluno', level: 1 })).toBeVisible();
  // A internet voltou e ninguém tocou desde a volta ao app: agora troca, uma vez.
  const recarregou = page.waitForEvent('load');
  await context.setOffline(false);
  await recarregou;
  await expect.poll(() => emUso(page)).toBe('aaaaaaaaaaaa');
  await expect(page.getByRole('heading', { name: 'Novo aluno', level: 1 })).toBeVisible();
  expect(cargas.n).toBe(1);
  // O Service Worker novo instala e fica em espera (o antigo segue até fechar o app): espera o cache dele existir.
  await expect.poll(caches, { timeout: 15_000 }).toContain('overtraining-shell-aaaaaaaaaaaa');
  const assentados = await caches();

  // Outra versão no `/version.json`, mas o HTML que chega ainda é o velho: não recarrega nem apaga nada.
  await passarTempo(page, 6 * MINUTO);
  await tocar(page);
  deploy.versao = 'bbbbbbbbbbbb';
  deploy.html = 'aaaaaaaaaaaa';
  const paginasAntes = paginas();
  // Como acima: sem a resposta do version.json o app volta do segundo plano sem saber da versão nova.
  const outra = page.waitForResponse(/version\.json/);
  await conferir(page);
  await (await outra).finished();
  await segundoPlano(page);
  await expect.poll(paginas).toBeGreaterThan(paginasAntes);
  await page.waitForTimeout(3000);
  expect(cargas.n).toBe(1);
  expect(await caches()).toEqual(expect.arrayContaining(assentados));

  deploy.html = null;
  deploy.atraso = 3000;
  await page.evaluate(() => window.caches.keys().then((n) => Promise.all(n.map((c) => window.caches.delete(c)))));
  await passarTempo(page, 6 * MINUTO);
  await tocar(page);
  const pacotesAntes = pacotes();
  await segundoPlano(page);
  await expect.poll(pacotes).toBeGreaterThan(pacotesAntes);
  await tocar(page);
  await page.waitForTimeout(5000);
  expect(cargas.n).toBe(1);
  expect(errosDaPagina).toEqual([]);
});

test('a troca que já falhou duas vezes não se repete sozinha: fica registrada e sobra a barra', async ({ page }) => {
  await treinador(page);
  await page.evaluate(() => localStorage.setItem('overtraining:trocaDeVersao', JSON.stringify({ versao: 'bbbbbbbbbbbb', tentativas: 2, em: '2026-10-19T12:00:00Z' })));
  const avisos: string[] = [];
  page.on('console', (m) => { if (m.type() === 'warning') avisos.push(m.text()); });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Novo aluno', level: 1 })).toBeVisible();
  await expect.poll(() => avisos.join(' ')).toContain('a troca para bbbbbbbbbbbb não pegou');
  const cargas = contarCargas(page);
  deploy.versao = 'bbbbbbbbbbbb';
  await conferir(page);
  await expect(barra(page)).toBeVisible();
  await page.waitForTimeout(3000);
  expect(cargas.n).toBe(0);
});

test('aluno: digitar a série e chegar versão nova não perde o digitado; a série pendente fica e continua logado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Segunda - Costas', 1, 2)])),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    // A série marcada fica pendente no aparelho o teste inteiro.
    'POST /aluno/execucoes/lote': { status: 503, corpo: { mensagem: 'fora do ar' } },
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
  });
  await page.goto(`${deploy.url}/aluno/sessao/sx?data=2026-10-19`);
  await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sx\/sxe1/);
  await comSw(page);
  await fazerSerie(page, 1, '40', '8');
  const carga = page.getByLabel(/^Carga da série 2/).first();
  await carga.fill('42');

  const cargas = contarCargas(page);
  deploy.versao = 'aaaaaaaaaaaa';
  await segundoPlano(page);
  await page.waitForTimeout(3000);
  expect(cargas.n).toBe(0);
  await expect(carga).toHaveValue('42');
  await expect(barra(page)).toHaveCount(0);

  // Sai do exercício: o treino continua em andamento, então nem a próxima tela troca.
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(page).toHaveURL(/\/aluno\/treino/);
  await page.waitForTimeout(3000);
  expect(cargas.n).toBe(0);

  // Descartado o andamento, quem estava ocupado terminou: troca sozinho, logado e com tudo no aparelho.
  const series = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('treinos:')).map((k) => localStorage.getItem(k)).join('|'));
  await page.getByRole('button', { name: 'Descartar treino', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: /^Descartar treino$/ }).click();
  await expect.poll(() => emUso(page), { timeout: 20_000 }).toBe('aaaaaaaaaaaa');
  await expect(page).toHaveURL(/\/aluno\/treino/);
  expect(await series()).toContain('"situacao":"LOCAL"');

  await page.goto(`${deploy.url}/aluno/sessao/sx/sxe1?data=2026-10-19`);
  await expect(page.getByLabel(/^Carga da série 2/).first()).toHaveValue('42');
  expect(errosDaPagina).toEqual([]);
});
