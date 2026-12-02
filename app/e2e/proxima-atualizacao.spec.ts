import { expect, test, type Page } from '@playwright/test';

import type { Atualizacao, FaseAtualizacao } from '../src/api/tipos';
import { simularApi } from './api-falsa';
import { dietaFalsa, fixarHoje, sessaoDeAlunoComTreino, SESSOES_COM_DIAS } from './aluno';

/**
 * "Sua próxima atualização: dd/mm" no topo do Início do aluno (pedido do Saraiva, 01/12; `dominio/proximaAtualizacao`):
 * aparece com pasta ativa mesmo longe da data (antes da véspera não havia data nenhuma no Início), some sem pasta ativa e
 * com a atualização já enviada, e abre a tela da atualização. Relógio em segunda-feira, 19/10/2026.
 */

const atualizacao = (dataAtualizacao: string | null, fase: FaseAtualizacao = 'NENHUMA'): Atualizacao => ({
  id: null, pastaId: dataAtualizacao ? 'p0000000-0000-4000-8000-000000000001' : null, alunoId: 'a0000000-0000-4000-8000-000000000002',
  nomeAluno: null, dataAtualizacao, fase, diasParaData: 0, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null,
  questionarioVersaoNumero: dataAtualizacao ? 1 : 0, questionarioVersaoId: dataAtualizacao ? 'v0000000-0000-4000-8000-000000000001' : null,
  questionarioNome: null, modelo: dataAtualizacao ? { formato: 2, instrucoes: [], secoes: [] } : null, respostas: null,
  enviadaEm: fase === 'ENVIADA' ? '2026-10-17T12:00:00Z' : null, feedback: null, versao: null, resumo: null,
});

/** Abre o Início e espera a resposta da atualização (a ausência do item só vale depois dela). */
async function abrirInicio(page: Page, a: Atualizacao) {
  await fixarHoje(page);
  await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS)),
    'GET /aluno/dieta': { corpo: dietaFalsa(6, 3) },
    'GET /aluno/atualizacao': { corpo: a },
  });
  const resposta = page.waitForResponse((r) => r.url().includes('/aluno/atualizacao'));
  await page.goto('/aluno');
  await resposta;
  await expect(page.getByRole('heading', { name: /^Hoje$/ }).first()).toBeVisible();
}

const proxima = (page: Page) => page.getByRole('link', { name: /^(Sua próxima atualização|Atualização marcada para)/ });

for (const largura of [360, 390, 1366, 2560]) {
  test.describe(`${largura} px`, () => {
    test.beforeEach(({ page }) => page.setViewportSize({ width: largura, height: largura < 500 ? 844 : 900 }));

    test('pasta ativa a mais de 3 dias da data: a data aparece no topo, acima do Hoje, e abre a atualização', async ({ page }) => {
      await abrirInicio(page, atualizacao('2026-10-26'));
      const item = proxima(page);
      await expect(item).toHaveAccessibleName('Sua próxima atualização: 26/10, em 7 dias. Ver a atualização');
      await expect(item).toContainText('26/10');
      expect((await item.boundingBox())!.y).toBeLessThan((await page.getByRole('heading', { name: /^Hoje$/ }).first().boundingBox())!.y);
      // Não vira pendência: longe da data, "Suas pendências" continua sem a atualização.
      await expect(page.getByRole('link', { name: /^Atualização do período/ })).toHaveCount(0);
      // No celular o botão do treino de hoje continua na primeira tela.
      if (largura <= 390) await expect(page.getByRole('button', { name: /Ver meu treino/ }).or(page.getByRole('link', { name: /Ver meu treino/ })).first()).toBeInViewport();
      await item.click();
      await expect(page).toHaveURL(/\/aluno\/atualizacao$/);
    });

    test('atrasada: "Atualização marcada para dd/mm" numa linha só, sem quebrar a data', async ({ page }) => {
      await abrirInicio(page, atualizacao('2026-10-17', 'NENHUMA'));
      const item = proxima(page);
      await expect(item).toHaveAccessibleName(/^Atualização marcada para.17\/10\. Ver a atualização$/);
      const titulo = item.getByText(/^Atualização marcada para.17\/10$/);
      await expect(titulo).toBeVisible();
      // Uma linha só (duas passariam de ~40 px): a data nunca cai sozinha embaixo nem se parte.
      expect((await titulo.boundingBox())!.height).toBeLessThan(30);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });

    test('no computador a faixa não passa da largura de uma coluna do Início', async ({ page }) => {
      test.skip(largura < 1000, 'só no computador');
      await abrirInicio(page, atualizacao('2026-10-26'));
      const faixa = (await proxima(page).boundingBox())!;
      const hoje = (await page.getByRole('heading', { name: /^Hoje$/ }).first().boundingBox())!;
      // Duas colunas (1366): a da principal, a mesma do cartão Hoje; colunas (2560): uma das três. Nunca a linha toda.
      expect(faixa.x).toBeCloseTo(hoje.x, 0);
      const coluna = (await page.getByTestId(largura === 1366 ? 'inicio-principal' : 'inicio-coluna-hoje').boundingBox())!;
      expect(faixa.width).toBeLessThanOrEqual(coluna.width + 1);
      expect(faixa.width).toBeLessThan(largura * 0.6);
    });

    test('sem pasta ativa (data nula), nada aparece', async ({ page }) => {
      await abrirInicio(page, atualizacao(null));
      await expect(proxima(page)).toHaveCount(0);
    });

    test('atualização já enviada: nada aparece', async ({ page }) => {
      await abrirInicio(page, atualizacao('2026-10-17', 'ENVIADA'));
      // A pendência ("Enviada · aguardando revisão") chega pelo mesmo dado: depois dela, a ausência é certa.
      await expect(page.getByRole('link', { name: /^Atualização do período/ })).toBeVisible();
      await expect(proxima(page)).toHaveCount(0);
    });
  });
}
