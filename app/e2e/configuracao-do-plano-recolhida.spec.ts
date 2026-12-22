import { expect, test, type Page } from '@playwright/test';

import type { TipoPlano } from '../src/api/tipos';
import { sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { ACESSO_TOTAL, PAINEL_BASE } from './sem-faixa-vazia/base';
import { PLANO_ID, ROTAS_DOS_EDITORES } from './sem-faixa-vazia/dados-b/editores';
import { MODELO, ROTAS_DO_PLANEJAMENTO } from './sem-faixa-vazia/dados-b/planejamento';

/**
 * "Configuração do plano" sempre recolhida ao abrir e ao trocar de plano (pedido de 11/12, frente 3 de
 * `docs/planos/troca-de-planos-e-configuracao-11-12.md`), nos editores do aluno e nos modelos do Planejamento: expandir não
 * é lembrado (recarregar volta recolhida), trocar pelo seletor volta recolhida, e a pendência num campo dela a abre e foca
 * o campo. Só dados fictícios.
 */

const CAMINHO: Record<TipoPlano, string> = { treino: '/treinador/treinos', dieta: '/treinador/dietas', mobilidade: '/treinador/mobilidades' };
const PREFIXO: Record<TipoPlano, string> = { treino: 'planos-treino', dieta: 'planos-dieta', mobilidade: 'planos-mobilidade' };
const H1: Record<TipoPlano, string> = { treino: 'Treino de Aluno fictício 07', dieta: 'Dieta de Aluno fictício 07', mobilidade: 'Mobilidade de Aluno fictício 07' };
const OUTRO: Record<TipoPlano, TipoPlano> = { treino: 'dieta', dieta: 'mobilidade', mobilidade: 'treino' };

async function abrir(page: Page, caminho: string, { largura = 1280, extra = {} as RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, funcionalidadesDoPlano: ['MOBILIDADE', 'PDF', 'EQUIPE'] })),
    ...PAINEL_BASE,
    ...ROTAS_DOS_EDITORES,
    ...extra,
  });
  await page.goto(caminho);
  return api;
}

const recolhida = (page: Page) => page.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true });
const expandida = (page: Page) => page.getByRole('button', { name: 'Configuração do plano, expandido', exact: true });
const titulo = (page: Page) => page.getByRole('textbox', { name: 'Título', exact: true });

for (const tipo of ['treino', 'dieta', 'mobilidade'] as const) {
  for (const largura of [390, 1280]) {
    test(`${tipo}: abre recolhida; expandir e recarregar volta recolhida (${largura}px)`, async ({ page }) => {
      const api = await abrir(page, `${CAMINHO[tipo]}/${PLANO_ID[tipo]}/editar`, { largura });
      await expect(page.getByRole('heading', { level: 1, name: H1[tipo] })).toBeVisible();
      await expect(recolhida(page)).toBeVisible();
      await expect(titulo(page)).toHaveCount(0);
      await recolhida(page).click();
      await expect(expandida(page)).toBeVisible();
      await expect(titulo(page)).toBeVisible();
      await page.reload();
      await expect(recolhida(page)).toBeVisible();
      await expect(titulo(page)).toHaveCount(0);
      expect(api.errosDaPagina).toEqual([]);
    });
  }

  // 18/12 (`docs/planos/editor-da-pasta-18-12.md`, D2): a aba da mesma pasta volta como a pessoa deixou, só em memória.
  test(`${tipo}: trocar pelo seletor abre o outro recolhido e voltar mantém como estava; recarregar recolhe (1280px)`, async ({ page }) => {
    const api = await abrir(page, `${CAMINHO[tipo]}/${PLANO_ID[tipo]}/editar`);
    const seletor = page.getByRole('tablist', { name: 'Planos desta pasta' });
    await recolhida(page).click();
    await expect(expandida(page)).toBeVisible();
    const outro = OUTRO[tipo];
    await seletor.getByRole('tab', { name: new RegExp(`^${H1[outro].split(' ')[0]}`) }).click();
    await expect(page.getByRole('heading', { level: 1, name: H1[outro] })).toBeVisible();
    await expect(recolhida(page)).toBeVisible();
    await seletor.getByRole('tab', { name: new RegExp(`^${H1[tipo].split(' ')[0]}`) }).click();
    await expect(page.getByRole('heading', { level: 1, name: H1[tipo] })).toBeVisible();
    await expect(expandida(page)).toBeVisible();
    // Nada é lembrado fora da sessão da pasta.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: H1[tipo] })).toBeVisible();
    await expect(recolhida(page)).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`${tipo}: a pendência no Título abre a configuração e foca o campo (1280px)`, async ({ page }) => {
    const api = await abrir(page, `${CAMINHO[tipo]}/${PLANO_ID[tipo]}/editar`, {
      extra: { [`POST /${PREFIXO[tipo]}/${PLANO_ID[tipo]}/validar`]: { corpo: { erros: [{ caminho: 'titulo', mensagem: 'Título fictício recusado.' }], avisos: [] } } },
    });
    await expect(recolhida(page)).toBeVisible();
    await page.getByRole('toolbar', { name: 'Ações do editor' }).getByRole('button', { name: /Validar/ }).first().click();
    await page.getByRole('link', { name: /^Ir até: / }).first().click();
    await expect(expandida(page)).toBeVisible();
    await expect(titulo(page)).toBeFocused();
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const [nome, modelo] of [['treino', MODELO.PLANO_TREINO], ['dieta', MODELO.PLANO_DIETA]] as const) {
  test(`modelo de ${nome} no Planejamento: abre recolhida; expandir e recarregar volta recolhida (1280px)`, async ({ page }) => {
    const api = await abrir(page, `/treinador/planejamento/modelo/${modelo.id}/editar`, { extra: ROTAS_DO_PLANEJAMENTO });
    await expect(recolhida(page)).toBeVisible();
    await recolhida(page).click();
    await expect(expandida(page)).toBeVisible();
    await page.reload();
    await expect(recolhida(page)).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}
