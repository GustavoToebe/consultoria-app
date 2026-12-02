import { expect, test } from '@playwright/test';

import { linhaDaSerie } from './linhaDaSerie';
import {
  abrirExercicio, abrirModelo, bikeSoDuracao, controle, conteudo, crucifixoRirDiferente, crucifixoRirIgual, crucifixoSimples, desenvolvimentoDescansos, dia, digitarNaLinha, duasColunas, escolherNaLinha,
  esteiraComZona, inclinadoAvancado, linhaDoAviso, linhaSimples, naoSalvo, painelDeVoltar, paralelasRestPause, radioDoModo, semRolagemHorizontal, supinoSimples, topoDo,
} from './modo-simples.dados';

/**
 * Modo simples do editor de treino (`docs/planos/modo-simples-do-editor.md`, D1 a D16): criar no Simples (uma linha por
 * exercício, herança do de cima), alternar sem mudar o conteúdo, voltar ao Simples com exercício avançado (painel, selo,
 * tabela só para ver, "Editar no Avançado"), o RIR igual na linha e o diferente no Avançado (D19 revista), "RIR (opcional)" pelo ⋯, treino colado com tipos avançados, "Ver como o aluno" igual nos dois modos,
 * repetição inválida, carga opcional, cardio só com duração, descanso com vários valores no Avançado e a linha empilhada em
 * 390. Modelo de semana com a API simulada; só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const SALVAR = 'Salvar modelo';
/** O `MENSAGEM_DE_REPS_INVALIDAS` de `SimplesLinhaDeSeries.tsx` (não importado: o arquivo traz o React Native). */
const MENSAGEM_DE_REPS_INVALIDAS = 'Use um número (12), uma faixa (8 a 12) ou AMRAP.';

