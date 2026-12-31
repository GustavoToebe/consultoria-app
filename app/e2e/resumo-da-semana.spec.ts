import { expect, test, type Page } from '@playwright/test';

import type { Receita } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, conteudoDoPlano, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { linhaDaSerie } from './linhaDaSerie';
import { caixaParada } from './layoutEstavel';
import { escolherDuracao } from './duracaoDoCardio';

/**
 * "Resumo da semana" e cardio no editor de treino (11/12, pedido do Saraiva), no treino do aluno e no modelo de semana:
 * - os totais do plano de exemplo (`editor-inspetor.dados`: 3 sessões, 12 exercícios, 24 séries, 18 de trabalho, um
 *   cardio de 20 min), os grupos do maior para o menor com a frequência ("Sem grupo" por último), os tipos e o cardio;
 * - editar uma série muda a semana na hora; adicionar cardio mostra "1 sem duração" e, com a duração, o selo na sessão
 *   e o total da semana;
 * - recolher o corpo, recarregar e continuar recolhido (lembrado no aparelho); os totais ficam à vista.
 * Só dados fictícios.
 */
const MODELO_ID = 'm0000000-0000-4000-8000-0000000000d9';
const CHAVE = 'editor:resumo-da-semana';
type Onde = 'aluno' | 'modelo';

async function abrir(page: Page, onde: Onde, largura: number) {
  await page.setViewportSize({ width: largura, height: 900 });
  const modelo: Receita = { id: MODELO_ID, tipo: 'PLANO_TREINO', origem: 'CONSULTORIA', nome: 'Semana fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo: conteudoDoPlano(false) };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR', 'ALUNO_LER', 'BIBLIOTECA_LER'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /receitas': { corpo: [] },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, planoDetalhe(false)),
    [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, modelo),
  });
  await page.goto(onde === 'aluno' ? `/treinador/treinos/${PLANO_ID}/editar` : `/treinador/planejamento/modelo/${MODELO_ID}/editar`);
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
  return api;
}

const cartao = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Resumo da semana', exact: true }) });
const totais = (page: Page) => page.getByRole('group', { name: 'Totais da semana' });
const daSessao = (page: Page) => page.getByRole('group', { name: 'Totais da sessão' });
const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });
const preferencias = (page: Page) => page.evaluate((id) => localStorage.getItem(`treinos:${id}:preferencias`) ?? '', TREINADOR.id);

