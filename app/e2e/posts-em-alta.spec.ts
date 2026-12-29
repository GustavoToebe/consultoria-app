import { expect, test, type Page } from '@playwright/test';

import type { EmAlta } from '../src/api/posts';
import { hojeEmBrasilia } from '../src/dominio/financeiro';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { pngDeCor } from './imagens-falsas';

/**
 * "Em alta" e "Trazer um link ou print" dos Posts (parte 7 de `docs/planos/posts-materiais-e-estilos.md`). O servidor é simulado:
 * nada vai ao YouTube nem à IA. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const LARGURAS = [390, 1280] as const;
const VIDEO = 'https://www.youtube.invalid/watch?v=abcdefghijk';
const emAlta = (): EmAlta => ({
  data: hojeEmBrasilia(),
  atualizadoEm: `${hojeEmBrasilia()}T08:20:00Z`,
  itens: [
    { origem: 'EQUIPE', rede: 'INSTAGRAM', titulo: 'Lista de três erros em uma tela', porQue: 'Lê-se em poucos segundos.', comoAdaptar: 'Liste três erros que você vê no treino.', link: 'https://instagram.invalid/p/ficticio', canal: null, data: '2026-12-28' },
    { origem: 'YOUTUBE', rede: 'YOUTUBE', titulo: 'Como eu organizo a semana de treino', porQue: 'Fala de um problema comum de rotina.', comoAdaptar: 'Mostre como você monta a semana de quem tem pouco tempo.', link: VIDEO, canal: 'Canal Fictício', data: '2026-12-27' },
  ],
});

async function abrir(page: Page, { largura, tema = 'CLARO', over = true, rotas = {} }: { largura: number; tema?: 'CLARO' | 'ESCURO'; over?: boolean; rotas?: RespostasApi }) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'POST_ALTERAR', ...(over ? ['AGENTE_USAR'] : [])], agenteHabilitado: over })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /agente/configuracao': { status: 503, corpo: { message: 'Indisponível.', codigo: 'AGENTE_INDISPONIVEL' } },
    'GET /agente/creditos': { status: 503, corpo: { message: 'Indisponível.', codigo: 'AGENTE_INDISPONIVEL' } },
    'GET /posts': { corpo: [] },
    'GET /posts/temas': { corpo: { data: null, atualizadoEm: null, temas: [] } },
    'GET /posts/em-alta': { corpo: emAlta() },
    'GET /posts/referencia': { corpo: { creditosDoPrint: 2, creditosDoLink: 14, disponivel: 40, leImagem: true } },
    'GET /posts/geracao/consumo': { corpo: { minimo: 8, maximo: 16, disponivel: 40, forca: 'EQUILIBRADO' } },
    ...rotas,
  });
  await page.goto('/treinador/posts');
  await expect(page.getByRole('heading', { level: 1, name: 'Posts' })).toBeVisible();
  return api;
}

async function capturar(page: Page, nome: string) {
  if (!process.env.E2E_CAPTURAS) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png` });
}

const secao = (page: Page) => page.getByRole('list', { name: 'Em alta' });
const pedido = (page: Page) => page.getByRole('dialog', { name: 'Criar com o Over' });
const trazer = (page: Page) => page.getByRole('dialog', { name: 'Trazer um link ou print' });
const lidos = (api: { pedidos: { metodo: string; caminho: string }[] }) => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/posts/referencia');
const semRolagemLateral = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

for (const largura of LARGURAS) {
  test.describe(`${largura}px`, () => {
    test('a escolha da equipe vem primeiro, o original abre fora e o pedido leva só o texto do Overtraining', async ({ page, context }) => {
      const api = await abrir(page, { largura });
      await expect(page.getByRole('heading', { level: 2, name: 'Em alta' })).toBeVisible();
      // Dois itens e o cartão de trazer.
      await expect(secao(page).getByRole('listitem')).toHaveCount(3);
      await expect(secao(page).getByRole('listitem').first()).toContainText('Escolhido pela equipe em 28/12');
      await expect(page.getByText('Vídeos curtos mais vistos da semana no YouTube. Atualizado hoje.')).toBeVisible();
      await semRolagemLateral(page);
      await capturar(page, `em-alta-${largura}-claro`);

      await secao(page).getByRole('button', { name: /^YouTube: Como eu organizo/ }).click();
      const folha = page.getByRole('dialog', { name: /^Como eu organizo a semana de treino/ });
      await expect(folha.getByText('YouTube · Canal Fictício · publicado em 27/12')).toBeVisible();
      await expect(folha.getByText('Por que chama atenção')).toBeVisible();
      await expect(folha.getByText('Não copie o vídeo nem o texto do original.')).toBeVisible();
      await expect(folha.getByText(/Não é conteúdo do YouTube/)).toBeVisible();
      await capturar(page, `em-alta-folha-${largura}-claro`);

      await context.route('https://www.youtube.invalid/**', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: 'Original fictício' }));
      const [original] = await Promise.all([context.waitForEvent('page'), folha.getByRole('button', { name: /^Ver o original/ }).click()]);
      await expect(original.getByText('Original fictício')).toBeVisible();
      expect(original.url()).toBe(VIDEO);
      expect(await original.evaluate(() => window.opener)).toBeNull();
      await original.close();

      await folha.getByRole('button', { name: 'Criar com o Over' }).click();
      await expect(pedido(page).getByLabel('Tema ou ideia')).toHaveValue(
        'Fala de um problema comum de rotina.\nMostre como você monta a semana de quem tem pouco tempo.\nFaça a minha própria versão, sem copiar o original.');
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('trazer um print: avisa os créditos, lê e leva a descrição ao pedido', async ({ page }) => {
      const api = await abrir(page, { largura, rotas: { 'POST /posts/referencia': { corpo: { resumo: 'Lista curta de erros comuns no treino.', creditos: 2 } } } });
      await secao(page).getByRole('button', { name: 'Trazer um link ou print' }).click();
      const folha = trazer(page);
      await expect(folha.getByRole('button', { name: 'Criar a minha versão' })).toBeDisabled();
      await capturar(page, `trazer-${largura}-claro`);
      const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: 'Escolher print' }).click()]);
      await seletor.setFiles({ name: 'print-ficticio.png', mimeType: 'image/png', buffer: pngDeCor(400, [40, 120, 90]) });
      await expect(folha.getByText('Print pronto para ler.')).toBeVisible();
      await expect(folha.getByText('Previsto para ler o print: 2 créditos de 40 disponíveis.')).toBeVisible();
      await folha.getByLabel('O que você gostou nele? (opcional)').fill('O ritmo.');
      await folha.getByRole('button', { name: 'Criar a minha versão' }).click();
      await expect(pedido(page).getByLabel('Tema ou ideia')).toHaveValue('Lista curta de erros comuns no treino.\nO ritmo.\nFaça a minha própria versão, sem copiar o original.');
      expect(lidos(api)).toHaveLength(1);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('link que não abre: pede o print; com o que a pessoa escreveu, segue sem gastar', async ({ page }) => {
      const mensagem = 'Este site o Over não abre. Envie um print ou escreva do que se trata.';
      const api = await abrir(page, { largura, rotas: {
        'POST /posts/referencia': (_p, route) => json(route, { message: mensagem, codigo: 'REFERENCIA_PEDE_PRINT', fieldErrors: [{ field: 'link', message: mensagem }] }, 422),
      } });
      await secao(page).getByRole('button', { name: 'Trazer um link ou print' }).click();
      const folha = trazer(page);
      await folha.getByLabel('Cole o link do Instagram, TikTok ou de uma notícia').fill('https://www.instagram.com/p/ficticio');
      await folha.getByRole('button', { name: 'Criar a minha versão' }).click();
      await expect(folha.getByText(mensagem)).toBeVisible();
      await capturar(page, `trazer-pede-print-${largura}-claro`);
      await folha.getByLabel('O que você gostou nele? (opcional)').fill('A comparação lado a lado.');
      await folha.getByRole('button', { name: 'Criar a minha versão' }).click();
      await expect(pedido(page).getByLabel('Tema ou ideia')).toHaveValue('A comparação lado a lado.\nFaça a minha própria versão, sem copiar o original.');
      await expect(page.getByText('O link não foi lido: o pedido leva só o seu texto.')).toBeVisible();
      expect(lidos(api)).toHaveLength(2);
      expect(api.naoTratadas).toEqual([]);
    });

    test('só o texto vai direto ao pedido, sem chamar a leitura, a partir de Novo post', async ({ page }) => {
      const api = await abrir(page, { largura, rotas: { 'GET /posts/em-alta': { corpo: { data: null, atualizadoEm: null, itens: [] } } } });
      // Sem item, a seção some; trazer continua em "Novo post".
      await expect(page.getByRole('heading', { name: 'Em alta' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Novo post' }).click();
      await page.getByRole('dialog', { name: 'Novo post' }).getByRole('button', { name: /^Trazer um link ou print/ }).click();
      await trazer(page).getByLabel('O que você gostou nele? (opcional)').fill('Perguntas respondidas em sequência.');
      await trazer(page).getByRole('button', { name: 'Criar a minha versão' }).click();
      await expect(pedido(page).getByLabel('Tema ou ideia')).toHaveValue('Perguntas respondidas em sequência.\nFaça a minha própria versão, sem copiar o original.');
      expect(lidos(api)).toHaveLength(0);
      expect(api.naoTratadas).toEqual([]);
    });

    test('sem o Over não há cartão de trazer; com a leitura do Em alta falhando a seção some sem erro', async ({ page }) => {
      await abrir(page, { largura, over: false, tema: 'ESCURO' });
      await expect(secao(page).getByRole('listitem')).toHaveCount(2);
      await expect(page.getByRole('button', { name: 'Trazer um link ou print' })).toHaveCount(0);
      await capturar(page, `em-alta-sem-over-${largura}-escuro`);
      await abrir(page, { largura, rotas: { 'GET /posts/em-alta': { status: 500, corpo: { message: 'Falhou.', codigo: 'ERRO_INTERNO' } } } });
      await expect(page.getByRole('heading', { level: 2, name: 'Seus posts' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Em alta' })).toHaveCount(0);
      await expect(page.getByText('Falhou.')).toHaveCount(0);
    });
  });
}
