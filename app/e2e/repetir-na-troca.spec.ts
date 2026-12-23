import { expect, test, type Locator, type Page, type Route } from '@playwright/test';

import type { AlunoResumo, PlanoDetalhe } from '../src/api/tipos';
import { ALUNO, json, sessao, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';
import { ACESSO_TOTAL, PAINEL_BASE } from './sem-faixa-vazia/base';
import { PLANO_ID, ROTAS_DOS_EDITORES } from './sem-faixa-vazia/dados-b/editores';
import { tocarNaBarra } from './barra-do-editor-apoio';
import { caixaParada } from './layoutEstavel';

/**
 * Troca de versão da API (deploy): o proxy responde 502/503 sem corpo enquanto a API sobe. O app repete sozinho, mostra a
 * faixa neutra "Estamos atualizando" depois de 3 s, não mostra erro e conclui o pedido quando a API volta, sem perder o
 * que estava na tela (`api/repetirNaTroca`, `ui/FaixaDeAtualizacao`). Não repete: refresh e rotas de sessão, POST sem
 * chave no 502, prazo do próprio cliente esgotado; o "Sair" interrompe a repetição. Só dados fictícios.
 */

test.use({ contextOptions: { reducedMotion: 'reduce' } });
// A API fica 10 s fora e a volta leva até ~18 s (espera crescente com sorteio de ±20%).
test.setTimeout(90_000);

const FORA_DO_AR_MS = 10_000;
const VOLTA_MS = 30_000;
const faixa = (page: Page) => page.getByTestId('faixa-de-atualizacao');
/** Nenhum aviso de erro (o toast é `role=alert`). */
const semErro = (page: Page) => expect(page.getByRole('alert').filter({ hasText: /problema|Não deu|Sem conexão/ })).toHaveCount(0);
const caixaDe = async (alvo: Locator) => {
  await expect(alvo).toBeVisible();
  const caixa = await caixaParada(alvo);
  expect(caixa).not.toBeNull();
  return caixa!;
};
const contar = (pedidos: PedidoFalso[], metodo: string, caminho: string) => pedidos.filter((p) => p.metodo === metodo && p.caminho === caminho).length;

/** Responde 502 sem corpo (o proxy, com a API fora) até passar `FORA_DO_AR_MS` desde o primeiro pedido; depois, `depois`. */
function foraDoArPorUmTempo(depois: (p: PedidoFalso, route: Route) => Promise<void>) {
  let primeiro: number | null = null;
  return async (p: PedidoFalso, route: Route) => {
    primeiro ??= Date.now();
    if (Date.now() - primeiro < FORA_DO_AR_MS) return route.fulfill({ status: 502 });
    return depois(p, route);
  };
}

const TREINO_SALVO = (ROTAS_DOS_EDITORES[`GET /planos-treino/${PLANO_ID.treino}`] as { corpo: PlanoDetalhe<unknown> }).corpo;
const ANA: AlunoResumo = {
  id: 'a0000000-0000-4000-8000-000000000001', nome: 'Ana Fictícia', ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null, atualizacao: null,
};
const sessaoDoTreinador = (page: Page) => sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, funcionalidadesDoPlano: ['MOBILIDADE', 'PDF', 'EQUIPE'] });

