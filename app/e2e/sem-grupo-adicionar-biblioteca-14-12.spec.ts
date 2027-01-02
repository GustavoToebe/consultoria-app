import { expect, test, type Page } from '@playwright/test';

import type { Exercicio } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type Resposta } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';

/**
 * "Adicionar à biblioteca" do exercício "Sem grupo" (D6, 14/12) no editor de treino do aluno. No plano de exemplo
 * (`editor-inspetor.dados`) Remada curvada, Puxada frontal, Rosca direta, Agachamento livre e Cadeira extensora estão fora
 * da biblioteca ("Sem grupo: 6"). A biblioteca daqui ganha "Rémada Curvada" (acento e caixa diferentes):
 * - Remada: o nome já existe, a folha oferece "Vincular agora"; o aviso traz "Desfazer", que devolve o botão;
 * - Puxada (modo Simples, o ícone na linha): não existe, escolhe o grupo e cria (`POST /exercicios`), o grupo aparece na
 *   linha; o erro da API fica na folha;
 * - Resumo da semana: o botão ao lado de "Séries de trabalho por grupo" lista os nomes fora da biblioteca;
 * - sem `BIBLIOTECA_ALTERAR`, nenhum botão.
 * Só dados fictícios. Depende de o editor passar `aoVincular` à folha (integração da sessão principal).
 */
const REMADA: Exercicio = {
  id: 'e0000000-0000-4000-8000-0000000000r1', nome: 'Rémada Curvada', grupoMuscular: 'Costas', equipamento: null, modalidade: 'LIVRE',
  videoUrl: null, observacoes: null, origem: 'MANUAL', imagens: [], imagemPropriaEm: null,
};
const PUXADA_CRIADA: Exercicio = { ...REMADA, id: 'e0000000-0000-4000-8000-0000000000p1', nome: 'Puxada frontal', grupoMuscular: 'Costas', modalidade: 'MAQUINA' };
const PERMISSOES = [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'BIBLIOTECA_LER'];

