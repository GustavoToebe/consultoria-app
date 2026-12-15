import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Atualizacao, ConteudoDieta, ConteudoQuestionario, ConteudoTreino, Sessao, VersaoDetalhe } from '../src/api/tipos';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID as ALUNO_DO_PLANO, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';

/**
 * Chips nos atalhos da "Prescrição no envio" (`docs/planos/chips-prescricao-no-envio.md`): o mesmo chip das abas de sessão do
 * editor de treino (`ChipDaSessao`, `data-testid="chip-de-sessao"`), com ícone, dia ou horário, nome e a caixinha
 * (exercícios, kcal, itens); o chip do bloco à vista destacado (`aria-current`) acompanhando a rolagem; o clique rola até o
 * bloco; no estreito, a refeição vira "R1" com o nome inteiro na dica. Só dados fictícios.
 */

const ID = 'e0000000-0000-4000-8000-0000000000c1';
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const PASTA_ID = 'f0000000-0000-4000-8000-0000000000c1';

const MODELO: ConteudoQuestionario = {
  formato: 2, instrucoes: [],
  secoes: [{ uid: 's1', titulo: 'Rotina', perguntas: [{ id: 'obs', tipo: 'TEXTO_LONGO', rotulo: 'Quer contar mais alguma coisa ao treinador?', obrigatoria: false }] }],
};
const ATUALIZACAO: Atualizacao = {
  id: ID, pastaId: PASTA_ID, alunoId: ALUNO_ID, nomeAluno: ALUNO.nome, diasParaData: -2, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null,
  questionarioVersaoNumero: 1, questionarioVersaoId: 'q0000000-0000-4000-8000-0000000000c1', questionarioNome: 'Padrão', modelo: MODELO, versao: 1,
  dataAtualizacao: '2026-11-20', fase: 'ENVIADA', enviadaEm: '2026-11-20T12:00:00Z', feedback: null,
  respostas: { obs: 'Semana fictícia.' }, resumo: { diasComTreino: 3, mediaDiasPorSemana: 0.8, pesoAnterior: null },
};

const exercicio = (uid: string, nome: string) => ({
  uid, exercicioId: null, nome, modalidade: null, videoUrl: null, observacao: null, progressao: false, unidade: 'kg' as const,
  series: [1, 2, 3].map((n) => ({ uid: `${uid}-${n}`, tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: null, esforco: null, descansoSegundos: 90 })),
});
const dia = (uid: string, diaSemana: number, nome: string, tipo: Sessao['tipo'], quantos: number) => ({
  uid, nome, diaSemana, tipo, frequenciaSemanal: null, observacao: null, cardio: null, grupos: [],
  exercicios: Array.from({ length: quantos }, (_, i) => exercicio(`${uid}e${i}`, `Exercício fictício ${uid} ${i + 1}`)),
});
const TREINO: ConteudoTreino = {
  objetivo: null, orientacoes: null,
  sessoes: [
    dia('s1', 1, 'Upper: A1', 'TREINO', 6), dia('s2', 2, 'Lower: B1', 'TREINO', 5), dia('s3', 3, 'Upper: A2', 'TREINO', 6),
    dia('s4', 4, 'Lower: B2', 'TREINO', 5), dia('s7', 7, 'Domingo', 'DESCANSO', 0),
  ],
};
const item = (uid: string, nome: string, kcal: number) => ({ uid, alimentoId: null, nome, quantidade: 100, unidade: 'g' as const, kcal, proteina: 10, carboidrato: 20, gordura: 5, manual: true });
const refeicao = (i: number, nome: string, horario: string | null) => ({
  uid: `r${i}`, nome, horario, observacao: null,
  opcoes: [{ uid: `o${i}`, rotulo: 'A', itens: [1, 2, 3].map((k) => item(`r${i}i${k}`, `Alimento fictício ${i}.${k}`, 100 + k * 10 + i)) }],
});
const DIETA: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [],
  // A 3ª sem nome: o chip diz "Refeição 3".
  refeicoes: [refeicao(1, 'Café da manhã', '07:00'), refeicao(2, 'Almoço', '12:30'), refeicao(3, '', null), refeicao(4, 'Jantar', '20:00'), refeicao(5, 'Ceia', '22:30')],
  suplementacao: [
    { uid: 'p1', nome: 'Creatina fictícia', dose: '5 g', horario: 'Depois do treino', observacao: '', link: null },
    { uid: 'p2', nome: 'Vitamina fictícia', dose: '1 cápsula', horario: 'Depois do treino', observacao: '', link: null },
    { uid: 'p3', nome: 'Proteína fictícia', dose: '30 g', horario: 'Primeira refeição', observacao: '', link: null },
  ],
  ergogenicos: [],
};
const versao = <C,>(planoId: string, conteudo: C, titulo: string): VersaoDetalhe<C> => ({
  id: `v-${planoId}`, planoId, numero: 2, titulo, inicio: '2026-10-24', fim: '2026-11-20', publicadoEm: '2026-10-24T10:00:00Z', conteudo,
});