async function abrirEditor(page: Page, extra: Parameters<typeof simularApi>[1]) {
  const api = await simularApi(page, { ...(await sessaoDoTreinador(page)), ...PAINEL_BASE, ...ROTAS_DOS_EDITORES, 'GET /alunos': { corpo: { itens: [], total: 0 } }, ...extra });
  await page.goto(`/treinador/treinos/${PLANO_ID.treino}/editar`);
  await expect(page.getByText(/Peito e tríceps/).first()).toBeVisible();
  return api;
}

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: largura, height: largura === 390 ? 844 : 900 }); });

    test('salvar rascunho durante a troca: faixa, nenhum erro e o salvamento conclui com os dados intactos', async ({ page }) => {
      const api = await abrirEditor(page, {
        [`PUT /planos-treino/${PLANO_ID.treino}/rascunho`]: foraDoArPorUmTempo((p, route) =>
          json(route, { ...TREINO_SALVO, plano: { ...TREINO_SALVO.plano, titulo: (p.corpo as { titulo: string }).titulo, versao: 2 } })),
      });
      await page.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true }).click();
      const titulo = page.getByRole('textbox', { name: 'Título', exact: true });
      await titulo.fill('Treino de dezembro (editado)');

      const salvar = page.getByRole('button', { name: 'Salvar rascunho', exact: true }).locator('visible=true').first();
      await salvar.click();
      await expect(faixa(page)).toBeVisible();
      await expect(faixa(page)).toHaveText('Estamos atualizando o Overtraining. Seus dados estão aqui; isso leva cerca de 1 minuto.');
      // A região viva fica sempre montada (só o conteúdo muda), para o leitor de tela anunciar.
      await expect(page.getByTestId('regiao-da-atualizacao')).toHaveAttribute('aria-live', 'polite');
      // A faixa fica no topo, na largura toda, sem cobrir o botão de salvar nem o campo.
      const caixa = await caixaDe(faixa(page));
      expect(caixa.y).toBe(0);
      expect(Math.abs(caixa.width - largura)).toBeLessThan(1);
      for (const alvo of [salvar, titulo]) {
        const b = await caixaDe(alvo);
        expect(b.y + b.height <= caixa.y || b.y >= caixa.y + caixa.height).toBe(true);
      }
      // Empurrar para fora da tela também esconderia: o salvar continua à vista.
      await expect(salvar).toBeInViewport();
      await semErro(page);
      await expect(titulo).toHaveValue('Treino de dezembro (editado)');

      await expect(page.getByText('Rascunho salvo.')).toBeVisible({ timeout: VOLTA_MS });
      await expect(faixa(page)).toHaveCount(0);
      await semErro(page);
      await expect(titulo).toHaveValue('Treino de dezembro (editado)');
      const puts = api.pedidos.filter((p) => p.metodo === 'PUT');
      expect(puts.length).toBeGreaterThan(1);
      for (const put of puts) expect(put.corpo).toEqual(puts[0].corpo);
      expect(puts[0].corpo).toMatchObject({ titulo: 'Treino de dezembro (editado)' });
      expect(api.errosDaPagina).toEqual([]);
    });

    test('lista durante a troca: faixa, nenhum erro e a lista chega sozinha', async ({ page }) => {
      const api = await simularApi(page, {
        ...(await sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL })),
        ...PAINEL_BASE,
        'GET /alunos': foraDoArPorUmTempo(async (_p, route) => json(route, { itens: [ANA], total: 1 })),
      });
      await page.goto('/treinador/alunos');
      await expect(faixa(page)).toBeVisible();
      await semErro(page);
      await expect(page.getByText('Ana Fictícia').first()).toBeVisible({ timeout: VOLTA_MS });
      await expect(faixa(page)).toHaveCount(0);
      await semErro(page);
      // 10 s fora com espera de 1, 2, 4 e 8 s (±20%): 4 tentativas sem resposta e a quinta conclui.
      expect(contar(api.pedidos, 'GET', '/alunos')).toBe(5);
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}

/** Monitores do "sem faixa vazia": a faixa ocupa a largura toda e o título da tela fica abaixo dela, à vista. */
for (const [largura, altura] of [[1280, 720], [1366, 768], [1920, 1080], [2560, 1080], [3440, 1440]]) {
  test(`${largura}×${altura}: faixa na largura toda, sem cobrir o título`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL })),
      ...PAINEL_BASE,
      'GET /alunos': foraDoArPorUmTempo(async (_p, route) => json(route, { itens: [ANA], total: 1 })),
    });
    await page.goto('/treinador/alunos');
    const caixa = await caixaDe(faixa(page));
    expect(caixa.x).toBe(0);
    expect(Math.abs(caixa.width - largura)).toBeLessThan(1);
    const titulo = page.getByRole('heading', { level: 1 }).first();
    await expect(titulo).toBeInViewport();
    expect((await caixaDe(titulo)).y).toBeGreaterThanOrEqual(caixa.y + caixa.height);
    await expect(page.getByText('Ana Fictícia').first()).toBeVisible({ timeout: VOLTA_MS });
    await expect(faixa(page)).toHaveCount(0);
  });
}