async function abrir(page: Page, largura: number, { modo = 'avancado', alterar = true, criar }: {
  modo?: 'avancado' | 'simples'; alterar?: boolean; criar?: Resposta;
} = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: alterar ? [...PERMISSOES, 'BIBLIOTECA_ALTERAR'] : PERMISSOES })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: [...BIBLIOTECA, REMADA] },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /receitas': { corpo: [] },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, planoDetalhe(false)),
    'POST /exercicios': criar ?? ((_p, route) => json(route, PUXADA_CRIADA)),
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}/editar?modo=${modo}`);
  await expect(page.getByRole('heading', { name: 'Resumo da semana', exact: true })).toBeVisible();
  return api;
}

const aba = (page: Page, nome: RegExp) => page.getByRole('tab', { name: nome });
const adicionar = (page: Page, nome: string) => page.getByRole('button', { name: `Adicionar à biblioteca: ${nome}`, exact: true });
const folha = (page: Page) => page.getByRole('dialog', { name: /^Adicionar à biblioteca/ });
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const largura of [1280, 390]) {
  test(`nome que já existe: "Vincular agora", aviso com Desfazer (${largura})`, async ({ page }) => {
    const api = await abrir(page, largura);
    await aba(page, /Costas e bíceps/).click();
    await adicionar(page, 'Remada curvada').click();
    const f = folha(page);
    await expect(f.getByText('Já existe na biblioteca: Rémada Curvada (Costas).', { exact: true })).toBeVisible();
    await f.getByRole('button', { name: 'Vincular agora', exact: true }).click();
    await expect(f).toHaveCount(0);
    await expect(page.getByText('“Remada curvada” vinculado à biblioteca.', { exact: true })).toBeVisible();
    await expect(adicionar(page, 'Remada curvada')).toHaveCount(0);
    // Nada foi criado: o vínculo usa o exercício que já estava na biblioteca.
    expect(api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/exercicios')).toHaveLength(0);
    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(adicionar(page, 'Remada curvada')).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });

  // No Simples, porque toda linha está à vista (no Avançado a 1280 só o escolhido vai ao inspetor).
  test(`Simples, nome novo: escolhe o grupo e cria; o erro da API fica na folha (${largura})`, async ({ page }) => {
    let tentativa = 0;
    const api = await abrir(page, largura, {
      modo: 'simples',
      criar: (_p, route) => (++tentativa === 1
        // O 409 da API (nome em uso, ex.: criado em outra aba): a folha mostra o texto e busca a biblioteca de novo.
        ? json(route, erroApi(409, 'Já existe um exercício com este nome.', 'NOME_EM_USO').corpo, 409)
        : json(route, PUXADA_CRIADA)),
    });
    await aba(page, /Costas e bíceps/).click();
    await adicionar(page, 'Puxada frontal').click();
    const f = folha(page);
    const criar = f.getByRole('button', { name: 'Adicionar e vincular', exact: true });
    // Sem grupo escolhido, o botão diz o motivo.
    await expect(f.getByText('Escolha o grupo muscular.', { exact: true })).toBeVisible();
    // Os grupos que já existem viram chips (o cardio fica de fora); "Costas" vem da Remada: 1 toque.
    await expect(f.getByRole('radio', { name: 'Peito', exact: true })).toBeVisible();
    await expect(f.getByRole('radio', { name: 'Cardio', exact: true })).toHaveCount(0);
    await expect(f.getByRole('textbox', { name: 'Outro grupo (opcional)', exact: true })).toBeVisible();
    await f.getByRole('radio', { name: 'Costas', exact: true }).click();
    await criar.click();
    await expect(f.getByText('Já existe um exercício com este nome.')).toBeVisible();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'GET' && p.caminho === '/exercicios').length).toBeGreaterThan(1);
    await criar.click();
    await expect(f).toHaveCount(0);
    await expect(page.getByText('“Puxada frontal” adicionado à biblioteca e vinculado.', { exact: true })).toBeVisible();
    const corpos = api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/exercicios').map((p) => p.corpo);
    expect(corpos.at(-1)).toMatchObject({ nome: 'Puxada frontal', grupoMuscular: 'Costas', modalidade: 'MAQUINA' });
    // O exercício novo entra no cache da biblioteca: o grupo aparece na linha e o botão some.
    await expect(adicionar(page, 'Puxada frontal')).toHaveCount(0);
    await expect(page.getByTestId('linha-do-simples').filter({ hasText: 'Puxada frontal' }).getByText('Costas', { exact: true })).toBeVisible();
    // O exercício que já estava na biblioteca nunca teve o botão.
    await aba(page, /Peito e tríceps/).click();
    await expect(page.getByRole('button', { name: /^Adicionar à biblioteca: Supino/ })).toHaveCount(0);
    expect(await semRolagemLateral(page)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`Resumo da semana: "Adicionar à biblioteca" lista os nomes fora dela (${largura})`, async ({ page }) => {
    const api = await abrir(page, largura);
    await adicionar(page, 'exercícios fora da biblioteca da semana').click();
    const f = folha(page);
    for (const nome of ['Remada curvada', 'Puxada frontal', 'Rosca direta', 'Agachamento livre', 'Cadeira extensora']) {
      await expect(f.getByText(nome, { exact: true })).toBeVisible();
    }
    await f.getByText('Rosca direta', { exact: true }).click();
    await expect(f.getByRole('button', { name: 'Adicionar e vincular', exact: true })).toBeVisible();
    await f.getByRole('button', { name: 'Escolher outro exercício', exact: true }).click();
    await expect(f.getByText('Cadeira extensora', { exact: true })).toBeVisible();
    await f.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(f).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`aviso de exercício sem ligação: abre a folha e não impede publicar (${largura})`, async ({ page }) => {
    const api = await abrir(page, largura);
    await expect(page.getByText('5 exercícios ainda sem ligação', { exact: true })).toBeVisible();
    await expect(page.getByText(/Dá para publicar assim\.$/)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Publicar/ }).first()).toBeEnabled();
    await page.getByRole('button', { name: 'Ligar à biblioteca', exact: true }).click();
    await expect(folha(page).getByText('Cadeira extensora', { exact: true })).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`sem BIBLIOTECA_ALTERAR: nenhum "Adicionar à biblioteca" (${largura})`, async ({ page }) => {
    const api = await abrir(page, largura, { alterar: false });
    await aba(page, /Costas e bíceps/).click();
    await expect(page.getByText('Fora da biblioteca').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /^Adicionar à biblioteca/ })).toHaveCount(0);
    // O aviso continua, sem o botão.
    await expect(page.getByText('5 exercícios ainda sem ligação', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ligar à biblioteca', exact: true })).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}
