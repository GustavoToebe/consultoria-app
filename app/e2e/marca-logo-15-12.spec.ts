import { expect, test, type Page, type Route } from '@playwright/test';

import type { Marca } from '../src/api/tipos';
import { CONSULTORIA, json, MARCA, sessao, simularApi, TREINADOR } from './api-falsa';
import { ACESSO_TOTAL } from './sem-faixa-vazia/base';
import { RESOLUCOES } from './sem-faixa-vazia/base';
import { medirColunasQueAcabamCedo } from './sem-faixa-vazia/colunas';
import { maiorVazioNosCartoes, VAZIO_MAXIMO_NO_CARTAO } from './sem-faixa-vazia/vazio-nos-cartoes';
import { caixaParada } from './layoutEstavel';

/**
 * Marca › Identidade › Logo (15/12, `docs/planos/configuracoes-tres-telas-15-12.md`, lote B): a prévia da logo nos fundos
 * escuro e claro (sem logo, o nome na fonte escolhida), "Trocar logo" e "Remover logo" como antes, soltar o arquivo na prévia
 * com as mesmas conferências da galeria, e as colunas sem cartão esticado com área vazia dentro, com e sem logo, nas cinco
 * resoluções do teste-guarda. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const LOGO_ESCURA_URL = '/publico/marcas/c0000000-0000-4000-8000-000000000001/logo-escura-de-teste';
const LOGO_URL = '/publico/marcas/c0000000-0000-4000-8000-000000000001/logo';
// PNG de 1 × 1 (transparente).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** `?escura=true` é a segunda logo. */
const qual = (r: Route) => (new URL(r.request().url()).searchParams.get('escura') === 'true' ? 'logoEscuraUrl' : 'logoUrl');

async function abrir(page: Page, o: { largura: number; altura: number; comLogo: boolean }) {
  await page.setViewportSize({ width: o.largura, height: o.altura });
  let marca: Marca = { ...MARCA, fonteTitulo: 'IMPACTO', logoUrl: o.comLogo ? LOGO_URL : null };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, funcionalidadesDoPlano: ['MOBILIDADE', 'PDF', 'EQUIPE'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /consultoria': (_p, r) => json(r, { ...CONSULTORIA, marca }),
    'PUT /consultoria/marca/logo': (_p, r) => { marca = { ...marca, [qual(r)]: qual(r) === 'logoUrl' ? LOGO_URL : LOGO_ESCURA_URL }; return json(r, marca); },
    'DELETE /consultoria/marca/logo': (_p, r) => { marca = { ...marca, [qual(r)]: null }; return json(r, marca); },
    [`GET ${LOGO_ESCURA_URL}`]: (_p, r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    [`GET ${LOGO_URL}`]: (_p, r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
  });
  await page.goto('/treinador/configuracoes/marca');
  await expect(page.getByRole('heading', { name: 'Marca', level: 1 })).toBeVisible();
  await expect(page.getByTestId('logo-nos-fundos')).toBeVisible();
  return api;
}

/** Solta um arquivo sobre a prévia da logo (o `drop` com um `DataTransfer`, como o navegador faz). */
async function soltar(page: Page, nome: string, tipo: string, tamanho: number) {
  const area = page.getByTestId('logo-nos-fundos');
  const dados = await page.evaluateHandle(([n, t, b]) => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(b)], n, { type: t }));
    return dt;
  }, [nome, tipo, tamanho] as const);
  await area.dispatchEvent('dragover', { dataTransfer: dados });
  await area.dispatchEvent('drop', { dataTransfer: dados });
}

