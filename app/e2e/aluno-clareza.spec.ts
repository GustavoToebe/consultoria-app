import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, RegistroEnvio, RegistroPeso, SessoesConcluidasResponse, VersaoDetalhe } from '../src/api/tipos';
import { fixarHoje, sessaoComTopSetEBackOff, sessaoDeAluno, sessaoDeAlunoComTreino, sessaoFalsa, fazerSerie } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Clareza das telas do aluno (reunião de 30/10 com o Saraiva, A8 a A11, B5 e B6). Só textos e ordem do que aparece: a
 * conta da carga e o corpo enviado à API não mudam. Dados fictícios; relógio em segunda, 19/10/2026, 12:00.
 */

const enviarLote = (enviados: RegistroEnvio[]) => (p: { corpo: unknown }, route: Parameters<typeof json>[0]) => {
  const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
  enviados.push(...lote);
  return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
};

const semEstourar = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

for (const largura of [390, 1280]) {
  test(`A8/A9: a série separa meta, último registro, hoje e o peso sugerido com a origem (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await fixarHoje(page);
    const sessoes = sessaoComTopSetEBackOff();
    const [ws0, top0, back0] = sessoes[0]!.exercicios[0]!.series;
    // O Back off logo depois da WS, com o Top set (sem sugestão de carga) por último.
    sessoes[0]!.exercicios[0]!.series = [{ ...ws0!, alvoExtra: 'Segure 2 s embaixo' }, back0!, top0!];
    const enviados: RegistroEnvio[] = [];
    const { errosDaPagina, naoTratadas } = await simularApi(page, {
      ...(await sessaoDeAlunoComTreino(page, sessoes)),
      'POST /aluno/execucoes/lote': enviarLote(enviados),
    });
    await page.goto('/aluno/sessao/topo/agacho?data=2026-10-19');

    // Cabeçalho, meta e a área de hoje em cada uma das três séries.
    await expect(page.getByText('Série 1', { exact: true })).toBeVisible();
    await expect(page.getByText('Série 3', { exact: true })).toBeVisible();
    await expect(page.getByText('Ainda não registrado', { exact: true })).toHaveCount(0); // N3: sem registro, sem selo
    // A observação do treinador vem no recado, com o nome de quem escreveu (30/12); "Alvo extra" saiu da tela.
    await expect(page.getByText('Do seu treinador', { exact: true })).toBeVisible();
    await expect(page.getByText('Segure 2 s embaixo', { exact: true })).toBeVisible();
    await expect(page.getByText(/Alvo extra/i)).toHaveCount(0);
    // A carga de trabalho de hoje explica no "?" (folha) que é o ponto de partida.
    await page.getByRole('button', { name: 'O que é a carga de trabalho de hoje', exact: true }).click();
    await expect(page.getByRole('dialog').getByText(/^É o ponto de partida do dia/)).toBeVisible();
    await page.keyboard.press('Escape');

    // Com a base, a WS mostra a sugestão apagada dentro do campo (que segue vazio, D1).
    await page.getByRole('textbox', { name: 'Carga de trabalho de hoje, em quilos', exact: true }).fill('100');
    const peso1 = page.getByRole('textbox', { name: 'Carga da série 1, em quilos', exact: true });
    await expect(peso1).toHaveValue('');
    await expect(peso1).toHaveAttribute('placeholder', '100');

    // ✓ com o peso vazio grava a sugestão (pedido de 25/11); só essa série fica feita, numa linha com o ✓ verde (a sanfona
    // de 15/12 tirou o selo "Feita" da linha fechada).
    await page.getByRole('textbox', { name: 'Repetições da série 1', exact: true }).fill('5');
    await fazerSerie(page, 1);
    await expect(page.getByRole('checkbox', { name: /^Marcar série \d como feita/, checked: true })).toHaveCount(1);
    await expect(page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ })).toBeChecked();
    await expect(page.getByText('Feita', { exact: true })).toHaveCount(0);
    await expect(page.getByText('100 kg × 5', { exact: true })).toBeVisible();
    // O Back off parte da WS registrada (90%).
    await expect(page.getByRole('textbox', { name: 'Carga da série 2, em quilos', exact: true })).toHaveAttribute('placeholder', '90');
    await expect.poll(() => enviados.filter((r) => r.serieUid === 'ws' && r.concluida).length).toBeGreaterThan(0);
    // O corpo enviado é o de sempre: carga e repetições digitadas.
    expect(enviados.filter((r) => r.serieUid === 'ws').at(-1)).toMatchObject({ carga: 100, repeticoes: 5, concluida: true });

    await semEstourar(page);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

const DIETA: VersaoDetalhe<ConteudoDieta> = {
  id: 'd0000000-0000-4000-8000-000000000001', planoId: 'p0000000-0000-4000-8000-000000000001', numero: 1, titulo: 'Dieta de teste',
  inicio: '2026-10-01', fim: '2026-10-31', publicadoEm: '2026-10-01T12:00:00Z',
  conteudo: {
    objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [],
    refeicoes: [{
      uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null,
      opcoes: [
        { uid: 'a', rotulo: 'A', itens: [{ uid: 'i1', alimentoId: null, nome: 'Arroz fictício', quantidade: 150, unidade: 'g', kcal: 190, proteina: 4, carboidrato: 30, gordura: 1, manual: true }] },
        { uid: 'b', rotulo: 'B', itens: [{ uid: 'i2', alimentoId: null, nome: 'Batata fictícia', quantidade: 200, unidade: 'g', kcal: 170, proteina: 4, carboidrato: 30, gordura: 1, manual: true }] },
      ],
    }],
    suplementacao: [{ uid: 's1', nome: 'Suplemento fictício', dose: '5 g', horario: '08:00', observacao: '', link: null }],
    ergogenicos: [{ uid: 'e1', nome: 'Item fictício', principioAtivo: '', concentracao: '', dose: '1 cápsula', horario: '', observacao: 'Com água', prescricao: '' }],
  },
};

for (const largura of [390, 1280]) {
  test(`A10/A12: dieta com linhas rotuladas, horário no cabeçalho e as opções que não se somam (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/dieta': { corpo: { dieta: DIETA } },
      'GET /aluno/pesos': { corpo: [] },
    });
    await page.goto('/aluno/dieta');
    await expect(page.getByText('Horário: 12:00', { exact: true })).toBeVisible();
    await expect(page.getByText('As opções não se somam: o total do dia conta só a opção A.', { exact: true })).toBeVisible();
    // Suplementação e medicação (25/11): agrupadas pelo horário (subtítulo), a dose na pílula e a observação embaixo do
    // nome, sem os rótulos "Dose:" e "Horário:"; sem horário, "Sem horário definido".
    await expect(page.getByRole('heading', { name: '08:00', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Sem horário definido', exact: true })).toBeVisible();
    await expect(page.getByText('Suplemento fictício, dose 5 g', { exact: true })).toHaveCount(1);
    await expect(page.getByText('Item fictício, dose 1 cápsula', { exact: true })).toHaveCount(1);
    await expect(page.getByText('Com água', { exact: true })).toBeVisible();
    await expect(page.getByText(/^(Dose|Horário|Observação): (5 g|08:00|1 cápsula|Com água)$/)).toHaveCount(0);
    await expect(page.getByText(/1 cápsula · /)).toHaveCount(0);
    await semEstourar(page);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

const PESOS: RegistroPeso[] = [
  { id: 'p1', data: '2026-10-12', pesoKg: 80, variacao: null, observacao: null },
  { id: 'p2', data: '2026-10-19', pesoKg: 81.2, variacao: 1.2, observacao: null },
];

for (const largura of [390, 1280]) {
  test(`A11/B6: histórico vazio diz o motivo e o peso mostra seta, número e "desde" (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await fixarHoje(page);
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/pesos': { corpo: PESOS },
      'GET /aluno/fotos/linha-do-tempo': { corpo: [] },
      'GET /aluno/avaliacoes-fisicas': { corpo: [] },
    });
    await page.goto('/aluno/historico');
    // B6: registros e progresso vazios dizem por quê, em vez de sumir (os dois moram na aba Treinos, a que abre).
    await expect(page.getByText('Nenhum registro neste período.', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Nenhum registro neste período.', { exact: true })).toHaveCount(2);
    // Com o menu lateral (1280) o peso mora na aba Corpo (26/11, `?aba=corpo`); no celular é tudo uma coluna só.
    if (largura === 1280) await page.goto('/aluno/historico?aba=corpo');
    // A11: direção e número na cor do texto, contra quando; o resumo acima explica a diferença (sem legenda de setas).
    const lista = page.getByLabel('Registros de peso');
    await expect(page.getByLabel('Subiu 1,2 kg desde 12/10', { exact: true })).toBeVisible();
    await expect(lista.getByText('▲ +1,2 kg', { exact: true })).toBeVisible();
    await expect(lista.getByLabel('Sem registro anterior', { exact: true })).toBeVisible();
    await expect(page.getByText('▲ subiu · ▼ desceu desde o registro anterior', { exact: true })).toHaveCount(0);
    await semEstourar(page);
    expect(errosDaPagina).toEqual([]);
  });
}

/** Treino de dois exercícios com três séries cada; o aluno faz o 2º primeiro e termina no 1º (fora de ordem). */
async function abrirTreinoDeDois(page: Page, ligada: boolean) {
  await fixarHoje(page);
  const conclusoes: unknown[] = [];
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Treino curto', 1, 2)])),
    ...(ligada ? await sessao(page, ALUNO, { retornoHabilitado: true }) : {}),
    'POST /aluno/execucoes/lote': enviarLote([]),
    ...(ligada
      ? {
          'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse },
          'POST /aluno/sessoes-concluidas': (p, route) => {
            conclusoes.push(p.corpo);
            return json(route, { resultados: [] });
          },
        }
      : {}),
  });
  await page.goto('/aluno/sessao/sx/sxe2?data=2026-10-19');
  for (const n of [1, 2, 3]) await fazerSerie(page, n);
  await expect(page.getByRole('checkbox', { name: /^Marcar série 3 como feita/ })).toBeChecked();
  await page.getByRole('button', { name: 'Anterior: Exercício sxe1', exact: true }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sx\/sxe1\?data=2026-10-19$/);
  for (const n of [1, 2, 3]) await fazerSerie(page, n);
  await expect(page.getByRole('checkbox', { name: /^Marcar série 3 como feita/ })).toBeChecked();
  return { ...api, conclusoes };
}

const revisar = (page: Page) => page.getByRole('button', { name: 'Revisar e concluir treino', exact: true });
const proximo = (page: Page) => page.getByRole('button', { name: /^Próximo( exercício)?: Exercício sxe2$/ });

for (const largura of [390, 1280]) {
  test(`B5 ligado: tudo marcado, "Revisar e concluir treino" vem antes do "Próximo" e só abre a Folha (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrirTreinoDeDois(page, true);

    // No fim da tela ele é o primário; o "Próximo" fica secundário, na barra fixa de baixo.
    await expect(revisar(page)).toHaveCount(1);
    await expect(proximo(page)).toBeVisible();
    await revisar(page).last().scrollIntoViewIfNeeded();
    const [rodape, depois] = [await caixaParada(revisar(page).last()), await caixaParada(proximo(page))];
    if (!rodape || !depois) throw new Error('sem caixa');
    expect(depois.y).toBeGreaterThan(rodape.y);
    // Um botão cheio por tela (22/12): com o "Revisar e concluir" na cor de ação, o "Próximo" sai dela.
    const fundo = (e: Element) => getComputedStyle(e).backgroundColor;
    expect(await proximo(page).evaluate(fundo)).not.toBe(await revisar(page).last().evaluate(fundo));
    await expect(page.getByText('6 de 6 séries feitas neste treino.', { exact: true })).toBeVisible();

    // Nada é automático: o toque abre o "Salvar treino" (F3) com "Fiz tudo" sugerido, e voltar não conclui.
    await revisar(page).last().click();
    await expect(page.getByRole('heading', { name: 'Salvar treino' })).toBeVisible();
    await expect(page.getByLabel('Fiz tudo', { exact: true })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Salvar treino' })).toHaveCount(0);
    await expect(page.getByText('Treino concluído')).toHaveCount(0);
    expect(api.conclusoes).toEqual([]);

    await semEstourar(page);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`B5 desligado: tudo marcado não muda nada (o "Próximo" segue o primário, sem "Revisar e concluir treino") (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrirTreinoDeDois(page, false);
    await expect(proximo(page)).toBeVisible();
    await expect(revisar(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Concluir treino', exact: true })).toHaveCount(0);
    expect(api.pedidos.filter((p) => p.caminho === '/aluno/sessoes-concluidas')).toEqual([]);
    await semEstourar(page);
    expect(api.errosDaPagina).toEqual([]);
  });
}