for (const largura of [1280, 390]) {
  test(`criar no simples: dia vazio, herança do de cima e o PUT com 4 séries WS 10 a 12 e 90 s (${largura}px)`, async ({ page }) => {
    const { api, salvos } = await abrirModelo(page, { largura, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [])) });
    await expect(radioDoModo(page, 'Simples')).toBeChecked();

    // Dia vazio do Simples: a busca à vista e os atalhos; sem outra sessão com exercícios, nada de "Copiar de outro dia".
    await expect(page.getByText('Monte esta sessão', { exact: true })).toBeVisible();
    for (const nome of ['Adicionar exercício', 'Adicionar cardio', 'Ou comece de um dia pronto']) {
      await expect(page.getByRole('button', { name: nome, exact: true }).first()).toBeVisible();
    }
    await expect(page.getByRole('button', { name: 'Copiar de outro dia deste treino', exact: true })).toHaveCount(0);

    // Enter na busca abre a biblioteca já com o termo.
    const busca = page.getByRole('textbox', { name: 'Buscar exercício', exact: true });
    await busca.fill('supino');
    await busca.press('Enter');
    const folha = page.getByRole('dialog', { name: 'Escolher exercício' });
    await expect(folha.getByRole('textbox', { name: 'Buscar na biblioteca' })).toHaveValue('supino');
    await folha.getByRole('option', { name: /^Supino reto,/ }).click();
    await folha.getByRole('button', { name: 'Adicionar exercício', exact: true }).click();
    await expect(folha).toHaveCount(0);

    await abrirExercicio(page, 'Supino reto');
    await expect(linhaSimples(page, 'Supino reto')).toBeVisible();
    await escolherNaLinha(page, 'Séries de Supino reto', '4');
    await escolherNaLinha(page, 'Repetições de Supino reto', '10 a 12');
    // Descanso digitado do jeito tolerante ("1 min 30"): a linha mostra o texto curto de 90 s.
    await digitarNaLinha(page, 'Descanso de Supino reto', '1 min 30');
    await expect(linhaSimples(page, 'Supino reto')).toHaveAccessibleName(/^Séries de Supino reto: 4 séries de WS, 10 a 12 repetições, descanso 90 s/);
    await expect(naoSalvo(page).first()).toBeVisible();

    // O segundo nasce com as séries, as repetições e o descanso do de cima (D9).
    await page.getByRole('button', { name: 'Adicionar exercício', exact: true }).first().click();
    await folha.getByRole('option', { name: /^Crucifixo,/ }).click();
    await folha.getByRole('button', { name: 'Adicionar exercício', exact: true }).click();
    await abrirExercicio(page, 'Crucifixo');
    await expect(linhaSimples(page, 'Crucifixo')).toHaveAccessibleName(/^Séries de Crucifixo: 4 séries de WS, 10 a 12 repetições, descanso 90 s/);
    await semRolagemHorizontal(page);

    await page.getByRole('button', { name: SALVAR, exact: true }).first().click();
    await expect.poll(() => salvos.length).toBe(1);
    const [peito] = salvos[0].sessoes;
    expect(peito.exercicios.map((e) => e.nome)).toEqual(['Supino reto', 'Crucifixo']);
    for (const e of peito.exercicios) {
      expect(e.series).toHaveLength(4);
      // Nasce sem RIR nem observação (a metodologia padrão daria RIR 0 à WS): o exercício criado no Simples é simples (D19).
      for (const s of e.series) expect(s).toMatchObject({ tipo: 'WORKING', repsMin: 10, repsMax: 12, descansoSegundos: 90, esforco: null, alvoExtra: null });
      expect(new Set(e.series.map((s) => s.uid)).size).toBe(4);
    }

    // No Avançado é um bloco só de 4 séries, com o mesmo descanso.
    await radioDoModo(page, 'Avançado').click();
    await expect(page).toHaveURL(/modo=avancado/);
    await abrirExercicio(page, 'Supino reto');
    await expect(linhaDaSerie(page, /^Série 1 · WS.*, 4 séries, repetições 10 a 12.*, descanso 1 min 30 s/)).toBeVisible();
    await expect(linhaDaSerie(page, /^Série 2/)).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`alternar Avançado → Simples → Avançado não muda o conteúdo nem marca alteração (${largura}px)`, async ({ page }) => {
    const { api, salvos } = await abrirModelo(page, { largura, conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), inclinadoAvancado(), paralelasRestPause()])) });
    // Preferência nula e sem `?modo=`: o editor de sempre (D6).
    await expect(radioDoModo(page, 'Avançado')).toBeChecked();
    await radioDoModo(page, 'Simples').click();
    await painelDeVoltar(page).getByRole('button', { name: 'Mudar para o Simples', exact: true }).click();
    await expect(radioDoModo(page, 'Simples')).toBeChecked();
    await expect(page).toHaveURL(/modo=simples/);
    await expect(naoSalvo(page)).toHaveCount(0);
    await radioDoModo(page, 'Avançado').click();
    await expect(radioDoModo(page, 'Avançado')).toBeChecked();
    await expect(painelDeVoltar(page)).toHaveCount(0);

    // O conteúdo é o gravado: nada a salvar (o Salvar não manda PUT quando o rascunho é igual ao salvo).
    await expect(naoSalvo(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Desfazer: / })).toHaveCount(0);
    await page.getByRole('button', { name: SALVAR, exact: true }).first().click();
    await page.waitForTimeout(600);
    expect(salvos).toHaveLength(0);
    // E o avançado continua com o aquecimento, o Back off e o rest-pause.
    await abrirExercicio(page, 'Supino inclinado');
    await expect(linhaDaSerie(page, /^Série \d · Back off/)).toBeVisible();
    await expect(linhaDaSerie(page, /^Série 1 · Aquecimento/)).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`voltar ao simples com exercício avançado: painel, selo, tabela só para ver e "Editar no Avançado" (${largura}px)`, async ({ page }) => {
    const { api } = await abrirModelo(page, { largura, conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), inclinadoAvancado(), paralelasRestPause(), esteiraComZona()])) });
    await radioDoModo(page, 'Simples').click();
    const painel = painelDeVoltar(page);
    await expect(painel).toBeVisible();
    await expect(painel.getByText('3 exercícios usam recursos do Avançado. Eles continuam no treino, iguais, com o selo Avançado; para editar, volte ao Avançado.', { exact: true })).toBeVisible();
    await expect(painel.getByRole('listitem')).toHaveCount(3);
    await expect(linhaDoAviso(painel, 'Supino inclinado').getByText('2 séries de aquecimento · FS · Back off', { exact: true })).toBeVisible();
    await expect(linhaDoAviso(painel, 'Paralelas').getByText('Rest pause', { exact: true })).toBeVisible();
    await expect(linhaDoAviso(painel, 'Esteira').getByText('Cardio com distância, ritmo ou intervalos', { exact: true })).toBeVisible();
    await expect(painel.getByText(/Supino reto/)).toHaveCount(0);
    await expect(painel.getByText(/^e mais/)).toHaveCount(0);
    await semRolagemHorizontal(page);

    // "Continuar no Avançado" fica onde estava.
    await painel.getByRole('button', { name: 'Continuar no Avançado', exact: true }).click();
    await expect(painel).toHaveCount(0);
    await expect(radioDoModo(page, 'Avançado')).toBeChecked();
    expect(page.url()).not.toContain('modo=simples');
    // Esc também é "continuar no Avançado".
    await radioDoModo(page, 'Simples').click();
    await expect(painel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(painel).toHaveCount(0);
    await expect(radioDoModo(page, 'Avançado')).toBeChecked();

    await radioDoModo(page, 'Simples').click();
    await painel.getByRole('button', { name: 'Mudar para o Simples', exact: true }).click();
    await expect(radioDoModo(page, 'Simples')).toBeChecked();
    if (await duasColunas(page)) {
      await expect(page.getByRole('button', { name: /^Exercício 2 de 4: Supino inclinado/ })).toContainText('Avançado');
    }
    await abrirExercicio(page, 'Supino inclinado');
    await expect(topoDo(page, 'inclinado').getByText('Avançado', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Este exercício usa: 2 séries de aquecimento · FS · Back off\. No modo Simples ele fica só para ver\.$/)).toBeVisible();
    // A tabela de sempre, só para ver: itens de lista, sem abrir, sem "+ Nova série" nem receita.
    const blocos = page.getByRole('list', { name: 'Blocos do exercício' });
    await expect(blocos.getByRole('listitem').first()).toBeVisible();
    await expect(page.getByTestId('nova-serie')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Nova série', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Usar receita de séries', exact: true })).toHaveCount(0);
    await expect(linhaSimples(page, 'Supino inclinado')).toHaveCount(0);
    await semRolagemHorizontal(page);

    await page.getByRole('button', { name: 'Editar no Avançado: Supino inclinado', exact: true }).click();
    await expect(radioDoModo(page, 'Avançado')).toBeChecked();
    await expect(page.getByRole('button', { name: 'Nova série', exact: true })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Blocos do exercício' })).toHaveCount(0);
    await expect(naoSalvo(page)).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('RIR igual em todas as séries é simples, editável e com o RIR na linha; RIR diferente é Avançado (D19 revista)', async ({ page }) => {
  const { api, salvos } = await abrirModelo(page, { largura: 1280, conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), crucifixoRirIgual(), crucifixoRirDiferente()])) });
  await radioDoModo(page, 'Simples').click();
  const painel = painelDeVoltar(page);
  // Só o de RIR diferente vai para o aviso; o de RIR igual troca junto, sem perguntar.
  await expect(painel.getByText('1 exercício usa recursos do Avançado. Ele continua no treino, igual, com o selo Avançado; para editar, volte ao Avançado.', { exact: true })).toBeVisible();
  await expect(linhaDoAviso(painel, 'Crucifixo na polia').getByText('RIR diferente por série', { exact: true })).toBeVisible();
  await expect(painel.getByText('Crucifixo', { exact: true })).toHaveCount(0);
  await painel.getByRole('button', { name: 'Mudar para o Simples', exact: true }).click();
  await expect(radioDoModo(page, 'Simples')).toBeChecked();

  await abrirExercicio(page, 'Crucifixo');
  const linha = linhaSimples(page, 'Crucifixo');
  await expect(linha).toHaveAccessibleName(/^Séries de Crucifixo: 3 séries de WS, 12 a 15 repetições, descanso 60 s, RIR 0 \(Falha\)$/);
  await expect(linha.getByText('0 (Falha)', { exact: true })).toBeVisible();
  await expect(topoDo(page, 'crucifixo-rir').getByText('Avançado', { exact: true })).toHaveCount(0);
  // De 3 para 4 séries a nova leva o mesmo RIR.
  await escolherNaLinha(page, 'Séries de Crucifixo', '4');

  await abrirExercicio(page, 'Crucifixo na polia');
  await expect(topoDo(page, 'crucifixo-polia').getByText('Avançado', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Este exercício usa: RIR diferente por série\. No modo Simples ele fica só para ver\.$/)).toBeVisible();
  await expect(linhaSimples(page, 'Crucifixo na polia')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Editar no Avançado: Crucifixo na polia', exact: true })).toBeVisible();

  await page.getByRole('button', { name: SALVAR, exact: true }).first().click();
  await expect.poll(() => salvos.length).toBe(1);
  const [peito] = salvos[0].sessoes;
  expect(peito.exercicios.find((e) => e.nome === 'Crucifixo')?.series.map((s) => s.esforco)).toEqual(Array(4).fill({ rir: 0, rpe: null }));
  // O de RIR diferente segue gravado, intacto.
  expect(peito.exercicios.find((e) => e.nome === 'Crucifixo na polia')?.series.map((s) => s.esforco?.rir)).toEqual([2, 1, 0]);
  expect(peito.exercicios.find((e) => e.nome === 'Supino reto')?.series.every((s) => s.esforco === null)).toBe(true);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('treino colado abre no modo preferido: a WS com o RIR 0 da metodologia é simples, com "0 (Falha)" na linha; a com aquecimento e Back off é Avançado', async ({ page }) => {
  const { api } = await abrirModelo(page, { largura: 1280, conteudo: conteudo(), preferencias: { modoDoEditor: 'SIMPLES' } });
  await expect(radioDoModo(page, 'Simples')).toBeChecked();
  await page.getByRole('button', { name: 'Colar treino (Docs / PDF)', exact: true }).click();
  await page.getByRole('textbox', { name: 'Texto do treino', exact: true }).fill([
    'Segunda - Costas',
    'Remada fictícia na polia',
    '1x10 a 15 - Aquecimento',
    '3x3 - FS',
    '1x3 a 6 - WS',
    '2x6 a 8 - Back off',
    'Back off - Faça com 80% da carga realizada na WS',
    'Puxada fictícia',
    '3x8 a 12 - WS',
  ].join('\n'));
  await page.getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Trazer para o editor', exact: true })).toHaveCount(0);
  await expect(radioDoModo(page, 'Simples')).toBeChecked();

  // O importador usa o RIR 0 que a metodologia padrão dá à WS: igual nas três séries, a linha o mostra (D19 revista).
  await abrirExercicio(page, 'Puxada fictícia');
  const puxada = linhaSimples(page, 'Puxada fictícia');
  await expect(puxada).toHaveAccessibleName(/^Séries de Puxada fictícia: 3 séries de WS, 8 a 12 repetições, .*, RIR 0 \(Falha\)$/);
  await expect(puxada.getByText('0 (Falha)', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Este exercício usa:/)).toHaveCount(0);

  await abrirExercicio(page, 'Remada fictícia na polia');
  await expect(page.getByText(/^Este exercício usa: 1 série de aquecimento · FS · Back off · RIR diferente por série\./)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar no Avançado: Remada fictícia na polia', exact: true })).toBeVisible();
  await expect(linhaSimples(page, 'Remada fictícia na polia')).toHaveCount(0);
  // D7: o selo "Avançado" no exercício (o de situação, se houver, vem antes; aqui não há pendência).
  await expect(page.getByRole('button', { name: 'Excluir exercício: Remada fictícia na polia' })).toBeVisible();
  await expect(page.locator(`[id^="exercicio-"]`).filter({ hasText: 'Remada fictícia na polia' }).getByText('Avançado', { exact: true })).toBeVisible();
  // E na lista da esquerda (duas colunas): só a Remada.
  await expect(page.getByRole('button', { name: /^Exercício 1 de 2: Remada fictícia na polia/ })).toContainText('Avançado');
  await expect(page.getByRole('button', { name: /^Exercício 2 de 2: Puxada fictícia/ })).not.toContainText('Avançado');
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('RIR opcional pelo ⋯: o mesmo RIR em todas as séries, a série nova o leva, e tirar limpa todas', async ({ page }) => {
  const { api, salvos } = await abrirModelo(page, { largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [crucifixoSimples()])) });
  await abrirExercicio(page, 'Crucifixo');
  const linha = linhaSimples(page, 'Crucifixo');
  await expect(linha).toHaveAccessibleName(/descanso 60 s$/);
  await expect(linha.getByText(/RIR/)).toHaveCount(0);
  const abrirFolha = async () => {
    await page.getByRole('button', { name: 'Mais ações de Crucifixo', exact: true }).click();
    await page.getByRole('dialog', { name: 'Crucifixo' }).getByRole('button', { name: /^RIR \(opcional\)/ }).click();
    const folha = page.getByRole('dialog', { name: 'RIR (opcional)' });
    await expect(folha).toBeVisible();
    return folha;
  };
  let folha = await abrirFolha();
  await expect(folha.getByText('Vale para as 3 séries. “—” tira o RIR de todas.', { exact: true })).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Tirar o RIR de todas as séries', exact: true })).toHaveCount(0);
  await controle(page, 'RIR de Crucifixo').click();
  await page.getByRole('option', { name: '2', exact: true }).click();
  await folha.getByRole('button', { name: 'Aplicar RIR', exact: true }).click();
  await expect(folha).toHaveCount(0);
  await expect(linha).toHaveAccessibleName(/, RIR 2$/);
  // De 3 para 4: a série nova leva o RIR.
  await escolherNaLinha(page, 'Séries de Crucifixo', '4');
  await page.getByRole('button', { name: SALVAR, exact: true }).first().click();
  await expect.poll(() => salvos.length).toBe(1);
  expect(salvos[0].sessoes[0].exercicios[0].series.map((s) => s.esforco)).toEqual(Array(4).fill({ rir: 2, rpe: null }));

  folha = await abrirFolha();
  await folha.getByRole('button', { name: 'Tirar o RIR de todas as séries', exact: true }).click();
  await expect(folha).toHaveCount(0);
  await expect(linha).toHaveAccessibleName(/descanso 60 s$/);
  await page.getByRole('button', { name: SALVAR, exact: true }).first().click();
  await expect.poll(() => salvos.length).toBe(2);
  const series = salvos[1].sessoes[0].exercicios[0].series;
  expect(series).toHaveLength(4);
  for (const s of series) expect(s).toMatchObject({ esforco: null, repsMin: 12, repsMax: 15, descansoSegundos: 60 });
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

/** Mede a caixa de um elemento e se algum texto dentro dele está cortado (largura do texto maior que a da caixa). */
async function cortados(alvo: import('@playwright/test').Locator) {
  return alvo.evaluate((raiz) => [...raiz.querySelectorAll('*')]
    .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()))
    .filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent));
}

test('largura do RIR: 1280 numa linha só, sem corte e da mesma altura; 390 empilha, sem rolagem e sem corte, com e sem RIR', async ({ page }) => {
  // O mais apertado: carga fixa de 20 kg e "0 (Falha)" na mesma linha.
  const comCarga = { ...crucifixoRirIgual(), uid: 'crucifixo-carga', nome: 'Crucifixo com carga' };
  comCarga.series = comCarga.series.map((s, i) => ({ ...s, uid: `crucifixo-carga-${i}`, carga: { modo: 'CARGA_FIXA' as const, percentualMin: null, percentualMax: null, valorKg: 20 } }));
  const { api } = await abrirModelo(page, { largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), crucifixoRirIgual(), comCarga])) });
  await abrirExercicio(page, 'Supino reto');
  const semRir = (await linhaSimples(page, 'Supino reto').boundingBox())!;
  await abrirExercicio(page, 'Crucifixo com carga');
  const pesada = linhaSimples(page, 'Crucifixo com carga');
  await expect(pesada.getByText('20 kg', { exact: true })).toBeVisible();
  await expect(pesada.getByText('0 (Falha)', { exact: true })).toBeVisible();
  expect(Math.abs((await pesada.boundingBox())!.height - semRir.height)).toBeLessThanOrEqual(1);
  expect(await cortados(pesada)).toEqual([]);
  await abrirExercicio(page, 'Crucifixo');
  const linha = linhaSimples(page, 'Crucifixo');
  await expect(linha.getByText('0 (Falha)', { exact: true })).toBeVisible();
  const caixa = (await linha.boundingBox())!;
  // Uma linha só: a mesma altura da linha sem RIR, e o RIR, o ⓘ e os três controles na mesma faixa vertical.
  expect(Math.abs(caixa.height - semRir.height)).toBeLessThanOrEqual(1);
  for (const alvo of [linha.getByText('0 (Falha)', { exact: true }), linha.getByRole('button', { name: 'Sobre o RIR', exact: true }),
    controle(page, 'Séries de Crucifixo'), controle(page, 'Repetições de Crucifixo'), controle(page, 'Descanso de Crucifixo')]) {
    const b = (await alvo.boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(caixa.y - 1);
    expect(b.y + b.height).toBeLessThanOrEqual(caixa.y + caixa.height + 1);
    expect(b.x + b.width).toBeLessThanOrEqual(caixa.x + caixa.width + 1);
  }
  expect(await cortados(linha)).toEqual([]);
  // O ⓘ abre o balão com a frase, inteiro na janela.
  await linha.getByRole('button', { name: 'Sobre o RIR', exact: true }).click();
  const balao = page.getByText(/^RIR é quantas repetições você ainda conseguiria fazer/).last();
  await expect(balao).toBeVisible();
  const b = (await balao.boundingBox())!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(1280);
  await page.keyboard.press('Escape');
  await semRolagemHorizontal(page);

  // 390: empilha (sem o cabeçalho), "RIR: 0 (Falha)" no topo com o ⓘ, que não cobre a grade.
  await page.setViewportSize({ width: 390, height: 844 });
  // Espera o editor empilhar antes de escolher: logo depois do resize a lista larga ainda está na tela (`duasColunas`).
  await expect(page.getByText('Reps', { exact: true })).toHaveCount(0);
  await abrirExercicio(page, 'Crucifixo');
  const empilhada = linhaSimples(page, 'Crucifixo');
  await empilhada.scrollIntoViewIfNeeded();
  await expect(empilhada.getByText('RIR: 0 (Falha)', { exact: true })).toBeVisible();
  const dica = (await empilhada.getByRole('button', { name: 'Sobre o RIR', exact: true }).boundingBox())!;
  const series = (await controle(page, 'Séries de Crucifixo').boundingBox())!;
  expect(dica.x).toBeGreaterThanOrEqual(0);
  expect(dica.x + dica.width).toBeLessThanOrEqual(390);
  expect(dica.height).toBeGreaterThanOrEqual(44);
  expect(dica.y + dica.height).toBeLessThanOrEqual(series.y + 1);
  for (const campo of ['Séries de Crucifixo', 'Repetições de Crucifixo', 'Descanso de Crucifixo']) {
    const c = (await controle(page, campo).boundingBox())!;
    expect(c.x + c.width).toBeLessThanOrEqual(390);
  }
  expect(await cortados(empilhada)).toEqual([]);
  await semRolagemHorizontal(page);
  // Sem RIR, nada de RIR na linha empilhada.
  await abrirExercicio(page, 'Supino reto');
  const supino = linhaSimples(page, 'Supino reto');
  await supino.scrollIntoViewIfNeeded();
  await expect(supino.getByText('Carga: —', { exact: true })).toBeVisible();
  await expect(supino.getByText(/RIR/)).toHaveCount(0);
  expect(await cortados(supino)).toEqual([]);
  await semRolagemHorizontal(page);
  expect(api.errosDaPagina).toEqual([]);
});

