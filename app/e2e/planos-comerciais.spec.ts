import { expect, test, type Page } from '@playwright/test';

import type { PlanoResponse } from '../src/api/financeiroTipos';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { estadoFinanceiro, rotasDoFinanceiro, sessaoComFinanceiro, type EstadoFinanceiro } from './financeiro-falso';
import { caixaParada } from './layoutEstavel';

/**
 * Planos comerciais (redesenho de 15/12, `docs/planos/planos-comerciais-redesenho-15-12.md`): a lista em tabela (colunas,
 * chips, ordem, "Mostrar arquivados", arquivar pelo ⋯ com confirmação, a linha abrindo o editar) e o modal em duas colunas
 * (seções, valor e periodicidade na mesma linha, equivalente mensal ao vivo, "pelo menos um", prévia da inscrição, criar,
 * editar e sair sem salvar). Relógio fixo, só dados fictícios, API simulada.
 */

const plano = (n: number, parcial: Partial<PlanoResponse> = {}): PlanoResponse => ({
  id: `f0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, nome: `Plano ${n}`, valorCentavos: 15_000, periodicidade: 'MENSAL',
  arquivado: false, criadoEm: '2026-10-01T12:00:00Z', versao: 3, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null,
  incluiTreino: true, incluiDieta: true, mostrarNaInscricao: true, ...parcial,
});

const PLANOS = [
  plano(1, { nome: 'Mensal', valorCentavos: 32_000, tempoMinimoMeses: 12, incluiDieta: false }),
  plano(2, { nome: 'Anual', valorCentavos: 299_700, periodicidade: 'ANUAL', linkDePagamento: 'https://pagamento.exemplo.invalid/a' }),
  plano(3, { nome: 'Free', valorCentavos: 1, periodicidade: 'PARCELA_UNICA', mostrarNaInscricao: false }),
  plano(4, { nome: 'Antigo', arquivado: true }),
];

async function abrir(page: Page, estado: EstadoFinanceiro, largura = 1280, caminho = '/treinador/financeiro?aba=planos', extra: RespostasApi = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado),
    // O Free fica de fora: plano ausente da resposta não tem ninguém ativo.
    'GET /financeiro/planos/alunos-ativos': { corpo: [{ planoId: PLANOS[0].id, alunosAtivos: 12 }, { planoId: PLANOS[1].id, alunosAtivos: 1 }] },
    ...extra,
    'POST /financeiro/planos/{id}/desarquivar': (p, route) => {
      const alvo = estado.planos.find((x) => p.caminho.includes(x.id));
      if (alvo) alvo.arquivado = false;
      return json(route, alvo);
    },
    'POST /financeiro/planos/{id}/arquivar': (p, route) => {
      const alvo = estado.planos.find((x) => p.caminho.includes(x.id));
      if (alvo) alvo.arquivado = true;
      return json(route, alvo);
    },
  });
  await page.goto(caminho);
  return api;
}

const linhas = (page: Page) => page.getByRole('button', { name: /^Abrir plano / });

test.describe('lista', () => {
  test('colunas, chips e textos de cada plano; ordem com a inscrição antes dos internos', async ({ page }) => {
    const { errosDaPagina } = await abrir(page, estadoFinanceiro({ planos: structuredClone(PLANOS) }));
    const tabela = page.getByRole('table', { name: 'Planos comerciais' });
    for (const titulo of ['Plano', 'Valor', 'Alunos ativos', 'Tempo mínimo', 'Inscrição', 'Link de pagamento']) {
      await expect(tabela.getByRole('columnheader', { name: titulo, exact: true })).toBeVisible();
    }
    // Ordem: na inscrição pelo equivalente mensal (Anual ≈ 249,75 antes do Mensal 320), depois o interno; arquivado fora.
    await expect.poll(async () => linhas(page).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).toEqual([
      'Abrir plano Anual', 'Abrir plano Mensal', 'Abrir plano Free',
    ]);
    const anual = page.getByRole('button', { name: 'Abrir plano Anual' });
    await expect(anual.getByText('R$ 2.997,00 / ano')).toBeVisible();
    await expect(anual.getByText('≈ R$ 249,75/mês')).toBeVisible();
    await expect(anual.getByText('Sem mínimo')).toBeVisible();
    await expect(anual.getByText('Na inscrição')).toBeVisible();
    await expect(anual.getByText('Com link')).toBeVisible();
    await expect(anual.getByText('Treino', { exact: true })).toBeVisible();
    await expect(anual.getByText('Dieta', { exact: true })).toBeVisible();
    const mensal = page.getByRole('button', { name: 'Abrir plano Mensal' });
    await expect(mensal.getByText('R$ 320,00 / mês')).toBeVisible();
    await expect(mensal.getByText('12 meses')).toBeVisible();
    await expect(mensal.getByText('12', { exact: true })).toBeVisible();
    await expect(mensal.getByText(/^≈/)).toHaveCount(0);
    await expect(mensal.getByText('Dieta', { exact: true })).toHaveCount(0);
    const free = page.getByRole('button', { name: 'Abrir plano Free' });
    await expect(free.getByText('R$ 0,01 · parcela única')).toBeVisible();
    await expect(free.getByText('Interno', { exact: true })).toBeVisible();
    await expect(free.getByText('0', { exact: true })).toBeVisible();
    // A fonte do valor não é a mono (pedido de 15/12): a do app, com algarismos tabulares.
    const fonte = await anual.getByText('R$ 2.997,00 / ano').evaluate((e) => getComputedStyle(e).fontFamily);
    expect(fonte.toLowerCase()).not.toContain('mono');
    expect(errosDaPagina).toEqual([]);
  });

  test('no celular, os alunos ativos vão no detalhe do cartão', async ({ page }) => {
    await abrir(page, estadoFinanceiro({ planos: structuredClone(PLANOS) }), 390);
    await expect(page.getByText(/12\salunos\sativos/)).toBeVisible();
    await expect(page.getByText(/1\saluno\sativo/)).toBeVisible();
    await expect(page.getByText(/Nenhum\saluno\sativo/)).toBeVisible();
  });

  test('a contagem de alunos falhou: os planos continuam e a coluna fica "—"', async ({ page }) => {
    await abrir(page, estadoFinanceiro({ planos: structuredClone(PLANOS) }), 1280, undefined, { 'GET /financeiro/planos/alunos-ativos': erroApi(500, 'Erro inesperado no servidor.') });
    await expect(page.getByRole('button', { name: 'Abrir plano Anual' }).getByText('R$ 2.997,00 / ano')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Abrir plano Mensal' }).getByText('—', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Erro inesperado no servidor.')).toHaveCount(0);
  });

  test('sem permissão de ver alunos, a coluna não aparece e a contagem não é pedida', async ({ page }) => {
    const { pedidos } = await abrir(page, estadoFinanceiro({ planos: structuredClone(PLANOS) }), 1280, undefined, await sessao(page, TREINADOR, {
      pagamentosHabilitados: true, permissoes: [...PERMISSOES_TREINADOR.filter((p) => p !== 'ALUNO_LER'), 'FINANCEIRO_LER'],
    }));
    await expect(page.getByRole('button', { name: 'Abrir plano Anual' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Alunos ativos' })).toHaveCount(0);
    expect(pedidos.filter((p) => p.caminho.endsWith('/alunos-ativos'))).toEqual([]);
  });

  test('"Mostrar arquivados" traz o arquivado, por último e com o chip', async ({ page }) => {
    await abrir(page, estadoFinanceiro({ planos: structuredClone(PLANOS) }));
    await expect(page.getByRole('button', { name: 'Abrir plano Antigo' })).toHaveCount(0);
    await page.getByRole('switch', { name: 'Mostrar arquivados' }).click();
    const antigo = page.getByRole('button', { name: 'Abrir plano Antigo' });
    await expect(antigo.getByText('Arquivado', { exact: true })).toBeVisible();
    await expect.poll(async () => (await linhas(page).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).at(-1)).toBe('Abrir plano Antigo');
    // O arquivado abre só para ler; o ⋯ dele só desarquiva.
    await antigo.click();
    await expect(page.getByRole('dialog', { name: 'Plano' }).getByText('Plano arquivado: não aceita novas contratações nem edição.')).toBeVisible();
  });

  test('desarquivar pelo ⋯ leva a versão e tira o chip', async ({ page }) => {
    const { pedidos } = await abrir(page, estadoFinanceiro({ planos: structuredClone(PLANOS) }));
    await page.getByRole('switch', { name: 'Mostrar arquivados' }).click();
    await page.getByRole('button', { name: 'Ações do plano Antigo' }).click();
    await page.getByRole('button', { name: /^Desarquivar/ }).click();
    await expect(page.getByText('Plano desarquivado.')).toBeVisible();
    expect(pedidos.find((p) => p.caminho.endsWith('/desarquivar'))?.corpo).toEqual({ versao: 3 });
    await expect(page.getByRole('button', { name: 'Abrir plano Antigo' }).getByText('Arquivado', { exact: true })).toHaveCount(0);
  });

  test('arquivar pelo ⋯ pede confirmação, manda a versão e tira o plano da lista', async ({ page }) => {
    const { pedidos } = await abrir(page, estadoFinanceiro({ planos: structuredClone(PLANOS) }));
    await page.getByRole('button', { name: 'Ações do plano Mensal' }).click();
    await page.getByRole('button', { name: /^Arquivar/ }).click();
    const painel = page.getByRole('alertdialog', { name: 'Arquivar este plano?' });
    await expect(painel).toBeVisible();
    await painel.getByRole('button', { name: 'Voltar' }).click();
    expect(pedidos.filter((p) => p.caminho.endsWith('/arquivar'))).toEqual([]);

    await page.getByRole('button', { name: 'Ações do plano Mensal' }).click();
    await page.getByRole('button', { name: /^Arquivar/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Arquivar plano' }).click();
    await expect(page.getByText('Plano arquivado.')).toBeVisible();
    expect(pedidos.find((p) => p.caminho.endsWith('/arquivar'))?.corpo).toEqual({ versao: 3 });
    await expect(page.getByRole('button', { name: 'Abrir plano Mensal' })).toHaveCount(0);
  });

  test('a linha e o "Editar" do ⋯ abrem o editar', async ({ page }) => {
    await abrir(page, estadoFinanceiro({ planos: structuredClone(PLANOS) }));
    await page.getByRole('button', { name: 'Abrir plano Anual' }).click();
    await expect(page.getByRole('dialog', { name: 'Editar plano' }).getByLabel('Nome do plano')).toHaveValue('Anual');
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('button', { name: 'Ações do plano Free' }).click();
    await page.getByRole('button', { name: 'Editar' }).click();
    await expect(page.getByRole('dialog', { name: 'Editar plano' }).getByLabel('Nome do plano')).toHaveValue('Free');
  });

  test('sem planos: estado vazio com o que são os planos e o "Novo plano"', async ({ page }) => {
    await abrir(page, estadoFinanceiro({ planos: [] }));
    await expect(page.getByText('Nenhum plano comercial ainda')).toBeVisible();
    await expect(page.getByText('Um plano é o que o aluno contrata de você: nome, valor e periodicidade.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Novo plano' }).last().click();
    await expect(page.getByRole('dialog', { name: 'Novo plano' })).toBeVisible();
  });

  test('em Configurações: título com o ⓘ em lista, "Mostrar arquivados" e "Novo plano" no cabeçalho', async ({ page }) => {
    await abrir(page, estadoFinanceiro({ planos: structuredClone(PLANOS) }), 1920, '/treinador/configuracoes/financeiro-planos');
    await expect(page.getByRole('heading', { name: 'Planos comerciais', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Sobre os planos comerciais' }).click();
    // O balão fica por cima da tabela (o texto dele é o que aparece no ponto, não a tabela atrás).
    const frase = page.getByText('Arquivar tira o plano das novas contratações; quem já contratou continua com as cobranças.', { exact: true });
    await expect(frase).toBeVisible();
    const centro = (await caixaParada(frase))!;
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.textContent ?? '', [centro.x + 10, centro.y + centro.height / 2] as const)).toContain('Arquivar tira');
    await expect(page.getByRole('switch', { name: 'Mostrar arquivados' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Novo plano' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Abrir plano Anual' })).toBeVisible();
  });
});

test.describe('modal', () => {
  const escolherPeriodicidade = async (page: Page, rotulo: string) => {
    await page.getByRole('dialog').getByRole('button', { name: /^Periodicidade: .*Escolher\.$/ }).click();
    await page.getByRole('option', { name: rotulo, exact: true }).click();
  };

  test('seções, valor e periodicidade na mesma linha, equivalente ao vivo e a prévia acompanhando; criar', async ({ page }) => {
    const estado = estadoFinanceiro({ planos: [] });
    const { pedidos, errosDaPagina } = await abrir(page, estado);
    await page.getByRole('button', { name: 'Novo plano' }).first().click();
    const folha = page.getByRole('dialog', { name: 'Novo plano' });
    for (const secao of ['Plano', 'Cobrança', 'Onde aparece']) await expect(folha.getByRole('group', { name: secao, exact: true })).toBeVisible();
    // Folha/grade ainda assentando: as caixas lidas em quadros diferentes não batiam na CI (22/12). Repete até valer no mesmo estado.
    await expect(async () => {
      const valor = (await folha.getByLabel('Valor', { exact: true }).boundingBox())!;
      const periodicidade = (await folha.getByRole('button', { name: /^Periodicidade: / }).boundingBox())!;
      expect(Math.abs(valor.y + valor.height - (periodicidade.y + periodicidade.height))).toBeLessThanOrEqual(12);
      expect(periodicidade.x).toBeGreaterThan(valor.x + valor.width - 1);
    }).toPass({ timeout: 5_000 });

    await folha.getByLabel('Nome do plano').fill('Plano anual fictício');
    await folha.getByLabel('Valor', { exact: true }).fill('2997,00');
    await expect(folha.getByText(/^Equivalente mensal/)).toHaveCount(0);
    await escolherPeriodicidade(page, 'Anual');
    await expect(folha.getByText('Equivalente mensal: ≈ R$ 249,75/mês')).toBeVisible();
    // Só o mensal tem tempo mínimo.
    await expect(folha.getByLabel('Tempo mínimo (meses)')).toHaveCount(0);

    const previa = folha.getByRole('region', { name: 'Como aparece na inscrição' });
    await expect(previa.getByText('Plano anual fictício')).toBeVisible();
    await expect(previa.getByText('R$ 2.997,00 por ano')).toBeVisible();
    // A prévia só olha: nenhum controle dela entra na leitura nem no Tab.
    await expect(folha.getByRole('radio')).toHaveCount(0);

    await folha.getByRole('button', { name: 'Criar plano' }).click();
    await expect(page.getByText('Plano criado.')).toBeVisible();
    expect(pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/financeiro/planos')?.corpo).toEqual({
      nome: 'Plano anual fictício', valorCentavos: 299_700, periodicidade: 'ANUAL', tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null,
      incluiTreino: true, incluiDieta: true, mostrarNaInscricao: true, kiwifyAssinatura: false, kiwifyProdutoId: null, versao: null,
    });
    expect(errosDaPagina).toEqual([]);
  });

  test('"pelo menos um" no que inclui; plano interno apaga a prévia', async ({ page }) => {
    const { pedidos } = await abrir(page, estadoFinanceiro({ planos: [] }));
    await page.getByRole('button', { name: 'Novo plano' }).first().click();
    const folha = page.getByRole('dialog', { name: 'Novo plano' });
    const inclui = folha.getByRole('group', { name: 'O que inclui' });
    await inclui.getByRole('button', { name: 'Treino' }).click();
    await inclui.getByRole('button', { name: 'Dieta' }).click();
    await expect(folha.getByText('Marque pelo menos um: treino ou dieta.')).toBeVisible();
    await folha.getByLabel('Nome do plano').fill('Sem nada');
    await folha.getByLabel('Valor', { exact: true }).fill('100,00');
    await folha.getByRole('button', { name: 'Criar plano' }).click();
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/financeiro/planos')).toEqual([]);

    const previa = folha.getByRole('region', { name: 'Como aparece na inscrição' });
    await expect(previa.getByText('Não aparece na inscrição (plano interno)')).toHaveCount(0);
    await folha.getByRole('switch', { name: 'Mostrar na inscrição' }).click();
    await expect(previa.getByText('Não aparece na inscrição (plano interno)')).toBeVisible();
    expect(await folha.getByTestId('previa-do-plano').evaluate((e) => Number(getComputedStyle(e).opacity))).toBeLessThan(1);
  });

  test('editar: abre com o gravado, mostra "Alterações não salvas" e o PUT leva a versão', async ({ page }) => {
    const { pedidos } = await abrir(page, estadoFinanceiro({ planos: structuredClone(PLANOS) }));
    await page.getByRole('button', { name: 'Abrir plano Mensal' }).click();
    const folha = page.getByRole('dialog', { name: 'Editar plano' });
    await expect(folha.getByLabel('Tempo mínimo (meses)')).toHaveValue('12');
    await expect(folha.getByText('● Alterações não salvas')).toHaveCount(0);
    await folha.getByLabel('Nome do plano').fill('Mensal novo');
    await expect(folha.getByText('● Alterações não salvas')).toBeVisible();
    await folha.getByRole('button', { name: 'Salvar plano' }).click();
    await expect(page.getByText('Plano salvo.')).toBeVisible();
    const put = pedidos.find((p) => p.metodo === 'PUT');
    expect(put?.corpo).toMatchObject({ nome: 'Mensal novo', valorCentavos: 32_000, periodicidade: 'MENSAL', tempoMinimoMeses: 12, incluiTreino: true, incluiDieta: false, versao: 3 });
  });

  test('sair sem salvar: pergunta antes, "Continuar editando" mantém e "Sair sem salvar" fecha sem gravar', async ({ page }) => {
    const { pedidos } = await abrir(page, estadoFinanceiro({ planos: [] }));
    await page.getByRole('button', { name: 'Novo plano' }).first().click();
    const folha = page.getByRole('dialog', { name: 'Novo plano' });
    // Sem mexer, fecha direto.
    await folha.getByRole('button', { name: 'Cancelar' }).click();
    await expect(folha).toHaveCount(0);

    await page.getByRole('button', { name: 'Novo plano' }).first().click();
    await folha.getByLabel('Nome do plano').fill('Rascunho');
    await folha.getByRole('button', { name: 'Cancelar' }).click();
    const aviso = page.getByRole('alertdialog', { name: 'Sair sem salvar?' });
    await aviso.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(folha.getByLabel('Nome do plano')).toHaveValue('Rascunho');
    await folha.getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('alertdialog', { name: 'Sair sem salvar?' }).getByRole('button', { name: 'Sair sem salvar' }).click();
    await expect(folha).toHaveCount(0);
    expect(pedidos.filter((p) => p.caminho.startsWith('/financeiro/planos') && p.metodo !== 'GET')).toEqual([]);
  });

  test('390 px: o modal ocupa a tela e a prévia fica embaixo do formulário', async ({ page }) => {
    await abrir(page, estadoFinanceiro({ planos: structuredClone(PLANOS) }), 390);
    await page.getByRole('button', { name: 'Abrir plano Anual' }).click();
    const folha = page.getByRole('dialog', { name: 'Editar plano' });
    const nome = (await caixaParada(folha.getByLabel('Nome do plano')))!;
    const previa = folha.getByRole('region', { name: 'Como aparece na inscrição' });
    await previa.scrollIntoViewIfNeeded();
    const caixa = (await caixaParada(previa))!;
    expect(caixa.x).toBeLessThan(nome.x + 40);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
