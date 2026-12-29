import { expect, test, type Page, type Route } from '@playwright/test';

import type { EuResponse } from '../src/api/tipos';
import type { Arte } from '../src/dominio/arte';
import { json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { pngDeCor } from './imagens-falsas';
import { ACESSO_TOTAL } from './sem-faixa-vazia/base';

/**
 * Criar a minha logo (parte 5 de `docs/planos/posts-materiais-e-estilos.md`): cinco opções desenhadas pelo servidor, "Só baixar" e
 * "Usar como minha logo" pela rota da logo. Servidor simulado; só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PNG = pngDeCor(200, [15, 118, 110]);
const LOGO_URL = '/publico/marcas/c0000000-0000-4000-8000-000000000001/logo';
const MODELOS = ['MINIMALISTA', 'IMPACTO', 'ELEGANTE', 'MODERNO', 'NEON'] as const;
const arte = (nome: string): Arte => ({ largura: 1020, altura: 600, fundo: '#111318', elementos: [
  { tipo: 'texto', lugar: { x: 80, y: 220, largura: 860, altura: 160 }, texto: nome, fonte: 'PADRAO', cor: '#FFFFFF', maximo: 120, minimo: 24, linhas: 2 },
] });

async function abrir(page: Page, { largura, tema = 'CLARO', comLogo = false, admin = true, eu = {}, rotas = {} }: { largura: number; tema?: 'CLARO' | 'ESCURO'; comLogo?: boolean; admin?: boolean; eu?: Partial<EuResponse>; rotas?: RespostasApi }) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const enviadas: string[] = [];
  const marca = { ...MARCA, logoUrl: comLogo ? LOGO_URL : null };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      marca,
      ...(admin ? { permissoes: [...ACESSO_TOTAL, 'POST_ALTERAR'], perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true } }
        : { permissoes: [...PERMISSOES_TREINADOR, 'POST_ALTERAR'] }),
      ...eu,
    })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /posts': { corpo: [] },
    'GET /posts/temas': { corpo: { data: null, atualizadoEm: null, temas: [] } },
    'GET /posts/materiais': { corpo: [] },
    [`GET ${LOGO_URL}`]: (_p, r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    'POST /posts/logos/previas': (p, r: Route) => {
      const { nome } = p.corpo as { nome: string };
      return nome.includes('🔥')
        ? json(r, { message: 'A logo não consegue escrever algum caractere deste nome.', codigo: 'LOGO_NOME_INVALIDO' }, 422)
        : json(r, MODELOS.map((modelo) => ({ modelo, arte: arte(nome) })));
    },
    'POST /posts/logos/arquivo': (p, r: Route) => ((p.corpo as { variante?: string }).variante
      ? r.fulfill({ status: 200, contentType: 'image/png', body: PNG })
      : r.fulfill({ status: 200, contentType: 'application/zip', body: 'zip' })),
    'PUT /consultoria/marca/logo': (_p, r) => {
      enviadas.push(new URL(r.request().url()).search);
      return json(r, { ...marca, logoUrl: LOGO_URL });
    },
    ...rotas,
  });
  await page.goto('/treinador/posts?aba=materiais');
  await page.getByRole('button', { name: 'Criar a minha logo' }).click();
  const folha = page.getByRole('dialog', { name: 'Criar a minha logo' });
  await expect(folha.getByRole('radiogroup', { name: 'Modelo da logo' }).getByRole('radio')).toHaveCount(5);
  return { api, folha, enviadas };
}
async function capturar(page: Page, nome: string) {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png` });
}

for (const largura of [390, 1280] as const) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`${largura}px ${tema}: cinco opções com o nome; só baixar não altera a logo`, async ({ page }) => {
      const { api, folha, enviadas } = await abrir(page, { largura, tema });
      await expect(folha.getByRole('textbox', { name: 'Nome na logo' })).toHaveValue('Equipe Teste');
      await folha.getByRole('textbox', { name: 'Nome na logo' }).fill('João & Cia');
      await expect.poll(() => api.pedidos.filter((p) => p.caminho === '/posts/logos/previas').at(-1)?.corpo).toEqual({ nome: 'João & Cia' });
      await folha.getByRole('radio', { name: 'Neon' }).click();
      await capturar(page, `logo-${largura}-${tema}`);
      const baixado = page.waitForEvent('download');
      await folha.getByRole('button', { name: 'Só baixar' }).click();
      expect((await baixado).suggestedFilename()).toBe('logo.zip');
      expect(api.pedidos.filter((p) => p.caminho === '/posts/logos/arquivo').map((p) => p.corpo)).toEqual([{ nome: 'João & Cia', modelo: 'NEON' }]);
      expect(enviadas).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }

  test(`${largura}px: sem logo, usar envia a principal e a de fundo escuro`, async ({ page }) => {
    const { folha, enviadas } = await abrir(page, { largura });
    await folha.getByRole('button', { name: 'Usar como minha logo' }).click();
    await expect(page.getByText('Logo trocada.')).toBeVisible();
    await expect(folha).toHaveCount(0);
    expect(enviadas).toEqual(['', '?escura=true']);
  });

  test(`${largura}px: com logo, só troca depois de confirmar no painel`, async ({ page }) => {
    const { folha, enviadas } = await abrir(page, { largura, comLogo: true });
    await folha.getByRole('button', { name: 'Usar como minha logo' }).click();
    const painel = page.getByRole('alertdialog', { name: 'Trocar a logo?' });
    await capturar(page, `logo-confirmar-${largura}`);
    await painel.getByRole('button', { name: 'Cancelar' }).click();
    expect(enviadas).toEqual([]);
    await folha.getByRole('button', { name: 'Usar como minha logo' }).click();
    await painel.getByRole('button', { name: 'Trocar a logo' }).click();
    await expect(page.getByText('Logo trocada.')).toBeVisible();
    expect(enviadas).toEqual(['', '?escura=true']);
  });
}

test('o segundo desenho recusado não deixa só uma das logos trocada', async ({ page }) => {
  const { folha, enviadas } = await abrir(page, { largura: 1280, rotas: {
    'POST /posts/logos/arquivo': (p, r: Route) => ((p.corpo as { variante?: string }).variante === 'PARA_O_APP_ESCURA'
      ? json(r, { message: 'Muitas imagens sendo preparadas agora.', codigo: 'DESENHO_OCUPADO' }, 429)
      : r.fulfill({ status: 200, contentType: 'image/png', body: PNG })),
  } });
  await folha.getByRole('button', { name: 'Usar como minha logo' }).click();
  await expect(folha.getByText('Muitas imagens sendo preparadas agora.')).toBeVisible();
  expect(enviadas).toEqual([]);
});

test('quem não é administrador só baixa; nome que a logo não escreve aparece no campo', async ({ page }) => {
  const { folha } = await abrir(page, { largura: 1280, admin: false });
  await expect(folha.getByRole('button', { name: 'Usar como minha logo' })).toHaveCount(0);
  await expect(folha.getByRole('button', { name: /Já tenho logo/ })).toHaveCount(0);
  await expect(folha.getByText('Só o administrador troca a logo da consultoria.')).toBeVisible();
  await folha.getByRole('textbox', { name: 'Nome na logo' }).fill('Força 🔥');
  await expect(folha.getByText('A logo não consegue escrever algum caractere deste nome.').first()).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Só baixar' })).toBeDisabled();
});

test('no teste grátis, trocar a logo fica para depois da assinatura e baixar continua', async ({ page }) => {
  const { folha } = await abrir(page, { largura: 390, eu: { emTeste: true } });
  await expect(folha.getByRole('button', { name: 'Usar como minha logo' })).toBeDisabled();
  await expect(folha.getByRole('button', { name: 'Só baixar' })).toBeEnabled();
});
