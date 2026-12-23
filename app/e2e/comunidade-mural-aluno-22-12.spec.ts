import { expect, test, type Page } from '@playwright/test';

import type { PostDoMural } from '../src/api/comunidadeTipos';
import { sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, simularApi, type RespostasApi } from './api-falsa';
import { pngDeCor } from './imagens-falsas';
import { fotoFalsa, muralDaEquipeFalso, postFalso } from './mural-falso';

/**
 * Mural do aluno (22/12): a foto pede a largura da tela e tem o espaço reservado, as publicações vêm de 20 em 20 até a
 * última, a data sai na fonte do texto e as reações são as do mural da equipe. API simulada; só dados fictícios.
 */
const atras = (dias: number, minutos = 0) => new Date(Date.now() - dias * 86_400_000 - minutos * 60_000).toISOString();
const COLEGA = { autorId: 'u2', autorNome: 'Colega Fictício', autorEhAluno: true } as const;
const POSTS: PostDoMural[] = [
  postFalso('p1', { ...COLEGA, texto: 'Foto em pé.', criadoEm: atras(1), reacoes: { CURTIR: 2, FOGO: 1 }, minhasReacoes: ['FOGO'], totalComentarios: 3, ...fotoFalsa('em-pe', 900, 1600) }),
  postFalso('p2', { ...COLEGA, tipo: 'DUVIDA', texto: 'Dúvida respondida?', criadoEm: atras(2), respondida: true }),
  postFalso('p3', { ...COLEGA, texto: 'Foto deitada.', criadoEm: atras(3), ...fotoFalsa('deitada', 1600, 900) }),
  postFalso('p4', { ...COLEGA, texto: 'Quatro fotos.', criadoEm: atras(4), fotos: ['q1', 'q2', 'q3', 'q4'] }),
];
const CAPTURAS = process.env.CAPTURAS_DIR;
const FOTO = pngDeCor(8, [90, 120, 160]);

async function abrir(page: Page, posts: readonly PostDoMural[] = POSTS, rotas: RespostasApi = {}, tema = process.env.CAPTURAS_TEMA ?? 'ESCURO') {
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t, contraste: 'PADRAO' })), [ALUNO.id, tema]);
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/comunidade/configuracao': { corpo: { alunosPublicam: true, podeAnexarFoto: false, pod: null } },
    'GET /aluno/comunidade/mural': (p, route) => {
      // A rota do aluno aceita um `tipo` só por chamada.
      expect(p.busca.getAll('tipo')).toHaveLength(1);
      return json(route, { ...muralDaEquipeFalso(posts, p), lidoEm: undefined });
    },
    'GET /aluno/comunidade/mural/fotos/{id}': (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: FOTO }),
    'GET /aluno/comunidade/aulas': { corpo: [] },
    'GET /aluno/comunidade/conquistas': { corpo: [] },
    'GET /aluno/comunidade/ranking': { corpo: { posicao: 2, treinosConcluidos: 8, pontuacao: 80, participantes: 12, nivel: 2, xp: 130, xpNoNivel: 30, faltam: 70 } },
    ...rotas,
  });
  await page.goto('/aluno/comunidade?mural=alunos');
  return api;
}
const feed = (page: Page) => page.getByTestId('coluna-das-publicacoes');
const topoDe = async (page: Page, texto: string) => (await page.getByText(texto, { exact: true }).boundingBox())!.y;

