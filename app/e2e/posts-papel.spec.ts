import { expect, test, type Page, type Route } from '@playwright/test';

import type { Arte } from '../src/dominio/arte';
import { json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { pngDeCor } from './imagens-falsas';

/**
 * Papel de parede parado (parte 6 de `docs/planos/posts-materiais-e-estilos.md`): cinco estilos montados pelo servidor, computador e
 * celular, começando no estilo dos posts. Servidor simulado; só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PNG = pngDeCor(200, [15, 118, 110]);
const LOGO_URL = '/publico/marcas/c0000000-0000-4000-8000-000000000001/logo';
const MODELOS = ['MINIMALISTA', 'IMPACTO', 'ELEGANTE', 'MODERNO', 'NEON'] as const;
const NOMES = ['Minimalista', 'Impacto', 'Elegante', 'Moderno', 'Neon'];
const arte = (largura: number, altura: number): Arte => ({ largura, altura, fundo: '#07090A', elementos: [
  { tipo: 'halo', lugar: { x: 0, y: 0, largura, altura }, cor: '#20FFED', opacidade: 28 },
  { tipo: 'traco', lugar: { x: 0, y: 0, largura, altura }, pontos: [{ x: 130, y: altura / 2 }, { x: largura / 2 - 350, y: altura / 2 - 260 }, { x: largura - 130, y: altura / 2 }],
    cor: '#99F6E4', espessura: 14, cheio: false, brilho: { cor: '#20FFED', raio: 30, camadas: 5, opacidade: 14 } },
  { tipo: 'traco', lugar: { x: 0, y: 0, largura, altura }, pontos: [{ x: -200, y: -200 }, { x: largura / 2, y: -200 }, { x: -200, y: altura / 2 }], cor: '#0F766E', espessura: 160, cheio: true },
  { tipo: 'logo', lugar: { x: largura / 2 - 260, y: altura / 2 - 560, largura: 520, altura: 240 } },
] });
const PREVIAS = MODELOS.flatMap((modelo) => [
  { modelo, formato: 'COMPUTADOR', arte: arte(2560, 1440), logoEscura: false },
  { modelo, formato: 'CELULAR', arte: arte(1440, 3120), logoEscura: false },
]);

async function abrir(page: Page, { largura, tema = 'CLARO', rotas = {} }: { largura: number; tema?: 'CLARO' | 'ESCURO'; rotas?: RespostasApi }) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { marca: { ...MARCA, logoUrl: LOGO_URL, estiloDosPosts: 'NEON' }, permissoes: [...PERMISSOES_TREINADOR, 'POST_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /posts': { corpo: [] },
    'GET /posts/temas': { corpo: { data: null, atualizadoEm: null, temas: [] } },
    'GET /posts/materiais': { corpo: [] },
    [`GET ${LOGO_URL}`]: (_p, r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    'GET /posts/papeis-de-parede': { corpo: PREVIAS },
    'POST /posts/papeis-de-parede/arquivo': (_p, r: Route) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    ...rotas,
  });
  await page.goto('/treinador/posts?aba=materiais');
  await page.getByRole('button', { name: 'Fazer o papel de parede' }).click();
  const folha = page.getByRole('dialog', { name: 'Papel de parede' });
  return { api, folha };
}
const estilos = (folha: ReturnType<Page['getByRole']>) => folha.getByRole('radiogroup', { name: 'Estilo do papel de parede' }).getByRole('radio');
async function capturar(page: Page, nome: string) {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png` });
}

for (const largura of [390, 1280] as const) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`${largura}px ${tema}: começa no estilo dos posts e baixa o PNG do aparelho escolhido`, async ({ page }) => {
      const { api, folha } = await abrir(page, { largura, tema });
      await expect(estilos(folha)).toHaveCount(5);
      for (const [i, nome] of NOMES.entries()) await expect(estilos(folha).nth(i)).toHaveAccessibleName(nome);
      await expect(folha.getByRole('radio', { name: 'Neon' })).toBeChecked();
      await expect(folha.getByRole('radio', { name: 'Computador' })).toBeChecked();
      await expect(folha.getByText(/Animado/)).toHaveCount(0);
      await capturar(page, `papel-computador-${largura}-${tema}`);

      await folha.getByRole('radio', { name: 'Celular' }).click();
      await folha.getByRole('radio', { name: 'Moderno' }).click();
      await capturar(page, `papel-celular-${largura}-${tema}`);
      const baixado = page.waitForEvent('download');
      await folha.getByRole('button', { name: 'Baixar imagem' }).click();
      expect((await baixado).suggestedFilename()).toBe('papel-de-parede-celular.png');
      expect(api.pedidos.filter((p) => p.caminho === '/posts/papeis-de-parede/arquivo').map((p) => p.corpo)).toEqual([{ modelo: 'MODERNO', formato: 'CELULAR' }]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }
}

test('o limite de imagens aparece no rodapé e o filtro separa os dois cartões', async ({ page }) => {
  const { folha } = await abrir(page, { largura: 1280, rotas: {
    'GET /posts/materiais': { corpo: [{ id: 'm1', titulo: 'O treino do dia', tipo: 'VIDEO', legenda: null, ate: null, temCapa: false, arquivos: [{ id: 'a1', formato: 'STORIES', tipoDeConteudo: 'video/mp4', tamanho: 1000 }] }] },
    'POST /posts/papeis-de-parede/arquivo': (_p, r: Route) => json(r, { message: 'Muitas imagens sendo preparadas agora. Tente de novo em instantes.', codigo: 'DESENHO_OCUPADO' }, 429),
  } });
  await folha.getByRole('button', { name: 'Baixar imagem' }).click();
  await expect(folha.getByText(/Muitas imagens sendo preparadas/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(folha).toHaveCount(0);

  const logo = page.getByRole('button', { name: 'Criar a minha logo' });
  const papel = page.getByRole('button', { name: 'Fazer o papel de parede' });
  await page.getByRole('radio', { name: 'Papéis de parede' }).click();
  await expect(papel).toBeVisible();
  await expect(logo).toHaveCount(0);
  await page.getByRole('radio', { name: 'Logos' }).click();
  await expect(logo).toBeVisible();
  await expect(papel).toHaveCount(0);
  await page.getByRole('radio', { name: 'Vídeos' }).click();
  await expect(logo).toHaveCount(0);
  await expect(papel).toHaveCount(0);
});
