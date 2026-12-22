import { expect, test, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ItemDieta, PlanoDetalhe, Refeicao } from '../src/api/tipos';
import { erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/*
 * "Trazer dieta de PDF" no editor de dieta (formato conhecido, 10/12): a folha escolhe o PDF, a API lê (aqui, de mentira),
 * a folha diz o que foi lido e o que ficou sem biblioteca, e só "Trazer para o editor" troca as refeições (com Desfazer).
 * Só dados fictícios; o PDF enviado é um texto qualquer, porque quem lê é a API falsa.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000003d1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000003d2';
const SESSAO_ID = 's0000000-0000-4000-8000-0000000003d5';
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

async function abrir(page: Page, { largura, habilitada = true, resposta, pessoas = 1 }: { largura: number; habilitada?: boolean; resposta?: 'lida' | 'formato'; pessoas?: number }) {
  await page.setViewportSize({ width: largura, height: largura >= 1280 ? 1080 : 844 });
  const enviados: number[] = [];
  const sessoesCanceladas: string[] = [];
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR'], migracaoAssistidaHabilitada: habilitada })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [ARROZ] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
    // Leitura geral (A3 do bloco 7): o PDF de outro formato, Word e foto passam por uma sessão descartável da importação assistida.
    'POST /importacoes/assistidas/sessoes': { corpo: { id: SESSAO_ID, estado: 'RASCUNHO', revisao: 0, arquivos: [], grupos: [], duvidas: [], criadoEm: '2026-12-21T12:00:00Z', expiraEm: '2026-12-22T12:00:00Z' } },
    [`POST /importacoes/assistidas/sessoes/${SESSAO_ID}/arquivos`]: { corpo: { id: 'ar1', nomeOriginal: 'dieta-ficticia.pdf', formato: 'PDF', tamanhoBytes: 10, estado: 'RECEBIDO', criadoEm: '2026-12-21T12:00:00Z' } },
    [`POST /importacoes/assistidas/sessoes/${SESSAO_ID}/processar`]: {
      corpo: {
        id: SESSAO_ID, estado: 'REVISANDO', revisao: 1, duvidas: [], criadoEm: '2026-12-21T12:00:00Z', expiraEm: '2026-12-22T12:00:00Z',
        arquivos: [{ id: 'ar1', nomeOriginal: 'dieta-ficticia.pdf', formato: 'PDF', tamanhoBytes: 10, estado: 'LIDO', criadoEm: '2026-12-21T12:00:00Z' }],
        grupos: Array.from({ length: pessoas }, (_, i) => ({ id: `g${i}`, estado: 'PRONTO', destino: 'CRIAR_ALUNO', identificadorOrigem: `g${i}`, nomeDetectado: 'Pessoa Fictícia', arquivosOrigem: ['ar1'], pesos: [], pendenciasIds: [], dieta: LIDA, avisos: ['Texto cortado na leitura.'] })),
      },
    },
    [`POST /importacoes/assistidas/sessoes/${SESSAO_ID}/cancelar`]: (_p, route) => {
      sessoesCanceladas.push(SESSAO_ID);
      return json(route, { id: SESSAO_ID, estado: 'CANCELADA', revisao: 2, arquivos: [], grupos: [], duvidas: [], criadoEm: '2026-12-21T12:00:00Z', expiraEm: '2026-12-22T12:00:00Z' });
    },
    'POST /importacoes/assistidas/ler-dieta': (_p, route) => {
      enviados.push(1);
      if (resposta === 'formato') {
        const e = erroApi(422, 'Este PDF não é uma ficha de dieta no formato conhecido. Use a importação assistida para lê-lo.', 'FORMATO_NAO_RECONHECIDO');
        return json(route, e.corpo, e.status);
      }
      return json(route, { dieta: LIDA, avisos: ['2 alimentos foram lidos como substituição (borda laranja).'] });
    },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(refeicoes(page, 2)).toBeVisible();
  await page.getByRole('button', { name: 'Modelos prontos', exact: true }).first().click();
  return Object.assign(enviados, { sessoesCanceladas });
}

// O título "Refeições (N)" virou selos de contagem com "N refeições" (#218, `EditorDeDieta`); o mesmo localizador de `dieta-kcal-item-manual`.
const refeicoes = (page: Page, n: number) => page.getByTestId('titulo-das-refeicoes').filter({ hasText: new RegExp(`(^|\\D)${n} refeiç`) });

const escolherPdf = async (page: Page) => {
  const folha = page.getByRole('dialog', { name: 'Trazer dieta de arquivo' });
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: 'Escolher o arquivo' }).click()]);
  await seletor.setFiles({ name: 'dieta-ficticia.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 fictício') });
  return folha;
};

for (const largura of [1280, 390]) {
  test(`traz a dieta do PDF: mostra o que foi lido, troca as refeições e desfaz (${largura}px)`, async ({ page }) => {
    const enviados = await abrir(page, { largura });
    await page.getByRole('dialog', { name: 'Modelos prontos' }).getByRole('button', { name: 'Trazer dieta de arquivo', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Trazer dieta de arquivo' });
    await expect(folha.getByRole('button', { name: 'Trazer para o editor' })).toBeDisabled();

    await escolherPdf(page);
    await expect.poll(() => enviados.length).toBe(1);
    await expect(folha.getByText('Lemos 1 refeição e 2 alimentos.', { exact: true })).toBeVisible();
    await expect(folha.getByText(/1 alimento não está na sua biblioteca e fica sem kcal/)).toBeVisible();
    await expect(folha.getByText('2 alimentos foram lidos como substituição (borda laranja).')).toBeVisible();
    // Nada muda no plano antes de trazer.
    await expect(refeicoes(page, 2)).toBeVisible();

    await folha.getByRole('button', { name: 'Trazer para o editor' }).click();
    await expect(refeicoes(page, 1)).toBeVisible();
    await expect(page.getByText('Almoço do PDF').first()).toBeVisible();
    await expect(page.getByText('Café antigo')).toHaveCount(0);

    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(refeicoes(page, 2)).toBeVisible();
    await expect(page.getByText('Café antigo').first()).toBeVisible();
  });
}

test('PDF de outro formato: lê pela importação assistida, mostra o que achou, troca só ao trazer e apaga a sessão', async ({ page }) => {
  const enviados = await abrir(page, { largura: 1280, resposta: 'formato' });
  await page.getByRole('dialog', { name: 'Modelos prontos' }).getByRole('button', { name: 'Trazer dieta de arquivo', exact: true }).click();
  const folha = await escolherPdf(page);
  await expect.poll(() => enviados.length).toBe(1);
  await expect(folha.getByText('Lemos 1 refeição e 2 alimentos.', { exact: true })).toBeVisible();
  await expect(folha.getByText('Texto cortado na leitura.')).toBeVisible();
  // A sessão da leitura não fica em "Importações em aberto": é cancelada assim que a leitura termina.
  expect(enviados.sessoesCanceladas).toEqual([SESSAO_ID]);
  await expect(refeicoes(page, 2)).toBeVisible();
  await folha.getByRole('button', { name: 'Trazer para o editor' }).click();
  await expect(refeicoes(page, 1)).toBeVisible();
  await expect(page.getByText('Almoço do PDF').first()).toBeVisible();
});

test('arquivo com mais de uma pessoa: recusa, não traz a pessoa errada e também apaga a sessão', async ({ page }) => {
  const enviados = await abrir(page, { largura: 390, resposta: 'formato', pessoas: 2 });
  await page.getByRole('dialog', { name: 'Modelos prontos' }).getByRole('button', { name: 'Trazer dieta de arquivo', exact: true }).click();
  const folha = await escolherPdf(page);
  await expect(folha.getByText(/mais de uma pessoa\. Use a importação assistida/)).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Trazer para o editor' })).toBeDisabled();
  expect(enviados.sessoesCanceladas).toEqual([SESSAO_ID]);
  await folha.getByRole('button', { name: 'Cancelar' }).click();
  await expect(refeicoes(page, 2)).toBeVisible();
});

test('sem a importação assistida ligada a opção não aparece', async ({ page }) => {
  await abrir(page, { largura: 1280, habilitada: false });
  const modelos = page.getByRole('dialog', { name: 'Modelos prontos' });
  await expect(modelos.getByRole('button', { name: 'Usar modelo de dieta', exact: true })).toBeVisible();
  await expect(modelos.getByRole('button', { name: 'Trazer dieta de arquivo', exact: true })).toHaveCount(0);
});
