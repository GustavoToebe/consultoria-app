import { expect, test, type Page } from '@playwright/test';

import { ALUNO, sessao, simularApi } from './api-falsa';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { contrato, resumoDoAluno } from './layouts-e-contratos-falsos';

/**
 * Avisos do topo do Início do aluno (15/12, `aluno/inicio/CartaoDeAviso`): "Contrato para assinar" e "Seu novo plano está
 * disponível" no mesmo desenho (ícone no círculo, cabeçalho da mesma altura, a ação na mesma posição), o contrato primeiro e
 * sem "×", o nome genérico caindo no "Enviado por", e nenhuma rolagem horizontal. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID_ALUNO = 'a0000000-0000-4000-8000-000000000002';
// Nome genérico, enviado há 2 dias (o relógio fica em 19/10/2026).
const GENERICO = contrato(1, ID_ALUNO, { titulo: 'contrato', geradoEm: '2026-10-17T15:00:00Z' });

async function abrir(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([chave, v]) => {
    try { localStorage.setItem(chave, v); } catch { /* sem armazenamento */ }
  }, [`treinos:${ALUNO.id}:planoVisto`, JSON.stringify({ treino: 't-antiga', dieta: null })] as const);
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sa', 'Peito e tríceps', 1, 3)])),
    ...(await sessao(page, ALUNO, { contratosHabilitados: true })),
    'GET /aluno/dieta': { corpo: { dieta: null } },
    'GET /aluno/contratos': { corpo: [resumoDoAluno(GENERICO)] },
  });
  await page.goto('/aluno');
  return api;
}

const caixa = async (page: Page, testId: string) => (await page.getByTestId(testId).boundingBox())!;

for (const largura of [360, 390, 430, 1280, 1920]) {
  test(`avisos do Início em ${largura} px: mesmo desenho, contrato primeiro e sem "×", sem rolagem horizontal`, async ({ page }) => {
    const api = await abrir(page, largura);
    const contratoAviso = page.getByRole('region', { name: 'Contrato para assinar' });
    const plano = page.getByRole('region', { name: 'Seu novo plano está disponível' });
    await expect(contratoAviso).toBeVisible();
    await expect(plano).toBeVisible();

    // Nome genérico: "Enviado por <consultoria> · há 2 dias"; o selo âmbar só no contrato.
    await expect(contratoAviso).toContainText('Enviado por Equipe Teste · há 2 dias');
    await expect(contratoAviso.getByText('Para assinar', { exact: true })).toBeVisible();
    await expect(plano).toContainText('Publicado pelo seu treinador · 05/10');
    await expect(plano.getByText('Para assinar')).toHaveCount(0);

    // O contrato não se dispensa; o plano novo sim.
    await expect(contratoAviso.getByRole('button')).toHaveCount(1);
    await expect(plano.getByRole('button', { name: 'Fechar o aviso do plano novo' })).toBeVisible();

    const [c, p] = await Promise.all([caixa(page, 'cartao-contrato-pendente-inicio'), caixa(page, 'aviso-plano-novo')]);
    // Primeiro o que pede ação, depois a novidade.
    expect(c.y).toBeLessThan(p.y);

    const [ci, pi, cc, pc, ca, pa] = await Promise.all([
      caixa(page, 'cartao-contrato-pendente-inicio-icone'), caixa(page, 'aviso-plano-novo-icone'),
      caixa(page, 'cartao-contrato-pendente-inicio-cabecalho'), caixa(page, 'aviso-plano-novo-cabecalho'),
      caixa(page, 'cartao-contrato-pendente-inicio-acao'), caixa(page, 'aviso-plano-novo-acao'),
    ]);
    // Ícone do mesmo tamanho e no mesmo lugar dentro do cartão (preso ao topo); ação na mesma ponta direita.
    expect(ci.width).toBe(pi.width);
    expect(ci.height).toBe(pi.height);
    expect(Math.abs((ci.x - c.x) - (pi.x - p.x))).toBeLessThan(1);
    expect(Math.abs((ci.y - c.y) - (pi.y - p.y))).toBeLessThan(1);
    expect(Math.abs((c.x + c.width - (ca.x + ca.width)) - (p.x + p.width - (pa.x + pa.width)))).toBeLessThan(1);
    // Com os dois títulos numa linha (a partir de 430), cabeçalho, cartão e ação com a mesma altura e no mesmo lugar. Em 360 e
    // 390 o título do plano novo pode quebrar em duas linhas: a altura é a do conteúdo.
    if (largura >= 430) {
      expect(Math.abs(cc.height - pc.height)).toBeLessThan(1);
      expect(Math.abs((ca.y - c.y) - (pa.y - p.y))).toBeLessThan(1);
      expect(Math.abs(c.height - p.height)).toBeLessThan(1);
    }

    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}
