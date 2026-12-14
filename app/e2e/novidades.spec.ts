import { expect, test, type Page, type Route } from '@playwright/test';

import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';
import { botaoDaConta, menuDaConta } from './menuDaConta';

/**
 * Novidades do painel (página, selo do menu e janela de entrada) com as novidades FICTÍCIAS do build do e2e
 * (`EXPO_PUBLIC_NOVIDADES_FICTICIAS=1`, `src/novidades/ficticias.ts`) e o estado "já vi" em memória, como o servidor:
 * `GET /novidades/estado`, `POST /novidades/vistas {ids}` e `POST /novidades/adiar` devolvem o estado atualizado.
 */
const COM_FINANCEIRO = [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER', 'AGENDA_LER'];
const PUBLICADAS = ['nov-teste-agenda-nova', 'nov-teste-financeiro-pix', 'nov-teste-treino-rapido', 'nov-teste-correcao-dieta'];
const RASCUNHO = 'Rascunho fictício que não aparece';

function servidorDasNovidades(inicial: { vistas?: string[]; adiadoHoje?: boolean } = {}) {
  const estado = { vistas: new Set(inicial.vistas ?? []), adiadoHoje: inicial.adiadoHoje ?? false };
  const enviadas: string[][] = [];
  let adiamentos = 0;
  let leituras = 0;
  const responder = (route: Route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ vistas: [...estado.vistas], adiadoHoje: estado.adiadoHoje }) });
  const api: RespostasApi = {
    'GET /novidades/estado': (_p: PedidoFalso, route: Route) => { leituras += 1; return responder(route); },
    'POST /novidades/vistas': (p: PedidoFalso, route: Route) => {
      const ids = (p.corpo as { ids: string[] }).ids;
      enviadas.push(ids);
      for (const id of ids) estado.vistas.add(id);
      return responder(route);
    },
    'POST /novidades/adiar': (_p: PedidoFalso, route: Route) => {
      adiamentos += 1;
      estado.adiadoHoje = true;
      return responder(route);
    },
  };
  return { api, estado, enviadas, adiamentos: () => adiamentos, leituras: () => leituras };
}

async function abrir(page: Page, largura: number, caminho: string, api: RespostasApi, permissoes = COM_FINANCEIRO, altura = largura < 768 ? 844 : 800) {
  await page.setViewportSize({ width: largura, height: altura });
  const simulada = await simularApi(page, { ...(await sessao(page, TREINADOR, { permissoes })), 'GET /inscricoes': { corpo: { itens: [], total: 0 } }, ...api });
  await page.goto(caminho);
  return simulada;
}

const janela = (page: Page) => page.getByRole('dialog', { name: 'Novidades' });

/** Recarrega e espera o app ler o estado de novo e redesenhar a Ajuda: só então "a janela não abriu" quer dizer algo. */
async function recarregarSemJanela(page: Page, leituras: () => number) {
  const antes = leituras();
  await page.reload();
  await expect.poll(leituras).toBeGreaterThan(antes);
  await expect(page.getByRole('heading', { level: 1, name: 'Ajuda', exact: true })).toBeVisible();
  await expect(page.getByRole('menubar').first()).toBeVisible();
  await expect(janela(page)).toHaveCount(0);
}
const titulo = (page: Page) => page.getByRole('heading', { level: 1, name: 'Novidades', exact: true });

