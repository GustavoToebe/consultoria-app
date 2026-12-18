import { expect, test } from '@playwright/test';

import { MEUS_DADOS_VAZIOS, sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, sessao, simularApi } from './api-falsa';

/**
 * "Marcar refeições feitas" (18/12, `docs/planos/marcar-alimentos-da-dieta-18-12.md`) na folha Aparência e preferências da
 * Conta do aluno: nasce ligado, com a ajuda e a lista curta; desligar manda a preferência ao servidor pela fila e não cria
 * rolagem lateral, em 390 e 1280. Capturas só com `E2E_CAPTURAS` (pasta fora do git). Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAPTURAS = process.env.E2E_CAPTURAS;
const ROTULO = 'Marcar refeições feitas';

for (const largura of [390, 1280]) {
  test(`aluno ${largura} px: "Marcar refeições feitas" nasce ligado e desligar vai ao servidor`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    let ativaNoServidor = true;
    const { errosDaPagina, pedidos } = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      ...(await sessao(page, ALUNO)),
      'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      'GET /aluno/meus-dados': { corpo: { ...MEUS_DADOS_VAZIOS, nome: 'Aluno Teste', emailDeAcesso: ALUNO.email, versao: 1 } },
      'GET /aluno/indicacao': { corpo: { link: null } },
      // O servidor lembra a última escolha: uma nova baixa depois do envio não desfaz o interruptor.
      'GET /aluno/marcacoes-da-dieta': (_p, route) => json(route, { ativa: ativaNoServidor, dias: [] }),
      'PUT /aluno/marcacoes-da-dieta/preferencia': (p, route) => {
        ativaNoServidor = (p.corpo as { ativa: boolean }).ativa;
        return route.fulfill({ status: 204 });
      },
    });
    await page.goto('/aluno/conta');
    await page.getByRole('button', { name: /^Aparência e preferências/ }).click();
    const folha = page.getByRole('dialog', { name: 'Aparência e preferências' });
    const interruptor = folha.getByRole('switch', { name: ROTULO });
    await interruptor.scrollIntoViewIfNeeded();
    await expect(interruptor).toBeChecked();
    await expect(folha.getByText('O que você já marcou continua guardado.')).toBeVisible();
    for (const texto of ['Marque as refeições que já fez.', 'O app lembra a refeição que faltou.', 'É opcional: só para te ajudar.']) {
      await expect(folha.getByRole('listitem').filter({ hasText: texto })).toBeVisible();
    }
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/marcar-alimentos-${largura}.png` });

    await interruptor.click();
    await expect(interruptor).not.toBeChecked();
    // Sai pela fila (2 s depois de gravar); o corpo é só a escolha e o instante dela.
    await expect.poll(() => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/aluno/marcacoes-da-dieta/preferencia').length, { timeout: 10_000 }).toBeGreaterThan(0);
    const envio = pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/aluno/marcacoes-da-dieta/preferencia')!;
    expect(envio.corpo).toMatchObject({ ativa: false });

    await interruptor.click();
    await expect(interruptor).toBeChecked();

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const caixaDaFolha = await folha.boundingBox();
    expect(caixaDaFolha!.x + caixaDaFolha!.width).toBeLessThanOrEqual(largura + 1);
    // Nenhuma caixa da folha que rola de lado (overflow-x auto/scroll) tem conteúdo mais largo que ela.
    expect(await folha.evaluate((el) => [el, ...el.querySelectorAll('div')].filter((d) => /auto|scroll/.test(getComputedStyle(d).overflowX)).every((d) => d.scrollWidth <= d.clientWidth + 1))).toBe(true);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/marcar-alimentos-${largura}-desligado.png` });
    expect(errosDaPagina).toEqual([]);
  });
}