async function abrir(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: 800 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER', 'TREINO_LER', 'DIETA_LER'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /atualizacoes/${ID}`]: { corpo: ATUALIZACAO },
    [`GET /alunos/${ALUNO_ID}/atualizacoes`]: { corpo: [ATUALIZACAO] },
    [`GET /atualizacoes/${ID}/prescricao/treino`]: { corpo: { referencia: ATUALIZACAO.enviadaEm, versao: versao('t1', TREINO, 'Treino fictício') } },
    [`GET /atualizacoes/${ID}/prescricao/dieta`]: { corpo: { referencia: ATUALIZACAO.enviadaEm, versao: versao('d1', DIETA, 'Dieta fictícia') } },
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: ALUNO.nome } },
    [`GET /alunos/${ALUNO_ID}/atualizacoes/evolucao`]: { corpo: { limite: 6, atualizacoes: 1, series: [] } },
    [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/avaliacoes-fisicas`]: { corpo: [] },
  });
  await page.goto(`/treinador/atualizacoes/${ID}?aba=prescricao`);
  await expect(page.getByText('Treino fictício · versão 2', { exact: true })).toBeVisible();
  return api;
}

const grupo = (page: Page, nome: string) => page.getByRole('group', { name: nome, exact: true });
const chips = (page: Page, nome: string) => grupo(page, nome).getByTestId('chip-de-sessao');
const destacado = (page: Page, nome: string) => grupo(page, nome).locator('[aria-current="location"]');

/** O desenho do chip (o que o faz "o mesmo chip"): raio, borda, altura mínima, fonte do nome e a caixinha. */
const desenhoDoChip = (chip: Locator) => chip.evaluate((el) => {
  const s = getComputedStyle(el);
  const textos = [...el.querySelectorAll('*')].filter((n) => n.children.length === 0 && n.textContent?.trim());
  const nome = textos.find((n) => getComputedStyle(n).fontWeight === '600') ?? textos[0];
  return {
    raio: s.borderTopLeftRadius, borda: s.borderTopWidth, altura: s.minHeight, direcao: s.flexDirection, vao: s.columnGap,
    fonteDoNome: nome ? getComputedStyle(nome).fontSize : null, icone: el.querySelector('svg') !== null,
  };
});

/**
 * Rola a caixa que rola o painel até o topo do bloco passar 10 px da linha dos atalhos (grudada no PC) ou, no celular, onde
 * eles já saíram da vista, logo abaixo da barra do app (80). Duas vezes: no celular a linha sai do lugar na primeira.
 */
const rolarAteLogoAbaixoDosAtalhos = (cabecalho: Locator, nomeDoGrupo: string) => cabecalho.evaluate((el, nome) => {
  let caixa = el.parentElement;
  while (caixa && !(/(auto|scroll)/.test(getComputedStyle(caixa).overflowY) && caixa.scrollHeight > caixa.clientHeight)) caixa = caixa.parentElement;
  const alvo = caixa ?? document.scrollingElement!;
  const faixa = document.querySelector(`[aria-label="${nome}"]`)!.closest('[data-testid="faixa-rolavel"]')!;
  for (let i = 0; i < 2; i++) alvo.scrollTop += el.getBoundingClientRect().top - Math.max(faixa.getBoundingClientRect().bottom, 80) + 10;
}, nomeDoGrupo);

/** O chip inteiro na largura da faixa que rola, fora das setas das pontas (44 px), com 5 de folga do anel de foco. */
const chipNaFaixa = (chip: Locator) => chip.evaluate((el) => {
  const area = el.closest('[data-testid="faixa-rolavel"]')!;
  const faixa = area.getBoundingClientRect();
  const seta = (lado: string) => (area.querySelector(`[data-testid="seta-${lado}"]`) ? 44 : 0);
  const c = el.getBoundingClientRect();
  return c.left >= faixa.left + seta('esquerda') - 5 && c.right <= faixa.right - seta('direita') + 5;
});

/** Os três temas do pedido: o chip do painel tem as cores do chip do editor (os mesmos tokens) em cada um. */
const TEMAS = [{ nome: 'claro', tema: 'CLARO' }, { nome: 'escuro', tema: 'ESCURO' }, { nome: 'areia', tema: 'AREIA' }];
const cores = (chip: Locator) => chip.evaluate((el) => {
  const s = getComputedStyle(el);
  return { fundo: s.backgroundColor, borda: s.borderTopColor };
});

for (const { nome, tema } of TEMAS) {
  test(`os atalhos usam o mesmo chip das abas de sessão do editor de treino (${nome})`, async ({ page }) => {
    await page.addInitScript(([id, valor]) => localStorage.setItem(`treinos:${id}:preferencias`, valor), [TREINADOR.id, JSON.stringify({ tema })]);
    await page.setViewportSize({ width: 1280, height: 800 });
    await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
      [`GET /alunos/${ALUNO_DO_PLANO}`]: { corpo: { id: ALUNO_DO_PLANO, nome: 'Aluna Fictícia' } },
      [`GET /alunos/${ALUNO_DO_PLANO}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      'GET /exercicios': { corpo: BIBLIOTECA },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, planoDetalhe(false)),
    });
    await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
    const abas = page.getByRole('tablist', { name: 'Sessões do plano' });
    await expect(abas.getByRole('tab').first()).toBeVisible();
    // Toda aba de sessão do editor é o chip, e o desenho e as cores dele são os dos atalhos da prescrição.
    await expect(abas.getByTestId('chip-de-sessao')).toHaveCount(await abas.getByRole('tab').count());
    const inativoNoEditor = abas.locator('[data-testid="chip-de-sessao"][aria-selected="false"]').first();
    const doEditor = await desenhoDoChip(inativoNoEditor);
    const [inativoDoEditor, ativoDoEditor] = [await cores(inativoNoEditor), await cores(abas.locator('[aria-selected="true"]'))];

    await abrir(page, 1280);
    const dias = chips(page, 'Ir para o dia');
    const doPainel = await desenhoDoChip(dias.nth(1));
    expect(doPainel).toEqual(doEditor);
    expect(doPainel.icone).toBe(true);
    expect(await cores(dias.nth(1))).toEqual(inativoDoEditor);
    expect(await cores(destacado(page, 'Ir para o dia'))).toEqual(ativoDoEditor);
  });
}

