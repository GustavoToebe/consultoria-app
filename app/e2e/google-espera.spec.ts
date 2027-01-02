import { expect, type Page, test } from '@playwright/test';

import type { ConexaoGoogleAgenda } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * A espera da volta do Google (`ui/EsperaDeConexao`): o pedido fica preso até o teste soltar, para a tela ser conferida enquanto
 * o Google "responde".
 */
const VOLTA = '/treinador/google-agenda?state=estado-ficticio';

const captura = (nome: string) => {
  const arquivo = `google-espera-${nome}.png`;
  return process.env.E2E_CAPTURAS ? `${process.env.E2E_CAPTURAS}/${arquivo}` : test.info().outputPath(arquivo);
};

async function abrir(page: Page, o: { largura?: number; claro?: boolean; volta?: string; outras?: boolean; falha?: boolean } = {}) {
  let conectada = false;
  let soltar = () => {};
  const porta = new Promise<void>((r) => { soltar = r; });
  const conta = (): ConexaoGoogleAgenda => ({
    situacao: conectada ? 'CONECTADA' : 'DESCONECTADA', conectadoEm: conectada ? '2026-10-05T12:00:00Z' : null, sincronizadoEm: null,
    mostrarTitulo: true, sincronizaDeVolta: conectada, mudancas: 0, falha: null,
  });
  await page.addInitScript(([id, tema, outras]) => {
    localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema }));
    localStorage.setItem('treinos:abertura:modo', tema);
    if (outras) localStorage.setItem(`treinos:${id}:googleOutrasEmAndamento`, '1');
  }, [TREINADOR.id, o.claro ? 'CLARO' : 'ESCURO', o.outras ?? false] as const);
  await page.setViewportSize({ width: o.largura ?? 390, height: 844 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR'], googleAgendaHabilitado: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /inscricoes/retornos': { corpo: [] },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /agenda/google': (_p, route) => json(route, conta()),
    'GET /agenda/google/mudancas': { corpo: [] },
    'GET /agenda/google/itens': { corpo: { sincronizados: [], somenteNoGoogle: [] } },
    'POST /agenda/google/recusa': { corpo: { codigo: 'GA-ABC234', mensagem: 'Você não autorizou no Google.', oQueFazer: 'Toque em Conectar de novo.' } },
    'POST /agenda/google/conexao': async (_p, route) => {
      await porta;
      if (o.falha) {
        const erro = erroApi(502, 'O Google não respondeu.', 'GOOGLE_AGENDA_SEM_RESPOSTA');
        return route.fulfill({ status: erro.status, contentType: 'application/json', body: JSON.stringify(erro.corpo) });
      }
      conectada = true;
      return json(route, conta());
    },
  });
  await page.goto(o.volta ?? `${VOLTA}&code=codigo-ficticio`);
  return { ...api, soltar };
}

const espera = (page: Page) => page.getByTestId('espera-de-conexao');
const titulo = (page: Page, nome: string) => page.getByRole('heading', { name: nome, exact: true });

for (const [largura, claro] of [[390, false], [1366, false], [2560, false], [390, true], [1366, true]] as const) {
  test(`primeira conexão (${largura}${claro ? ', claro' : ''}): espera, linha verde e a tela normal`, async ({ page }) => {
    const { soltar, errosDaPagina } = await abrir(page, { largura, claro });
    await expect(titulo(page, 'Conectando a sua agenda')).toBeVisible();
    await expect(page.getByText('Leva alguns segundos. Não feche esta página.', { exact: true })).toBeVisible();
    await expect(espera(page).locator('img')).toBeVisible();
    // Nada de rolagem lateral nem do esqueleto cinza por baixo.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    await expect(page.getByText('Carregando o Google Agenda')).toHaveCount(0);
    await page.screenshot({ path: captura(`conectando-${largura}${claro ? '-claro' : ''}`) });

    soltar();
    await expect(titulo(page, 'Agenda conectada')).toBeVisible();
    await expect(page.getByTestId('espera-pronto')).toBeVisible();
    await page.screenshot({ path: captura(`pronto-${largura}${claro ? '-claro' : ''}`) });
    await expect(espera(page)).toHaveCount(0);
    await expect(page.getByText('Conectada', { exact: true })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

test('ligando as outras agendas, o texto é o das agendas', async ({ page }) => {
  const { soltar } = await abrir(page, { outras: true });
  await expect(titulo(page, 'Lendo as suas agendas')).toBeVisible();
  await expect(page.getByText('Depois você escolhe quais aparecem no app.', { exact: true })).toBeVisible();
  await page.screenshot({ path: captura('agendas-390') });
  soltar();
  await expect(espera(page)).toHaveCount(0);
});

test('recusa no Google: vai direto para o aviso', async ({ page }) => {
  await abrir(page, { volta: `${VOLTA}&error=access_denied` });
  await expect(page.getByText('Você não autorizou no Google.', { exact: true })).toBeVisible();
  await expect(espera(page)).toHaveCount(0);
  await expect(titulo(page, 'Agenda conectada')).toHaveCount(0);
});

test('erro na conexão: a espera sai e fica o aviso, sem "Agenda conectada"', async ({ page }) => {
  const { soltar } = await abrir(page, { falha: true });
  await expect(titulo(page, 'Conectando a sua agenda')).toBeVisible();
  soltar();
  await expect(page.getByText('O Google não respondeu.', { exact: false }).first()).toBeVisible();
  await expect(espera(page)).toHaveCount(0);
  await expect(titulo(page, 'Agenda conectada')).toHaveCount(0);
});

test('movimento reduzido: o desenho fica parado', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { soltar } = await abrir(page);
  await expect(titulo(page, 'Conectando a sua agenda')).toBeVisible();
  await expect(espera(page).locator('img')).toBeVisible();
  const antes = await espera(page).screenshot();
  await page.waitForTimeout(700);
  expect((await espera(page).screenshot()).equals(antes)).toBe(true);
  soltar();
  await expect(espera(page)).toHaveCount(0);
});

test('abrir a tela sem voltar do Google não mostra a espera', async ({ page }) => {
  await abrir(page, { volta: '/treinador/google-agenda' });
  await expect(page.getByText('Não conectada', { exact: true })).toBeVisible();
  await expect(espera(page)).toHaveCount(0);
});