test('"Ver como o aluno" mostra o mesmo no Simples e no Avançado', async ({ page }) => {
  const { api } = await abrirModelo(page, { largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples()])) });
  const textoDaPrevia = async () => {
    await page.getByRole('button', { name: 'Ver como o aluno', exact: true }).first().click();
    const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await folha.getByRole('button', { name: /Peito/ }).first().click();
    await folha.getByRole('link', { name: /Supino reto/ }).first().click();
    await expect(folha.getByText(/Exercício 1 de 1/)).toBeVisible();
    await expect(folha.getByRole('checkbox')).toHaveCount(4);
    const texto = await folha.getByTestId('previa-do-aluno').innerText();
    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(folha).toHaveCount(0);
    return texto;
  };
  const noSimples = await textoDaPrevia();
  expect(noSimples).toMatch(/10 a 12/);
  await radioDoModo(page, 'Avançado').click();
  await expect(radioDoModo(page, 'Avançado')).toBeChecked();
  const noAvancado = await textoDaPrevia();
  expect(noAvancado).toBe(noSimples);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('repetição inválida mostra a regra e não altera nada', async ({ page }) => {
  const { api, salvos } = await abrirModelo(page, { largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples()])) });
  await abrirExercicio(page, 'Supino reto');
  await controle(page, 'Repetições de Supino reto').click();
  await page.getByRole('textbox', { name: 'Digite ou escolha', exact: true }).fill('abc');
  await expect(page.getByText(MENSAGEM_DE_REPS_INVALIDAS, { exact: true })).toBeVisible();
  await expect(page.getByRole('option')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('textbox', { name: 'Digite ou escolha', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Repetições de Supino reto: 10 a 12. Escolher.', exact: true })).toBeVisible();
  await expect(naoSalvo(page)).toHaveCount(0);
  await page.getByRole('button', { name: SALVAR, exact: true }).first().click();
  await page.waitForTimeout(500);
  expect(salvos).toHaveLength(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('carga opcional pelo ⋯: 20 kg vira CARGA_FIXA em todas as séries', async ({ page }) => {
  const { api, salvos } = await abrirModelo(page, { largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples()])) });
  await abrirExercicio(page, 'Supino reto');
  await page.getByRole('button', { name: 'Mais ações de Supino reto', exact: true }).click();
  await page.getByRole('dialog', { name: 'Supino reto' }).getByRole('button', { name: /^Carga \(opcional\)/ }).click();
  const folha = page.getByRole('dialog', { name: 'Carga (opcional)' });
  await expect(folha.getByText('Vale para as 4 séries. Vazio: a carga fica como está.', { exact: true })).toBeVisible();
  await folha.getByRole('textbox', { name: 'Carga' }).fill('20');
  await folha.getByRole('button', { name: 'Aplicar carga', exact: true }).click();
  await expect(folha).toHaveCount(0);
  await expect(linhaSimples(page, 'Supino reto')).toHaveAccessibleName(/carga 20 kg$/);
  await page.getByRole('button', { name: SALVAR, exact: true }).first().click();
  await expect.poll(() => salvos.length).toBe(1);
  const series = salvos[0].sessoes[0].exercicios[0].series;
  expect(series).toHaveLength(4);
  for (const s of series) expect(s.carga).toMatchObject({ modo: 'CARGA_FIXA', valorKg: 20 });
  for (const s of series) expect(s).toMatchObject({ repsMin: 10, repsMax: 12, descansoSegundos: 90 });
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('cardio no simples: só a Duração; com zona fica Avançado', async ({ page }) => {
  const { api, salvos } = await abrirModelo(page, { largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Cardio', 1, [bikeSoDuracao(), esteiraComZona()])) });
  await abrirExercicio(page, 'Bike');
  const duracao = page.getByRole('textbox', { name: 'Duração de Bike', exact: true });
  await expect(duracao).toHaveValue('20');
  await expect(controle(page, 'Séries de Bike')).toHaveCount(0);
  await expect(controle(page, 'Descanso de Bike')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /Distância/ })).toHaveCount(0);
  await duracao.fill('30');
  await expect(page.getByRole('group', { name: 'Prescrição de Bike: duração 30 min', exact: true })).toBeVisible();

  await abrirExercicio(page, 'Esteira');
  await expect(page.getByText(/^Este exercício usa: Cardio com distância, ritmo ou intervalos\./)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Editar no Avançado: Esteira', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Duração de Esteira', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: SALVAR, exact: true }).first().click();
  await expect.poll(() => salvos.length).toBe(1);
  const [bike, esteira] = salvos[0].sessoes[0].exercicios;
  expect(bike.series.map((s) => s.cardio?.duracaoMin)).toEqual([30]);
  expect(esteira.series[0].cardio).toMatchObject({ duracaoMin: 25, zona: 2 });
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('descanso "1 min 30 s, 2 min" no Avançado (1280): no máximo 2 linhas e cada valor numa linha só', async ({ page }) => {
  const { api } = await abrirModelo(page, { largura: 1280, conteudo: conteudo(dia('seg', 'Ombros', 1, [supinoSimples(), desenvolvimentoDescansos()])) });
  await abrirExercicio(page, 'Desenvolvimento');
  await expect(page.getByTestId('cabecalho-descanso')).toBeVisible();
  const NBSP = ' ';
  const valores = [`1${NBSP}min${NBSP}30${NBSP}s`, `2${NBSP}min`];
  const celula = page.getByText(valores.join(', '), { exact: true });
  await expect(celula).toBeVisible();
  const medida = await celula.evaluate((el, partes) => {
    const estilo = getComputedStyle(el);
    const altura = parseFloat(estilo.lineHeight) || parseFloat(estilo.fontSize) * 1.4;
    const nos: Text[] = [];
    const andar = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = andar.nextNode(); n; n = andar.nextNode()) nos.push(n as Text);
    // Os números podem vir em `span` próprios (fonte mono): o texto é a soma dos nós, e o Range cruza os nós.
    const tudo = nos.map((n) => n.data).join('');
    // Início: o nó onde o caractere está (`<`); fim: pode ser o fim de um nó (`<=`). Sem retângulo vazio na linha de cima.
    const ponto = (i: number, fim = false): [Text, number] => {
      let resto = i;
      for (const n of nos) { if (fim ? resto <= n.data.length : resto < n.data.length) return [n, resto]; resto -= n.data.length; }
      return [nos[nos.length - 1], nos[nos.length - 1].data.length];
    };
    const linhasDe = (parte: string) => {
      const inicio = tudo.indexOf(parte);
      if (inicio < 0) return -1;
      const r = document.createRange();
      r.setStart(...ponto(inicio));
      r.setEnd(...ponto(inicio + parte.length, true));
      // Mono e sans na mesma linha podem diferir 1 ou 2 px no topo: linha nova só com salto de meia linha.
      const topos = [...r.getClientRects()].filter((c) => c.width > 0).map((c) => c.top).sort((a, b) => a - b);
      return topos.reduce((n, t, i) => (i > 0 && t - topos[i - 1] > altura / 2 ? n + 1 : n), topos.length ? 1 : 0);
    };
    return { altura: el.getBoundingClientRect().height, linha: altura, linhas: partes.map(linhasDe) };
  }, valores);
  // A célula quebra mesmo em 1280 (senão o teste não conferiria nada) e só entre os valores.
  expect(medida.altura).toBeGreaterThan(1.5 * medida.linha);
  expect(medida.altura).toBeLessThanOrEqual(2 * medida.linha + 1);
  expect(medida.linhas).toEqual([1, 1]);
  expect(api.errosDaPagina).toEqual([]);
});

test('390 px: a linha simples empilha, sem rolagem horizontal e sem nada cortado', async ({ page }) => {
  const { api } = await abrirModelo(page, { largura: 390, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples()])) });
  await abrirExercicio(page, 'Supino reto');
  const linha = linhaSimples(page, 'Supino reto');
  await expect(linha).toBeVisible();
  // Empilhada: o cabeçalho de colunas (Séries · Tipo · Carga · Reps · Descanso) sai e o selo e a carga ficam em cima.
  await expect(page.getByText('Reps', { exact: true })).toHaveCount(0);
  await expect(linha.getByText('Carga: —', { exact: true })).toBeVisible();
  for (const campo of ['Séries de Supino reto', 'Repetições de Supino reto', 'Descanso de Supino reto']) {
    const botao = controle(page, campo);
    await botao.scrollIntoViewIfNeeded();
    await expect(botao).toBeVisible();
    const caixa = (await botao.boundingBox())!;
    expect(caixa.x).toBeGreaterThanOrEqual(0);
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(390);
    expect(caixa.height).toBeGreaterThanOrEqual(44);
    const cortados = await botao.evaluate((b) => [...b.querySelectorAll('*')]
      .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()))
      .filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent));
    expect(cortados, `${campo} cortado`).toEqual([]);
  }
  await expect(controle(page, 'Séries de Supino reto')).toHaveAccessibleName('Séries de Supino reto: 4. Escolher.');
  await expect(controle(page, 'Repetições de Supino reto')).toHaveAccessibleName('Repetições de Supino reto: 10 a 12. Escolher.');
  await expect(controle(page, 'Descanso de Supino reto')).toHaveAccessibleName('Descanso de Supino reto: 90 s. Escolher.');
  await semRolagemHorizontal(page);
  expect(api.errosDaPagina).toEqual([]);
});
