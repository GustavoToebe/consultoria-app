import { expect, test, type Page, type Route } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

import type { RelatorioDoAluno } from '../src/api/relatorioTipos';
import type { AlunoDetalhe, FotoDaLinha } from '../src/api/tipos';
import { medidasVazias } from '../src/dominio/avaliacaoFisica';
import { dia, relatorio, serie, sessao as treino, trecho } from '../src/dominio/relatorioDoAluno.apoioTeste';
import { fixarHoje } from './aluno';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Relatório único da ficha (videos-plano-unico 2B): a mesma consulta na leitura, na prévia e no PDF; permissão revalidada ao gerar;
 * vazio e erro. As contas têm teste em `src/dominio`; aqui, a tela e o PDF de verdade (`page.pdf`). Hoje = segunda, 19/10/2026.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAPTURAS = 'test-results/relatorio';
const ID = 'a0000000-0000-4000-8000-0000000000e2';
const NOME = 'Aluna Fictícia de Nome Comprido dos Santos Albuquerque Montenegro';
const FICHA: AlunoDetalhe = {
  id: ID, nome: NOME, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 30, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, usoDeImagemAutorizadoEm: '2026-08-01T12:00:00Z',
};
const ABC = [treino('a', 'Treino A', 1), treino('b', 'Treino B', 3), treino('c', 'Treino C', 5)];
const comum = { geradoEm: '2026-10-19T15:00:00Z', pausasConhecidasDesde: '2025-10-19' };

/** Plano desde 28/09: três semanas inteiras, 9 previstos e 7 feitos; antes dele, nenhum plano. */
const TRINTA_DIAS = relatorio({
  ...comum, de: '2026-09-20', ate: '2026-10-19',
  programacao: [trecho('2026-09-28', '2026-10-19', ABC, { titulo: 'Força' })],
  dias: [
    dia('2026-09-28', 'a'), dia('2026-10-01', 'b'), dia('2026-10-02', 'c', [serie(32.5, 10)]),
    dia('2026-10-05', 'a', [serie(35, 10), serie(null, 10)]), dia('2026-10-07', 'b'), dia('2026-10-12', 'a', [serie(37.5, 10)]), dia('2026-10-14', 'b'),
  ],
  recordes: [{ data: '2026-10-12', exercicioId: 'r', exercicio: 'Remada fictícia', recordes: [{ tipo: 'MAIOR_CARGA', carga: 37.5, repeticoes: 10, valor: 37.5 }] }],
  pesos: [{ data: '2026-09-21', pesoKg: 70 }, { data: '2026-10-17', pesoKg: 68.4 }],
  avaliacoes: [{ data: '2026-10-10', medidas: { ...medidasVazias(), cintura: 74.5 } }],
});

const maisDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const EXERCICIOS = [
  'Agachamento livre com barra e pausa de três segundos no fundo da amplitude', 'Supino reto', 'Remada curvada', 'Levantamento terra romeno',
  'Desenvolvimento com halteres', 'Puxada alta com pegada neutra', 'Cadeira extensora', 'Mesa flexora', 'Elevação lateral', 'Rosca direta', 'Tríceps na polia', 'Panturrilha em pé',
];
/** Seis meses com troca de plano: tabelas que passam de uma página. */
const SEIS_MESES = (): RelatorioDoAluno => {
  const de = '2026-04-20';
  const dias = Array.from({ length: 26 }, (_, semana) => [0, 2, 4].filter((d) => (semana + d) % 7 !== 0).map((d, i) => ({
    ...dia(maisDias(de, semana * 7 + d), ['a', 'b', 'c'][i % 3]),
    sessoes: [{
      sessaoUid: ['a', 'b', 'c'][d / 2], sessao: 'Treino', planoVersaoId: 'v',
      exercicios: EXERCICIOS.slice(d * 2, d * 2 + 4).map((nome, k) => ({
        exercicioUid: nome, exercicioId: nome, nome, grupoMuscular: 'Geral', series: [serie(20 + k * 10 + semana, 10), serie(20 + k * 10 + semana, 8)],
      })),
    }],
  }))).flat();
  return relatorio({
    ...comum, de, ate: '2026-10-19', dias,
    programacao: [
      trecho(de, '2026-07-31', ABC, { titulo: 'Adaptação', numero: 2 }),
      trecho('2026-08-01', '2026-10-19', ABC, { titulo: 'Força com ênfase em membros inferiores e retorno gradual', numero: 1 }),
    ],
  });
};

