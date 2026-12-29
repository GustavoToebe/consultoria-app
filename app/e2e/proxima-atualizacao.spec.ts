import { expect, test, type Page } from '@playwright/test';

import type { Atualizacao, FaseAtualizacao } from '../src/api/tipos';
import { simularApi } from './api-falsa';
import { dietaFalsa, fixarHoje, sessaoDeAlunoComTreino, SESSOES_COM_DIAS } from './aluno';
import { caixaParada } from './layoutEstavel';

/**
 * O aviso da atualização no topo do Início do aluno (pedido do Saraiva, 01/12; textos de 23/12;
 * `dominio/proximaAtualizacao`): futura ("Próxima atualização" · "26/10, em 7 dias"), no dia e atrasada (com "Enviar"), e nada
 * sem pasta ativa nem com a atualização já enviada. O dia é o de Brasília. Relógio em segunda-feira, 19/10/2026.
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

const proxima = (page: Page) => page.getByRole('link', { name: /^Próxima atualização:/ });
/** No dia e atrasada: uma região com o botão "Enviar" (o cartão deixa de ser link). */
const aEnviar = (page: Page) => page.getByRole('region', { name: 'Enviar atualização', exact: true });


for (const largura of [360, 390, 1366, 2560]) {
  test.describe(`${largura} px`, () => {
    test.beforeEach(({ page }) => page.setViewportSize({ width: largura, height: largura < 500 ? 844 : 900 }));

    test('pasta ativa a mais de 3 dias da data: a data aparece no topo, acima do Hoje, e abre a atualização', async ({ page }) => {
      await abrirInicio(page, atualizacao('2026-10-26'));
      const item = proxima(page);
      await expect(item).toHaveAccessibleName('Próxima atualização: 26/10, em 7 dias. Ver a atualização');
      await expect(item.getByText('26/10, em 7 dias', { exact: true })).toBeVisible();
      expect((await caixaParada(item))!.y).toBeLessThan((await caixaParada(page.getByRole('heading', { name: /^Hoje$/ }).first()))!.y);
      // Não vira pendência: longe da data, "Suas pendências" continua sem a atualização.
      await expect(page.getByRole('link', { name: /^Atualização do período/ })).toHaveCount(0);
      // No celular o botão do treino de hoje continua na primeira tela.
      if (largura <= 390) await expect(page.getByRole('button', { name: /Ver meu treino/ }).or(page.getByRole('link', { name: /Ver meu treino/ })).first()).toBeInViewport();
      await item.click();
      await expect(page).toHaveURL(/\/aluno\/atualizacao$/);
    });

    test('atrasada: "Enviar atualização" numa linha só, o selo "Atrasada", "Era para dd/mm" e "Enviar" abre a atualização', async ({ page }) => {
      await abrirInicio(page, atualizacao('2026-10-17', 'NENHUMA'));
      const cartao = aEnviar(page);
      expect((await caixaParada(cartao.getByRole('heading', { name: 'Enviar atualização' })))!.height).toBeLessThan(30);
      expect((await caixaParada(cartao.getByText('Era para 17/10', { exact: true })))!.height).toBeLessThan(30);
      await expect(cartao.getByText('Atrasada', { exact: true })).toBeVisible();
      await expect(proxima(page)).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const enviar = cartao.getByRole('button', { name: 'Enviar a atualização', exact: true });
      expect((await caixaParada(enviar))!.height).toBeGreaterThanOrEqual(44);
      const [b, c] = [(await caixaParada(enviar))!, (await caixaParada(cartao))!];
      expect(b.width, 'na largura do cartão').toBeGreaterThan(c.width - 45);
      if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/atualizacao-atrasada-${largura}.png` });
      await enviar.click();
      await expect(page).toHaveURL(/\/aluno\/atualizacao$/);
    });

    test('no dia: "Enviar atualização" com o selo "Hoje" e "Enviar", sem o selo de atraso', async ({ page }) => {
      await abrirInicio(page, atualizacao('2026-10-19', 'ABERTA'));
      await expect(aEnviar(page).getByText('Hoje', { exact: true })).toBeVisible();
      await expect(aEnviar(page).getByRole('button', { name: 'Enviar a atualização', exact: true })).toBeVisible();
      await expect(aEnviar(page).getByText('Atrasada')).toHaveCount(0);
    });

    test('no computador a faixa não passa da largura de uma coluna do Início', async ({ page }) => {
      test.skip(largura < 1000, 'só no computador');
      await abrirInicio(page, atualizacao('2026-10-26'));
      const faixa = (await caixaParada(proxima(page)))!;
      const hoje = (await caixaParada(page.getByRole('heading', { name: /^Hoje$/ }).first()))!;
      // Duas colunas (1366): a da principal, a mesma do cartão Hoje; colunas (2560): uma das três. Nunca a linha toda.
      expect(faixa.x).toBeCloseTo(hoje.x, 0);
      const coluna = (await caixaParada(page.getByTestId(largura === 1366 ? 'inicio-principal' : 'inicio-coluna-hoje')))!;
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
      await expect(aEnviar(page)).toHaveCount(0);
    });
  });
}

test('a virada do dia é a de Brasília: 23:59 de 25/10 ainda é "amanhã"; 00:01 de 26/10 já é hoje, sem reabrir o app', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrirInicio(page, atualizacao('2026-10-26'));
  const mudarHora = async (instante: string) => {
    await page.clock.setFixedTime(new Date(instante));
    // Voltar ao app relê o dia.
    await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); });
  };
  await mudarHora('2026-10-25T23:59:00-03:00');
  await expect(proxima(page)).toHaveAccessibleName(/26\/10, amanhã/);
  await mudarHora('2026-10-26T00:01:00-03:00');
  await expect(aEnviar(page).getByText('Hoje', { exact: true })).toBeVisible();
  await mudarHora('2026-10-27T00:01:00-03:00');
  await expect(aEnviar(page).getByText('Era para 26/10', { exact: true })).toBeVisible();
});

test('principal revisada com feedback não lido: a próxima de "outras" aparece e abre essa ocorrência (28/12)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrirInicio(page, {
    ...atualizacao('2026-10-17', 'REVISADA'), id: 'b0000000-0000-4000-8000-000000000001',
    feedback: { texto: 'Retorno fictício', em: '2026-10-18T12:00:00Z', editadoEm: null, naoLido: true },
    outras: [{ id: 'b0000000-0000-4000-8000-000000000002', data: '2026-10-26', atrasoAte: null, fase: 'NENHUMA', tipo: 'FIM', semanas: null }],
  });
  await expect(proxima(page)).toHaveAccessibleName('Próxima atualização: 26/10, em 7 dias. Ver a atualização');
  await proxima(page).click();
  await expect(page).toHaveURL(/\/aluno\/atualizacao\?id=b0000000-0000-4000-8000-000000000002$/);
});
