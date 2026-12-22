import { expect, test, type Page } from '@playwright/test';
import type { ConteudoTreino, Exercicio, Receita, Sessao } from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

// "Trazer pronto" do treino com arquivo (A3 do bloco 7; janela única em 22/12): o arquivo passa pela leitura da importação
// assistida numa sessão descartável (cancelada no fim), a conferência mostra o que foi lido e só "Trazer para o editor" mexe no rascunho (com Desfazer).
// Dados fictícios, API simulada: quem lê o arquivo é a API falsa.
const ID_PLANO = 'm0000000-0000-4000-8000-000000000a70';
const SESSAO_ID = 's0000000-0000-4000-8000-000000000a71';
const AGORA = '2026-12-21T12:00:00Z';

const exercicio = (id: string, nome: string): Exercicio => ({
  id, nome, grupoMuscular: 'Peito', equipamento: null, modalidade: 'MAQUINA', videoUrl: null, observacoes: null, origem: 'PROPRIO', imagens: [], imagemPropriaEm: null,
});

const lida = (uid: string, nome: string): Sessao => ({
  uid, nome, diaSemana: null, tipo: 'TREINO', frequenciaSemanal: null, observacao: null, cardio: null, grupos: [],
  exercicios: [{
    uid: `${uid}-ex`, exercicioId: null, nome: 'Remada fictícia', modalidade: 'LIVRE', videoUrl: null, observacao: null, progressao: true, unidade: 'kg', grupoUid: null,
    series: [{ uid: `${uid}-s`, tipo: 'WORKING', repsMin: 8, repsMax: 12, carga: { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, esforco: null, descansoSegundos: null, tecnica: null }],
  }],
});

const conteudoVazio = (): ConteudoTreino => ({
  objetivo: null, orientacoes: null,
  metodologia: { id: null, nome: 'Metodologia fictícia', configuracao: structuredClone(CONFIGURACAO_PADRAO) },
  sessoes: [],
} as unknown as ConteudoTreino);

async function abrir(page: Page, { largura, pessoas = 1, permissoes = [] as string[] }: { largura: number; pessoas?: number; permissoes?: string[] }) {
  await page.setViewportSize({ width: largura, height: 900 });
  const canceladas: string[] = [];
  const plano: Receita = { id: ID_PLANO, tipo: 'PLANO_TREINO', origem: 'CONSULTORIA', nome: 'Semana fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo: conteudoVazio() };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', ...permissoes], migracaoAssistidaHabilitada: true })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /exercicios': { corpo: [exercicio('ex-supino', 'Supino fictício')] },
    'GET /importacoes/assistidas/apelidos': { corpo: [] },
    'GET /receitas': (_p, route) => json(route, []),
    [`GET /receitas/${ID_PLANO}`]: (_p, route) => json(route, plano),
    'POST /importacoes/assistidas/sessoes': { corpo: { id: SESSAO_ID, estado: 'RASCUNHO', revisao: 0, arquivos: [], grupos: [], duvidas: [], criadoEm: AGORA, expiraEm: AGORA } },
    [`POST /importacoes/assistidas/sessoes/${SESSAO_ID}/arquivos`]: { corpo: { id: 'ar1', nomeOriginal: 'treino-ficticio.pdf', formato: 'PDF', tamanhoBytes: 10, estado: 'RECEBIDO', criadoEm: AGORA } },
    [`POST /importacoes/assistidas/sessoes/${SESSAO_ID}/processar`]: {
      corpo: {
        id: SESSAO_ID, estado: 'REVISANDO', revisao: 1, duvidas: [], criadoEm: AGORA, expiraEm: AGORA,
        arquivos: [{ id: 'ar1', nomeOriginal: 'treino-ficticio.pdf', formato: 'PDF', tamanhoBytes: 10, estado: 'LIDO', criadoEm: AGORA }],
        grupos: Array.from({ length: pessoas }, (_, i) => ({
          id: `g${i}`, estado: 'PRONTO', destino: 'CRIAR_ALUNO', identificadorOrigem: `g${i}`, nomeDetectado: 'Pessoa Fictícia', arquivosOrigem: ['ar1'], pesos: [], pendenciasIds: [],
          treino: { sessoes: [lida(`lida-${i}`, 'Treino A fictício')] }, avisos: ['Texto cortado na leitura.'],
        })),
      },
    },
    [`POST /importacoes/assistidas/sessoes/${SESSAO_ID}/cancelar`]: (_p, route) => {
      canceladas.push(SESSAO_ID);
      return json(route, { id: SESSAO_ID, estado: 'CANCELADA', revisao: 2, arquivos: [], grupos: [], duvidas: [], criadoEm: AGORA, expiraEm: AGORA });
    },
  });
  await page.goto(`/treinador/planejamento/modelo/${ID_PLANO}/editar`);
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true })).toBeVisible();
  return { api, canceladas };
}

const escolher = async (page: Page) => {
  const folha = page.getByRole('dialog', { name: 'Trazer treino pronto' });
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: 'Escolher arquivo' }).click()]);
  await seletor.setFiles({ name: 'treino-ficticio.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 fictício') });
  return folha;
};

for (const largura of [390, 1280]) {
  test(`enviar o arquivo, ver o que foi lido, trazer para o editor e desfazer; a sessão é apagada (${largura}px)`, async ({ page }) => {
    const { api, canceladas } = await abrir(page, { largura });
    await page.getByRole('button', { name: 'Trazer pronto', exact: true }).first().click();
    const folha = page.getByRole('dialog', { name: 'Trazer treino pronto' });
    await expect(folha.getByRole('radio', { name: 'Arquivo', exact: true })).toBeChecked();

    // Lido, passa sozinho à conferência.
    await escolher(page);
    await expect(folha.getByRole('heading', { name: 'Achamos 1 sessão · 1 exercício', exact: true })).toBeVisible();
    await expect(folha.getByText('Texto cortado na leitura.')).toBeVisible();
    expect(canceladas).toEqual([SESSAO_ID]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // Nada mudou no plano nem foi gravado antes de trazer.
    expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);

    await folha.getByRole('button', { name: 'Continuar', exact: true }).click();
    await folha.getByRole('button', { name: 'Trazer para o editor' }).click();
    await expect(page.getByText('1 sessão', { exact: true })).toBeVisible();
    const desfazer = page.getByRole('button', { name: 'Desfazer: Treino trazido: 1 sessão · 1 exercício', exact: true });
    await expect(desfazer).toBeVisible();
    await desfazer.click();
    await expect(page.getByText('1 sessão', { exact: true })).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('arquivo com mais de uma pessoa é recusado, não traz nada e a sessão também é apagada', async ({ page }) => {
  const { canceladas } = await abrir(page, { largura: 1280, pessoas: 2 });
  await page.getByRole('button', { name: 'Trazer pronto', exact: true }).first().click();
  const folha = await escolher(page);
  await expect(folha.getByText(/mais de uma pessoa\. Use a importação assistida/)).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Conferir', exact: true })).toHaveCount(0);
  expect(canceladas).toEqual([SESSAO_ID]);
});
