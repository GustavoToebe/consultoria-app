import { expect, test } from '@playwright/test';

import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/** "Avisos no sino" em Aparência e preferências (31): só o que o perfil pode ver, e desligar grava só o campo mudado. */
for (const [largura, altura] of [[390, 844], [1366, 768]] as const) {
  test(`${largura}px: desliga um aviso do sino`, async ({ page }, info) => {
    await page.setViewportSize({ width: largura, height: altura });
    const tudo = { atraso: true, mensagem: true, contrato: true, cobrancaPaga: true, interessado: true };
    const enviados: unknown[] = [];
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'CONTRATO_LER'], contratosHabilitados: true })),
      'PUT /notificacoes/preferencias': (pedido, route) => { enviados.push(pedido.corpo); return json(route, { ...tudo, contrato: false }); },
    });
    await page.goto('/treinador/ajustes');
    const contrato = page.getByRole('switch', { name: 'Contrato assinado' });
    await expect(contrato).toBeChecked();
    await expect(page.getByRole('switch', { name: 'Cobrança paga online' })).toHaveCount(0);
    await contrato.click();
    await expect(contrato).not.toBeChecked();
    expect(enviados).toEqual([{ contrato: false }]);
    await contrato.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`sino-${largura}.png`) });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
