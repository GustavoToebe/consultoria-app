import { expect, test, type Page } from '@playwright/test';

import type { AlunoResumo } from '../src/api/tipos';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Cache da sessão nas listas (P1.2 do plano de 14/12): voltar à lista de Alunos pelo menu mostra a página de antes na hora,
 * sem esqueleto, e a revalida por trás; o menu pega os números de `GET /painel/contadores-menu` (um pedido, no cache), sem
 * refazer o `/painel` inteiro a cada troca de tela. Só dados fictícios, API simulada.
 */
const aluno = (n: number, nome: string): AlunoResumo => ({
  id: `a0000000-0000-4000-8000-00000000000${n}`, nome, ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null,
  responsavelId: TREINADOR.id, atualizacao: null, tags: [], diasDeAtraso: null,
});
const PRIMEIRA = [aluno(1, 'Ana Fictícia')];
const DEPOIS = [aluno(1, 'Ana Fictícia'), aluno(2, 'Bruno Exemplo')];

async function abrir(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
  let pedidosDeAlunos = 0;
  let liberar!: () => void;
  const segunda = new Promise<void>((r) => { liberar = r; });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER', 'ATUALIZACAO_LER'] })),
    'GET /painel/contadores-menu': { corpo: { atualizacoesParaRevisar: 2, inscricoesNovas: 0 } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /exercicios/pagina': { corpo: { itens: [], total: 0, grupos: [], modalidades: [] } },
    // A segunda busca (a revalidação) só responde quando o teste libera: até lá, a tela tem de mostrar o guardado.
    'GET /alunos': async (_p, route) => {
      pedidosDeAlunos++;
      if (pedidosDeAlunos === 1) return json(route, { itens: PRIMEIRA, total: PRIMEIRA.length });
      await segunda;
      return json(route, { itens: DEPOIS, total: DEPOIS.length });
    },
  });
  await page.goto('/treinador/alunos');
  await expect(page.getByText('Ana Fictícia').first()).toBeVisible();
  return { ...api, liberar, pedidosDeAlunos: () => pedidosDeAlunos };
}

for (const largura of [390, 1280]) {
  test(`voltar à lista de Alunos mostra a de antes na hora e revalida por trás (${largura}px)`, async ({ page }) => {
    const { liberar, pedidosDeAlunos, pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura);
    // Navegação dentro do app (o `goto` recarregaria a página e o cache, que é só da memória, iria junto).
    await page.getByRole('link', { name: 'Biblioteca', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Biblioteca', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Alunos', exact: true }).first().click();
    // A revalidação está presa: o que aparece é o guardado, sem esperar a rede.
    await expect(page.getByText('Ana Fictícia').first()).toBeVisible({ timeout: 1500 });
    await expect.poll(pedidosDeAlunos).toBe(2);
    await expect(page.getByText('Bruno Exemplo')).toHaveCount(0);
    liberar();
    await expect(page.getByText('Bruno Exemplo').first()).toBeVisible();
    // O menu não refaz o painel inteiro nem as inscrições ao trocar de tela.
    expect(pedidos.filter((p) => p.caminho === '/painel')).toHaveLength(0);
    expect(pedidos.filter((p) => p.caminho === '/inscricoes')).toHaveLength(0);
    expect(pedidos.filter((p) => p.caminho === '/painel/contadores-menu').length).toBeLessThanOrEqual(2);
    expect(naoTratadas.filter((r) => r.startsWith('GET /alunos') || r.startsWith('GET /painel'))).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('PC (1280): o número de Atualizações do menu vem do contador', async ({ page }) => {
  await abrir(page, 1280);
  await expect(page.getByRole('link', { name: 'Atualizações, 2 para revisar', exact: true })).toBeVisible();
});
