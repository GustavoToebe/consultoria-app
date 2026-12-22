import { expect, test, type Page } from '@playwright/test';

import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { linhaDaSerie } from './linhaDaSerie';

/**
 * A prévia do aluno saiu de dentro da série aberta (01/12, D7 de `docs/planos/editores-planejamento-01-12.md`): fica só o
 * "Ver como o aluno" do cabeçalho do editor. Em qualquer valor da preferência `previaNoEditor` (que a mobilidade ainda usa)
 * e em qualquer largura, a série aberta não tem os cartões do aluno nem "Prévia"/"Minimizar prévia", nada grava a
 * preferência, e o "Ver como o aluno" continua no topo. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

type Previa = 'AUTOMATICA' | 'SEMPRE_ABERTA' | 'SEMPRE_MINIMIZADA';

async function abrir(page: Page, largura: number, previa?: Previa) {
  await page.setViewportSize({ width: largura, height: largura >= 3440 ? 1440 : 1000 });
  const preferencias = previa ? { tema: 'ESCURO', previaNoEditor: previa } : { tema: 'ESCURO' };
  await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(p)), [TREINADOR.id, preferencias] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, planoDetalhe(false)),
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
  await expect(page.getByText('Peito e tríceps', { exact: true }).first()).toBeVisible();
  // O Supino abre com as séries recolhidas (11/12): abre a 1ª (FS); no celular, depois de tocar nele.
  if (largura < 960) await page.getByRole('button', { name: 'Editar Supino reto com barra', exact: true }).click();
  await linhaDaSerie(page, /^Série 1 · /).click();
  await expect(page.getByTestId('bloco-aberto')).toBeVisible();
  return api;
}

const gravada = (page: Page) => page.evaluate((id) => localStorage.getItem(`treinos:${id}:preferencias`), TREINADOR.id);

async function semPreviaNaSerie(page: Page) {
  await expect(page.getByRole('region', { name: /^Editando série \d/ })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Prévia para o aluno' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Minimizar prévia', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mostrar prévia para o aluno', exact: true })).toHaveCount(0);
}

const CASOS: readonly (readonly [number, Previa | undefined])[] = [[1366, undefined], [1920, 'SEMPRE_ABERTA'], [3440, 'AUTOMATICA'], [3440, 'SEMPRE_ABERTA'], [390, 'SEMPRE_ABERTA'], [1366, 'SEMPRE_MINIMIZADA']];

for (const [largura, previa] of CASOS) {
  test(`${largura} ${previa ?? 'sem preferência'}: a série aberta não tem prévia; o "Ver como o aluno" fica no topo`, async ({ page }) => {
    const api = await abrir(page, largura, previa);
    const antes = await gravada(page);
    await semPreviaNaSerie(page);
    // A outra série também (a escolha era uma preferência que valia para todas).
    await page.getByRole('group', { name: 'Blocos do exercício' }).getByRole('button', { name: /^Série 2 · WS/ }).click();
    await expect(page.getByRole('region', { name: /^Editando série 2/ })).toBeVisible();
    await semPreviaNaSerie(page);
    await expect(page.getByRole('toolbar', { name: 'Ações do editor' }).getByRole('button', { name: largura < 768 ? 'Mais ações' : 'Ver como o aluno', exact: true })).toBeVisible();
    expect(await gravada(page)).toBe(antes);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });
}