for (const onde of ['aluno', 'modelo'] as const) {
  for (const largura of [1280, 390]) {
    test(`${onde}: o cartão soma a semana do plano de exemplo, entre a Configuração e as Sessões (${largura})`, async ({ page }) => {
      const api = await abrir(page, onde, largura);
      const c = cartao(page);
      await expect(c).toBeVisible();
      for (const texto of ['3 sessões de treino', '12 exercícios', '24 séries', '18 de trabalho', 'Cardio 20 min']) await expect(totais(page)).toContainText(texto);
      // Grupos do maior para o menor, com a frequência; "Sem grupo" (Costas e Pernas fora da biblioteca) por último.
      const grupos = c.getByLabel(/^(Tríceps|Peito|Sem grupo): /);
      await expect(grupos).toHaveCount(3);
      expect(await grupos.evaluateAll((n) => n.map((e) => e.getAttribute('aria-label')))).toEqual([
        'Tríceps: 8, em 1 sessão da semana', 'Peito: 4, em 1 sessão da semana', 'Sem grupo: 6, em 2 sessões da semana',
      ]);
      await expect(c.getByText('2×/semana', { exact: true })).toBeVisible();
      for (const tipo of ['FS: 3', 'WS: 18', 'Back off: 2']) await expect(c.getByLabel(tipo, { exact: true })).toBeVisible();
      await expect(c.getByText('Contínuo · 20 min', { exact: true })).toBeVisible();
      await expect(c.getByText('em 1 sessão', { exact: true })).toBeVisible();
      // Todas as sessões têm dia fixo: sem o ⓘ "cada sessão uma vez".
      await expect(c.getByRole('button', { name: 'Como a semana é contada' })).toHaveCount(0);
      await expect(c.getByRole('button', { name: 'Como o cardio é contado' })).toBeVisible();
      // Entre a Configuração do plano e as Sessões.
      const y = async (l: ReturnType<Page['getByText']>) => (await caixaParada(l.first()))!.y;
      const configuracao = await y(page.getByRole('button', { name: /^Configuração do plano/ }));
      const sessoes = await y(page.getByRole('heading', { name: 'Sessões', exact: true }));
      const semana = await y(page.getByRole('heading', { name: 'Resumo da semana', exact: true }));
      expect(semana).toBeGreaterThan(configuracao);
      expect(semana).toBeLessThan(sessoes);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      // A sessão aberta (Peito e tríceps) ganha o selo do cardio no cabeçalho.
      await expect(daSessao(page).first()).toContainText('Cardio 20 min');
      expect(api.errosDaPagina).toEqual([]);
    });

    test(`${onde}: recolher o corpo, recarregar e continuar recolhido; os totais ficam (${largura})`, async ({ page }) => {
      const api = await abrir(page, onde, largura);
      await expect(botao(page, 'Resumo da semana, expandido')).toHaveAttribute('aria-expanded', 'true');
      await botao(page, 'Resumo da semana, expandido').click();
      await expect(botao(page, 'Resumo da semana, recolhido')).toBeFocused();
      await expect(botao(page, 'Resumo da semana, recolhido')).toHaveAttribute('aria-expanded', 'false');
      await expect(cartao(page).getByText('Séries por tipo', { exact: true })).toHaveCount(0);
      await expect(totais(page)).toContainText('18 de trabalho');
      await expect.poll(() => preferencias(page)).toContain(CHAVE);
      await page.reload();
      await expect(botao(page, 'Resumo da semana, recolhido')).toBeVisible();
      await expect(cartao(page).getByText('Séries por tipo', { exact: true })).toHaveCount(0);
      await expect(totais(page)).toContainText('24 séries');
      await botao(page, 'Resumo da semana, recolhido').click();
      await expect(cartao(page).getByText('Séries por tipo', { exact: true })).toBeVisible();
      await expect.poll(() => preferencias(page)).not.toContain(CHAVE);
      expect(api.errosDaPagina).toEqual([]);
    });
  }

  test(`${onde}: editar uma série muda a semana; adicionar cardio mostra "sem duração" e, com a duração, o selo da sessão e o total (1280)`, async ({ page }) => {
    const api = await abrir(page, onde, 1280);
    const c = cartao(page);
    // A WS do supino (a 2ª linha, depois das 3 FS agrupadas) vira aquecimento: uma de trabalho a menos na semana e no Peito.
    await linhaDaSerie(page, /^Série 2 · WS/).click();
    await page.getByRole('button', { name: /^Tipo da série: .*\. Escolher\.$/ }).click();
    await page.getByRole('option', { name: /^Aquecimento/ }).click();
    await expect(totais(page)).toContainText('17 de trabalho');
    await expect(c.getByLabel('Peito: 3, em 1 sessão da semana', { exact: true })).toBeVisible();
    await expect(c.getByLabel('Aquecimento: 1', { exact: true })).toBeVisible();
    await expect(c.getByLabel('WS: 17', { exact: true })).toBeVisible();

    // Cardio novo nasce sem bloco e o bloco novo, sem duração: conta à parte, sem número inventado.
    await botao(page, 'Adicionar cardio').first().click();
    await page.getByRole('dialog', { name: 'Escolher cardio' }).getByRole('option', { name: /^Esteira/ }).click();
    await expect(c.getByText('1 sem duração', { exact: true })).toBeVisible();
    await botao(page, 'Novo bloco de cardio').click();
    await expect(c.getByText('1 sem duração', { exact: true })).toBeVisible();
    await expect(totais(page)).toContainText('Cardio 20 min');
    await escolherDuracao(page, '30');
    await expect(totais(page)).toContainText('Cardio 50 min');
    await expect(daSessao(page).first()).toContainText('Cardio 50 min');
    await expect(c.getByText('Contínuo · 50 min', { exact: true })).toBeVisible();
    await expect(c.getByText('1 sem duração', { exact: true })).toHaveCount(0);
    await expect(totais(page)).toContainText('13 exercícios');
    expect(api.errosDaPagina).toEqual([]);
  });
}
