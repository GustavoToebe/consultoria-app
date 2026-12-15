import { expect, test, type Page } from '@playwright/test';

import { fixarHoje } from './aluno';
import { abrirRota, ACESSO_TOTAL } from './sem-faixa-vazia/base';
import { apiDaFicha, ID_DA_FICHA } from './sem-faixa-vazia/dados-a/ficha';

/**
 * Medida da troca de abas da ficha do aluno (texto D, 14/12): por aba, o tempo do clique até a aba ficar completa (sem
 * esqueleto), na primeira e na segunda visita; quantos pedidos à API; quantas "ondas" (pedido que só sai depois de outro
 * voltar = cascata); e quantos repetem um caminho já pedido. Cada resposta da API falsa demora `LATENCIA` ms, para a cascata
 * aparecer no tempo. Não é teste de regressão: roda só com `MEDIR_ABAS=1` e imprime a tabela (o relatório do D).
 */
const LATENCIA = 150;
const ABAS = [['Resumo', 'resumo'], ['Planos', 'planos'], ['Acompanhamento', 'acompanhamento'], ['Evolução', 'evolucao'], ['Contratos', 'contratos'], ['Ficha do aluno', 'ficha']] as const;
const eu = { permissoes: [...ACESSO_TOTAL, 'ALUNO_ANONIMIZAR', 'ALUNO_EXPORTAR', 'CONTRATO_ALTERAR', 'REGISTRO_REAGIR', 'REGRA_ATENCAO_ALTERAR'] };

interface Pedido { caminho: string; inicio: number; fim: number }

/** Completa: nenhum esqueleto (`progressbar` sem valor) e nenhum pedido em voo por 300 ms (contados pela rota da medida). */
async function esperarCompleta(page: Page, emVoo: () => number, ultimoFim: () => number) {
  await expect.poll(async () => {
    const esqueletos = await page.evaluate(() => document.querySelectorAll('[role="progressbar"]:not([aria-valuenow])').length);
    return esqueletos === 0 && emVoo() === 0 && Date.now() - ultimoFim() >= 300;
  }, { timeout: 30_000, intervals: [50] }).toBe(true);
}

/** Os caminhos que só saíram depois de outra onda voltar (a cascata). */
function cascata(pedidos: Pedido[]): string {
  const ordem = [...pedidos].sort((a, b) => a.inicio - b.inicio);
  if (!ordem.length) return '';
  const fimDaPrimeira = ordem.filter((p) => p.inicio < ordem[0].fim).reduce((m, p) => Math.max(m, p.fim), 0);
  const depois = ordem.filter((p) => p.inicio >= fimDaPrimeira).map((p) => p.caminho);
  return depois.length ? ` | depois: ${[...new Set(depois)].join(', ')}` : '';
}

function ondas(pedidos: Pedido[]): number {
  let n = 0;
  let fimDaOnda = -Infinity;
  for (const p of [...pedidos].sort((a, b) => a.inicio - b.inicio)) {
    if (p.inicio >= fimDaOnda) { n += 1; fimDaOnda = p.fim; } else fimDaOnda = Math.max(fimDaOnda, p.fim);
  }
  return n;
}