for (const [largura, altura] of [[390, 844], [1280, 800], [1366, 768], [1920, 1080], [2560, 1300], [3440, 1300]] as const) {
  test.describe(`mural do aluno em ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: altura } });

    test('fotos na largura da tela, com o espaço reservado: nada pula quando elas chegam', async ({ page }) => {
      let soltar: () => void = () => undefined;
      const segura = new Promise<void>((r) => { soltar = r; });
      const api = await abrir(page, POSTS, {
        'GET /aluno/comunidade/mural/fotos/{id}': async (_p, route) => {
          await segura;
          await route.fulfill({ status: 200, contentType: 'image/png', body: FOTO });
        },
      });
      await expect(page.getByText('Quatro fotos.')).toBeVisible();
      const fotos = page.getByRole('button', { name: /^Ver foto/ });
      await expect(fotos).toHaveCount(6);
      const [emPe, deitada] = await Promise.all([0, 1].map(async (i) => (await fotos.nth(i).boundingBox())!));
      expect(emPe.width / emPe.height).toBeCloseTo(Math.max(0.8, emPe.width / 480), 1);
      expect(deitada.width / deitada.height).toBeCloseTo(16 / 9, 1);
      const antes = await topoDe(page, 'Quatro fotos.');
      soltar();
      await expect(fotos.first().locator('img')).toBeVisible();
      expect(await topoDe(page, 'Quatro fotos.')).toBe(antes);
      const larguras = () => api.pedidos.filter((p) => p.caminho.endsWith('/fotos/em-pe')).map((p) => p.busca.get('largura'));
      expect(larguras()).toEqual([largura === 390 ? '480' : '800']);
      if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/aluno-mural-${largura}.png` });
      // O visualizador abre a original.
      await fotos.first().click();
      await expect(page.getByRole('dialog', { name: 'Foto da publicação de Colega Fictício' })).toBeVisible();
      await expect.poll(larguras).toContain(null);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('carregar mais: 70 publicações de três tipos, todas, na ordem e sem repetir', async ({ page }) => {
      const setenta = Array.from({ length: 70 }, (_, i) => postFalso(`t${String(i).padStart(2, '0')}`, {
        ...COLEGA, tipo: i % 10 === 9 ? 'DUVIDA' : i % 7 === 6 ? 'RESULTADO' : 'CONVERSA', texto: `Publicação número ${i + 1}.`, criadoEm: atras(1, i),
      }));
      const api = await abrir(page, setenta);
      await expect(page.getByText('Publicação número 1.', { exact: true })).toBeVisible();
      await expect(async () => {
        await feed(page).evaluate((el) => {
          let p = el.parentElement!;
          while (!/auto|scroll/.test(getComputedStyle(p).overflowY)) p = p.parentElement!;
          p.scrollTop = p.scrollHeight;
        });
        await expect(page.getByText('Publicação número 70.', { exact: true })).toBeInViewport({ timeout: 500 });
      }).toPass({ timeout: 15_000 });
      expect(await feed(page).getByText(/^Publicação número \d+\.$/).allTextContents()).toEqual(setenta.map((p) => p.texto));
      await expect(page.getByRole('button', { name: 'Carregar mais' })).toHaveCount(0);
      expect(new Set(api.pedidos.filter((p) => p.caminho === '/aluno/comunidade/mural').map((p) => String(p.busca))).size)
        .toBe(api.pedidos.filter((p) => p.caminho === '/aluno/comunidade/mural').length);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('reações: só as marcadas, "Reagir" abre as cinco; a data sai na fonte do texto', async ({ page }) => {
      const api = await abrir(page, POSTS, { 'PUT /aluno/comunidade/mural/{id}/reacoes/{codigo}': { status: 204 } });
      await expect(page.getByRole('button', { name: 'Fogo, 1 reação, você reagiu' })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('button', { name: 'Curtir, 2 reações', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: /^(Força|Palmas|Risada)/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: '3 comentários, publicação de Colega Fictício' })).toBeVisible();
      await page.getByRole('button', { name: 'Reagir à publicação de Colega Fictício' }).first().click();
      const opcoes = page.getByRole('group', { name: 'Escolher a reação' });
      await expect(opcoes.getByRole('button')).toHaveCount(5);
      const caixa = (await opcoes.boundingBox())!;
      expect(caixa.x).toBeGreaterThanOrEqual(0);
      expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
      if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/aluno-reagir-${largura}.png` });
      await opcoes.getByRole('button', { name: 'Força' }).click();
      await expect(page.getByRole('button', { name: 'Força, 1 reação, você reagiu' })).toBeVisible();
      const data = page.getByText(/^\d{2}\/\d{2}\/\d{4}/).first();
      expect(await data.evaluate((el) => [el, ...el.querySelectorAll('*')].map((x) => getComputedStyle(x).fontFamily).join())).not.toMatch(/mono/i);
      expect(api.naoTratadas).toEqual([]);
    });
  });
}

test('falha ao carregar mais fica no fim da lista, com as já lidas na tela, e tenta de novo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const trinta = Array.from({ length: 30 }, (_, i) => postFalso(`t${i}`, { ...COLEGA, texto: `Publicação número ${i + 1}.`, criadoEm: atras(1, i) }));
  let falhar = true;
  await abrir(page, trinta, {
    'GET /aluno/comunidade/mural': (p, route) => {
      if (falhar && p.busca.get('pagina') === '1') { const e = erroApi(503, 'Indisponível.'); return json(route, e.corpo, e.status); }
      return json(route, muralDaEquipeFalso(trinta, p));
    },
  });
  await page.getByText('Publicação número 20.', { exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByText(/^Não deu para carregar mais publicações\./)).toBeVisible();
  await expect(page.getByText('Publicação número 1.', { exact: true })).toHaveCount(1);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/aluno-erro-mais-390.png` });
  falhar = false;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByText('Publicação número 30.', { exact: true })).toHaveCount(1);
});
