import { expect, test } from '@playwright/test';

import { abrirRota, RESOLUCOES } from './sem-faixa-vazia/base';
import { ROTAS_DA_FICHA } from './sem-faixa-vazia/rotas-ficha';
import { maiorVazioNosCartoes, VAZIO_MAXIMO_NO_CARTAO } from './sem-faixa-vazia/vazio-nos-cartoes';

/**
 * Ficha › Contratos em 3440×1440 (15/12, pedido da Coordenação): a lista de contratos fica na altura do conteúdo, sem área
 * vazia por dentro, e gruda ao rolar o contrato comprido ao lado (o padrão das Tags). Só dados fictícios.
 */
const rota = ROTAS_DA_FICHA.find((r) => r.nome === 'Ficha · Contratos')!;
const resolucao = RESOLUCOES.find((r) => r.nome === '3440×1440')!;

test('3440×1440: a lista dos contratos fica visível ao rolar o contrato e não tem área vazia por dentro', async ({ page }) => {
  await abrirRota(page, rota, resolucao, false);
  await expect(page.getByText('Contrato trimestral').first()).toBeVisible();
  const coluna = page.locator('[data-coluna-que-gruda]');
  await expect(coluna).toHaveCount(1);
  const vazio = await maiorVazioNosCartoes(page, '[data-coluna-que-gruda] [data-testid="cartao"]');
  expect(vazio.vazio, vazio.cartao).toBeLessThanOrEqual(VAZIO_MAXIMO_NO_CARTAO);

  // Rola até o fim da área que rola (a rolagem principal, ancestral da lista): o contrato é mais alto que a janela.
  const rolou = await coluna.evaluate((el) => {
    let rolagem = el.parentElement;
    while (rolagem && !['auto', 'scroll'].includes(getComputedStyle(rolagem).overflowY)) rolagem = rolagem.parentElement;
    if (!rolagem) return 0;
    rolagem.scrollTop = rolagem.scrollHeight;
    return rolagem.scrollTop;
  });
  expect(rolou).toBeGreaterThan(200);
  await expect(async () => {
    const caixa = (await coluna.boundingBox())!;
    expect(caixa.y).toBeGreaterThanOrEqual(0);
    expect(caixa.y + caixa.height).toBeLessThanOrEqual(resolucao.altura);
    await expect(page.getByTestId(/^contrato-da-lista-/).first()).toBeInViewport();
  }).toPass({ timeout: 5_000 });
});
