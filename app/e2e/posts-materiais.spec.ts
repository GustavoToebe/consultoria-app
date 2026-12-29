import { expect, test, type Page } from '@playwright/test';

import type { Material } from '../src/api/posts';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { pngDeCor } from './imagens-falsas';

/**
 * Aba Materiais dos Posts (parte 4 de `docs/planos/posts-materiais-e-estilos.md`): filtros, folha, legenda, download pelo endereço
 * assinado, vazio e erros. Servidor e bucket simulados. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' }, permissions: ['clipboard-read', 'clipboard-write'] });

const PNG = pngDeCor(400, [150, 30, 40]);
const LEGENDA = 'Seu treino na primeira tela, com carga, descanso e vídeo.\nQuer treinar comigo? Me chama no direct.';
/** Passa dos 500 caracteres do `linkExternoSeguro`, como um endereço assinado de verdade pode passar. */
const NO_BUCKET = `https://bucket.exemplo.invalid/materiais/m1/a2?X-Amz-Signature=${'f'.repeat(600)}`;
const MATERIAIS: Material[] = [
  { id: 'm1', titulo: 'O treino do dia', tipo: 'VIDEO', legenda: LEGENDA, ate: null, temCapa: true, arquivos: [
    { id: 'a1', formato: 'STORIES', tipoDeConteudo: 'video/mp4', tamanho: 4_404_019 },
    { id: 'a2', formato: 'FEED', tipoDeConteudo: 'video/mp4', tamanho: 3_355_443 },
  ] },
  { id: 'm2', titulo: 'Pulsos, o papel de parede animado com um nome comprido que ocupa duas linhas', tipo: 'PAPEL_DE_PAREDE', legenda: null, ate: '2027-01-05', temCapa: false,
    arquivos: [{ id: 'a3', formato: 'COMPUTADOR', tipoDeConteudo: 'image/png', tamanho: 900_000 }] },
];