async function abrir(page: Page, largura: number, o: { tema?: 'CLARO' | 'ESCURO'; rotas?: RespostasApi; permissoes?: string[] } = {}) {
  await fixarHoje(page);
  await page.setViewportSize({ width: largura, height: largura < 700 ? 844 : 900 });
  await page.addInitScript(([id, tema]) => {
    localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema, larguraConteudo: 'AUTOMATICA' }));
    // A impressão do navegador não abre no teste: só conta, e o bloco de impressão fica para o `page.pdf`.
    (window as unknown as { impressoes: number }).impressoes = 0;
    window.print = () => { (window as unknown as { impressoes: number }).impressoes += 1; };
  }, [TREINADOR.id, o.tema ?? 'CLARO'] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'ATUALIZACAO_LER', 'TREINO_LER'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    [`GET /alunos/${ID}/relatorio`]: (p, route) => json(route, p.busca.get('de') === '2026-09-20' ? TRINTA_DIAS : SEIS_MESES()),
    ...o.rotas,
  });
  await page.goto(`/treinador/alunos/${ID}/relatorio`);
  await expect(page.getByRole('heading', { level: 1, name: 'Relatório do aluno' })).toBeVisible();
  return api;
}

const periodo = (page: Page, nome: string) => page.getByRole('radiogroup', { name: 'Período do relatório' }).getByRole('radio', { name: nome, exact: true });
const modo = (page: Page, nome: string) => page.getByRole('radio', { name: nome, exact: true });
const consultas = (pedidos: { caminho: string }[]) => pedidos.filter((p) => p.caminho.endsWith('/relatorio')).length;
const impressoes = (page: Page) => page.evaluate(() => (window as unknown as { impressoes: number }).impressoes);
const semRolagemHorizontal = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
/** A página rola por dentro: para a captura inteira, a janela cresce até caber tudo e depois volta. */
async function capturar(page: Page, nome: string) {
  const janela = page.viewportSize() as { width: number; height: number };
  const sobra = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('div')].map((e) => (/auto|scroll/.test(getComputedStyle(e).overflowY) ? e.scrollHeight - e.clientHeight : 0))));
  await page.setViewportSize({ width: janela.width, height: Math.min(9000, janela.height + sobra) });
  await page.screenshot({ path: `${CAPTURAS}/${nome}.png` });
  await page.setViewportSize(janela);
}

/** O PDF que o Chromium imprime da página, e quantas folhas ele tem. */
async function pdfDaPagina(page: Page, nome: string): Promise<number> {
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  mkdirSync(CAPTURAS, { recursive: true });
  writeFileSync(`${CAPTURAS}/${nome}.pdf`, pdf);
  return (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
}

for (const [largura, tema] of [[1280, 'CLARO'], [1280, 'ESCURO'], [390, 'CLARO'], [390, 'ESCURO']] as const) {
  test(`7 de 9 previstos: a conta na leitura, na prévia e no PDF (${largura}, ${tema})`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, largura, { tema });
    const conta = '7 de 9 treinos previstos: 7 ÷ 9 = 77,8%.';
    // No PC abre na prévia em páginas; no celular, na leitura.
    if (largura === 1280) {
      await expect(page.getByTestId('pagina-do-pdf').first()).toContainText(conta);
      await capturar(page, `previa-${largura}-${tema}`);
      await modo(page, 'Ler na tela').click();
    }
    await expect(page.getByText(conta)).toBeVisible();
    await expect(page.getByLabel('Adesão: 77,8%. 7 de 9')).toBeVisible();
    await expect(page.getByText(/Sem plano publicado: 20\/09 a 27\/09/)).toBeVisible();
    await expect(page.getByText('09/10: Treino C')).toBeVisible();
    await semRolagemHorizontal(page);
    await capturar(page, `leitura-${largura}-${tema}`);

    // Gerar consulta de novo (dado e permissão do momento) e imprime o mesmo conteúdo.
    const antes = consultas(pedidos);
    await page.getByRole('button', { name: 'Gerar PDF' }).click();
    await expect.poll(() => impressoes(page)).toBe(1);
    expect(consultas(pedidos)).toBe(antes + 1);
    await expect(page.locator('#treinos-impressao')).toContainText(conta);
    await expect(page.locator('#treinos-impressao')).toContainText(NOME);
    expect(pedidos.filter((p) => p.metodo !== 'GET' && !p.caminho.startsWith('/auth'))).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [1280, 390]) {
  test(`seis meses: troca de plano, nomes longos e tabelas em várias páginas, iguais às do PDF (${largura})`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura);
    await periodo(page, '6 meses').click();
    await modo(page, 'Prévia do PDF').click();
    const paginas = page.getByTestId('pagina-do-pdf');
    await expect(page.getByText(/^\d+ páginas em A4$/)).toBeVisible();
    await expect(page.getByTestId('paginas-do-pdf')).toContainText('Planos do período');
    // A tabela que passa de página repete o cabeçalho, e nenhuma folha corta o que tem dentro.
    await expect(paginas.nth(2).locator('thead').first()).toBeVisible();
    for (const p of await paginas.all()) expect(await p.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
    await semRolagemHorizontal(page);
    await capturar(page, `seis-meses-previa-${largura}`);
    const total = await paginas.count();
    await modo(page, 'Ler na tela').click();
    await expect(page.getByText(EXERCICIOS[0]).first()).toBeVisible();
    await semRolagemHorizontal(page);
    await capturar(page, `seis-meses-leitura-${largura}`);
    await page.getByRole('button', { name: 'Gerar PDF' }).click();
    await expect.poll(() => impressoes(page)).toBe(1);
    expect(await pdfDaPagina(page, `seis-meses-${largura}`)).toBe(total);
    expect(errosDaPagina).toEqual([]);
  });
}

