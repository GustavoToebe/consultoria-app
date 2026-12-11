import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

import type { ConteudoTreino, Receita } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, conteudoDoPlano, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';

/**
 * Prancha da T-005a de 01/12 (`docs/planos/editores-planejamento-01-12.md`, D7): o cabeçalho com "Ver como o aluno" e a
 * prévia aberta no editor do treino do aluno (com a série aberta), na Semana de treino, no Dia de treino e na Receita de
 * séries do Planejamento, em 1920 e 390, escuro e claro. Roda também contra a versão antiga (o "antes"): lá o botão não
 * existe nos modelos, então a prévia só é capturada se o botão existir; a série aberta é capturada à parte
 * (`previa-aluno-serie-…`), com a Prévia interna no antes. Só roda com `CAPTURAS_PASTA=<pasta>`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const SEMANA_ID = 'r0000000-0000-4000-8000-0000000000f1';
const DIA_ID = 'r0000000-0000-4000-8000-0000000000f2';
const RECEITA_ID = 'r0000000-0000-4000-8000-0000000000f3';

const conteudo = conteudoDoPlano(false);
const receita = (id: string, tipo: Receita['tipo'], nome: string, c: unknown): Receita =>
  ({ id, tipo, origem: 'CONSULTORIA', nome, descricao: null, conteudo: c, ordem: 0, pastaId: null, versao: 1 });
const MODELOS: Record<string, Receita> = {
  semana: receita(SEMANA_ID, 'PLANO_TREINO', 'Semana fictícia ABC', conteudo),
  dia: receita(DIA_ID, 'SESSAO_TREINO', 'Dia fictício de peito', { ...conteudo, sessoes: [conteudo.sessoes[0]] } satisfies ConteudoTreino),
  receita: receita(RECEITA_ID, 'SERIES', 'Pirâmide fictícia', { series: conteudo.sessoes[0].exercicios[0].series.map(({ uid: _uid, ...s }) => s) }),
};

const TELAS = ['aluno', 'semana', 'dia', 'receita'] as const;
const LARGURAS = [1920, 390] as const;
const TEMAS = ['escuro', 'claro'] as const;

async function abrir(page: Page, tela: (typeof TELAS)[number]) {
  const comuns = {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': { corpo: [] },
  };
  if (tela === 'aluno') {
    await simularApi(page, {
      ...comuns,
      [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
      [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, planoDetalhe(false)),
    });
    await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
  } else {
    const modelo = MODELOS[tela];
    await simularApi(page, { ...comuns, [`GET /receitas/${modelo.id}`]: (_p, route) => json(route, modelo) });
    await page.goto(`/treinador/planejamento/modelo/${modelo.id}/editar`);
  }
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
}

/** Abre a WS do supino (no celular, o exercício antes). */
async function abrirSerie(page: Page) {
  const linha = page.getByRole('group', { name: 'Blocos do exercício' }).getByRole('button', { name: /^Série 2 · WS/ });
  if (!(await linha.isVisible())) await page.getByRole('button', { name: /^(Exercício 1 de 7: |Editar )Supino reto com barra/ }).first().click();
  await linha.click();
  await expect(page.getByRole('button', { name: /^Tipo da série: WS/ })).toBeVisible();
}

for (const tela of TELAS) for (const largura of LARGURAS) for (const tema of TEMAS) {
  test(`captura previa-${tela}-${largura}-${tema}`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    const destino = (parte: string) => path.join(PASTA ?? '', `previa-${tela}-${parte}-${largura}-${tema}.png`);
    await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1080 });
    // "Sempre aberta": no antes, a Prévia interna da série aparece em toda largura (é o que sai).
    await page.addInitScript(([u, t]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema: t, previaNoEditor: 'SEMPRE_ABERTA' })),
      [TREINADOR.id, tema === 'escuro' ? 'ESCURO' : 'CLARO'] as const);
    await abrir(page, tela);
    await page.waitForTimeout(400);
    await page.screenshot({ path: destino('cabecalho') });

    if (tela === 'aluno' || tela === 'receita') {
      if (tela === 'aluno') await abrirSerie(page);
      await page.waitForTimeout(300);
      await page.screenshot({ path: destino('serie') });
    }

    const botao = page.getByRole('button', { name: 'Ver como o aluno', exact: true });
    if (!(await botao.count())) return;
    await botao.first().click();
    const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await expect(folha).toBeVisible();
    // No treino do aluno, o caminho até as séries: o dia e o exercício (a semana abre nas divisões; o dia, na sessão; a
    // receita, nas séries).
    if (tela === 'aluno') {
      await folha.getByRole('button', { name: /Peito e tríceps/ }).first().click();
      await folha.getByRole('link', { name: /Supino reto com barra/ }).first().click();
      await expect(folha.getByText(/Exercício 1 de 7/)).toBeVisible();
    }
    await page.waitForTimeout(400);
    await page.screenshot({ path: destino('aberta') });
  });
}
