import { expect, test, type Page } from '@playwright/test';

import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { linhaDaSerie } from './linhaDaSerie';
import { caixaParada } from './layoutEstavel';

/**
 * Prescrição da série aberta (redesenho das séries, 05/11; linhas de configuração da leva 3, SERIE-ABERTA seção 1): Séries,
 * Repetições e Descanso na linha Volume quando cabem (27/12; de 1440 px para cima com o menu aberto); senão as Repetições,
 * de largura fixa, vão para a linha de baixo. No celular o nome da linha sobe para cima dos controles e nada passa da borda.
 * O "+ Nova série" fica inteiro na coluna.
 */

async function abrir(page: Page) {
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, planoDetalhe(false)),
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
  await expect(page.getByText('Peito e tríceps', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
}

/** As partes de Volume e Repetições: o contador de séries, o descanso e as repetições (o Máx. fecha a faixa). */
async function volumeERepeticoes(page: Page) {
  const caixa = async (b: ReturnType<Page['getByRole']>) => (await caixaParada(b.first()))!;
  return {
    series: await caixa(page.getByRole('button', { name: /^Séries: .*. Escolher.$/ })),
    maximo: await caixa(page.getByRole('textbox', { name: 'Reps máx.', exact: true })),
    descanso: await caixa(page.getByRole('button', { name: /^Descanso: .*. Escolher.$/ })),
  };
}

for (const [largura, juntas] of [[1280, false], [1440, true], [1920, true]] as const) {
  test(`Volume no PC: Séries e Descanso numa linha, Repetições ${juntas ? 'entre os dois' : 'embaixo'} (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    await abrir(page);
    // Nada nasce aberto (11/12): abre a série 1.
    await linhaDaSerie(page, /^Série 1 · /).click();
    // Séries no padrão da dieta (19/11): o título "Editando: Série N · tipo" saiu; vale o nome acessível do bloco aberto.
    const aberta = page.getByRole('region', { name: /^Editando série 1(,|$)/ });
    await expect(aberta).toBeVisible();
    const { series, maximo, descanso } = await volumeERepeticoes(page);
    // Séries e Descanso lado a lado, nesta ordem, alinhados pelo topo; as repetições entre os dois ou na linha de baixo.
    expect(Math.abs(series.y - descanso.y)).toBeLessThan(2);
    expect(descanso.x).toBeGreaterThan(series.x + series.width);
    if (juntas) {
      expect(maximo.y).toBeLessThan(series.y + series.height);
      expect(maximo.x).toBeGreaterThan(series.x + series.width);
      expect(maximo.x + maximo.width).toBeLessThan(descanso.x);
    } else expect(maximo.y).toBeGreaterThan(series.y + series.height);
    // No PC o nome da linha fica à esquerda, na altura dos controles (não em cima deles).
    const nomeDoVolume = (await caixaParada(aberta.getByRole('group', { name: 'Volume', exact: true }).getByText('Volume', { exact: true })))!;
    expect(nomeDoVolume.x + nomeDoVolume.width).toBeLessThan(series.x);
    expect(nomeDoVolume.y).toBeGreaterThanOrEqual(series.y - 1);
    // A grade 2 + 2 saiu: nada de seções Esforço nem Carga de cada série.
    for (const antiga of ['Esforço', 'Carga de cada série', 'Repetições']) {
      await expect(page.getByRole('heading', { level: 3, name: antiga, exact: true })).toHaveCount(0);
    }
    const nova = page.getByRole('button', { name: 'Nova série', exact: true }).first();
    await nova.scrollIntoViewIfNeeded();
    await expect(nova).toBeInViewport({ ratio: 1 });
    const caixaNova = (await caixaParada(nova))!;
    // "Salvar como receita" (o último botão do cabeçalho das séries, 27/11) marca a borda direita da coluna das séries.
    const receita = (await caixaParada(page.getByRole('button', { name: 'Salvar como receita de séries', exact: true })))!;
    expect(caixaNova.x + caixaNova.width).toBeLessThanOrEqual(receita.x + receita.width + 1);
  });
}

// Largura (04/11): a Observação da sessão vai ao lado do Nome em 1440 e 1920.
for (const largura of [1280, 1440, 1920]) {
  test(`largura do treino: sessão e inspetor (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    await abrir(page);
    // Nada nasce aberto (11/12): abre a série 1.
    await linhaDaSerie(page, /^Série 1 · /).click();
    await expect(page.getByRole('region', { name: /^Editando série 1(,|$)/ })).toBeVisible();
    const caixa = async (nome: RegExp | string) => (await caixaParada(page.getByText(nome, { exact: nome instanceof RegExp ? undefined : true }).first()))!;
    // 10/11: nome, dia, tipo e observação da sessão moram no recolhido "Editar sessão", observação embaixo do nome.
    await page.getByRole('button', { name: /^Editar sessão/ }).click();
    const nome = (await caixaParada(page.getByRole('textbox', { name: 'Nome da sessão' })))!;
    const observacao = await caixa('Observação da sessão (opcional)');
    expect(observacao.y).toBeGreaterThan(nome.y + nome.height);
    await page.getByRole('button', { name: /^Nome de exibição e instruções/ }).click();
    const exibicao = (await caixaParada(page.getByRole('textbox', { name: 'Nome de exibição' })))!;
    const series = (await caixaParada(page.getByRole('region', { name: /^Editando série 1(,|$)/ })))!;
    // Uma coluna só em qualquer largura: as séries ficam abaixo dos dados do exercício, sem coluna vazia ao lado.
    expect(series.y).toBeGreaterThan(exibicao.y + exibicao.height);
  });
}

test('no celular o nome da linha sobe e nada passa da borda (390px)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await abrir(page);
  await page.getByRole('button', { name: 'Editar Supino reto com barra', exact: true }).click();
  // Nada nasce aberto (11/12): abre a série 1.
  await linhaDaSerie(page, /^Série 1 · /).click();
  const aberta = page.getByRole('region', { name: /^Editando série 1(,|$)/ });
  await expect(aberta).toBeVisible();
  const { series, maximo, descanso } = await volumeERepeticoes(page);
  // O nome "Volume" fica em cima dos controles; as repetições vêm na linha de baixo.
  const nomeDoVolume = (await caixaParada(aberta.getByRole('group', { name: 'Volume', exact: true }).getByText('Volume', { exact: true })))!;
  expect(series.y).toBeGreaterThanOrEqual(nomeDoVolume.y + nomeDoVolume.height);
  expect(maximo.y).toBeGreaterThan(Math.max(series.y + series.height, descanso.y + descanso.height) - 1);
  for (const r of [series, maximo, descanso]) expect(r.x + r.width).toBeLessThanOrEqual(390);
  // O par mín/máx quebra junto: o "máx" fica ao lado do "mín", não sozinho na linha de baixo.
  const minimo = (await caixaParada(page.getByRole('textbox', { name: 'Reps mín.', exact: true }).first()))!;
  expect(Math.abs(maximo.y - minimo.y)).toBeLessThan(2);
  expect(maximo.x).toBeGreaterThan(minimo.x + minimo.width);
  const nova = page.getByRole('button', { name: 'Nova série', exact: true }).first();
  await nova.scrollIntoViewIfNeeded();
  await expect(nova).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
