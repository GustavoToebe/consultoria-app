import { expect, test, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ItemDieta, PlanoDetalhe, Refeicao } from '../src/api/tipos';
import { json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/*
 * "Trazer pronto" da dieta com arquivo (PDF de formato conhecido, 10/12; janela única em 22/12): a API lê (aqui, de mentira), a
 * conferência diz o que foi lido e o que ficou sem biblioteca, e só "Trazer para o editor" acrescenta as refeições (com Desfazer).
 * Só dados fictícios; o PDF enviado é um texto qualquer, porque quem lê é a API falsa.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000003d1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000003d2';
const LEITURA_ID = 's0000000-0000-4000-8000-0000000003d5';
const ARROZ_ID = 'f0000000-0000-4000-8000-0000000003d3';

const ARROZ: Alimento = {
  id: ARROZ_ID, nome: 'Arroz fictício', baseQuantidade: 100, baseUnidade: 'g', kcal: 130, proteina: 2.5, carboidrato: 28, gordura: 0.3,
  gramasPorUnidade: null, fonte: null, origem: 'CONSULTORIA', fatorCorrecao: null, fatorCoccao: null, grupo: null,
};

const item = (uid: string, nome: string, extra: Partial<ItemDieta> = {}): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade: 150, unidade: 'g', kcal: 100, proteina: 1, carboidrato: 1, gordura: 1, manual: false, ...extra });
const refeicao = (uid: string, nome: string, itens: ItemDieta[]): Refeicao =>
  ({ uid, nome, horario: null, observacao: null, modoDePreparo: null, opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens }] });
const conteudo = (parcial: Partial<ConteudoDieta>): ConteudoDieta => ({
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null,
  refeicoes: [], variacoes: [], suplementacao: [], ergogenicos: null, ...parcial,
});

const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: conteudo({ refeicoes: [refeicao('r1', 'Café antigo', [item('a1', 'Pão antigo')]), refeicao('r2', 'Almoço antigo', [item('a2', 'Feijão antigo')])] }),
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000003d4', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};

// O que a API devolve: o arroz já ligado à biblioteca (sem valores) e um prato que ela não achou.
const LIDA: ConteudoDieta = conteudo({
  objetivo: 'Plano do PDF fictício',
  refeicoes: [refeicao('n1', 'Almoço do PDF', [
    item('n-arroz', 'Arroz fictício', { alimentoId: ARROZ_ID, kcal: null, proteina: null, carboidrato: null, gordura: null }),
    item('n-prato', 'Prato fictício do PDF', { manual: true, kcal: null, proteina: null, carboidrato: null, gordura: null }),
  ])],
});

async function abrir(page: Page, { largura, habilitada = true, resposta, pessoas = 1 }: { largura: number; habilitada?: boolean; resposta?: 'lida' | 'ia'; pessoas?: number }) {
  await page.setViewportSize({ width: largura, height: largura >= 1280 ? 1080 : 844 });
  const enviados: number[] = [];
  const apagadas: string[] = [];
  const base = { id: LEITURA_ID, alvo: 'DIETA', etapa: null, criadaEm: '2026-12-21T12:00:00Z' };
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR'], migracaoAssistidaHabilitada: habilitada })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [ARROZ] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
    // A leitura única: o formato conhecido sai sem IA; o resto, com IA.
    'POST /leituras': (_p, route) => {
      enviados.push(1);
      if (pessoas > 1) return json(route, { ...base, estado: 'FALHOU', erro: 'VARIAS_PESSOAS', mensagem: 'Este arquivo parece ter mais de uma pessoa. Use a importação assistida.', resultado: null }, 202);
      const comIa = resposta === 'ia';
      return json(route, {
        ...base, estado: 'PRONTA', erro: null, mensagem: null,
        resultado: { treino: null, dieta: LIDA, mobilidade: null, texto: '', lidoComIa: comIa, aviso: null, avisos: [comIa ? 'Texto cortado na leitura.' : '2 alimentos foram lidos como substituição (borda laranja).'] },
      }, 202);
    },
    [`DELETE /leituras/${LEITURA_ID}`]: (_p, route) => { apagadas.push(LEITURA_ID); return route.fulfill({ status: 204 }); },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(refeicoes(page, 2)).toBeVisible();
  await page.getByRole('button', { name: 'Trazer pronto', exact: true }).click();
  return Object.assign(enviados, { apagadas });
}

// O título "Refeições (N)" virou selos de contagem com "N refeições" (#218, `EditorDeDieta`); o mesmo localizador de `dieta-kcal-item-manual`.
const refeicoes = (page: Page, n: number) => page.getByTestId('titulo-das-refeicoes').filter({ hasText: new RegExp(`(^|\\D)${n} refeiç`) });

const escolherPdf = async (page: Page) => {
  const folha = page.getByRole('dialog', { name: 'Trazer dieta pronta' });
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: 'Escolher arquivo' }).click()]);
  await seletor.setFiles({ name: 'dieta-ficticia.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 fictício') });
  return folha;
};

for (const largura of [1280, 390]) {
  test(`traz a dieta do PDF: mostra o que foi lido, acrescenta as refeições e desfaz (${largura}px)`, async ({ page }) => {
    const enviados = await abrir(page, { largura });
    const folha = await escolherPdf(page);
    await expect(folha.getByRole('heading', { name: 'Achamos 1 refeição · 2 alimentos', exact: true })).toBeVisible();
    expect(enviados).toHaveLength(1);
    await expect(folha.getByTestId('duvidas').getByRole('group', { name: 'Prato fictício do PDF', exact: true })).toContainText('Fora da biblioteca');
    await expect(folha.getByText('2 alimentos foram lidos como substituição (borda laranja).')).toBeVisible();
    // Nada muda no plano antes de trazer.
    await expect(refeicoes(page, 2)).toBeVisible();

    await folha.getByRole('button', { name: 'Continuar', exact: true }).click();
    await folha.getByRole('button', { name: 'Trazer para o editor' }).click();
    await expect(refeicoes(page, 3)).toBeVisible();
    await expect(page.getByText('Almoço do PDF').first()).toBeVisible();
    await expect(page.getByText('Café antigo').first()).toBeVisible();

    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(refeicoes(page, 2)).toBeVisible();
    await expect(page.getByText('Café antigo').first()).toBeVisible();
  });
}

test('PDF de outro formato: lê com IA, mostra o que achou, entra só ao trazer e apaga a leitura', async ({ page }) => {
  const enviados = await abrir(page, { largura: 1280, resposta: 'ia' });
  const folha = await escolherPdf(page);
  await expect(folha.getByRole('heading', { name: 'Achamos 1 refeição · 2 alimentos', exact: true })).toBeVisible();
  expect(enviados).toHaveLength(1);
  await expect(folha.getByText('Texto cortado na leitura.')).toBeVisible();
  await expect(folha.getByText('Lido pela IA').first()).toBeVisible();
  await expect(refeicoes(page, 2)).toBeVisible();
  await folha.getByRole('button', { name: 'Continuar', exact: true }).click();
  await folha.getByRole('button', { name: 'Trazer para o editor' }).click();
  await expect(refeicoes(page, 3)).toBeVisible();
  await expect(page.getByText('Almoço do PDF').first()).toBeVisible();
  await expect.poll(() => enviados.apagadas).toEqual([LEITURA_ID]);
});

test('no plano de um aluno o pedido leva o aluno; com a IA barrada a janela diz o motivo e fica o que o sistema leu', async ({ page }) => {
  await abrir(page, { largura: 1280 });
  const motivo = 'A IA não leu. Ele ainda não aceitou a versão atual do aviso de privacidade.';
  await page.route('**/api/leituras', (route) => route.fulfill({ status: 202, json: {
    id: LEITURA_ID, alvo: 'DIETA', estado: 'PRONTA', etapa: null, erro: null, mensagem: null, criadaEm: '2026-12-24T12:00:00Z',
    resultado: { treino: null, dieta: null, mobilidade: null, texto: '', lidoComIa: false, aviso: 'IA_BLOQUEADA', avisos: [motivo] },
  } }));
  const folha = page.getByRole('dialog', { name: 'Trazer dieta pronta' });
  await folha.getByRole('radio', { name: 'Colar texto', exact: true }).click();
  await folha.getByRole('textbox', { name: 'Texto da dieta', exact: true }).fill('Almoço\n150 g de arroz fictício\nprato fictício sem par');
  const pedido = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/leituras'));
  await folha.getByRole('button', { name: 'Conferir', exact: true }).click();
  expect((await pedido).postData()).toContain(ALUNO_ID);
  await expect(folha.getByText(motivo)).toBeVisible();
});

test('arquivo com mais de uma pessoa: recusa e não traz a pessoa errada', async ({ page }) => {
  await abrir(page, { largura: 390, pessoas: 2 });
  const folha = await escolherPdf(page);
  await expect(folha.getByText(/mais de uma pessoa\. Use a importação assistida/)).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Conferir', exact: true })).toHaveCount(0);
  await folha.getByRole('button', { name: 'Cancelar' }).click();
  await expect(refeicoes(page, 2)).toBeVisible();
});

test('sem a importação assistida ligada a janela é só de colar o texto', async ({ page }) => {
  await abrir(page, { largura: 1280, habilitada: false });
  const folha = page.getByRole('dialog', { name: 'Trazer dieta pronta' });
  await expect(folha.getByRole('textbox', { name: 'Texto da dieta', exact: true })).toBeVisible();
  await expect(folha.getByRole('radio', { name: 'Arquivo', exact: true })).toHaveCount(0);
  await expect(folha.getByText(/provedor de IA/)).toHaveCount(0);
});
