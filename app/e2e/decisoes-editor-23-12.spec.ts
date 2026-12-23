import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { ConteudoTreino, PastaModelo, Receita } from '../src/api/tipos';
import { carga, exercicio, grupo, rir, serie } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { abrirExercicio, conteudo, dia, escolherDaBiblioteca, ordemDaLista, semRolagemHorizontal, type Tema } from './modo-simples.dados';

/**
 * Decisões do editor de 23/12: o exercício novo entra depois do escolhido; salvar como modelo escolhe a coleção da área (ou
 * cria uma ali); aquecimento com esforço, técnica ou descanso gravado antes abre, diz o erro e se limpa num toque. Capturas
 * com `CAPTURAS_PASTA=<pasta>`. Só dados fictícios; a API é simulada.
 */
const PASTA = process.env.CAPTURAS_PASTA;
const ID = 'm0000000-0000-4000-8000-000000002312';
const TREINO: PastaModelo = { id: 'c0000000-0000-4000-8000-000000002301', nome: 'Hipertrofia', versao: 1 };
const DIETA: PastaModelo = { id: 'c0000000-0000-4000-8000-000000002302', nome: 'Cutting', versao: 1 };
const VAZIA: PastaModelo = { id: 'c0000000-0000-4000-8000-000000002303', nome: 'Nova turma', versao: 1 };
const modelo = (n: number, tipo: Receita['tipo'], pastaId: string | null, c: unknown = null): Receita => ({
  id: n ? `m0000000-0000-4000-8000-00000000231${n}` : ID, tipo, origem: 'CONSULTORIA', nome: `Modelo ${n}`, descricao: null, conteudo: c, ordem: n, pastaId, versao: 1,
});

test.use({ contextOptions: { reducedMotion: 'reduce' } });

