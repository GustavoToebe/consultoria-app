import { expect, test } from '@playwright/test';

import { json, sessao, simularApi, TREINADOR } from './api-falsa';
import { detalheCheio, idDe, resumoFalso, rotasDaTela } from './inscricoes-falsas';
import { aviso, painel, servidorDoSino } from './sino-apoio';

/**
 * Avisos de interessado (V411): do item no sino até a inscrição e até os retornos de hoje. O push e o toque no celular são do
 * jest (`pushDoTreinador.test.ts`) e de aparelho real; quem gera os avisos é o servidor (`AvisoDeInteressadoIntegrationTest`).
 */
const ID = idDe(1);

for (const largura of [390, 1280]) {
  test(`${largura} px: o aviso de interessado abre a inscrição e o resumo abre os retornos de hoje`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const sino = servidorDoSino([
      aviso('i1', { tipo: 'INSCRICAO_NOVA', titulo: 'Novo interessado', texto: 'Alguém acabou de se inscrever.', destino: `/treinador/interessados/${ID}` }),
      aviso('r1', { tipo: 'RETORNOS_DO_DIA', titulo: 'Retornos de hoje', texto: 'Você tem 2 retornos hoje', destino: '/treinador/interessados?retornos=ATE_HOJE&meus=true' }),
    ]);
    const api = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      ...rotasDaTela(),
      'GET /inscricoes': { corpo: { itens: [resumoFalso(1)], total: 1 } },
      'GET /inscricoes/retornos': { corpo: [] },
      [`GET /inscricoes/${ID}`]: (_p, route) => json(route, detalheCheio(1)),
      ...sino.api,
    });
    await page.goto('/treinador');
    const abrirSino = () => page.getByRole('button', { name: /notificaç/i }).first().click();

    await abrirSino();
    await painel(page).getByRole('button', { name: /^Novo interessado\./ }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/interessados/${ID}`));
    await expect(page.getByText('Pessoa Fictícia 1').first()).toBeVisible();

    await page.goto('/treinador');
    await abrirSino();
    await painel(page).getByRole('button', { name: /^Retornos de hoje\./ }).click();
    await expect(page).toHaveURL(/\/treinador\/interessados\?retornos=ATE_HOJE&meus=true$/);
    await expect(page.getByText('Retornos atrasados ou de hoje')).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}
