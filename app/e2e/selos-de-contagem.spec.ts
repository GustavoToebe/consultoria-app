import { expect, test, type Locator, type Page } from '@playwright/test';

import { exercicio, serie } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { esperarSelos, linhaDoCabecalho, totaisDoCabecalho, totaisDoResumo } from './selosDeContagem';

/**
 * Selos de contagem (pedido de 11/12, `docs/planos/selos-de-contagem-11-12.md`): no cabeçalho da sessão, "Segunda · Treino"
 * em texto e os totais em selos ([8 exercícios] [20 séries] [14 de trabalho], o "de trabalho" com a dica); no Resumo da
 * sessão (a coluna da direita, a partir de 1600 px), os mesmos selos; em "Séries de trabalho por grupo", o exercício fora
 * da biblioteca vira "Sem grupo", por último, mesmo com "Tríceps" depois dele no alfabeto. Só dados fictícios.
 *
 * A 1ª sessão do plano fictício (`editor-inspetor.dados`) tem 7 exercícios, 18 séries e 12 de trabalho (Peito 4, Tríceps
 * 8; a esteira é cardio e não conta); aqui ganha um exercício fora da biblioteca com 2 séries de trabalho.
 */

const DICA = 'Séries de trabalho (Working set)';
const TOTAIS = ['8 exercícios', '20 séries', '14 de trabalho'];
const GRUPOS = ['Peito: 4', 'Tríceps: 8', 'Sem grupo: 2'];

async function abrir(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => {
      const d = planoDetalhe(false);
      d.rascunho.sessoes[0].exercicios.push(exercicio('fora', { nome: 'Exercício fora da biblioteca', modalidade: 'LIVRE', series: [serie('fora-1'), serie('fora-2')] }));
      return json(route, d);
    },
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
  return api;
}

/** As linhas de "Séries de trabalho por grupo", na ordem da tela ("Peito: 4"). */
const linhasDosGrupos = (alvo: Page | Locator) => alvo.getByLabel(/^(Peito|Tríceps|Sem grupo): \d+$/);

async function esperarTotais(grupo: Locator) {
  await esperarSelos(grupo, TOTAIS);
  // O "de trabalho" explica a si mesmo: a dica no `title` (mouse) e no texto do leitor de tela.
  const trabalho = grupo.locator(`[title="${DICA}"]`);
  await expect(trabalho).toHaveCount(1);
  await expect(trabalho).toContainText('14 de trabalho');
  await expect(grupo.getByText(`14 de trabalho, ${DICA}`, { exact: true })).toHaveCount(1);
}

for (const largura of [390, 1280]) {
  test(`cabeçalho da sessão com os totais em selos e "Sem grupo" por último no resumo (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, largura);
    // "Segunda · Treino" continua texto; os totais são selos ao lado, com os números de antes.
    await expect(linhaDoCabecalho(page)).toContainText(/^Segunda · Treino/);
    await esperarTotais(totaisDoCabecalho(page));
    // Abaixo de 1600 px o Resumo é a faixa compacta: os totais ficam só no cabeçalho, o detalhe recolhido.
    await expect(totaisDoResumo(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Séries por tipo e por grupo', exact: true }).click();
    await expect(linhasDosGrupos(page)).toHaveCount(3);
    expect(await linhasDosGrupos(page).evaluateAll((l) => l.map((x) => x.getAttribute('aria-label')))).toEqual(GRUPOS);
    // O grupo "—" de antes não existe mais (outros "—" da tela, de campo vazio, continuam).
    await expect(page.getByLabel(/^—: \d+$/)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('1920: o Resumo da sessão na coluna da direita com os mesmos selos e "Sem grupo" por último', async ({ page }) => {
  const api = await abrir(page, 1920);
  await esperarTotais(totaisDoCabecalho(page));
  await esperarTotais(totaisDoResumo(page));
  await expect(linhasDosGrupos(page)).toHaveCount(3);
  expect(await linhasDosGrupos(page).evaluateAll((l) => l.map((x) => x.getAttribute('aria-label')))).toEqual(GRUPOS);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});