test.describe('o que não repete', () => {
  test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1280, height: 900 }); });

  test('abertura do app com a API fora (refresh em 502): um refresh só, sem faixa, segue para a entrada', async ({ page }) => {
    const api = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL })),
      'POST /auth/refresh': (_p, route) => route.fulfill({ status: 502 }),
    });
    await page.goto('/treinador/alunos');
    await expect(page).toHaveURL(/\/entrar/, { timeout: 10_000 });
    // Passado o tempo da faixa (3 s), nada repetiu.
    await page.waitForTimeout(4_000);
    await expect(faixa(page)).toHaveCount(0);
    expect(contar(api.pedidos, 'POST', '/auth/refresh')).toBe(1);
  });

  test('POST sem chave: no 502 não repete (o proxy pode ter repassado); no 503 sem corpo repete e conclui', async ({ page }) => {
    const respostas: number[] = [];
    const api = await abrirEditor(page, {
      [`POST /planos-treino/${PLANO_ID.treino}/validar`]: (_p, route) => {
        const status = respostas.shift();
        return status ? route.fulfill({ status }) : json(route, { erros: [], avisos: [] });
      },
    });
    const validar = { click: () => tocarNaBarra(page, 'Validar') };

    respostas.push(502);
    await validar.click();
    await page.waitForTimeout(4_000);
    expect(contar(api.pedidos, 'POST', `/planos-treino/${PLANO_ID.treino}/validar`)).toBe(1);
    await expect(faixa(page)).toHaveCount(0);

    respostas.push(503);
    await validar.click();
    await expect.poll(() => contar(api.pedidos, 'POST', `/planos-treino/${PLANO_ID.treino}/validar`), { timeout: 10_000 }).toBe(3);
  });

  test('prazo do próprio cliente esgotado num PUT (15 s): não repete', async ({ page }) => {
    const api = await abrirEditor(page, {
      // Segura o pedido além dos 15 s do cliente; a página já desistiu quando chega a resposta.
      [`PUT /planos-treino/${PLANO_ID.treino}/rascunho`]: async (_p, route) => {
        await new Promise((pronto) => setTimeout(pronto, 17_000));
        await json(route, TREINO_SALVO).catch(() => undefined);
      },
    });
    await page.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true }).click();
    await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Treino com prazo esgotado');
    await page.getByRole('button', { name: 'Salvar rascunho', exact: true }).locator('visible=true').first().click();
    await page.waitForTimeout(25_000);
    expect(contar(api.pedidos, 'PUT', `/planos-treino/${PLANO_ID.treino}/rascunho`)).toBe(1);
    await expect(faixa(page)).toHaveCount(0);
  });

  test('"Sair" no meio da repetição: sai na hora e o pedido que repetia não sai mais', async ({ page }) => {
    const api = await simularApi(page, {
      ...(await sessao(page, ALUNO)),
      // A API está fora também para o "Sair": o logout não repete e a sessão local sai mesmo assim.
      'POST /auth/logout': (_p, route) => route.fulfill({ status: 502 }),
      // O cartão "Meu perfil" da Conta pede isto: a API não volta durante o teste.
      'GET /aluno/comunidade/perfil': (_p, route) => route.fulfill({ status: 502 }),
    });
    await page.goto('/aluno/conta');
    await expect(faixa(page)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Sair', exact: true }).click();
    const inicio = Date.now();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sair', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/entrar$/, { timeout: 10_000 });
    // O "Sair" não espera a repetição (minutos): sai em poucos segundos.
    expect(Date.now() - inicio).toBeLessThan(8_000);
    const depoisDeSair = contar(api.pedidos, 'GET', '/aluno/comunidade/perfil');
    await page.waitForTimeout(10_000);
    expect(contar(api.pedidos, 'GET', '/aluno/comunidade/perfil')).toBe(depoisDeSair);
    expect(contar(api.pedidos, 'POST', '/auth/logout')).toBe(1);
    await expect(faixa(page)).toHaveCount(0);
  });
});
