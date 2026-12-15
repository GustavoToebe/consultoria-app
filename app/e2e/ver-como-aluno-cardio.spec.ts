import { expect, test, type Page } from '@playwright/test';

import type { ConteudoTreino, PlanoDetalhe, PlanoResumo } from '../src/api/tipos';
import { exercicio, serie, sessao as sessaoDeTreino } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { padraoDoProtocolo } from '../src/dominio/cardio';
import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Cardio no "Ver como o aluno" (hotfix 15/12): a lista do dia mostrava só o primeiro bloco. Contínuo e intervalado no mesmo
 * exercício, vários de cada, bloco só com duração e cardio junto de musculação. Só dados fictícios.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const TREINO_ID = 'p0000000-0000-4000-8000-0000000000a1';

function resumo(id: string, titulo: string): PlanoResumo {
  return {
    id, alunoId: ALUNO_ID, pastaId: null, titulo, inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 3,
  };
}

const CONTINUO = { duracaoMin: 30, distanciaKm: 5, ritmo: '5:30', zona: 2, intervalos: null, modo: 'CONTINUO' as const };
const SO_DURACAO = { duracaoMin: 20, distanciaKm: null, ritmo: null, zona: null, intervalos: null, modo: 'CONTINUO' as const };
const BLOCOS = [CONTINUO, padraoDoProtocolo('SIT'), SO_DURACAO, padraoDoProtocolo('SIT')];
const LINHA_CONTINUO = 'Contínuo · 30 min · 5 km · 5:30 · Zona 2';
const LINHA_SIT = 'SIT · 6 × 30 s all-out / 3 min · ~25 min';
const TREINO: PlanoDetalhe<ConteudoTreino> = {
  plano: resumo(TREINO_ID, 'Treino de teste'),
  rascunho: {
    objetivo: null,
    orientacoes: null,
    sessoes: [
      sessaoDeTreino('sa', [
        exercicio('supino', { nome: 'Supino', modalidade: 'BARRA', series: [serie('m1'), serie('m2')] }),
        exercicio('corrida', { nome: 'Corrida', modalidade: 'CARDIO', unidade: 'nenhuma', observacao: 'Respire pelo nariz',
          series: BLOCOS.map((c, n) => serie('b' + n, { tipo: null, repsMin: null, repsMax: null, carga: null, cardio: c })) }),
      ], [], { nome: 'Cardio e força' }),
    ],
  },
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000a1', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
};

/** Sessão do treinador com o tema escolhido e as rotas que os editores leem ao abrir. */
async function abrirApi(page: Page, tema: 'CLARO' | 'ESCURO', extra: RespostasApi) {
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR', 'MODELO_LER', 'MODELO_ALTERAR'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluno Teste' } },
    // O editor em duas colunas (1280) mostra a foto do aluno; sem foto a API responde 404.
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: [] },
    'GET /alimentos': { corpo: [] },
    // O ponto de Interessados no menu lateral.
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...extra,
  });
}


for (const largura of [390, 1280]) {
  test(`cardio na lista do dia e na tela do exercício, com todos os blocos (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await abrirApi(page, 'CLARO', { [`GET /planos-treino/${TREINO_ID}`]: { corpo: TREINO } });
    await page.goto(`/treinador/treinos/${TREINO_ID}/editar`);
    await page.getByRole('button', { name: 'Ver como o aluno' }).click();
    const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await expect(folha).toBeVisible();
    await folha.getByRole('button', { name: /Cardio e força/ }).first().click();

    // Lista do dia: o cartão da corrida diz os quatro blocos, na ordem; o do supino não ganha linha de cardio.
    const corrida = folha.getByRole('link', { name: /Corrida/ });
    await expect(corrida.getByText(LINHA_CONTINUO, { exact: true })).toHaveCount(1);
    await expect(corrida.getByText(LINHA_SIT, { exact: true })).toHaveCount(2);
    await expect(corrida.getByText('Contínuo · 20 min', { exact: true })).toHaveCount(1);
    const texto = await corrida.innerText();
    expect(texto.indexOf(LINHA_CONTINUO)).toBeLessThan(texto.indexOf(LINHA_SIT));
    expect(texto.indexOf(LINHA_SIT)).toBeLessThan(texto.indexOf('Contínuo · 20 min'));
    expect(texto).not.toContain('—');
    await expect(folha.getByRole('link', { name: /Supino/ }).getByText(/SIT|Contínuo/)).toHaveCount(0);

    // Tela do exercício: nome, os quatro blocos em ordem, o resumo, as instruções e nenhum campo vazio.
    await corrida.click();
    for (const titulo of ['Bloco 1 · Contínuo', 'Bloco 2 · SIT', 'Bloco 3 · Contínuo', 'Bloco 4 · SIT']) await expect(folha.getByText(titulo, { exact: true })).toBeVisible();
    await expect(folha.getByText('30 min · 5 km · 5:30 · Zona 2', { exact: true })).toBeVisible();
    await expect(folha.getByText('6 × 30 s all-out / 3 min · ~25 min', { exact: true })).toHaveCount(2);
    // Sanfona (15/12): o aquecimento e o desaquecimento ficam no bloco aberto; os fechados dizem só o resumo. Abre os dois SIT, um de cada vez.
    const aquecimento = folha.getByText('Aquecimento 4 min · Desaquecimento 3 min', { exact: true });
    await expect(aquecimento).toHaveCount(0);
    await folha.getByRole('button', { name: /Bloco 2 · SIT/ }).click();
    await expect(aquecimento).toHaveCount(1);
    await folha.getByRole('button', { name: /Bloco 4 · SIT/ }).click();
    await expect(aquecimento).toHaveCount(1);
    await expect(folha.getByText('Respire pelo nariz', { exact: true })).toBeVisible();
    expect(await folha.innerText()).not.toMatch(/Zona —|— km|— min/);
  });
}
