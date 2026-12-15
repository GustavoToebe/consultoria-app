import { expect, test, type Page } from '@playwright/test';

import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { colunasEstaveis } from './alturasDeColunas';
import { RESOLUCOES } from './sem-faixa-vazia/base';
import { medirColunasQueAcabamCedo, SOBRA_MAXIMA_NA_BASE } from './sem-faixa-vazia/colunas';
import { maiorVazioNosCartoes, VAZIO_MAXIMO_NO_CARTAO } from './sem-faixa-vazia/vazio-nos-cartoes';

/**
 * Aparência e preferências, "Navegador e app" (15/12, `docs/planos/configuracoes-tres-telas-15-12.md`, lote A): as barras de
 * rolagem e o "Instalar o app" num cartão só (sem a linha própria de largura toda), o estado instalado sem mudar a altura
 * do cartão e as colunas terminando juntas sem cartão com área vazia dentro, nas cinco resoluções do teste-guarda, com o
 * app instalado e não instalado. O Playwright não instala PWA: o `beforeinstallprompt` é disparado à mão e o "instalado"
 * é o `navigator.standalone` do Safari. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const cartao = (page: Page) => page.getByTestId('preferencias-navegador');

async function abrir(page: Page, largura: number, altura: number, instalado: boolean) {
  await page.setViewportSize({ width: largura, height: altura });
  if (instalado) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }));
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { unidadeDeCargaHabilitada: true, regrasAtencaoHabilitada: true, permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /eu/preferencias-de-push': { corpo: { atencao: true } },
  });
  await page.goto('/treinador/ajustes');
  await expect(page.getByRole('heading', { name: 'Aparência e preferências', level: 1 })).toBeVisible();
  if (!instalado) {
    await page.evaluate(() => {
      const evento = new Event('beforeinstallprompt', { cancelable: true });
      Object.assign(evento, { prompt: () => Promise.resolve(), userChoice: Promise.resolve({ outcome: 'accepted' }) });
      window.dispatchEvent(evento);
    });
  }
  await expect(page.getByRole('heading', { name: 'Avisos no celular', level: 2 })).toBeVisible();
  await expect(cartao(page).getByRole('heading', { name: 'Instalar o app', level: 3 })).toBeVisible();
  return errosDaPagina;
}

for (const r of RESOLUCOES) for (const instalado of [false, true]) {
  test(`${r.nome}, ${instalado ? 'instalado' : 'não instalado'}: "Navegador e app" nas colunas, colunas juntas e sem área vazia nos cartões`, async ({ page }) => {
    const errosDaPagina = await abrir(page, r.largura, r.altura, instalado);
    const navegador = cartao(page);
    await expect(navegador.getByRole('heading', { name: 'Navegador e app', level: 2 })).toBeVisible();
    await expect(navegador.getByRole('switch', { name: 'Barras de rolagem escuras' })).toBeVisible();
    await expect(navegador.getByText('Abre pelo ícone, em janela própria, sem a barra do navegador.')).toBeVisible();
    if (instalado) {
      await expect(navegador.getByText('App instalado neste aparelho', { exact: true })).toBeVisible();
      await expect(navegador.getByRole('button', { name: 'Instalar app' })).toHaveCount(0);
    } else {
      await expect(navegador.getByRole('button', { name: 'Instalar app' })).toBeVisible();
    }
    // Sem a linha própria de largura toda: o cartão de antes não existe e o "Navegador e app" tem a largura de uma coluna.
    await expect(page.getByTestId('cartao-instalar-pwa')).toHaveCount(0);
    const colunas = await colunasEstaveis(page, 'preferencias');
    const resumo = colunas.map((c) => `${c.pecas.join('+')}=${Math.round(c.fim)}`).join(' | ');
    test.info().annotations.push({ type: 'colunas', description: resumo });
    expect(colunas.length, resumo).toBeGreaterThan(1);
    // Em três colunas, "Navegador e app" na do meio, logo embaixo de Leitura.
    if (colunas.length === 3) expect(colunas[1].pecas.slice(0, 2), resumo).toEqual(['leitura', 'navegador']);
    const larguraDaColuna = (await page.getByTestId('preferencias-tema').boundingBox())!.width;
    expect(Math.abs((await navegador.boundingBox())!.width - larguraDaColuna)).toBeLessThan(2);
    // Colunas juntas pela regra das colunas (o teste-guarda: a base de cada uma a até 24 px da mais baixa) ...
    const fins = colunas.map((c) => c.fim);
    expect(Math.max(...fins) - Math.min(...fins), resumo).toBeLessThanOrEqual(SOBRA_MAXIMA_NA_BASE);
    expect(await medirColunasQueAcabamCedo(page), resumo).toEqual([]);
    // ... e nenhum cartão esticado com área vazia dentro.
    const vazio = await maiorVazioNosCartoes(page, '[data-testid^="preferencias-"] [data-testid="cartao"]');
    expect(vazio.vazio, `vazio dentro de "${vazio.cartao}" · ${resumo}`).toBeLessThan(VAZIO_MAXIMO_NO_CARTAO);
    expect(errosDaPagina).toEqual([]);
  });
}

test('1280: instalar troca o botão por "✓ App instalado neste aparelho" sem mudar a altura do cartão', async ({ page }) => {
  const errosDaPagina = await abrir(page, 1280, 720, false);
  await colunasEstaveis(page, 'preferencias');
  const antes = (await cartao(page).boundingBox())!.height;
  await cartao(page).getByRole('button', { name: 'Instalar app' }).click();
  await expect(cartao(page).getByText('App instalado neste aparelho', { exact: true })).toBeVisible();
  await expect(cartao(page).getByRole('heading', { name: 'Instalar o app', level: 3 })).toBeVisible();
  expect(Math.abs((await cartao(page).boundingBox())!.height - antes)).toBeLessThanOrEqual(1);
  expect(errosDaPagina).toEqual([]);
});
