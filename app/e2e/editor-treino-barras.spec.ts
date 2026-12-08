import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Atualizacao } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { segmentoDoModo } from './modo-simples.dados';

/**
 * As duas barras do editor de treino do aluno (pedido de 08/12): o selo "Atualização revisada" tem a altura, o raio e o
 * espaçamento do "Voltar à pasta" e do "Abrir atualização em outra aba"; o "N problemas para publicar" é um botão da
 * altura do "Colar treino", centrado na linha do seletor Simples · Avançado. Medido em 1280, 1920 e 2560 px. Só dados fictícios.
 */
const PASTA_ID = 'f0000000-0000-4000-8000-000000000017';
const ATUALIZACAO: Atualizacao = {
  id: 'e0000000-0000-4000-8000-000000000005', pastaId: PASTA_ID, alunoId: ALUNO_ID, nomeAluno: 'Aluna Fictícia', dataAtualizacao: '2026-10-20',
  fase: 'REVISADA', diasParaData: -11, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null,
  questionarioVersaoNumero: 1, questionarioVersaoId: 'q0000000-0000-4000-8000-000000000001', questionarioNome: 'Padrão',
  modelo: null, respostas: null, enviadaEm: '2026-10-20T12:00:00Z', feedback: null, versao: 1, resumo: null,
};

async function abrir(page: Page, comProblema: boolean) {
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'ATUALIZACAO_LER'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/atualizacao`]: { corpo: ATUALIZACAO },
    [`GET /alunos/${ALUNO_ID}/atualizacoes`]: { corpo: [ATUALIZACAO] },
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => {
      const d = planoDetalhe(comProblema);
      d.plano.pastaId = PASTA_ID;
      return json(route, d);
    },
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}`);
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
  return api;
}

const caixa = async (l: Locator) => (await l.boundingBox())!;
/** Mesma linha (o centro vertical) e, com `mesmaAltura`, a mesma altura; 1 px de folga de arredondamento. */
async function alinhados(itens: Locator[], mesmaAltura = true) {
  const caixas = await Promise.all(itens.map(caixa));
  for (const c of caixas) {
    expect(c.height).toBeGreaterThanOrEqual(44);
    if (mesmaAltura) expect(Math.abs(c.height - caixas[0].height)).toBeLessThanOrEqual(1);
    expect(Math.abs(c.y + c.height / 2 - (caixas[0].y + caixas[0].height / 2))).toBeLessThanOrEqual(1);
  }
  return caixas;
}

for (const largura of [1280, 1920, 2560]) {
  test.describe(`${largura}px`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: largura, height: 1080 }); });

    test('"Atualização revisada" tem a altura e o espaçamento do "Voltar à pasta" e do "Abrir atualização em outra aba"', async ({ page }) => {
      const api = await abrir(page, false);
      const voltar = page.getByRole('link', { name: 'Voltar à pasta' });
      const selo = page.getByText('Atualização revisada', { exact: true }).locator('xpath=..');
      const aba = page.getByRole('link', { name: /Abrir atualização de 20\/10\/2026 em outra aba/ });
      await expect(selo).toBeVisible();
      // Selo de estado: não é clicável.
      await expect(page.getByRole('button', { name: /Atualização revisada/ })).toHaveCount(0);
      const [a, b, c] = await alinhados([voltar, selo, aba]);
      expect(Math.abs((b.x - (a.x + a.width)) - (c.x - (b.x + b.width)))).toBeLessThanOrEqual(1);
      // Mesmo raio dos vizinhos.
      const raio = (l: Locator) => l.evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
      expect(await raio(selo)).toBe(await raio(voltar));
      expect(api.errosDaPagina).toEqual([]);
    });

    test('"N problemas para publicar" é botão da altura do "Colar treino", na linha do seletor do modo; clicar leva ao primeiro', async ({ page }) => {
      const api = await abrir(page, true);
      const problemas = page.getByRole('button', { name: /^Ver \d+ problemas? que impedem? publicar/ });
      await expect(problemas).toBeVisible();
      await expect(problemas).toContainText(/\d+ problemas? para publicar/);
      const colar = page.getByRole('button', { name: /^Colar treino/ });
      await alinhados([problemas, colar]);
      // O seletor Simples · Avançado (`Escolha`, trilha de 3 px em volta de opções de 44) mede 50: só o centro é comum.
      await alinhados([problemas, segmentoDoModo(page)], false);
      await problemas.click();
      await expect(page.locator(':focus')).toHaveAttribute('aria-invalid', 'true');
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}