for (const largura of [390, 1280]) {
  test.describe(`${largura} px`, () => {
    test('janela de entrada: um destaque por vez, ordem, "e mais" e "Ver amanhã" não reabre', async ({ page }) => {
      const servidor = servidorDasNovidades();
      const { naoTratadas, errosDaPagina } = await abrir(page, largura, '/treinador/ajuda', servidor.api);
      await expect(janela(page)).toBeVisible();
      await expect(janela(page).getByText('1 de 2')).toBeVisible();
      await expect(janela(page).getByText('Agenda fictícia com lembretes')).toBeVisible();
      await expect(janela(page).getByText('E mais 2 melhorias e correções')).toBeVisible();
      await expect(page.getByText(RASCUNHO)).toHaveCount(0);
      await janela(page).getByRole('button', { name: 'Próxima' }).click();
      await expect(janela(page).getByText('2 de 2')).toBeVisible();
      await expect(janela(page).getByText('Cobrança fictícia por Pix')).toBeVisible();
      await janela(page).getByRole('radio', { name: 'Mais antiga' }).click();
      await expect(janela(page).getByText('1 de 2')).toBeVisible();
      await expect(janela(page).getByText('Cobrança fictícia por Pix')).toBeVisible();

      await janela(page).getByRole('button', { name: 'Ver amanhã' }).click();
      await expect(janela(page)).toHaveCount(0);
      await expect.poll(servidor.adiamentos).toBe(1);
      await recarregarSemJanela(page, servidor.leituras);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('janela: Esc vale "Ver amanhã" e "Já vi" marca os destaques', async ({ page }) => {
      const servidor = servidorDasNovidades();
      await abrir(page, largura, '/treinador/ajuda', servidor.api);
      await expect(janela(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(janela(page)).toHaveCount(0);
      await expect.poll(servidor.adiamentos).toBe(1);

      // Outro dia (sem o adiamento): "Já vi" marca as duas e a janela não volta.
      servidor.estado.adiadoHoje = false;
      await page.reload();
      await expect(janela(page)).toBeVisible();
      await janela(page).getByRole('button', { name: 'Já vi as 2 novidades' }).click();
      await expect(janela(page)).toHaveCount(0);
      await expect.poll(() => servidor.enviadas.flat().sort()).toEqual(['nov-teste-agenda-nova', 'nov-teste-financeiro-pix']);
      servidor.estado.adiadoHoje = false;
      await recarregarSemJanela(page, servidor.leituras);
    });

    test('sem a permissão do `para`, a novidade do financeiro não aparece', async ({ page }) => {
      const servidor = servidorDasNovidades();
      await abrir(page, largura, '/treinador/ajuda', servidor.api, PERMISSOES_TREINADOR);
      await expect(janela(page).getByText('Agenda fictícia com lembretes')).toBeVisible();
      await expect(janela(page).getByText(/de 2/)).toHaveCount(0);
      await expect(janela(page).getByText('Cobrança fictícia por Pix')).toHaveCount(0);
      await janela(page).getByRole('button', { name: 'Ver todas as novidades' }).click();
      await expect(titulo(page)).toBeVisible();
      await expect(page.getByText('Editor de treino fictício mais rápido')).toBeVisible();
      await expect(page.getByText('Cobrança fictícia por Pix')).toHaveCount(0);
      await expect(page.getByText(RASCUNHO)).toHaveCount(0);
    });

    test('página: por mês, busca, filtro vazio e "Ler mais" com vídeo, capítulo e "Abrir no app"', async ({ page }) => {
      const servidor = servidorDasNovidades({ adiadoHoje: true });
      const { errosDaPagina } = await abrir(page, largura, '/treinador/novidades', servidor.api);
      await expect(titulo(page)).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Dezembro de 2026' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Novembro de 2026' })).toBeVisible();
      await expect(page.getByText(RASCUNHO)).toHaveCount(0);

      const busca = page.getByRole('searchbox', { name: 'Buscar nas novidades' }).or(page.getByRole('textbox', { name: 'Buscar nas novidades' })).first();
      await busca.fill('calorias');
      await expect(page.getByText('Correção fictícia na dieta')).toBeVisible();
      await expect(page.getByText('Agenda fictícia com lembretes')).toHaveCount(0);
      await busca.fill('palavra-que-nao-existe');
      await expect(page.getByText('Nenhuma novidade encontrada')).toBeVisible();
      await page.getByRole('button', { name: 'Limpar busca e filtros' }).click();
      await expect(page.getByText('Agenda fictícia com lembretes')).toBeVisible();

      await page.getByRole('button', { name: 'Ler mais: Agenda fictícia com lembretes' }).click();
      await expect(page.getByText('Primeiro passo fictício')).toBeVisible();
      await page.getByRole('button', { name: 'Assistir aqui: Agenda fictícia com lembretes' }).click();
      const player = page.locator('iframe[src*="youtube-nocookie.com"]');
      await expect(player).toHaveCount(1);
      await page.getByRole('button', { name: /1:05, Lembretes fictícios/ }).click();
      await expect(page.locator('iframe[src*="start=65"]')).toHaveCount(1);
      await page.getByRole('button', { name: 'Abrir no app: Agenda fictícia com lembretes' }).click();
      await expect(page).toHaveURL(/\/treinador\/agenda/);
      expect(errosDaPagina).toEqual([]);
    });

    test('selo do menu conta as não vistas e "Marcar todas como vistas" zera', async ({ page }) => {
      const servidor = servidorDasNovidades({ adiadoHoje: true });
      await abrir(page, largura, '/treinador/ajuda', servidor.api);
      // Na web o item mora no menu da conta (14/12): o cartão diz o número e o item, o selo de contagem.
      if (largura >= 1024) {
        await expect(botaoDaConta(page)).toHaveAccessibleName(/, 4 novidades$/);
        await botaoDaConta(page).click();
        await expect(menuDaConta(page).getByRole('menuitem', { name: 'Novidades, 4 não vistas', exact: true })).toBeVisible();
        await page.keyboard.press('Escape');
      }
      await page.goto('/treinador/novidades');
      await expect(titulo(page)).toBeVisible();
      await page.getByRole('button', { name: 'Marcar todas como vistas' }).click();
      await expect.poll(() => [...new Set(servidor.enviadas.flat())].sort()).toEqual([...PUBLICADAS].sort());
      await expect(page.getByText('Você já viu todas.')).toBeVisible();
      await expect(page.getByText('Novo', { exact: true })).toHaveCount(0);
      if (largura >= 1024) {
        await expect(botaoDaConta(page)).toHaveAccessibleName(`Conta de ${TREINADOR.nome}`);
        await botaoDaConta(page).click();
        await expect(menuDaConta(page).getByRole('menuitem', { name: 'Novidades', exact: true })).toBeVisible();
      }
    });

    test('cada novidade conta como vista quando aparece na tela, a de baixo só depois de rolar', async ({ page }) => {
      const servidor = servidorDasNovidades({ adiadoHoje: true });
      // Janela baixa: a novidade de novembro (a última) começa abaixo da dobra.
      await abrir(page, largura, '/treinador/novidades', servidor.api, COM_FINANCEIRO, 480);
      await expect(titulo(page)).toBeVisible();
      await expect.poll(() => servidor.enviadas.flat()).toContain('nov-teste-agenda-nova');
      expect(servidor.enviadas.flat()).not.toContain('nov-teste-correcao-dieta');
      await page.getByTestId('novidade-nov-teste-correcao-dieta').scrollIntoViewIfNeeded();
      await expect.poll(() => servidor.enviadas.flat()).toContain('nov-teste-correcao-dieta');
    });

    test('estado do servidor fora do ar: a página lista sem "Novo" e sem janela', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, largura, '/treinador/novidades', { 'GET /novidades/estado': erroApi(500, 'Falha.') });
      await expect(titulo(page)).toBeVisible();
      await expect(page.getByText('Agenda fictícia com lembretes')).toBeVisible();
      await expect(page.getByText('Novo', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Marcar todas como vistas' })).toHaveCount(0);
      await expect(janela(page)).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });
  });
}