/**
 * Passo 4 (15/12): quando os chips completos não cabem todos na faixa (medidos, sem largura fixa), todos viram compactos
 * juntos: ícone, dia curto e a contagem na caixinha ("Qui" e o 5), o nome da sessão na dica e no nome acessível.
 */
const nomesDosDias = ['Upper: A1', 'Lower: B1', 'Upper: A2', 'Lower: B2'];

test('treino: completo em 2560 (ícone, dia, nome e a contagem); estreitar compacta todos e alargar volta', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 2560);
  const dias = chips(page, 'Ir para o dia');
  await expect(dias).toHaveCount(5);
  // Dia curto, nome e quantos exercícios, cada um no seu lugar (o dia em texto de apoio, o número na caixinha).
  const segunda = dias.nth(0);
  for (const t of ['Seg', 'Upper: A1', '6']) await expect(segunda.getByText(t, { exact: true })).toBeVisible();
  await expect(dias.nth(1).getByText('Lower: B1', { exact: true })).toBeVisible();
  await expect(dias.nth(1).getByText('5', { exact: true })).toBeVisible();
  await expect(segunda).toHaveAttribute('title', 'Segunda · Upper: A1');
  await expect(segunda).toHaveAccessibleName('Seg, ir para Segunda · Upper: A1');
  // Cabem: sem seta na faixa.
  await expect(page.locator('[data-testid="faixa-rolavel"]', { has: grupo(page, 'Ir para o dia') }).getByTestId('seta-direita')).toHaveCount(0);
  // O descanso: o dia, o nome do tipo, sem contagem e em texto apagado.
  const domingo = dias.nth(4);
  await expect(domingo.getByText('Dom', { exact: true })).toBeVisible();
  await expect(domingo).not.toContainText(/\d/);
  const corDoNome = (chip: Locator, nome: string) => chip.getByText(nome, { exact: true }).evaluate((e) => getComputedStyle(e).color);
  expect(await corDoNome(domingo, 'Dom')).not.toBe(await corDoNome(dias.nth(1), 'Lower: B1'));
  await expect(segunda.locator('svg')).toHaveCount(1);
  await expect(domingo.locator('svg')).toHaveCount(1);

  // A troca é pela medida, nas duas direções: estreitar compacta todos de uma vez, alargar volta ao completo.
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const [i, nome] of nomesDosDias.entries()) await expect(dias.nth(i)).not.toContainText(nome);
  await expect(dias.nth(3).getByText('Qui', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 2560, height: 800 });
  for (const [i, nome] of nomesDosDias.entries()) await expect(dias.nth(i).getByText(nome, { exact: true })).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  test(`treino: compacto quando os completos não cabem: ícone, dia e a contagem; o nome na dica e no nome acessível (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    const dias = chips(page, 'Ir para o dia');
    await expect(dias).toHaveCount(5);
    // Todos compactos juntos: nenhum chip mostra o nome da sessão.
    for (const [i, nome] of nomesDosDias.entries()) await expect(dias.nth(i)).not.toContainText(nome);
    // "Qua · 6" e "Qui · 5": o dia e o número na caixinha, o nome inteiro na dica e no nome acessível.
    const quarta = dias.nth(2);
    for (const t of ['Qua', '6']) await expect(quarta.getByText(t, { exact: true })).toBeVisible();
    const quinta = dias.nth(3);
    for (const t of ['Qui', '5']) await expect(quinta.getByText(t, { exact: true })).toBeVisible();
    await expect(quinta).toHaveText('Qui5');
    await expect(quinta).toHaveAttribute('title', 'Quinta · Lower: B2');
    await expect(quinta).toHaveAccessibleName('Qui, ir para Quinta · Lower: B2');
    await expect(quinta.locator('svg')).toHaveCount(1);
    // O descanso continua sem número, só o dia e o ícone.
    const domingo = dias.nth(4);
    await expect(domingo).toHaveText('Dom');
    await expect(domingo.locator('svg')).toHaveCount(1);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`treino: o destaque acompanha a rolagem e o clique rola até o bloco (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    const dias = chips(page, 'Ir para o dia');
    const atual = destacado(page, 'Ir para o dia');
    await expect(atual).toHaveCount(1);
    await expect(atual).toHaveAccessibleName(/^Seg,/);
    const fundo = (l: Locator) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
    expect(await fundo(dias.nth(0))).not.toBe(await fundo(dias.nth(1)));

    // Rolando a página (não pelo atalho): a terceira (Upper: A2) passa a ser a destacada, e voltando, a segunda.
    await rolarAteLogoAbaixoDosAtalhos(page.getByRole('button', { name: /^Quarta · Upper: A2, / }), 'Ir para o dia');
    await expect(atual).toHaveAccessibleName(/^Qua,/);
    await rolarAteLogoAbaixoDosAtalhos(page.getByRole('button', { name: /^Terça · Lower: B1, / }), 'Ir para o dia');
    await expect(atual).toHaveAccessibleName(/^Ter,/);
    // Rolando à mão até o fim da página: o último dia (que não chega à linha dos atalhos) fica destacado.
    await page.getByTestId('dia-de-folga').evaluate((el) => {
      let caixa = el.parentElement;
      while (caixa && !(/(auto|scroll)/.test(getComputedStyle(caixa).overflowY) && caixa.scrollHeight > caixa.clientHeight)) caixa = caixa.parentElement;
      const alvo = caixa ?? document.scrollingElement!;
      alvo.scrollTop = alvo.scrollHeight;
    });
    await expect(atual).toHaveAccessibleName(/^Dom,/);
    await rolarAteLogoAbaixoDosAtalhos(page.getByRole('button', { name: /^Terça · Lower: B1, / }), 'Ir para o dia');
    await expect(atual).toHaveAccessibleName(/^Ter,/);

    // O clique rola até o bloco e o destaca, também o último, que não chega ao topo.
    const ultimoBloco = page.getByTestId('dia-de-folga');
    await dias.nth(4).click();
    await expect(ultimoBloco).toBeInViewport();
    await expect(atual).toHaveAccessibleName(/^Dom,/);
    // O chip destacado entra na vista da faixa (no celular os cinco não cabem; a faixa rola na horizontal até ele).
    await expect.poll(() => chipNaFaixa(dias.nth(4))).toBe(true);
    await dias.nth(2).click();
    await expect(page.getByText('Exercício fictício s3 1', { exact: true })).toBeInViewport();
    await expect(atual).toHaveAccessibleName(/^Qua,/);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`dieta: chip com horário, nome e kcal; "R1" no estreito com o nome na dica; momentos dos suplementos (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    await page.getByRole('tab', { name: /^Dieta/ }).click();
    const refeicoes = chips(page, 'Ir para a refeição');
    await expect(refeicoes).toHaveCount(5);
    const cafe = refeicoes.nth(0);
    // Café da manhã: 111 + 121 + 131 kcal na opção A.
    await expect(cafe.getByText('363', { exact: true })).toBeVisible();
    await expect(cafe).toHaveAttribute('title', 'Café da manhã');
    await expect(cafe).toHaveAccessibleName('R1, ir para Café da manhã');
    if (largura === 390) {
      await expect(cafe.getByText('R1', { exact: true })).toBeVisible();
      await expect(cafe).not.toContainText('07:00');
      await expect(cafe).not.toContainText('Café da manhã');
      await expect(refeicoes.nth(2).getByText('R3', { exact: true })).toBeVisible();
    } else {
      for (const t of ['07:00', 'Café da manhã']) await expect(cafe.getByText(t, { exact: true })).toBeVisible();
      // Sem nome, "Refeição N"; sem horário, só o nome.
      await expect(refeicoes.nth(2).getByText('Refeição 3', { exact: true })).toBeVisible();
      await expect(refeicoes.nth(2)).not.toContainText(':');
    }
    await expect(refeicoes.nth(2)).toHaveAttribute('title', 'Refeição 3');
    // O clique rola até a refeição e a destaca.
    await refeicoes.nth(4).click();
    await expect(page.getByText('Alimento fictício 5.1', { exact: true })).toBeInViewport();
    await expect(destacado(page, 'Ir para a refeição')).toHaveAccessibleName('R5, ir para Ceia');

    // Suplementos: um chip por momento, com quantos itens; sem o ícone de recolher (os momentos não recolhem).
    await page.getByRole('tab', { name: /^Suplementos/ }).click();
    const momentos = chips(page, 'Ir para o momento');
    await expect(momentos).toHaveCount(2);
    await expect(momentos.nth(0).getByText('Depois do treino', { exact: true })).toBeVisible();
    await expect(momentos.nth(0).getByText('2', { exact: true })).toBeVisible();
    await expect(momentos.nth(1).getByText('1', { exact: true })).toBeVisible();
    await expect(page.getByTestId('recolher-todos')).toHaveCount(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
