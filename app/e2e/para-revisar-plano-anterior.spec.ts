import { expect, test } from '@playwright/test';

import type { Atualizacao } from '../src/api/tipos';
import { ALUNO, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { ATUAL, itemDaLista, PASTA_ID, rotasDaRevisao } from './pontos-de-atencao-falsos';

/**
 * "Para revisar" inclui o envio de pasta anterior (10/12): a linha diz "Plano anterior" (também no nome do link), o mesmo aluno
 * pode ter duas linhas (uma por pasta) e a anterior abre a mesma revisão, com "Marcar como revisada". Só dados fictícios.
 */

const ANTERIOR_PENDENTE: Atualizacao = { ...ATUAL, id: 'e0000000-0000-4000-8000-0000000000b0', pastaId: 'f0000000-0000-4000-8000-0000000000b0', dataAtualizacao: '2026-10-23', atencao: null };
const LISTA = [
  { ...itemDaLista(1, ALUNO.nome, null, { id: ANTERIOR_PENDENTE.id, pastaId: ANTERIOR_PENDENTE.pastaId, alunoId: ATUAL.alunoId, dataAtualizacao: '2026-10-23' }), pastaAnterior: true },
  { ...itemDaLista(2, ALUNO.nome, null, { id: ATUAL.id, pastaId: PASTA_ID, alunoId: ATUAL.alunoId }), pastaAnterior: false },
];

const rotas: RespostasApi = {
  ...rotasDaRevisao(ANTERIOR_PENDENTE, { corpo: [ATUAL, ANTERIOR_PENDENTE] }),
  'GET /responsaveis': { corpo: [] },
  'GET /atualizacoes/pagina': (_p, route) => json(route, { itens: LISTA, total: LISTA.length }),
  'GET /atualizacoes/contagens': (_p, route) => json(route, { PARA_REVISAR: LISTA.length, ATRASADAS: 0, AVISARAM_ATRASO: 0, PROXIMAS: 0 }),
  'GET /atualizacoes': (_p, route) => json(route, LISTA),
};

const linhas = (page: import('@playwright/test').Page) => page.getByRole('link', { name: new RegExp(`^Abrir atualização de ${ALUNO.nome}`) });

for (const largura of [390, 1280]) {
  test(`lista: envio de pasta anterior com "Plano anterior" e a mesma revisão (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1080 });
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER'] })),
      ...rotas,
    });
    await page.goto('/treinador/atualizacoes?situacao=PARA_REVISAR');
    await expect(page.getByRole('heading', { level: 1, name: 'Atualizações' })).toBeVisible();
    // Duas linhas do mesmo aluno, uma por pasta; só a anterior diz de qual período é.
    await expect(linhas(page)).toHaveCount(2);
    // 15/12 (fa0a56604, `dominio/pontosDeAtencao.linhaDaAtualizacao`): "Plano anterior" é a última parte da linha "Data · Pasta".
    await expect(linhas(page).nth(0)).toHaveAccessibleName(/ · Plano anterior, Para revisar$/);
    await expect(linhas(page).nth(0).getByText(/Plano anterior/)).toBeVisible();
    await expect(linhas(page).nth(1)).not.toContainText('Plano anterior');

    await linhas(page).nth(0).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/atualizacoes/${ANTERIOR_PENDENTE.id}\\?situacao=PARA_REVISAR`));
    await expect(page.getByRole('button', { name: 'Marcar como revisada' })).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
