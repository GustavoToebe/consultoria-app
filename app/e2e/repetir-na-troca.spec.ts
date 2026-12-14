import { expect, test, type Page, type Route } from '@playwright/test';

import type { AlunoResumo, PlanoDetalhe } from '../src/api/tipos';
import { json, sessao, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';
import { ACESSO_TOTAL, PAINEL_BASE } from './sem-faixa-vazia/base';
import { PLANO_ID, ROTAS_DOS_EDITORES } from './sem-faixa-vazia/dados-b/editores';

/**
 * Troca de versão da API (deploy): o proxy responde 502 sem corpo enquanto a API sobe. O app repete sozinho, mostra a
 * faixa neutra "Estamos atualizando" depois de 3 s, não mostra erro e conclui o pedido quando a API volta, sem perder o
 * que estava na tela (`api/repetirNaTroca`, `ui/FaixaDeAtualizacao`). Só dados fictícios.
 */

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const FORA_DO_AR_MS = 4_500;
const faixa = (page: Page) => page.getByTestId('faixa-de-atualizacao');
/** Nenhum aviso de erro (o toast é `role=alert`). */
const semErro = (page: Page) => expect(page.getByRole('alert').filter({ hasText: /problema|Não deu|Sem conexão/ })).toHaveCount(0);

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

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: largura, height: largura === 390 ? 844 : 900 }); });

    test('salvar rascunho durante a troca: faixa, nenhum erro e o salvamento conclui com os dados intactos', async ({ page }) => {
      const api = await simularApi(page, {
        ...(await sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, funcionalidadesDoPlano: ['MOBILIDADE', 'PDF', 'EQUIPE'] })),
        ...PAINEL_BASE,
        ...ROTAS_DOS_EDITORES,
        'GET /alunos': { corpo: { itens: [], total: 0 } },
        [`PUT /planos-treino/${PLANO_ID.treino}/rascunho`]: foraDoArPorUmTempo((p, route) =>
          json(route, { ...TREINO_SALVO, plano: { ...TREINO_SALVO.plano, titulo: (p.corpo as { titulo: string }).titulo, versao: 2 } })),
      });
      await page.goto(`/treinador/treinos/${PLANO_ID.treino}/editar`);
      await expect(page.getByText(/Peito e tríceps/).first()).toBeVisible();
      await page.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true }).click();
      const titulo = page.getByRole('textbox', { name: 'Título', exact: true });
      await titulo.fill('Treino de dezembro (editado)');

      const salvar = page.getByRole('button', { name: 'Salvar rascunho', exact: true }).locator('visible=true').first();
      await salvar.click();
      await expect(faixa(page)).toBeVisible();
      await expect(faixa(page)).toHaveText('Estamos atualizando o Overtraining. Seus dados estão aqui; isso leva cerca de 1 minuto.');
      await expect(faixa(page)).toHaveAttribute('aria-live', 'polite');
      // A faixa fica no topo, na largura toda, sem cobrir o botão de salvar nem o campo.
      const caixa = (await faixa(page).boundingBox())!;
      expect(caixa.y).toBe(0);
      expect(Math.abs(caixa.width - largura)).toBeLessThan(1);
      for (const alvo of [salvar, titulo]) {
        const b = (await alvo.boundingBox())!;
        expect(b.y + b.height <= caixa.y || b.y >= caixa.y + caixa.height).toBe(true);
      }
      // Empurrar para fora da tela também esconderia: o salvar continua à vista.
      await expect(salvar).toBeInViewport();
      await semErro(page);
      await expect(titulo).toHaveValue('Treino de dezembro (editado)');

      await expect(page.getByText('Rascunho salvo.')).toBeVisible({ timeout: 15_000 });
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
      await expect(page.getByText('Ana Fictícia').first()).toBeVisible({ timeout: 15_000 });
      await expect(faixa(page)).toHaveCount(0);
      await semErro(page);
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
    await expect(faixa(page)).toBeVisible();
    const caixa = (await faixa(page).boundingBox())!;
    expect(caixa.x).toBe(0);
    expect(Math.abs(caixa.width - largura)).toBeLessThan(1);
    const titulo = page.getByRole('heading', { level: 1 }).first();
    await expect(titulo).toBeInViewport();
    expect((await titulo.boundingBox())!.y).toBeGreaterThanOrEqual(caixa.y + caixa.height);
    await expect(page.getByText('Ana Fictícia').first()).toBeVisible({ timeout: 15_000 });
    await expect(faixa(page)).toHaveCount(0);
  });
}
