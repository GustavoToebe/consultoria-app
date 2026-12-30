import { expect, test, type Page } from '@playwright/test';

import type { SituacaoDoVideo, VideoDaMarca } from '../src/api/posts';
import { erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { pngDeCor } from './imagens-falsas';

/**
 * Vídeo e papel de parede animado com a marca (parte 6c de `docs/planos/posts-materiais-e-estilos.md`): só aparecem com base publicada,
 * o preparo segue no servidor, falha oferece tentar de novo. Servidor simulado; só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PNG = pngDeCor(400, [60, 64, 72]);
const MODELOS = ['MINIMALISTA', 'IMPACTO', 'ELEGANTE', 'MODERNO', 'NEON'] as const;
const video = (situacoes: Partial<Record<(typeof MODELOS)[number], SituacaoDoVideo>> = {}): VideoDaMarca => ({
  id: 'v1', titulo: 'Seu treino no celular', tipo: 'VIDEO', legenda: 'Treino na mão, em casa ou na academia.\nQuer treinar comigo? Me chama no direct.', ate: null, temCapa: true,
  versoes: MODELOS.map((modelo) => ({ modelo, situacao: situacoes[modelo] ?? 'NOVO' })),
});
const papel = (situacao: SituacaoDoVideo = 'NOVO'): VideoDaMarca => ({
  id: 'v2', titulo: 'Pulsos em movimento, com um nome comprido que ocupa duas linhas', tipo: 'PAPEL_DE_PAREDE', legenda: null, ate: '2027-01-05', temCapa: false, versoes: [{ modelo: null, situacao }],
});
const MATERIAL = { id: 'm1', titulo: 'Arte pronta', tipo: 'ARTE', legenda: null, ate: null, temCapa: false, arquivos: [{ id: 'a1', formato: 'FEED', tipoDeConteudo: 'image/png', tamanho: 900_000 }] };

async function abrir(page: Page, { largura, tema = 'CLARO', videos = [video(), papel()], rotas = {} }: { largura: number; tema?: 'CLARO' | 'ESCURO'; videos?: VideoDaMarca[]; rotas?: RespostasApi }) {
  /** O que o servidor responde agora; o teste troca. */
  const servidor = { videos, fora: false };
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { marca: { ...MARCA, estiloDosPosts: 'IMPACTO' }, permissoes: [...PERMISSOES_TREINADOR, 'POST_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /posts': { corpo: [] },
    'GET /posts/temas': { corpo: { data: null, atualizadoEm: null, temas: [] } },
    'GET /posts/materiais': { corpo: [MATERIAL] },
    'GET /posts/materiais/{id}/capa': (_p, r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    'GET /posts/videos': (_p, r) => (servidor.fora ? json(r, { message: 'Fora do ar.', codigo: 'ERRO_INTERNO' }, 500) : json(r, servidor.videos)),
    'GET /posts/videos/{id}/arquivo': (_p, r) => r.fulfill({ status: 200, contentType: 'video/mp4', body: 'video' }),
    ...rotas,
  });
  await page.goto('/treinador/posts?aba=materiais');
  await expect(page.getByRole('button', { name: /^Arte pronta/ })).toBeVisible();
  return { api, servidor };
}
const daMarca = (page: Page) => page.getByRole('list', { name: 'Com a sua marca' }).getByRole('listitem');
const cartaoDoVideo = (page: Page) => page.getByRole('button', { name: /^Seu treino no celular/ });
const folhaDoVideo = (page: Page) => page.getByRole('dialog', { name: 'Seu treino no celular' });
/** Uma consulta a cada 5 s: folga para duas. */
const NA_PROXIMA_CONSULTA = { timeout: 15_000 };
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
async function capturar(page: Page, nome: string) {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png` });
}

for (const largura of [390, 1280] as const) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`${largura}px ${tema}: pede no estilo escolhido, sai, volta no preparo e baixa quando fica pronto`, async ({ page }) => {
      const { api, servidor } = await abrir(page, { largura, tema, rotas: {
        'POST /posts/videos/{id}/pedido': (_p, r) => { servidor.videos = [video({ NEON: 'PREPARANDO' }), papel()]; return json(r, { modelo: 'NEON', situacao: 'PREPARANDO' }); },
      } });
      await expect(daMarca(page)).toHaveCount(4);
      await cartaoDoVideo(page).click();
      const folha = folhaDoVideo(page);
      await expect(folha.getByRole('radiogroup', { name: 'Estilo' }).getByRole('radio')).toHaveText(['Minimalista', 'Impacto', 'Elegante', 'Moderno', 'Neon']);
      await expect(folha.getByRole('radio', { name: 'Impacto' })).toBeChecked();
      await capturar(page, `video-novo-${largura}-${tema}`);
      await folha.getByRole('radio', { name: 'Neon' }).click();
      await folha.getByRole('button', { name: 'Terminar com a minha marca' }).click();
      await expect(folha.getByText('Preparando o seu vídeo. Você pode sair e voltar depois.')).toBeVisible();
      await expect(folha.getByRole('button', { name: /Terminar|Baixar/ })).toHaveCount(0);
      expect(api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith('/posts/videos')).map((p) => p.corpo)).toEqual([{ modelo: 'NEON' }]);
      await capturar(page, `video-preparando-${largura}-${tema}`);

      // O botão focado saiu: o teclado continua dentro da folha, e o Esc a fecha.
      await page.keyboard.press('Tab');
      expect(await folha.evaluate((no) => no.contains(document.activeElement))).toBe(true);
      await page.keyboard.press('Escape');
      await expect(folha).toHaveCount(0);
      await expect(cartaoDoVideo(page)).toContainText('Preparando');
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `videos-lista-${largura}-${tema}`);

      await cartaoDoVideo(page).click();
      await expect(folha.getByRole('radio', { name: 'Neon' })).toBeChecked();
      servidor.videos = [video({ NEON: 'PRONTO' }), papel()];
      await expect(folha.getByText('O seu vídeo está pronto.')).toBeVisible(NA_PROXIMA_CONSULTA);
      await capturar(page, `video-pronto-${largura}-${tema}`);
      const baixado = page.waitForEvent('download');
      await folha.getByRole('button', { name: 'Baixar vídeo' }).click();
      expect((await baixado).suggestedFilename()).toBe('video-da-marca-neon.mp4');
      expect(api.pedidos.find((p) => p.caminho === '/posts/videos/v1/arquivo')?.busca.get('modelo')).toBe('NEON');
      expect(await semRolagemLateral(page)).toBe(true);
      expect(api.errosDaPagina).toEqual([]);
    });

    test(`${largura}px ${tema}: a falha aparece e tentar de novo refaz o papel animado`, async ({ page }) => {
      const { api, servidor } = await abrir(page, { largura, tema, videos: [papel('FALHOU')], rotas: {
        'POST /posts/videos/{id}/pedido': (_p, r) => { servidor.videos = [papel('PREPARANDO')]; return json(r, { modelo: null, situacao: 'PREPARANDO' }); },
      } });
      const cartao = page.getByRole('button', { name: /^Pulsos em movimento/ });
      await expect(cartao).toContainText('Não deu certo');
      await expect(cartao).toContainText('Até 05/01/2027');
      await capturar(page, `videos-lista-falhou-${largura}-${tema}`);
      await cartao.click();
      const folha = page.getByRole('dialog', { name: /^Pulsos em movimento/ });
      await expect(folha.getByRole('alert')).toHaveText('Não deu para preparar o seu papel de parede.');
      await expect(folha.getByRole('radio')).toHaveCount(0);
      await capturar(page, `papel-falhou-${largura}-${tema}`);
      await folha.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(folha.getByText(/^Preparando o seu papel de parede/)).toBeVisible();
      await expect(folha.getByRole('alert')).toHaveCount(0);
      expect(api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith('/posts/videos')).map((p) => p.corpo)).toEqual([{ modelo: null }]);
    });
  }

  test(`${largura}px: sem base publicada, nada de vídeo na tela; em Criar, nem pergunta`, async ({ page }) => {
    const { api } = await abrir(page, { largura, videos: [] });
    await expect(daMarca(page)).toHaveCount(2);
    await expect(page.getByText(/vídeo|animado/i)).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'Vídeos' })).toHaveCount(0);
    await capturar(page, `videos-sem-base-${largura}`);
    const antes = api.pedidos.filter((p) => p.caminho === '/posts/videos').length;
    await page.getByRole('radio', { name: 'Criar' }).click();
    await expect(page.getByRole('heading', { name: 'Seus posts' })).toBeVisible();
    expect(api.pedidos.filter((p) => p.caminho === '/posts/videos')).toHaveLength(antes);
  });

  test(`${largura}px: fila cheia e limite da hora aparecem no rodapé, sem tirar o botão`, async ({ page }) => {
    let resposta = erroApi(429, 'Espere um dos vídeos em preparo ficar pronto.', 'VIDEO_FILA_CHEIA');
    await abrir(page, { largura, rotas: { 'POST /posts/videos/{id}/pedido': (_p, r) => json(r, resposta.corpo, resposta.status) } });
    await cartaoDoVideo(page).click();
    const folha = folhaDoVideo(page);
    await folha.getByRole('button', { name: 'Terminar com a minha marca' }).click();
    await expect(folha.getByRole('alert')).toHaveText('Espere um dos vídeos em preparo ficar pronto.');
    await capturar(page, `video-fila-cheia-${largura}`);
    resposta = erroApi(429, 'Muitas tentativas de acesso. Aguarde e tente novamente.', 'LOGIN_LIMITADO');
    await folha.getByRole('button', { name: 'Terminar com a minha marca' }).click();
    await expect(folha.getByRole('alert')).toHaveText('Você chegou ao limite de pedidos desta hora. Tente de novo mais tarde.');
    await folha.getByRole('radio', { name: 'Neon' }).click();
    await expect(folha.getByRole('alert')).toHaveCount(0);
  });
}

test('o filtro leva o vídeo e o papel animado junto dos materiais', async ({ page }) => {
  await abrir(page, { largura: 1280 });
  await expect(page.getByRole('radiogroup', { name: 'Filtrar materiais' }).getByRole('radio')).toHaveText(['Tudo', 'Vídeos', 'Artes', 'Papéis de parede', 'Logos', 'Datas']);
  await page.getByRole('radio', { name: 'Vídeos' }).click();
  await expect(daMarca(page)).toHaveCount(1);
  await expect(cartaoDoVideo(page)).toBeVisible();
  await page.getByRole('radio', { name: 'Papéis de parede' }).click();
  await expect(daMarca(page)).toHaveCount(2);
  await page.getByRole('radio', { name: 'Datas' }).click();
  await expect(daMarca(page)).toHaveCount(1);
  await page.getByRole('radio', { name: 'Artes' }).click();
  await expect(page.getByRole('heading', { name: 'Com a sua marca' })).toHaveCount(0);
});

test('sem contato no preparo, o vídeo continua na tela e a consulta volta sozinha; tirado do ar, a folha avisa', async ({ page }) => {
  const { servidor } = await abrir(page, { largura: 390, videos: [video({ MODERNO: 'PREPARANDO' })] });
  await cartaoDoVideo(page).click();
  const folha = folhaDoVideo(page);
  await expect(folha.getByRole('radio', { name: 'Moderno' })).toBeChecked();
  servidor.fora = true;
  await expect(folha.getByText(/^Sem contato agora/)).toBeVisible(NA_PROXIMA_CONSULTA);
  await capturar(page, 'video-sem-contato-390');
  servidor.fora = false;
  await expect(folha.getByText(/^Preparando o seu vídeo/)).toBeVisible(NA_PROXIMA_CONSULTA);
  servidor.videos = [];
  await expect(folha.getByRole('alert')).toHaveText('Este vídeo saiu do ar. Feche e escolha outro.', NA_PROXIMA_CONSULTA);
  await page.keyboard.press('Escape');
  await expect(daMarca(page)).toHaveCount(2);
});

test('arquivo que venceu volta para o botão de preparar', async ({ page }) => {
  const { servidor } = await abrir(page, { largura: 1280, videos: [video({ IMPACTO: 'PRONTO' })], rotas: {
    'GET /posts/videos/{id}/arquivo': (_p, r) => { servidor.videos = [video()]; return json(r, { message: 'Vídeo não encontrado.', codigo: 'NAO_ENCONTRADO' }, 404); },
  } });
  await expect(cartaoDoVideo(page)).toContainText('Pronto');
  await cartaoDoVideo(page).click();
  const folha = folhaDoVideo(page);
  await folha.getByRole('button', { name: 'Baixar vídeo' }).click();
  await expect(folha.getByRole('alert')).toHaveText('Este vídeo não está mais pronto. Prepare de novo.');
  await expect(folha.getByRole('button', { name: 'Terminar com a minha marca' })).toBeVisible();
});