async function abrir(page: Page, { largura, tema = 'CLARO', materiais = MATERIAIS, rotas = {} }: { largura: number; tema?: 'CLARO' | 'ESCURO'; materiais?: Material[]; rotas?: RespostasApi }) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'POST_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /posts': { corpo: [] },
    'GET /posts/temas': { corpo: { data: null, atualizadoEm: null, temas: [] } },
    'GET /posts/materiais': { corpo: materiais },
    'GET /posts/materiais/{id}/capa': (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    'POST /posts/materiais/{id}/arquivos/{arquivoId}/link': { corpo: { url: NO_BUCKET, expiraEm: '2026-12-29T12:05:00Z' } },
    ...rotas,
  });
  await page.goto('/treinador/posts');
  return api;
}
const irParaMateriais = (page: Page) => page.getByRole('radio', { name: 'Materiais' }).click();
const cartoes = (page: Page) => page.getByRole('list', { name: 'Materiais do Overtraining' }).getByRole('listitem');
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
async function capturar(page: Page, nome: string) {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png` });
}

for (const largura of [390, 1280] as const) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test.describe(`${largura}px ${tema}`, () => {
      test('filtra, copia a legenda e baixa o formato escolhido sem sair da tela', async ({ page }) => {
        const api = await abrir(page, { largura, tema });
        await expect(page.getByRole('heading', { name: 'Seus posts' })).toBeVisible();
        expect(api.pedidos.filter((p) => p.caminho.startsWith('/posts/materiais'))).toEqual([]);

        await irParaMateriais(page);
        await expect(page).toHaveURL(/aba=materiais/);
        await expect(cartoes(page)).toHaveCount(2);
        await expect(page.getByRole('heading', { name: 'Seus posts' })).toHaveCount(0);
        await expect(page.getByRole('radiogroup', { name: 'Filtrar materiais' }).getByRole('radio')).toHaveText(['Tudo', 'Vídeos', 'Papéis de parede', 'Logos', 'Datas']);
        expect(await semRolagemLateral(page)).toBe(true);
        await capturar(page, `materiais-${largura}-${tema}`);

        await page.getByRole('radio', { name: 'Datas' }).click();
        await expect(cartoes(page)).toHaveCount(1);
        await expect(cartoes(page)).toContainText('Até 05/01/2027');
        await page.getByRole('radio', { name: 'Vídeos' }).click();
        await page.getByRole('button', { name: /^O treino do dia/ }).click();

        const folha = page.getByRole('dialog', { name: 'O treino do dia' });
        await expect(folha.getByText('MP4, 4,2 MB')).toBeVisible();
        await folha.getByRole('radio', { name: 'Feed' }).click();
        await expect(folha.getByText('MP4, 3,2 MB')).toBeVisible();
        await capturar(page, `material-${largura}-${tema}`);
        await folha.getByRole('button', { name: 'Copiar legenda' }).click();
        await expect(page.getByText('Legenda copiada.')).toBeVisible();
        expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')).toBe(LEGENDA);

        let cabecalhos: Record<string, string> = {};
        await page.route('https://bucket.exemplo.invalid/**', (route) => {
          cabecalhos = route.request().headers();
          return route.fulfill({ status: 200, contentType: 'video/mp4', headers: { 'Content-Disposition': 'attachment; filename="o-treino-do-dia-feed.mp4"' }, body: 'video' });
        });
        const baixado = page.waitForEvent('download');
        await folha.getByRole('button', { name: 'Baixar vídeo' }).click();
        expect((await baixado).suggestedFilename()).toBe('o-treino-do-dia-feed.mp4');
        expect(Object.keys(cabecalhos).filter((c) => /authorization|cookie/i.test(c))).toEqual([]);
        await expect(folha).toBeVisible();
        expect(api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith('/posts')).map((p) => p.caminho)).toEqual(['/posts/materiais/m1/arquivos/a2/link']);
        // Filtrar e abrir a folha não baixam a capa de novo.
        expect(api.pedidos.filter((p) => p.caminho === '/posts/materiais/m1/capa')).toHaveLength(1);
      });
    });
  }

  test(`${largura}px: sem capa e sem legenda, a folha mostra só o que existe`, async ({ page }) => {
    await abrir(page, { largura });
    await irParaMateriais(page);
    await page.getByRole('button', { name: /^Pulsos/ }).click();
    const folha = page.getByRole('dialog', { name: /^Pulsos/ });
    await expect(folha.getByText('Papel de parede · Computador')).toBeVisible();
    await expect(folha.getByText('Disponível até 05/01/2027.')).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Baixar imagem' })).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Copiar legenda' })).toHaveCount(0);
    await expect(folha.getByRole('radio')).toHaveCount(0);
    await capturar(page, `material-sem-capa-${largura}`);
  });

  test(`${largura}px: vazio explica e o erro da lista tenta de novo`, async ({ page }) => {
    let falhar = true;
    await abrir(page, { largura, rotas: { 'GET /posts/materiais': (_p, route) => (falhar ? json(route, { message: 'Tente de novo em instantes.', codigo: 'ERRO_INTERNO' }, 500) : json(route, [])) } });
    await irParaMateriais(page);
    await expect(page.getByText('Tente de novo em instantes.')).toBeVisible();
    falhar = false;
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByText('Nenhum material por enquanto')).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'Filtrar materiais' })).toHaveCount(0);
    await capturar(page, `materiais-vazio-${largura}`);
    await page.getByRole('radio', { name: 'Criar' }).click();
    await expect(page.getByRole('heading', { name: 'Seus posts' })).toBeVisible();
    await expect(page).not.toHaveURL(/aba=/);
  });

  test(`${largura}px: material tirado do ar avisa na folha e some da lista`, async ({ page }) => {
    let noAr = MATERIAIS;
    await abrir(page, { largura, rotas: {
      'GET /posts/materiais': (_p, route) => json(route, noAr),
      'POST /posts/materiais/{id}/arquivos/{arquivoId}/link': erroApi(404, 'Material não encontrado.', 'NAO_ENCONTRADO'),
    } });
    await irParaMateriais(page);
    await page.getByRole('button', { name: /^O treino do dia/ }).click();
    noAr = MATERIAIS.slice(1);
    const folha = page.getByRole('dialog', { name: 'O treino do dia' });
    await folha.getByRole('button', { name: 'Baixar vídeo' }).click();
    await expect(folha.getByText('Este material saiu do ar. Feche e escolha outro.')).toBeVisible();
    await capturar(page, `material-erro-${largura}`);
    await page.keyboard.press('Escape');
    await expect(cartoes(page)).toHaveCount(1);
  });
}