async function abrir(page: Page, largura: number, c: ConteudoTreino, { modo = 'avancado', tema = 'CLARO' as Tema } = {}) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1000 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  const receitas: Receita[] = [modelo(1, 'PLANO_TREINO', TREINO.id), modelo(2, 'PLANO_DIETA', DIETA.id)];
  const criadas: Partial<Receita>[] = [];
  const colecoes: string[] = [];
  let atual = modelo(0, 'PLANO_TREINO', null, c);
  const salvos: ConteudoTreino[] = [];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'BIBLIOTECA_LER'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /importacoes/assistidas/apelidos': { corpo: [] },
    'GET /exercicios': { corpo: ['Paralelas', 'Tríceps testa'].map((nome, i) => ({ id: `e000000${i}-0000-4000-8000-000000002312`, nome, grupoMuscular: 'Tríceps', equipamento: null,
      modalidade: 'LIVRE', videoUrl: null, observacoes: null, origem: 'MANUAL', imagens: [], imagemPropriaEm: null })) },
    'GET /pastas-modelos': { corpo: [TREINO, DIETA, VAZIA] },
    'POST /pastas-modelos': (p, route) => {
      const { nome } = p.corpo as { nome: string };
      colecoes.push(nome);
      return json(route, { id: 'c0000000-0000-4000-8000-000000002309', nome, versao: 1 });
    },
    'GET /receitas': (p, route) => json(route, p.busca.get('tipo') ? [] : receitas),
    'POST /receitas': (p, route) => { criadas.push(p.corpo as Partial<Receita>); return json(route, { ...modelo(9, 'SERIES', null), ...(p.corpo as Receita) }); },
    [`GET /receitas/${ID}`]: (_p, route) => json(route, atual),
    [`PUT /receitas/${ID}/conteudo`]: (p, route) => {
      atual = { ...atual, ...(p.corpo as Receita), versao: atual.versao + 1 };
      salvos.push(atual.conteudo as ConteudoTreino);
      return json(route, atual);
    },
  });
  await page.goto(`/treinador/planejamento/modelo/${ID}/editar?modo=${modo}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true }).first()).toBeVisible();
  return { ...api, salvos, criadas, colecoes };
}

const ex = (uid: string, nome: string, grupoUid: string | null = null) => exercicio(uid, { nome, modalidade: 'LIVRE', grupoUid, series: [serie(`${uid}-1`, { descansoSegundos: 90 })] });
const quatro = () => conteudo(dia('seg', 'Peito', 1, [ex('supino', 'Supino'), ex('remada', 'Remada', 'g'), ex('puxada', 'Puxada', 'g'), ex('rosca', 'Rosca')], [grupo('g', 'SUPERSET')]));
const salvar = (page: Page) => page.getByRole('button', { name: 'Salvar modelo', exact: true }).first().click();
async function adicionar(page: Page, nome: string) {
  await page.getByRole('button', { name: 'Adicionar exercício', exact: true }).first().click();
  await escolherDaBiblioteca(page, nome);
}
const ordem = (c: ConteudoTreino) => c.sessoes[0].exercicios.map((e) => e.nome);

for (const largura of [1280, 390]) {
  test(`exercício novo entra depois do escolhido; o seguinte, depois dele; no grupo, depois do grupo inteiro (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, largura, quatro());
    await abrirExercicio(page, 'Supino');
    await adicionar(page, 'Paralelas');
    await expect(page.getByText('Adicionado depois de “Supino”.', { exact: true })).toBeVisible();
    // O "Adicionar" fica embaixo da lista: a página vai até o novo.
    await expect(page.getByText(/^Exercício 2 de 5/)).toBeInViewport();
    // O novo ficou escolhido: o próximo entra depois dele.
    await adicionar(page, 'Tríceps testa');
    await expect(page.getByText('Adicionado depois de “Paralelas”.', { exact: true })).toBeVisible();
    await salvar(page);
    await expect.poll(() => api.salvos.length).toBe(1);
    expect(ordem(api.salvos[0])).toEqual(['Supino', 'Paralelas', 'Tríceps testa', 'Remada', 'Puxada', 'Rosca']);

    await abrirExercicio(page, 'Remada');
    await adicionar(page, 'Paralelas');
    await expect(page.getByText('Adicionado depois de “Puxada”.', { exact: true })).toBeVisible();
    await salvar(page);
    await expect.poll(() => api.salvos.length).toBe(2);
    expect(ordem(api.salvos[1])).toEqual(['Supino', 'Paralelas', 'Tríceps testa', 'Remada', 'Puxada', 'Paralelas', 'Rosca']);
    expect(api.salvos[1].sessoes[0].exercicios.map((e) => e.grupoUid ?? null)).toEqual([null, null, null, 'g', 'g', null, null]);
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`sem nada escolhido o novo vai para o fim, sem aviso; vale também no Simples (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, largura, quatro(), { modo: 'simples' });
    await adicionar(page, 'Paralelas');
    await expect.poll(() => ordemDaLista(page)).toEqual(['Supino', 'Remada', 'Puxada', 'Rosca', 'Paralelas']);
    await expect(page.getByText(/^Adicionado depois de/)).toHaveCount(0);
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`salvar a receita de séries escolhe a coleção da área, ou cria uma ali (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, largura, quatro());
    const abrirFolha = async (nome: string) => {
      await page.getByRole('button', { name: 'Salvar como receita de séries', exact: true }).click();
      const folha = page.getByRole('dialog', { name: /^Salvar como/ });
      await folha.getByRole('textbox', { name: 'Nome do modelo' }).fill(nome);
      await folha.getByRole('button', { name: /^Coleção: Sem coleção/ }).click();
      return { folha, lista: page.getByRole('dialog', { name: 'Coleção do modelo' }) };
    };
    await abrirExercicio(page, 'Supino');
    const uma = await abrirFolha('Três séries');
    // Só as da área Treino e a vazia: a "Cutting" só tem dieta.
    await expect(uma.lista.getByRole('option')).toHaveText(['Sem coleção', 'Hipertrofia', 'Nova turma', '+ Nova coleção…']);
    await uma.lista.getByRole('option', { name: 'Hipertrofia', exact: true }).click();
    await semRolagemHorizontal(page);
    await uma.folha.getByRole('button', { name: 'Salvar modelo' }).click();
    await expect(page.getByText(/salv[ao] no Planejamento\.$/)).toBeVisible();
    await expect(uma.folha).toHaveCount(0);

    const outra = await abrirFolha('Quatro séries');
    await outra.lista.getByRole('textbox', { name: 'Buscar ou criar coleção' }).fill('Força');
    await outra.lista.getByRole('option', { name: /^\+ Nova coleção “Força”/ }).click();
    await expect(outra.folha.getByRole('button', { name: /^Coleção: Força/ })).toBeVisible();
    await outra.folha.getByRole('button', { name: 'Salvar modelo' }).click();
    await expect(outra.folha).toHaveCount(0);
    expect(api.colecoes).toEqual(['Força']);
    expect(api.criadas.map((r) => [r.nome, r.pastaId])).toEqual([['Três séries', TREINO.id], ['Quatro séries', 'c0000000-0000-4000-8000-000000002309']]);
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`aquecimento gravado com descanso e RIR abre, diz o erro no campo e se limpa num toque, com Desfazer (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, largura, comAquecimentoAntigo());
    await expect(page.getByText('2 séries de aquecimento para ajustar', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Limpar aquecimentos', exact: true }).click();
    await expect(page.getByText('2 séries de aquecimento para ajustar', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Desfazer', exact: true }).last().click();
    await expect(page.getByText('2 séries de aquecimento para ajustar', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Limpar aquecimentos', exact: true }).click();
    await salvar(page);
    await expect.poll(() => api.salvos.length).toBe(1);
    const [aq, , ws] = api.salvos[0].sessoes[0].exercicios[0].series;
    expect(aq).toMatchObject({ tipo: 'WARM_UP', repsMin: 12, repsMax: 15, descansoSegundos: null, esforco: null });
    expect(ws).toMatchObject({ tipo: 'WORKING', descansoSegundos: 120, esforco: { rir: 1, rpe: null } });
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

function comAquecimentoAntigo() {
  const aq = (uid: string) => serie(uid, { tipo: 'WARM_UP', repsMin: 12, repsMax: 15, carga: carga('PERCENTUAL_WS', 40, null), descansoSegundos: 60, esforco: rir(4) });
  return { ...conteudo(dia('seg', 'Pernas', 1, [exercicio('agacha', { nome: 'Agachamento', modalidade: 'LIVRE', series: [aq('a1'), aq('a2'), serie('w', { esforco: rir(1), descansoSegundos: 120 })] })])),
    metodologia: { id: 'r0000000-0000-4000-8000-000000002312', nome: 'Metodologia fictícia', configuracao: CONFIGURACAO_PADRAO } };
}

test.describe('capturas', () => {
  for (const largura of [1280, 390]) for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`captura decisoes-editor-${largura}-${tema.toLowerCase()}`, async ({ page }) => {
      test.skip(!PASTA, 'sem CAPTURAS_PASTA');
      const foto = async (nome: string) => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(PASTA!, `${nome}-${largura}-${tema.toLowerCase()}.png`) }); };
      await abrir(page, largura, comAquecimentoAntigo(), { tema });
      await foto('aviso-aquecimento');
      await abrirExercicio(page, 'Agachamento');
      await page.getByRole('button', { name: /^Série 1( ·|,)/ }).first().click();
      await page.getByText('Aquecimento não leva descanso. Limpe o campo.').first().scrollIntoViewIfNeeded();
      await foto('erro-no-campo');
      await page.getByRole('button', { name: 'Salvar como receita de séries', exact: true }).click();
      await foto('salvar-com-colecao');
      await page.goto('/treinador/planejamento');
      await page.getByRole('button', { name: 'Organizar coleções', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Coleções de treino' })).toBeVisible();
      await foto('colecoes-de-treino');
    });
    test(`captura inserir-depois-${largura}-${tema.toLowerCase()}`, async ({ page }) => {
      test.skip(!PASTA, 'sem CAPTURAS_PASTA');
      await abrir(page, largura, quatro(), { tema });
      await abrirExercicio(page, 'Supino');
      await adicionar(page, 'Paralelas');
      await expect(page.getByText('Adicionado depois de “Supino”.', { exact: true })).toBeVisible();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(PASTA!, `inserir-depois-${largura}-${tema.toLowerCase()}.png`) });
    });
  }
});
