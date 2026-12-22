import { expect, test, type Page } from '@playwright/test';

import type { ConteudoTreino } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { linhaDaSerie } from './linhaDaSerie';

/**
 * Descanso no editor de treino (F3, `docs/planos/descanso-01-12.md`; reuniões de 28 e 30/11): treino colado sem descanso
 * nas séries comuns é válido (R1128-C19; o cluster continua exigindo, regra de 27/11), publica com o aviso do plano sem
 * dia de descanso com cara de aviso (R1130-C16), e o descanso preenchido pode ser limpo (R1128-C18) sem o indicador da
 * esquerda nem o cartão do Validar ficarem velhos (R1128-C20). Só dados fictícios.
 */

const TEXTO = ['TREINO A - PERNAS', '', 'Agachamento livre', '3x8 - WS', '', 'Leg press 45', '3x10 a 12 - WS'].join('\n');
const AVISO_SEM_DIA_DE_DESCANSO = 'Nenhuma sessão da semana é de Descanso ou Descanso ativo. É só um aviso: dá para publicar assim.';

async function abrir(page: Page) {
  let rascunho: ConteudoTreino | null = null;
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /importacoes/assistidas/apelidos': { corpo: [] },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => {
      const d = planoDetalhe(false);
      return json(route, { ...d, rascunho: { ...d.rascunho, sessoes: [] } });
    },
    [`PUT /planos-treino/${PLANO_ID}/rascunho`]: (p, route) => {
      const d = planoDetalhe(false);
      rascunho = (p.corpo as { conteudo: ConteudoTreino }).conteudo;
      return json(route, { ...d, plano: { ...d.plano, versao: 2 }, rascunho });
    },
    // O servidor só avisa do plano sem dia de descanso (`ValidadorTreino`), no Validar e no publicar; confirmando, publica.
    [`POST /planos-treino/${PLANO_ID}/validar`]: { corpo: { erros: [], avisos: [{ caminho: 'sessoes', mensagem: AVISO_SEM_DIA_DE_DESCANSO }] } },
    [`POST /planos-treino/${PLANO_ID}/publicar`]: (p, route) => {
      const d = planoDetalhe(false);
      if ((p.corpo as { confirmarAvisos?: boolean }).confirmarAvisos) {
        return json(route, { ...d, rascunho, plano: { ...d.plano, versao: 3, versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z' } });
      }
      const e = erroApi(422, 'Confira os avisos antes de publicar. Nada foi publicado.', 'CONFIRMAR_AVISOS', [{ field: 'sessoes', message: AVISO_SEM_DIA_DE_DESCANSO }]);
      return json(route, e.corpo, e.status);
    },
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
  // Os totais da linha "Sessões" em selos (10/12).
  for (const t of ['0 sessões', '0 exercícios', '0 séries']) await expect(page.getByText(t, { exact: true })).toBeVisible();
  return { api, rascunho: () => rascunho };
}

const semFaltaODescanso = async (page: Page) => {
  await expect(page.getByText(/Falta o descanso/)).toHaveCount(0);
  await expect(page.getByText('Defina o descanso. Sem ele, o aluno não tem o timer entre as séries.')).toHaveCount(0);
};
const item = (page: Page, nome: string) => page.getByRole('button', { name: new RegExp(`^Exercício 1 de 2: ${nome}`) });
const descanso = (page: Page, valor: string) => page.getByRole('button', { name: `Descanso: ${valor}. Escolher.`, exact: true });

test('treino colado sem descanso: sem "Falta o descanso", publica com o aviso âmbar e o descanso preenche e limpa (1280px)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  const { api, rascunho } = await abrir(page);

  await page.getByRole('button', { name: 'Trazer pronto', exact: true }).first().click();
  await page.getByRole('textbox', { name: 'Texto do treino', exact: true }).fill(TEXTO);
  await page.getByRole('button', { name: 'Conferir', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
  // Os totais da linha "Sessões" agora são selos separados (10/12).
  for (const t of ['1 sessão', '2 exercícios']) await expect(page.getByText(t, { exact: true }).first()).toBeVisible();

  // R1128-C19: nenhuma pendência por descanso; validado (10/12: abre com "Validar"), o botão de estado diz que dá para publicar.
  await page.getByRole('button', { name: 'Validar', exact: true }).click();
  await expect(page.getByText('Pronto para publicar', { exact: true }).first()).toBeVisible();
  await semFaltaODescanso(page);
  await expect(item(page, 'Agachamento livre')).toHaveAccessibleName(/^Exercício 1 de 2: Agachamento livre\. /);

  // R1130-C16: o aviso do plano sem dia de descanso vem como aviso (selo "Aviso", nunca "Erro") e não impede publicar.
  await page.getByRole('button', { name: 'Publicar treino', exact: true }).click();
  await page.getByRole('dialog', { name: 'Publicar treino' }).getByRole('button', { name: 'Publicar agora' }).click();
  const painel = page.getByRole('alertdialog', { name: 'Publicar com avisos?' });
  await expect(painel.getByText(AVISO_SEM_DIA_DE_DESCANSO)).toBeVisible();
  await expect(painel.getByText('Aviso', { exact: true })).toBeVisible();
  await expect(painel.getByText('Erro', { exact: true })).toHaveCount(0);
  await painel.getByRole('button', { name: 'Publicar mesmo assim' }).click();
  await expect(page.getByText('Publicado v1. O aluno já vê esta versão.')).toBeVisible();
  // A importação não inventou descanso: foi publicado vazio.
  const series = rascunho()!.sessoes.flatMap((s) => s.exercicios.flatMap((e) => e.series));
  expect(series.length).toBe(6);
  expect(series.every((s) => s.descansoSegundos == null)).toBe(true);
  expect(api.pedidos.filter((p) => p.caminho.endsWith('/publicar')).map((p) => (p.corpo as { confirmarAvisos: boolean }).confirmarAvisos)).toEqual([false, true]);

  // R1128-C18 e C20: preencher e limpar o descanso; o indicador da esquerda e o selo acompanham.
  await item(page, 'Agachamento livre').click();
  const serie = linhaDaSerie(page, /^Série 1 · WS/);
  if ((await serie.getAttribute('aria-selected')) !== 'true' && (await serie.getAttribute('aria-expanded')) !== 'true') await serie.click();
  await descanso(page, 'Nenhum').click();
  await page.getByRole('option', { name: '90 s', exact: true }).click();
  await expect(descanso(page, '90 s')).toBeVisible();
  await expect(item(page, 'Agachamento livre')).toHaveAccessibleName(/^Exercício 1 de 2: Agachamento livre\. 3 séries · 3 WS · 90 s$/);
  await semFaltaODescanso(page);

  await descanso(page, '90 s').click();
  await page.getByRole('option', { name: 'Nenhum', exact: true }).click();
  await expect(descanso(page, 'Nenhum')).toBeVisible();
  await expect(item(page, 'Agachamento livre')).toHaveAccessibleName(/^Exercício 1 de 2: Agachamento livre\. 3 séries · 3 WS$/);
  await semFaltaODescanso(page);
  await expect(page.getByText('Pronto para publicar', { exact: true }).first()).toBeVisible();

  // Limpo é nulo (não 0): é o que vai ao rascunho.
  const puts = () => api.pedidos.filter((p) => p.metodo === 'PUT').length;
  const antes = puts();
  await page.getByRole('button', { name: 'Salvar rascunho' }).click();
  await expect.poll(puts).toBe(antes + 1);
  expect(rascunho()!.sessoes[0].exercicios[0].series.map((s) => s.descansoSegundos)).toEqual([null, null, null]);
  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('cluster sem descanso acusa e some ao preencher; o cartão do Validar não fica velho depois de editar (1280px)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  // O plano do inspetor com o descanso do cluster (Crucifixo) vazio; as demais séries como estão.
  const comClusterVazio = () => {
    const d = planoDetalhe(false);
    const cruc = d.rascunho.sessoes[0].exercicios.find((e) => e.uid === 'crucifixo')!;
    cruc.series = cruc.series.map((s) => ({ ...s, descansoSegundos: null }));
    return d;
  };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /importacoes/assistidas/apelidos': { corpo: [] },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, comClusterVazio()),
    [`PUT /planos-treino/${PLANO_ID}/rascunho`]: (p, route) => json(route, { ...comClusterVazio(), rascunho: (p.corpo as { conteudo: ConteudoTreino }).conteudo }),
    // Um aviso que a validação local não dá: só o servidor o conhece (o cartão tem de largar dele ao editar).
    [`POST /planos-treino/${PLANO_ID}/validar`]: { corpo: { erros: [], avisos: [{ caminho: 'sessoes[0].exercicios[0].exercicioId', mensagem: 'Exercício arquivado na biblioteca.' }] } },
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();

  // Regra de 27/11 (mantida em 01/12): só o cluster sem descanso acusa, no item e no selo das Sessões.
  const crucifixo = page.getByRole('button', { name: /^Exercício 3 de 7: Crucifixo na máquina/ });
  await expect(crucifixo).toHaveAccessibleName(/^Exercício 3 de 7: Crucifixo na máquina, Falta o descanso\. /);
  await expect(page.getByRole('button', { name: /^Exercício \d de 7: .*, Falta o descanso\./ })).toHaveCount(1);
  // Validar (10/12, como na dieta): o cartão traz o aviso do servidor e o topo passa ao botão de estado, que diz o ponto.
  await page.getByRole('button', { name: 'Validar', exact: true }).click();
  await expect(page.getByText('Exercício arquivado na biblioteca.')).toBeVisible();
  await expect(page.getByRole('button', { name: '1 ponto para revisar · Validar · Ir à primeira pendência' })).toBeVisible();

  // Preencher o descanso do cluster tira o selo do item e o ponto (C20); o cartão volta à validação local (editou).
  await crucifixo.click();
  const serie = linhaDaSerie(page, /^Série 1 · WS/);
  if ((await serie.getAttribute('aria-selected')) !== 'true' && (await serie.getAttribute('aria-expanded')) !== 'true') await serie.click();
  await expect(page.getByText('Defina o descanso. Sem ele, o aluno não tem o timer entre as séries.')).toBeVisible();
  await descanso(page, 'Nenhum').click();
  await page.getByRole('option', { name: '90 s', exact: true }).click();
  await expect(descanso(page, '90 s')).toBeVisible();
  await expect(crucifixo).toHaveAccessibleName(/^Exercício 3 de 7: Crucifixo na máquina\. /);
  await expect(page.getByText('Defina o descanso. Sem ele, o aluno não tem o timer entre as séries.')).toHaveCount(0);
  await expect(page.getByText('Pronto para publicar', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Exercício arquivado na biblioteca.')).toHaveCount(0);

  // Limpar ("Nenhum") volta a acusar o cluster.
  await descanso(page, '90 s').click();
  await page.getByRole('option', { name: 'Nenhum', exact: true }).click();
  await expect(crucifixo).toHaveAccessibleName(/^Exercício 3 de 7: Crucifixo na máquina, Falta o descanso\. /);
  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});