test('escolher as seções e o intervalo; medidas só entram quando marcadas', async ({ page }) => {
  const { pedidos } = await abrir(page, 1280);
  await modo(page, 'Ler na tela').click();
  const secao = (nome: string) => page.getByTestId('relatorio').getByRole('heading', { level: 2, name: nome });
  await expect(secao('Adesão')).toBeVisible();
  await expect(secao('Peso e medidas')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Peso e medidas' }).click();
  await expect(secao('Peso e medidas')).toBeVisible();
  await expect(page.getByText('70 kg (21/09)')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Adesão', exact: true }).click();
  await expect(secao('Adesão')).toHaveCount(0);
  // Datas livres: a inválida não consulta; a válida leva o intervalo inteiro.
  await periodo(page, 'Escolher').click();
  const antes = consultas(pedidos);
  await page.getByRole('textbox', { name: 'Até', exact: true }).fill('01/09/2026');
  await expect(page.getByText('O fim vem antes do início.')).toBeVisible();
  expect(consultas(pedidos)).toBe(antes);
  await page.getByRole('textbox', { name: 'De', exact: true }).fill('01/08/2026');
  await expect.poll(() => pedidos.filter((p) => p.caminho.endsWith('/relatorio')).at(-1)?.busca.toString()).toBe('de=2026-08-01&ate=2026-09-01');
  await capturar(page, 'escolher-1280');
  // Nenhuma seção: o botão diz o motivo.
  for (const c of await page.getByRole('group', { name: 'Seções do relatório' }).getByRole('checkbox', { checked: true }).all()) await expect(c).toBeVisible();
  while (await page.getByRole('group', { name: 'Seções do relatório' }).getByRole('checkbox', { checked: true }).count()) {
    await page.getByRole('group', { name: 'Seções do relatório' }).getByRole('checkbox', { checked: true }).first().click();
  }
  await expect(page.getByText('Marque ao menos uma seção.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gerar PDF' })).toBeDisabled();
});

const verPixel = async (_p: unknown, route: Route) => {
  const imagem = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await route.fulfill({ status: 200, contentType: 'image/png', body: imagem });
};

test('fotos: a prévia só vê a primeira e a última de cada posição; baixar (auditado) é ao gerar, e só com a autorização', async ({ page }) => {
  let autorizado = true;
  const foto = (fotoId: string, data: string): FotoDaLinha => ({ fotoId, origem: 'ATUALIZACAO', origemId: 'o', data, perguntaId: 'q', posicao: 'Frente', ordem: 1, pesoKg: null });
  const { pedidos } = await abrir(page, 1280, {
    rotas: {
      [`GET /alunos/${ID}/fotos`]: { corpo: [foto('f0', '2026-08-01'), foto('f1', '2026-09-22'), foto('f2', '2026-10-01'), foto('f3', '2026-10-18')] },
      [`GET /alunos/${ID}`]: (_p, route) => json(route, { ...FICHA, usoDeImagemAutorizadoEm: autorizado ? FICHA.usoDeImagemAutorizadoEm : null }),
      'GET /atualizacoes/{id}/fotos/{fotoId}': verPixel,
      [`POST /alunos/${ID}/fotos/{fotoId}/download`]: verPixel,
    },
  });
  await page.getByRole('checkbox', { name: 'Fotos' }).click();
  await expect(page.getByTestId('paginas-do-pdf').locator('img[alt^="Frente"]')).toHaveCount(2);
  const baixadas = () => pedidos.filter((p) => p.caminho.endsWith('/download')).map((p) => p.caminho.split('/').at(-2)).sort();
  expect(pedidos.filter((p) => p.caminho.startsWith('/atualizacoes/o/fotos/')).map((p) => p.caminho.split('/').at(-1)).sort()).toEqual(['f1', 'f3']);
  expect(baixadas()).toEqual([]);
  await page.getByRole('button', { name: 'Gerar PDF' }).click();
  await expect.poll(() => impressoes(page)).toBe(1);
  expect(baixadas()).toEqual(['f1', 'f3']);
  await expect(page.locator('#treinos-impressao img[alt^="Frente"]')).toHaveCount(2);

  // O aluno retirou a autorização com a tela aberta: nada é baixado nem impresso, e a opção diz o motivo.
  autorizado = false;
  await page.getByRole('button', { name: 'Gerar PDF' }).click();
  await expect(page.getByText('O PDF não foi gerado: o aluno retirou a autorização de uso das fotos.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Fotos' })).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: 'Fotos' })).not.toBeChecked();
  await expect(page.getByText('O aluno ainda não autorizou o uso das fotos.', { exact: false })).toBeVisible();
  await expect(page.getByTestId('paginas-do-pdf').locator('img[alt^="Frente"]')).toHaveCount(0);
  expect(await impressoes(page)).toBe(1);
  expect(baixadas()).toEqual(['f1', 'f3']);
  await capturar(page, 'fotos-sem-autorizacao-1280');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: /^O que entra/ }).click();
  await semRolagemHorizontal(page);
  await capturar(page, 'fotos-sem-autorizacao-390');
});