test('medida da troca de abas da ficha', async ({ page }) => {
  test.skip(!process.env.MEDIR_ABAS, 'só com MEDIR_ABAS=1');
  test.setTimeout(240_000);
  const pedidos: Pedido[] = [];
  const todos: string[] = [];
  const t00 = Date.now();
  page.on('request', (r) => { if (r.url().includes('/api/')) todos.push(`${Date.now() - t00}ms ${new URL(r.url()).pathname}`); });
  page.on('console', (m) => { if (process.env.MEDIR_ABAS === 'detalhe' && m.type() === 'error') todos.push(`console: ${m.text().slice(0, 120)}`); });
  let voando = 0;
  let ultimoFim = 0;
  await abrirRota(page, {
    arquivo: 'treinador/alunos/[id]', nome: 'medida', caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=resumo`, preparar: fixarHoje, eu, pronta: /./, api: apiDaFicha(),
  }, { largura: 1920, altura: 1080, nome: '1920' }, false);
  // Registrada depois da API falsa: a rota mais nova roda primeiro, espera a latência e cede com `fallback`.
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const inicio = Date.now();
    voando += 1;
    await new Promise((ok) => setTimeout(ok, LATENCIA));
    const url = new URL(route.request().url());
    pedidos.push({ caminho: `${route.request().method()} ${url.pathname.replace(/^\/api/, '')}`, inicio, fim: Date.now() });
    voando -= 1;
    ultimoFim = Date.now();
    await route.fallback();
  });
  // A abertura da ficha ainda está buscando: espera ela terminar antes da primeira troca.
  await page.waitForTimeout(1500);
  await esperarCompleta(page, () => voando, () => ultimoFim);
  const linhas: string[] = [];
  const jaPedidos = new Set(pedidos.map((p) => p.caminho));
  if (process.env.MEDIR_ABAS === 'detalhe') linhas.push(`abertura (todos): ${todos.join(' | ')}`);
  for (const visita of [1, 2]) {
    for (const [rotulo] of ABAS) {
      if (visita === 1 && rotulo === 'Resumo') continue;
      const t0 = Date.now();
      await page.getByRole('tab', { name: rotulo, exact: true }).click();
      // Visível: a aba já desenhada e sem esqueleto (o que a pessoa vê), mesmo com a revalidação ainda na rede.
      await expect(page.getByRole('tab', { name: rotulo, exact: true })).toHaveAttribute('aria-selected', 'true');
      await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => ok(null))));
      await page.waitForFunction(() => document.querySelectorAll('[role="progressbar"]:not([aria-valuenow])').length === 0, null, { polling: 16, timeout: 30_000 });
      const visivel = Date.now() - t0;
      await esperarCompleta(page, () => voando, () => ultimoFim);
      // O tempo sem os 300 ms de espera do fim; o pedido é da aba pelo início (depois do clique).
      const t = Math.max(0, Date.now() - t0 - 300);
      const daAba = pedidos.filter((p) => p.inicio >= t0);
      const repetidos = daAba.filter((p) => jaPedidos.has(p.caminho)).length;
      daAba.forEach((p) => jaPedidos.add(p.caminho));
      linhas.push(`${visita}ª | ${rotulo} | visível ~${visivel} ms | completa ~${t} ms | ${daAba.length} pedidos | ${ondas(daAba)} ondas | ${repetidos} repetidos${cascata(daAba)}`);
      if (process.env.MEDIR_ABAS === 'detalhe') linhas.push(`   ${daAba.map((p) => p.caminho).join(', ')}`);
    }
  }
  console.log(`\nMEDIDA (latência ${LATENCIA} ms por pedido)\n${linhas.join('\n')}`);
});

/** A rolagem da tela (a `ScrollView` da `Tela`, um `div` com `overflow-y`): a maior que rola. */
const rolagemDaTela = (page: Page) => page.evaluate(() => {
  const nos = [...document.querySelectorAll<HTMLElement>('div')].filter((d) => d.scrollHeight > d.clientHeight + 50 && /(auto|scroll)/.test(getComputedStyle(d).overflowY));
  return nos.sort((a, b) => b.clientHeight - a.clientHeight)[0]?.scrollTop ?? -1;
});
const rolarATela = (page: Page, y: number) => page.evaluate((alvo) => {
  const nos = [...document.querySelectorAll<HTMLElement>('div')].filter((d) => d.scrollHeight > d.clientHeight + 50 && /(auto|scroll)/.test(getComputedStyle(d).overflowY));
  // `scrollTop` direto: o react-native-web troca o `scrollTo` do nó pelo dele (`{ x, y }`).
  const no = nos.sort((a, b) => b.clientHeight - a.clientHeight)[0];
  if (no) no.scrollTop = alvo;
}, y);

test('a aba que volta aparece sem esqueleto e sem ir à rede, e na rolagem onde estava (texto D, 15/12)', async ({ page }) => {
  await abrirRota(page, {
    arquivo: 'treinador/alunos/[id]', nome: 'volta', caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=resumo`, preparar: fixarHoje, eu, pronta: /./, api: apiDaFicha(),
  }, { largura: 1280, altura: 700, nome: '1280' }, false);
  const aba = (nome: string) => page.getByRole('tab', { name: nome, exact: true });
  const semEsqueleto = () => expect.poll(() => page.evaluate(() => document.querySelectorAll('[role="progressbar"]:not([aria-valuenow])').length)).toBe(0);
  await aba('Acompanhamento').click();
  await semEsqueleto();
  await expect(page.getByText('Frequência e mobilidade').first()).toBeVisible();
  await rolarATela(page, 300);
  await expect.poll(() => rolagemDaTela(page)).toBe(300);
  await aba('Resumo').click();
  await semEsqueleto();
  await expect.poll(() => rolagemDaTela(page)).toBe(0);

  const pedidos: string[] = [];
  page.on('request', (r) => { if (r.url().includes(`/api/alunos/${ID_DA_FICHA}`)) pedidos.push(new URL(r.url()).pathname); });
  await aba('Acompanhamento').click();
  // Na hora: o que estava no cache já está na tela, sem esqueleto em nenhum quadro, e sem nenhum pedido do aluno.
  expect(await page.evaluate(() => document.querySelectorAll('[role="progressbar"]:not([aria-valuenow])').length)).toBe(0);
  await expect(page.getByText('Frequência e mobilidade').first()).toBeVisible();
  await expect.poll(() => rolagemDaTela(page)).toBe(300);
  await page.waitForTimeout(500);
  expect(pedidos).toEqual([]);
});
