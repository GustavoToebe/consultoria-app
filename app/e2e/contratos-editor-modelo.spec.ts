import { expect, test, type Page } from '@playwright/test';

import type { ModeloDeContrato } from '../src/api/contratos';
import { MODELOS_DE_CONTRATO_PRONTOS } from '../src/dominio/modelosDeContratoProntos';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Editor "Novo/Editar modelo de contrato" (14/12, `docs/planos/contratos-telas-14-12.md`, pedido B): identificação numa linha,
 * as três colunas do Editar layout (`ui/editor/TresColunasDoDocumento`) com a mesma altura até a base da janela, a prévia no mesmo
 * visualizador da ficha (`visualizador-do-contrato`), tags pelo painel e pelo "Inserir tag" no estreito, a tag desconhecida
 * só como aviso, Importar e modelo pronto como antes, salvar e recarregar, e a pergunta ao sair com pendência. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PERMISSOES = [...PERMISSOES_TREINADOR, 'CONTRATO_LER', 'CONTRATO_ALTERAR'];
const MODELO: ModeloDeContrato = {
  id: 'm0000000-0000-4000-8000-000000000001', nome: 'Prestação de serviço', texto: '<p>Contratante: #ALUNO.NOME#.</p>',
  arquivadoEm: null, modalidadeSugerida: null, versao: 0, atualizadoEm: '2026-11-20T15:00:00Z',
};