test('perdeu a permissão com a tela aberta: não imprime e a prévia sai', async ({ page }) => {
  let permitido = true;
  await abrir(page, 1280, {
    rotas: { [`GET /alunos/${ID}/relatorio`]: (_p, route) => { const e = erroApi(403, 'Sem permissão para esta ação.'); return permitido ? json(route, TRINTA_DIAS) : json(route, e.corpo, e.status); } },
  });
  await expect(page.getByTestId('pagina-do-pdf').first()).toBeVisible();
  permitido = false;
  await page.getByRole('button', { name: 'Gerar PDF' }).click();
  await expect(page.getByText('O PDF não foi gerado.', { exact: false })).toBeVisible();
  await expect(page.getByTestId('pagina-do-pdf')).toHaveCount(0);
  expect(await impressoes(page)).toBe(0);
  await capturar(page, 'sem-permissao-1280');
});

for (const largura of [1280, 390]) {
  test(`erro da API e período sem nada (${largura})`, async ({ page }) => {
    let falhas = 1;
    await abrir(page, largura, {
      rotas: {
        [`GET /alunos/${ID}/relatorio`]: (p, route) => {
          if (falhas-- > 0) { const e = erroApi(500, 'Erro inesperado.'); return json(route, e.corpo, e.status); }
          return json(route, relatorio({ ...comum, de: p.busca.get('de') ?? '2026-06-01', ate: '2026-10-19', programacao: null, pausas: null }));
        },
      },
      permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER'],
    });
    const tentar = page.getByRole('button', { name: /Tentar/ });
    await expect(tentar).toBeVisible();
    await capturar(page, `erro-${largura}`);
    await tentar.click();
    // Sem `TREINO_LER` não há previsto: a única seção que sobra diz isso; sem ela, o vazio com a saída.
    await expect(page.getByTestId('relatorio')).toContainText('Seu perfil não vê os planos de treino');
    if (largura === 390) await page.getByRole('button', { name: /^O que entra/ }).click();
    await page.getByRole('checkbox', { name: 'O que não foi registrado' }).click();
    await expect(page.getByText('Nada para mostrar neste período')).toBeVisible();
    await capturar(page, `vazio-${largura}`);
    await page.getByRole('button', { name: 'Ver desde o início' }).click();
    await expect(periodo(page, 'Desde o início')).toBeChecked();
  });
}
