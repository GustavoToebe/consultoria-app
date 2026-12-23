import { expect, type Page, type Route } from '@playwright/test';

import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';

/**
 * Apoio dos e2e das Novidades (`novidades.spec.ts`, a página, e `novidades-janela.spec.ts`, a janela de entrada): as
 * novidades FICTÍCIAS do build do e2e (`EXPO_PUBLIC_NOVIDADES_FICTICIAS=1`, `src/novidades/ficticias.ts`) e o estado "já vi"
 * em memória, como o servidor: `GET /novidades/estado`, `POST /novidades/vistas {ids}`, `POST /novidades/nao-vistas {ids}` e `POST /novidades/adiar` devolvem o
 * estado atualizado.
 */
export const COM_FINANCEIRO = [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER', 'AGENDA_LER'];
/** Com as 12 fictícias de volume de dezembro (`para: CONTA_LER`): a grade larga com várias linhas por coluna. */
export const COM_VOLUME = [...COM_FINANCEIRO, 'CONTA_LER'];
export const PUBLICADAS = ['nov-teste-agenda-nova', 'nov-teste-financeiro-pix', 'nov-teste-treino-rapido', 'nov-teste-correcao-dieta'];
export const RASCUNHO = 'Rascunho fictício que não aparece';

export function servidorDasNovidades(inicial: { vistas?: string[]; adiadoHoje?: boolean } = {}) {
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
    'POST /novidades/nao-vistas': (p: PedidoFalso, route: Route) => {
      for (const id of (p.corpo as { ids: string[] }).ids) estado.vistas.delete(id);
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

export async function abrir(page: Page, largura: number, caminho: string, api: RespostasApi, permissoes = COM_FINANCEIRO, altura = largura < 768 ? 844 : 800) {
  await page.setViewportSize({ width: largura, height: altura });
  const simulada = await simularApi(page, { ...(await sessao(page, TREINADOR, { permissoes })), 'GET /inscricoes': { corpo: { itens: [], total: 0 } }, ...api });
  await page.goto(caminho);
  return simulada;
}

export const janela = (page: Page) => page.getByRole('dialog', { name: 'O que há de novo' });

/** Fechar a Folha volta a entrada dela no histórico (`history.go`, assíncrono): recarregar antes do `popstate` aborta a navegação. */
export const historicoAssentou = (page: Page) => page.waitForFunction(() => !(window.history.state as { folhaNivel?: number } | null)?.folhaNivel);

/** Recarrega e espera o app ler o estado de novo e redesenhar a Ajuda: só então "a janela não abriu" quer dizer algo. */
export async function recarregarSemJanela(page: Page, leituras: () => number) {
  const antes = leituras();
  await historicoAssentou(page);
  await page.reload();
  await expect.poll(leituras).toBeGreaterThan(antes);
  await expect(page.getByRole('heading', { level: 1, name: 'Ajuda', exact: true })).toBeVisible();
  await expect(page.getByRole('menubar').first()).toBeVisible();
  await expect(janela(page)).toHaveCount(0);
}

export const titulo = (page: Page) => page.getByRole('heading', { level: 1, name: 'Novidades', exact: true });