async function abrirEditor(page: Page, largura: number, altura = 900) {
  await page.setViewportSize({ width: largura, height: altura });
  let modelos = [MODELO];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES, contratosHabilitados: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /consultoria/contratos': { corpo: { prazoDias: null } },
    'GET /contratos': { corpo: { itens: [], total: 0, porSituacao: { PENDENTE: 0, ASSINADO: 0, CANCELADO: 0 } } },
    'GET /contratos/modelos': (_p, r) => json(r, modelos),
    'PUT /contratos/modelos/{id}': (p, r) => {
      const c = p.corpo as { nome: string; texto: string; modalidadeSugerida: ModeloDeContrato['modalidadeSugerida'] };
      // Como a API (decisão do Gustavo, 15/12): salva com a tag desconhecida e devolve a lista em `tagsDesconhecidas`.
      const tagsDesconhecidas = /#CONTRATO\.MULTA#/.test(c.texto) ? ['#CONTRATO.MULTA#'] : [];
      modelos = [{ ...MODELO, ...c, versao: MODELO.versao + 1, atualizadoEm: '2026-12-14T15:00:00Z', tagsDesconhecidas }];
      return json(r, modelos[0]);
    },
  });
  await page.goto('/treinador/contratos');
  await page.getByRole('tab', { name: 'Modelos e regras' }).click();
  await page.getByRole('button', { name: 'Editar modelo Prestação de serviço' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Editar modelo de contrato' })).toBeVisible();
  return api;
}

const centro = (c: { y: number; height: number } | null) => c!.y + c!.height / 2;

test.describe('editor de modelo em 1440', () => {
  test('nome e "Sugerir automaticamente" na mesma linha; três colunas da mesma altura até a base da janela', async ({ page }) => {
    await abrirEditor(page, 1440);
    const nome = await caixaParada(page.getByLabel('Nome do modelo'));
    const sugerir = await caixaParada(page.getByRole('radiogroup', { name: 'Sugerir automaticamente para (opcional)' }));
    expect(Math.abs(centro(nome) - centro(sugerir))).toBeLessThan(24);
    expect(sugerir!.x).toBeGreaterThan(nome!.x + nome!.width);

    const alturas = await Promise.all(['coluna-do-texto', 'coluna-da-previa', 'coluna-das-tags'].map((id) => caixaParada(page.getByTestId(id))));
    const [texto, previa, tags] = alturas.map((c) => c!);
    expect(Math.abs(texto.height - previa.height)).toBeLessThanOrEqual(4);
    expect(Math.abs(texto.height - tags.height)).toBeLessThanOrEqual(4);
    expect(Math.abs(texto.y - tags.y)).toBeLessThanOrEqual(4);
    // Sem faixa embaixo: as colunas vão até a base da janela (o recuo da tela fica).
    expect(900 - (texto.y + texto.height)).toBeLessThanOrEqual(40);
  });

  test('a prévia é o visualizador da ficha e acompanha a digitação; tag pelo painel', async ({ page }) => {
    await abrirEditor(page, 1440);
    const previa = page.getByTestId('coluna-da-previa').getByTestId('visualizador-do-contrato');
    await expect(previa).toBeVisible();
    await expect(previa.getByText('Dados fictícios')).toBeVisible();
    await page.getByRole('button', { name: 'Alternar para código HTML' }).click();
    const codigo = page.getByLabel('Texto do contrato', { exact: true });
    await codigo.fill('<p>Cláusula nova de teste. Valor: </p>');
    await expect(previa.getByText('Cláusula nova de teste.', { exact: false })).toBeVisible();
    await codigo.press('End');
    for (let i = 0; i < 4; i += 1) await codigo.press('ArrowLeft');
    await page.getByTestId('coluna-das-tags').getByRole('button', { name: 'Inserir tag #CONTRATACAO.VALOR_TOTAL#: Valor total do contrato' }).click();
    await expect(codigo).toHaveValue('<p>Cláusula nova de teste. Valor: #CONTRATACAO.VALOR_TOTAL#</p>');
    await expect(previa.getByText('#CONTRATACAO.VALOR_TOTAL#')).toHaveCount(0);
  });

  test('tag desconhecida: aviso em âmbar e o modelo salva assim (decisão de 15/12: quem recusa é o gerar)', async ({ page }) => {
    const api = await abrirEditor(page, 1440);
    await page.getByRole('button', { name: 'Alternar para código HTML' }).click();
    await page.getByLabel('Texto do contrato', { exact: true }).fill('<p>Multa: #CONTRATO.MULTA#.</p>');
    await expect(page.getByText('Tag desconhecida', { exact: false })).toBeVisible();
    const salvar = page.getByRole('button', { name: 'Salvar modelo' });
    await expect(salvar).toBeEnabled();
    await salvar.click();
    await expect(page.getByText('Modelo salvo.')).toBeVisible();
    expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(1);
    await expect(page.getByText('O modelo salva assim, mas só gera contrato depois de trocar', { exact: false })).toBeVisible();
  });

  test('salvar, recarregar e conferir; sair com pendência pergunta antes', async ({ page }) => {
    await abrirEditor(page, 1440);
    await page.getByLabel('Nome do modelo').fill('Prestação de serviço 2027');
    await page.getByRole('radio', { name: 'Recorrente (mensalidade)' }).click();
    await expect(page.getByText('Alterações não salvas')).toBeVisible();
    await page.getByRole('button', { name: 'Voltar' }).first().click();
    await expect(page.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar editando' }).click();

    await page.getByRole('button', { name: 'Salvar modelo' }).click();
    await expect(page.getByText('Modelo salvo.')).toBeVisible();
    await page.reload();
    await page.getByRole('tab', { name: 'Modelos e regras' }).click();
    await page.getByRole('button', { name: 'Editar modelo Prestação de serviço 2027' }).click();
    await expect(page.getByLabel('Nome do modelo')).toHaveValue('Prestação de serviço 2027');
    await expect(page.getByRole('radio', { name: 'Recorrente (mensalidade)' })).toBeChecked();
  });

  test('Importar e "Começar de um modelo pronto" como antes', async ({ page }) => {
    await abrirEditor(page, 1440);
    await page.getByRole('button', { name: 'Importar', exact: true }).click();
    const importar = page.getByRole('dialog', { name: 'Importar texto do contrato' });
    for (const opcao of ['Word (.docx)', 'PDF', 'Colar texto']) await expect(importar.getByRole('button', { name: opcao, exact: true })).toBeVisible();
    await importar.getByRole('button', { name: 'Fechar' }).click();

    const pronto = MODELOS_DE_CONTRATO_PRONTOS[0];
    await page.getByRole('button', { name: 'Começar de um modelo pronto' }).click();
    await page.getByRole('button', { name: `Usar o modelo ${pronto.nome}` }).click();
    await expect(page.getByText(`Modelo "${pronto.nome}" aplicado.`)).toBeVisible();
  });
});

test('estreito (800): colunas empilhadas e as tags pelo "Inserir tag" da barra', async ({ page }) => {
  await abrirEditor(page, 800);
  await expect(page.getByTestId('coluna-das-tags')).toHaveCount(0);
  await expect(page.getByTestId('visualizador-do-contrato')).toBeVisible();
  await page.getByRole('button', { name: 'Alternar para código HTML' }).click();
  const codigo = page.getByLabel('Texto do contrato', { exact: true });
  await codigo.fill('<p>Nome: </p>');
  await codigo.press('End');
  for (let i = 0; i < 4; i += 1) await codigo.press('ArrowLeft');
  await page.getByRole('button', { name: 'Inserir tag', exact: true }).click();
  await page.getByRole('dialog', { name: 'Inserir tag' }).getByRole('button', { name: 'Inserir tag #ALUNO.NOME#: Nome completo do aluno' }).click();
  await expect(codigo).toHaveValue('<p>Nome: #ALUNO.NOME#</p>');
});