test('com logo: a prévia nos fundos escuro e claro, centrada; remover pede confirmação e volta ao nome', async ({ page }) => {
  const { pedidos, errosDaPagina } = await abrir(page, { largura: 1920, altura: 1080, comLogo: true });
  const escuro = page.getByRole('img', { name: 'Logo da consultoria no fundo escuro' });
  const claro = page.getByRole('img', { name: 'Logo da consultoria no fundo claro' });
  await expect(escuro).toBeVisible();
  await expect(claro).toBeVisible();
  // Lado a lado, com os fundos dos temas escuro e claro.
  const [ce, cc] = [(await caixaParada(escuro))!, (await caixaParada(claro))!];
  expect(Math.abs(ce.y - cc.y)).toBeLessThan(2);
  expect(ce.x).toBeLessThan(cc.x);
  const fundos = await Promise.all([escuro, claro].map((q) => q.evaluate((el) => getComputedStyle(el).backgroundColor)));
  expect(fundos[0]).not.toBe(fundos[1]);
  // A logo no tamanho de uso (160 × 64), centrada no quadro.
  const img = escuro.locator('img').first();
  await expect(img).toBeVisible();
  const ci = (await caixaParada(img))!;
  expect(Math.round(ci.width)).toBeLessThanOrEqual(160);
  expect(Math.abs(ci.x + ci.width / 2 - (ce.x + ce.width / 2))).toBeLessThan(3);
  await expect(page.getByRole('button', { name: 'Trocar logo' })).toBeVisible();
  await page.getByRole('button', { name: 'Remover logo' }).click();
  await page.getByRole('alertdialog', { name: 'Remover a logo?' }).getByRole('button', { name: 'Remover logo' }).click();
  await expect(page.getByRole('img', { name: 'Nome da consultoria no fundo escuro' })).toBeVisible();
  expect(pedidos.some((p) => p.metodo === 'DELETE' && p.caminho === '/consultoria/marca/logo')).toBe(true);
  await expect(page.getByRole('button', { name: 'Enviar logo' })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('sem logo: o nome na fonte escolhida nos dois fundos', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, { largura: 1920, altura: 1080, comLogo: false });
  for (const fundo of ['escuro', 'claro']) {
    const quadro = page.getByRole('img', { name: `Nome da consultoria no fundo ${fundo}` });
    await expect(quadro.getByText(MARCA.nome, { exact: true })).toBeVisible();
    // A fonte do nome é a escolhida (Impacto), não a Geist.
    await expect.poll(() => quadro.getByText(MARCA.nome, { exact: true }).evaluate((el) => getComputedStyle(el).fontFamily)).not.toMatch(/Geist/);
  }
  expect(errosDaPagina).toEqual([]);
});

test('soltar o arquivo na prévia: formato errado e arquivo grande com as mensagens de sempre; PNG válido envia', async ({ page }) => {
  const { pedidos, errosDaPagina } = await abrir(page, { largura: 1920, altura: 1080, comLogo: false });
  await soltar(page, 'logo.gif', 'image/gif', 100);
  await expect(page.getByText('A logo precisa ser PNG ou JPEG.')).toBeVisible();
  await soltar(page, 'logo.png', 'image/png', 600 * 1024);
  await expect(page.getByText('A logo pode ter no máximo 512 KB.')).toBeVisible();
  expect(pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/consultoria/marca/logo')).toHaveLength(0);
  await soltar(page, 'logo.png', 'image/png', 2048);
  await expect(page.getByText('Logo enviada.')).toBeVisible();
  expect(pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/consultoria/marca/logo')).toHaveLength(1);
  await expect(page.getByRole('img', { name: 'Logo da consultoria no fundo claro' })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [360, 1366, 2560]) {
  test(`logo para fundo escuro em ${largura}px: envia, troca, remove com confirmação e não mexe na principal`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, { largura, altura: 900, comLogo: true });
    await page.getByRole('button', { name: 'Logo para fundo escuro' }).click();
    const enviar = async (botao: string, nome: string) => {
      const [seletor] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: botao }).click()]);
      await seletor.setFiles({ name: nome, mimeType: nome.endsWith('.png') ? 'image/png' : 'image/gif', buffer: PNG });
    };
    await enviar('Enviar logo para fundo escuro', 'logo.gif');
    await expect(page.getByText('A logo precisa ser PNG ou JPEG.')).toBeVisible();
    await enviar('Enviar logo para fundo escuro', 'logo.png');
    await expect(page.getByText('Logo para fundo escuro enviada.')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Logo para fundo escuro' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Trocar logo', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    if (process.env.E2E_CAPTURAS) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/b1-marca-logo-escura-${largura}-claro.png` }); }
    await page.getByRole('button', { name: 'Remover logo para fundo escuro' }).click();
    await page.getByRole('alertdialog', { name: 'Remover a logo para fundo escuro?' }).getByRole('button', { name: 'Remover logo' }).click();
    await expect(page.getByRole('button', { name: 'Enviar logo para fundo escuro' })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Logo da consultoria no fundo escuro' })).toBeVisible();
    expect(pedidos.filter((p) => p.caminho === '/consultoria/marca/logo' && p.metodo !== 'GET').map((p) => p.metodo)).toEqual(['PUT', 'DELETE']);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const r of RESOLUCOES) for (const comLogo of [true, false]) {
  test(`${r.nome}, ${comLogo ? 'com' : 'sem'} logo: colunas sem acabar cedo e sem cartão com área vazia dentro`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, { largura: r.largura, altura: r.altura, comLogo });
    await page.waitForTimeout(500);
    expect(await medirColunasQueAcabamCedo(page)).toEqual([]);
    const vazio = await maiorVazioNosCartoes(page, '[data-testid="cartoes-do-formulario"] [data-testid="cartao"]');
    expect(vazio.vazio, `vazio dentro de "${vazio.cartao}"`).toBeLessThan(VAZIO_MAXIMO_NO_CARTAO);
    expect(errosDaPagina).toEqual([]);
  });
}
