import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ExercicioPlano } from '../src/api/tipos';
import { carga as cargaDe, exercicio, rir, serie } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { linhaDaSerie } from './linhaDaSerie';
import {
  abrirExercicio, abrirModelo, acaoDoMenu, bikeSoDuracao, controle, conteudo, crucifixoRirDiferente, crucifixoRirIgual, crucifixoSimples, desenvolvimentoDescansos, dia,
  digitarNaLinha, escolherDaBiblioteca, escolherNaLinha, esteiraComZona, GRUPO_DO_SUPERSET, inclinadoAvancado, linhaDoAviso, linhaSimples, menuDaLinha, naoSalvo, ordemDaLista,
  painelDeVoltar, paralelasRestPause, radioDoModo, segmentoDoModo, semRolagemHorizontal, supersetDoAvancado, supinoSimples,
} from './modo-simples.dados';
import { esperarSelos, linhaDoCabecalho, totaisDoCabecalho, totaisDoResumo } from './selosDeContagem';
import { caixaParada } from './layoutEstavel';

/**
 * Modo Simples do editor de treino como lista única (`docs/planos/modo-simples-lista-unica.md`, antes
 * `modo-simples-do-editor.md`): uma linha por exercício com Séries, Repetições e Descanso (cardio: Duração) com o rótulo
 * dentro, o ⋯ (Observação, Carga e RIR opcionais, Mover, Excluir), a linha "Avançado" (e "Avançado · Superset", sem alça)
 * com "Editar no Avançado", o exercício novo que herda do de cima do mesmo tipo (ou nasce 3 × 10 a 12 × 60 s / 20 min de
 * cardio), alternar de modo sem mudar o conteúdo, pendência, resumo e prévia, em 390, 1280 e 1440. Modelo de semana com a
 * API simulada; só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const SALVAR = 'Salvar modelo';
/** O `MENSAGEM_DE_REPS_INVALIDAS` de `CamposDaLinhaSimples.tsx` (não importado: o arquivo traz o React Native). */
const MENSAGEM_DE_REPS_INVALIDAS = 'Use um número (12), uma faixa (8 a 12) ou AMRAP.';
/** A frase da `ListaSimples` quando a linha cairia no meio de um grupo. */
const ORDEM_RECUSADA = 'Exercícios em grupo ficam juntos: a ordem não mudou.';
// O botão Desfazer agora fica sempre no lugar, desabilitado e com "Desfazer: nada para desfazer" sem passo (#218, `GrupoDesfazer`).
const PASSO_DE_DESFAZER = /^Desfazer: (?!nada para desfazer$)/;
/** O `resumoDoAvisoDeVoltar(1)` de `ModoDoEditor.tsx` (não importado: o arquivo traz o React Native). */
const UM_AVANCADO = '1 exercício usa recursos do Avançado. Ele continua no treino como está, nada se perde; no Simples, ele aparece com “Editar no Avançado”.';

const salvar = (page: Page) => page.getByRole('button', { name: SALVAR, exact: true }).first().click();
const adicionarExercicio = (page: Page) => page.getByRole('button', { name: 'Adicionar exercício', exact: true }).first().click();
const adicionarCardio = (page: Page) => page.getByRole('button', { name: 'Adicionar cardio', exact: true }).first().click();

/** Os três campos de força da linha, pelos nomes acessíveis ("Séries: 3. Escolher."). */
async function esperarForca(linha: Locator, series: string, reps: string, descanso: string) {
  await expect(controle(linha, 'Séries')).toHaveAccessibleName(`Séries: ${series}. Escolher.`);
  await expect(controle(linha, 'Repetições')).toHaveAccessibleName(`Repetições: ${reps}. Escolher.`);
  await expect(controle(linha, 'Descanso')).toHaveAccessibleName(`Descanso: ${descanso}. Escolher.`);
}

/** Mede se algum texto dentro do alvo está cortado (largura do texto maior que a da caixa). */
async function cortados(alvo: Locator) {
  return alvo.evaluate((raiz) => [...raiz.querySelectorAll('*')]
    .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()))
    .filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent));
}

/** Segura a alça e leva o ponteiro, em passos, até 4 px abaixo do topo do `alvo` (o mesmo de `arrastar.spec.ts`). */
async function arrastar(page: Page, alca: Locator, alvo: Locator) {
  await alca.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const de = (await caixaParada(alca))!;
  const y = (await caixaParada(alvo))!.y + 4;
  const x = de.x + de.width / 2;
  const y0 = de.y + de.height / 2;
  await page.mouse.move(x, y0);
  await page.mouse.down();
  for (let k = 1; k <= 10; k += 1) await page.mouse.move(x, y0 + ((y - y0) * k) / 10);
  await page.mouse.up();
}

/** O superset do Avançado com nomes próprios (não colidem com os da biblioteca nas outras linhas). */
function superset() {
  const { exercicios: [a, b], grupo } = supersetDoAvancado();
  return { exercicios: [{ ...a, nome: 'Remada curvada' }, { ...b, nome: 'Puxada alta' }], grupo };
}

for (const largura of [1280, 390]) {
  test(`criar no simples: dia vazio, nasce 3 × 10 a 12 × 60 s, edição na linha e herança do de cima do mesmo tipo (${largura}px)`, async ({ page }) => {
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
    await expect(page.getByRole('dialog', { name: 'Escolher exercício' }).getByRole('textbox', { name: 'Buscar na biblioteca' })).toHaveValue('supino');
    await escolherDaBiblioteca(page, 'Supino reto');

    // Primeiro da sessão: nasce com 3 × 10 a 12 × 60 s, sem pendência.
    const supino = linhaSimples(page, 'Supino reto');
    await expect(supino).toBeVisible();
    await esperarForca(supino, '3', '10 a 12', '60 s');
    await expect(supino.getByTestId('campo-invalido')).toHaveCount(0);
    await escolherNaLinha(supino, 'Séries', '4');
    await escolherNaLinha(supino, 'Repetições', '8 a 10');
    // Descanso digitado do jeito tolerante ("1 min 30"): o campo mostra o texto curto de 90 s.
    await digitarNaLinha(supino, 'Descanso', '1 min 30');
    await esperarForca(supino, '4', '8 a 10', '90 s');
    await expect(naoSalvo(page).first()).toBeVisible();

    // O segundo herda séries, repetições e descanso do de cima.
    await adicionarExercicio(page);
    await escolherDaBiblioteca(page, 'Crucifixo');
    await esperarForca(linhaSimples(page, 'Crucifixo'), '4', '8 a 10', '90 s');
    // Cardio sem cardio acima: 1 bloco contínuo de 20 min, só a Duração.
    await adicionarCardio(page);
    await escolherDaBiblioteca(page, 'Bike');
    const bike = linhaSimples(page, 'Bike');
    await expect(controle(bike, 'Duração')).toHaveAccessibleName('Duração: 20 min. Escolher.');
    await expect(controle(bike, 'Séries')).toHaveCount(0);
    await expect(bike.getByText('Cardio', { exact: true })).toBeVisible();
    // Força depois do cardio: herda do de força mais próximo (pula o cardio).
    await adicionarExercicio(page);
    await escolherDaBiblioteca(page, 'Desenvolvimento');
    await esperarForca(linhaSimples(page, 'Desenvolvimento'), '4', '8 a 10', '90 s');
    expect(await ordemDaLista(page)).toEqual(['Supino reto', 'Crucifixo', 'Bike', 'Desenvolvimento']);
    await semRolagemHorizontal(page);

    await salvar(page);
    await expect.poll(() => salvos.length).toBe(1);
    const [peito] = salvos[0].sessoes;
    expect(peito.exercicios.map((e) => e.nome)).toEqual(['Supino reto', 'Crucifixo', 'Bike', 'Desenvolvimento']);
    for (const e of peito.exercicios.filter((x) => x.modalidade !== 'CARDIO')) {
      expect(e.series).toHaveLength(4);
      // Nasce sem RIR nem observação (a metodologia padrão daria RIR 0 à WS): o exercício criado no Simples é simples (D19).
      for (const s of e.series) expect(s).toMatchObject({ tipo: 'WORKING', repsMin: 8, repsMax: 10, descansoSegundos: 90, esforco: null, alvoExtra: null });
      expect(new Set(e.series.map((s) => s.uid)).size).toBe(4);
    }
    const [blocoDaBike] = peito.exercicios[2].series;
    expect(peito.exercicios[2].series).toHaveLength(1);
    expect(blocoDaBike.cardio).toMatchObject({ duracaoMin: 20, distanciaKm: null, ritmo: null, zona: null, intervalos: null });

    // No Avançado é um bloco só de 4 séries, com o mesmo descanso.
    await radioDoModo(page, 'Avançado').click();
    await expect(page).toHaveURL(/modo=avancado/);
    await abrirExercicio(page, 'Supino reto');
    await expect(linhaDaSerie(page, /^Série 1 · WS.*, 4 séries, repetições 8 a 10.*, descanso 1 min 30 s/)).toBeVisible();
    await expect(linhaDaSerie(page, /^Série 2/)).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`alternar Avançado → Simples → Avançado não muda o conteúdo nem marca alteração, com o superset (${largura}px)`, async ({ page }) => {
    const ss = superset();
    const { api, salvos } = await abrirModelo(page, {
      largura, conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), inclinadoAvancado(), paralelasRestPause(), ...ss.exercicios], [ss.grupo])),
    });
    // Preferência nula e sem `?modo=`: o editor de sempre (D6).
    await expect(radioDoModo(page, 'Avançado')).toBeChecked();
    await radioDoModo(page, 'Simples').click();
    await painelDeVoltar(page).getByRole('button', { name: 'Mudar para o Simples', exact: true }).click();
    await expect(radioDoModo(page, 'Simples')).toBeChecked();
    await expect(page).toHaveURL(/modo=simples/);
    expect(await ordemDaLista(page)).toEqual(['Supino reto', 'Supino inclinado', 'Paralelas', 'Remada curvada', 'Puxada alta']);
    await expect(naoSalvo(page)).toHaveCount(0);
    await radioDoModo(page, 'Avançado').click();
    await expect(radioDoModo(page, 'Avançado')).toBeChecked();
    await expect(painelDeVoltar(page)).toHaveCount(0);

    // O conteúdo é o gravado: nada a salvar (o Salvar não manda PUT quando o rascunho é igual ao salvo).
    await expect(naoSalvo(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: PASSO_DE_DESFAZER })).toHaveCount(0);
    await salvar(page);
    await page.waitForTimeout(600);
    expect(salvos).toHaveLength(0);
    // E o avançado continua com o aquecimento, o Back off e o rest-pause.
    await abrirExercicio(page, 'Supino inclinado');
    await expect(linhaDaSerie(page, /^Série \d · Back off/)).toBeVisible();
    await expect(linhaDaSerie(page, /^Série 1 · Aquecimento/)).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`voltar ao simples com exercício avançado: aviso, linha "Avançado" com o resumo e "Editar no Avançado" (${largura}px)`, async ({ page }) => {
    const { api } = await abrirModelo(page, { largura, conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), inclinadoAvancado(), paralelasRestPause(), esteiraComZona()])) });
    await radioDoModo(page, 'Simples').click();
    const painel = painelDeVoltar(page);
    await expect(painel).toBeVisible();
    await expect(painel.getByText('3 exercícios usam recursos do Avançado. Eles continuam no treino como estão, nada se perde; no Simples, eles aparecem com “Editar no Avançado”.', { exact: true })).toBeVisible();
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
    // Lista única: sem painel do exercício nem tabela de séries; o avançado é uma linha com o selo e o resumo.
    await expect(page.getByRole('list', { name: 'Blocos do exercício' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Nova série', exact: true })).toHaveCount(0);
    for (const nome of ['Supino inclinado', 'Paralelas', 'Esteira']) {
      const linha = linhaSimples(page, nome);
      await expect(linha.getByText('Avançado', { exact: true })).toBeVisible();
      await expect(linha.getByRole('button', { name: `Editar no Avançado: ${nome}`, exact: true })).toBeVisible();
      await expect(linha.getByRole('button', { name: /^(Séries|Repetições|Descanso|Duração): / })).toHaveCount(0);
    }
    await expect(linhaSimples(page, 'Supino inclinado').getByText(/Aquec/)).toBeVisible();
    await expect(linhaSimples(page, 'Supino reto').getByText('Avançado', { exact: true })).toHaveCount(0);
    await esperarForca(linhaSimples(page, 'Supino reto'), '4', '10 a 12', '90 s');
    await semRolagemHorizontal(page);

    await page.getByRole('button', { name: 'Editar no Avançado: Supino inclinado', exact: true }).click();
    await expect(radioDoModo(page, 'Avançado')).toBeChecked();
    await expect(page.getByRole('button', { name: 'Nova série', exact: true })).toBeVisible();
    await expect(naoSalvo(page)).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('superset do Avançado no Simples: linha "Avançado · Superset" sem alça, linhas juntas; arrastar, mover, adicionar e excluir nunca desmontam o grupo', async ({ page }) => {
  const ss = superset();
  const { api, salvos } = await abrirModelo(page, {
    largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), ...ss.exercicios, crucifixoSimples()], [ss.grupo])),
  });
  expect(await ordemDaLista(page)).toEqual(['Supino reto', 'Remada curvada', 'Puxada alta', 'Crucifixo']);
  for (const nome of ['Remada curvada', 'Puxada alta']) {
    const linha = linhaSimples(page, nome);
    await expect(linha.getByText('Avançado · Superset', { exact: true })).toBeVisible();
    await expect(linha.getByTestId('alca-de-arraste')).toHaveCount(0);
    await expect(linha.getByRole('button', { name: `Editar no Avançado: ${nome}`, exact: true })).toBeVisible();
    await expect(linha.getByRole('button', { name: /^Séries: / })).toHaveCount(0);
  }
  for (const nome of ['Supino reto', 'Crucifixo']) await expect(linhaSimples(page, nome).getByTestId('alca-de-arraste')).toHaveCount(1);

  // O ⋯ da linha do grupo não move, não leva a outra sessão nem exclui (isso é do Avançado).
  const menuDoGrupo = await menuDaLinha(page, 'Remada curvada');
  await expect(acaoDoMenu(menuDoGrupo, 'Observação para o aluno')).toBeVisible();
  for (const rotulo of ['Mover para cima', 'Mover para baixo', 'Mover para outra sessão', 'Excluir exercício']) await expect(acaoDoMenu(menuDoGrupo, rotulo)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menuDoGrupo).toHaveCount(0);

  // Soltar o Crucifixo entre a Remada e a Puxada é recusado: a ordem não muda.
  await arrastar(page, linhaSimples(page, 'Crucifixo').getByTestId('alca-de-arraste'), linhaSimples(page, 'Puxada alta'));
  await expect(page.getByText(ORDEM_RECUSADA, { exact: true }).first()).toBeVisible();
  expect(await ordemDaLista(page)).toEqual(['Supino reto', 'Remada curvada', 'Puxada alta', 'Crucifixo']);
  await expect(naoSalvo(page)).toHaveCount(0);
  // 3.1: o aviso do recusado vem sem "Desfazer" (não há o que desfazer); 1.7: nem passo no histórico do editor.
  const avisoRecusado = page.getByRole('alert').filter({ hasText: ORDEM_RECUSADA });
  await expect(avisoRecusado).toBeVisible();
  await expect(avisoRecusado.getByRole('button', { name: 'Desfazer', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: PASSO_DE_DESFAZER })).toHaveCount(0);

  // Mover pelo ⋯: a linha solta passa por cima do grupo inteiro.
  await acaoDoMenu(await menuDaLinha(page, 'Crucifixo'), 'Mover para cima').click();
  await expect.poll(() => ordemDaLista(page)).toEqual(['Supino reto', 'Crucifixo', 'Remada curvada', 'Puxada alta']);
  await acaoDoMenu(await menuDaLinha(page, 'Supino reto'), 'Mover para baixo').click();
  await expect.poll(() => ordemDaLista(page)).toEqual(['Crucifixo', 'Supino reto', 'Remada curvada', 'Puxada alta']);
  await acaoDoMenu(await menuDaLinha(page, 'Supino reto'), 'Mover para baixo').click();
  await expect.poll(() => ordemDaLista(page)).toEqual(['Crucifixo', 'Remada curvada', 'Puxada alta', 'Supino reto']);

  // Excluir outra linha e desfazer: o grupo fica.
  await acaoDoMenu(await menuDaLinha(page, 'Crucifixo'), 'Excluir exercício').click();
  await expect.poll(() => ordemDaLista(page)).toEqual(['Remada curvada', 'Puxada alta', 'Supino reto']);
  await page.getByRole('button', { name: PASSO_DE_DESFAZER }).first().click();
  await expect.poll(() => ordemDaLista(page)).toEqual(['Crucifixo', 'Remada curvada', 'Puxada alta', 'Supino reto']);

  // Adicionar vai para o fim, sem tocar no grupo.
  await adicionarExercicio(page);
  await escolherDaBiblioteca(page, 'Supino inclinado');
  await expect.poll(() => ordemDaLista(page)).toEqual(['Crucifixo', 'Remada curvada', 'Puxada alta', 'Supino reto', 'Supino inclinado']);
  for (const nome of ['Remada curvada', 'Puxada alta']) await expect(linhaSimples(page, nome).getByText('Avançado · Superset', { exact: true })).toBeVisible();

  await salvar(page);
  await expect.poll(() => salvos.length).toBe(1);
  const [peito] = salvos[0].sessoes;
  expect(peito.exercicios.map((e) => e.nome)).toEqual(['Crucifixo', 'Remada curvada', 'Puxada alta', 'Supino reto', 'Supino inclinado']);
  expect(peito.exercicios.map((e) => e.grupoUid ?? null)).toEqual([null, GRUPO_DO_SUPERSET, GRUPO_DO_SUPERSET, null, null]);
  expect(peito.grupos).toEqual([expect.objectContaining({ uid: GRUPO_DO_SUPERSET, tecnica: 'SUPERSET' })]);

  // Ida e volta ao Avançado: o grupo e a ordem ficam.
  await radioDoModo(page, 'Avançado').click();
  await expect(radioDoModo(page, 'Avançado')).toBeChecked();
  await radioDoModo(page, 'Simples').click();
  await painelDeVoltar(page).getByRole('button', { name: 'Mudar para o Simples', exact: true }).click();
  await expect(radioDoModo(page, 'Simples')).toBeChecked();
  expect(await ordemDaLista(page)).toEqual(['Crucifixo', 'Remada curvada', 'Puxada alta', 'Supino reto', 'Supino inclinado']);
  await expect(naoSalvo(page)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('exercício novo herda do de cima do mesmo tipo só séries, repetições e descanso (sem carga, RIR nem observação), pulando o grupo e o cardio', async ({ page }) => {
  const ss = superset();
  // Base com tudo o que NÃO deve passar: RIR 2, carga fixa de 20 kg e observação.
  const base: ExercicioPlano = exercicio('base', {
    exercicioId: null, nome: 'Crucifixo com tudo', observacao: 'Desça devagar.',
    series: [1, 2, 3].map((n) => serie(`base-${n}`, { repsMin: 12, repsMax: 15, descansoSegundos: 60, esforco: rir(2), carga: { ...cargaDe('CARGA_FIXA'), valorKg: 20 } })),
  });
  const { api, salvos } = await abrirModelo(page, { largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [base, ...ss.exercicios], [ss.grupo])) });
  const daBase = linhaSimples(page, 'Crucifixo com tudo');
  await expect(daBase.getByText('Carga 20 kg', { exact: true })).toBeVisible();
  await expect(daBase.getByText('RIR 2', { exact: true })).toBeVisible();

  // Depois do superset (avançado, não serve de base): herda do "Crucifixo com tudo".
  await adicionarExercicio(page);
  await escolherDaBiblioteca(page, 'Supino reto');
  const supino = linhaSimples(page, 'Supino reto');
  await esperarForca(supino, '3', '12 a 15', '60 s');
  await expect(supino.getByText(/Carga|RIR|Desça devagar/)).toHaveCount(0);
  // Cardio: o primeiro nasce com 20 min; o seguinte herda a duração do cardio de cima.
  await adicionarCardio(page);
  await escolherDaBiblioteca(page, 'Bike');
  const bike = linhaSimples(page, 'Bike');
  await expect(controle(bike, 'Duração')).toHaveAccessibleName('Duração: 20 min. Escolher.');
  await escolherNaLinha(bike, 'Duração', '30 min');
  await adicionarCardio(page);
  await escolherDaBiblioteca(page, 'Esteira');
  await expect(controle(linhaSimples(page, 'Esteira'), 'Duração')).toHaveAccessibleName('Duração: 30 min. Escolher.');
  // Força depois de dois cardios: herda do Supino (o de força mais próximo).
  await escolherNaLinha(supino, 'Séries', '4');
  await adicionarExercicio(page);
  await escolherDaBiblioteca(page, 'Desenvolvimento');
  await esperarForca(linhaSimples(page, 'Desenvolvimento'), '4', '12 a 15', '60 s');

  await salvar(page);
  await expect.poll(() => salvos.length).toBe(1);
  const porNome = new Map(salvos[0].sessoes[0].exercicios.map((e) => [e.nome, e]));
  for (const [nome, n] of [['Supino reto', 4], ['Desenvolvimento', 4]] as const) {
    const e = porNome.get(nome)!;
    expect(e.observacao ?? null).toBeNull();
    expect(e.series).toHaveLength(n);
    for (const s of e.series) {
      expect(s).toMatchObject({ repsMin: 12, repsMax: 15, descansoSegundos: 60, esforco: null, alvoExtra: null });
      expect(s.carga?.modo).not.toBe('CARGA_FIXA');
    }
  }
  expect(porNome.get('Bike')!.series.map((s) => s.cardio?.duracaoMin)).toEqual([30]);
  expect(porNome.get('Esteira')!.series.map((s) => s.cardio?.duracaoMin)).toEqual([30]);
  // A base não muda.
  expect(porNome.get('Crucifixo com tudo')!.series.map((s) => s.esforco)).toEqual(Array(3).fill({ rir: 2, rpe: null }));
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('sem um do mesmo tipo acima (só o superset): força nasce 3 × 10 a 12 × 60 s e cardio 1 bloco contínuo de 20 min (390px)', async ({ page }) => {
  const ss = superset();
  const { api, salvos } = await abrirModelo(page, { largura: 390, modo: 'simples', conteudo: conteudo(dia('seg', 'Costas', 1, ss.exercicios, [ss.grupo])) });
  await adicionarCardio(page);
  await escolherDaBiblioteca(page, 'Esteira');
  const esteira = linhaSimples(page, 'Esteira');
  await expect(controle(esteira, 'Duração')).toHaveAccessibleName('Duração: 20 min. Escolher.');
  await expect(esteira.getByText('Avançado', { exact: true })).toHaveCount(0);
  await adicionarExercicio(page);
  await escolherDaBiblioteca(page, 'Supino reto');
  const supino = linhaSimples(page, 'Supino reto');
  await esperarForca(supino, '3', '10 a 12', '60 s');
  await expect(supino.getByTestId('campo-invalido')).toHaveCount(0);
  await semRolagemHorizontal(page);

  await salvar(page);
  await expect.poll(() => salvos.length).toBe(1);
  const porNome = new Map(salvos[0].sessoes[0].exercicios.map((e) => [e.nome, e]));
  const blocos = porNome.get('Esteira')!.series;
  expect(blocos).toHaveLength(1);
  expect(blocos[0].cardio).toMatchObject({ duracaoMin: 20, distanciaKm: null, ritmo: null, zona: null, intervalos: null });
  const series = porNome.get('Supino reto')!.series;
  expect(series).toHaveLength(3);
  for (const s of series) expect(s).toMatchObject({ tipo: 'WORKING', repsMin: 10, repsMax: 12, descansoSegundos: 60, esforco: null });
  expect(salvos[0].sessoes[0].exercicios.filter((e) => e.grupoUid === GRUPO_DO_SUPERSET).map((e) => e.nome)).toEqual(['Remada curvada', 'Puxada alta']);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('Observação pelo ⋯ abre a folha e aparece na linha; a lista de repetições traz os atalhos e o AMRAP; Desfazer volta o campo', async ({ page }) => {
  const { api, salvos } = await abrirModelo(page, { largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples()])) });
  const linha = linhaSimples(page, 'Supino reto');
  await acaoDoMenu(await menuDaLinha(page, 'Supino reto'), 'Observação para o aluno').click();
  const folha = page.getByRole('dialog', { name: 'Observação para o aluno' });
  await expect(folha).toBeVisible();
  await folha.getByRole('textbox', { name: 'Observação para o aluno' }).fill('Desça em 3 segundos.');
  await folha.getByRole('button', { name: 'Concluir', exact: true }).click();
  await expect(folha).toHaveCount(0);
  await expect(linha.getByText(/“Desça em 3 segundos\.”/)).toBeVisible();

  await controle(linha, 'Repetições').click();
  for (const opcao of ['6 a 8', '8 a 10', '10 a 12', '12 a 15', 'AMRAP']) await expect(page.getByRole('option', { name: opcao, exact: true })).toBeVisible();
  await page.getByRole('option', { name: 'AMRAP', exact: true }).click();
  await expect(controle(linha, 'Repetições')).toHaveAccessibleName('Repetições: AMRAP. Escolher.');
  await page.getByRole('button', { name: PASSO_DE_DESFAZER }).first().click();
  await expect(controle(linha, 'Repetições')).toHaveAccessibleName('Repetições: 10 a 12. Escolher.');
  await escolherNaLinha(linha, 'Repetições', 'AMRAP');

  await salvar(page);
  await expect.poll(() => salvos.length).toBe(1);
  const [e] = salvos[0].sessoes[0].exercicios;
  expect(e.observacao).toBe('Desça em 3 segundos.');
  for (const s of e.series) expect(s.amrap).toBe(true);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('RIR igual em todas as séries é simples, editável e com o RIR na linha; RIR diferente é Avançado (D19 revista)', async ({ page }) => {
  const { api, salvos } = await abrirModelo(page, { largura: 1280, conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), crucifixoRirIgual(), crucifixoRirDiferente()])) });
  await radioDoModo(page, 'Simples').click();
  const painel = painelDeVoltar(page);
  // Só o de RIR diferente vai para o aviso; o de RIR igual troca junto, sem perguntar.
  await expect(painel.getByText(UM_AVANCADO, { exact: true })).toBeVisible();
  await expect(linhaDoAviso(painel, 'Crucifixo na polia').getByText('RIR diferente por série', { exact: true })).toBeVisible();
  await expect(painel.getByText('Crucifixo', { exact: true })).toHaveCount(0);
  await painel.getByRole('button', { name: 'Mudar para o Simples', exact: true }).click();
  await expect(radioDoModo(page, 'Simples')).toBeChecked();

  const linha = linhaSimples(page, 'Crucifixo');
  await esperarForca(linha, '3', '12 a 15', '60 s');
  await expect(linha.getByText('RIR 0 (Falha)', { exact: true })).toBeVisible();
  await expect(linha.getByText('Avançado', { exact: true })).toHaveCount(0);
  // De 3 para 4 séries a nova leva o mesmo RIR.
  await escolherNaLinha(linha, 'Séries', '4');

  const polia = linhaSimples(page, 'Crucifixo na polia');
  await expect(polia.getByText('Avançado', { exact: true })).toBeVisible();
  await expect(polia.getByRole('button', { name: /^Séries: / })).toHaveCount(0);
  await expect(polia.getByRole('button', { name: 'Editar no Avançado: Crucifixo na polia', exact: true })).toBeVisible();

  await salvar(page);
  await expect.poll(() => salvos.length).toBe(1);
  const [peito] = salvos[0].sessoes;
  expect(peito.exercicios.find((e) => e.nome === 'Crucifixo')?.series.map((s) => s.esforco)).toEqual(Array(4).fill({ rir: 0, rpe: null }));
  // O de RIR diferente segue gravado, intacto.
  expect(peito.exercicios.find((e) => e.nome === 'Crucifixo na polia')?.series.map((s) => s.esforco?.rir)).toEqual([2, 1, 0]);
  expect(peito.exercicios.find((e) => e.nome === 'Supino reto')?.series.every((s) => s.esforco === null)).toBe(true);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('treino colado abre no modo preferido: a WS com o RIR 0 da metodologia é simples, com "RIR 0 (Falha)" na linha; a com aquecimento e Back off é Avançado', async ({ page }) => {
  const { api } = await abrirModelo(page, { largura: 1280, conteudo: conteudo(), preferencias: { modoDoEditor: 'SIMPLES' } });
  await expect(radioDoModo(page, 'Simples')).toBeChecked();
  await page.getByRole('button', { name: 'Trazer pronto', exact: true }).first().click();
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
  await page.getByRole('button', { name: 'Conferir', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await page.getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Trazer para o editor', exact: true })).toHaveCount(0);
  await expect(radioDoModo(page, 'Simples')).toBeChecked();

  // O importador usa o RIR 0 que a metodologia padrão dá à WS: igual nas três séries, a linha o mostra (D19 revista).
  const puxada = linhaSimples(page, 'Puxada fictícia');
  await expect(controle(puxada, 'Séries')).toHaveAccessibleName('Séries: 3. Escolher.');
  await expect(controle(puxada, 'Repetições')).toHaveAccessibleName('Repetições: 8 a 12. Escolher.');
  await expect(puxada.getByText('RIR 0 (Falha)', { exact: true })).toBeVisible();
  await expect(puxada.getByText('Avançado', { exact: true })).toHaveCount(0);

  const remada = linhaSimples(page, 'Remada fictícia na polia');
  await expect(remada.getByText('Avançado', { exact: true })).toBeVisible();
  await expect(remada.getByRole('button', { name: 'Editar no Avançado: Remada fictícia na polia', exact: true })).toBeVisible();
  await expect(remada.getByRole('button', { name: /^Séries: / })).toHaveCount(0);
  expect(await ordemDaLista(page)).toEqual(['Remada fictícia na polia', 'Puxada fictícia']);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('RIR opcional pelo ⋯: o mesmo RIR em todas as séries, a série nova o leva, e tirar limpa todas', async ({ page }) => {
  const { api, salvos } = await abrirModelo(page, { largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [crucifixoSimples()])) });
  const linha = linhaSimples(page, 'Crucifixo');
  await expect(linha.getByText(/RIR/)).toHaveCount(0);
  const abrirFolha = async () => {
    await acaoDoMenu(await menuDaLinha(page, 'Crucifixo'), 'RIR (opcional)').click();
    const folha = page.getByRole('dialog', { name: 'RIR (opcional)' });
    await expect(folha).toBeVisible();
    return folha;
  };
  let folha = await abrirFolha();
  await expect(folha.getByText('Vale para as 3 séries. “—” tira o RIR de todas.', { exact: true })).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Tirar o RIR de todas as séries', exact: true })).toHaveCount(0);
  await folha.getByRole('button', { name: /^RIR de Crucifixo: .*\. Escolher\.$/ }).click();
  await page.getByRole('option', { name: '2', exact: true }).click();
  await folha.getByRole('button', { name: 'Aplicar RIR', exact: true }).click();
  await expect(folha).toHaveCount(0);
  await expect(linha.getByText('RIR 2', { exact: true })).toBeVisible();
  // De 3 para 4: a série nova leva o RIR.
  await escolherNaLinha(linha, 'Séries', '4');
  await salvar(page);
  await expect.poll(() => salvos.length).toBe(1);
  expect(salvos[0].sessoes[0].exercicios[0].series.map((s) => s.esforco)).toEqual(Array(4).fill({ rir: 2, rpe: null }));

  folha = await abrirFolha();
  await folha.getByRole('button', { name: 'Tirar o RIR de todas as séries', exact: true }).click();
  await expect(folha).toHaveCount(0);
  await expect(linha.getByText(/RIR/)).toHaveCount(0);
  await salvar(page);
  await expect.poll(() => salvos.length).toBe(2);
  const series = salvos[1].sessoes[0].exercicios[0].series;
  expect(series).toHaveLength(4);
  for (const s of series) expect(s).toMatchObject({ esforco: null, repsMin: 12, repsMax: 15, descansoSegundos: 60 });
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('carga opcional pelo ⋯: 20 kg vira CARGA_FIXA em todas as séries e aparece na linha', async ({ page }) => {
  const { api, salvos } = await abrirModelo(page, { largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples()])) });
  await acaoDoMenu(await menuDaLinha(page, 'Supino reto'), 'Carga (opcional)').click();
  const folha = page.getByRole('dialog', { name: 'Carga (opcional)' });
  await expect(folha.getByText('Vale para as 4 séries. Vazio: a carga fica como está.', { exact: true })).toBeVisible();
  await folha.getByRole('textbox', { name: 'Carga' }).fill('20');
  await folha.getByRole('button', { name: 'Aplicar carga', exact: true }).click();
  await expect(folha).toHaveCount(0);
  await expect(linhaSimples(page, 'Supino reto').getByText('Carga 20 kg', { exact: true })).toBeVisible();
  await salvar(page);
  await expect.poll(() => salvos.length).toBe(1);
  const series = salvos[0].sessoes[0].exercicios[0].series;
  expect(series).toHaveLength(4);
  for (const s of series) expect(s.carga).toMatchObject({ modo: 'CARGA_FIXA', valorKg: 20 });
  for (const s of series) expect(s).toMatchObject({ repsMin: 10, repsMax: 12, descansoSegundos: 90 });
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('largura: 1280 com carga e RIR na linha sem corte e o ⓘ inteiro na janela; 390 empilha sem rolagem e sem corte', async ({ page }) => {
  // O mais apertado: carga fixa de 20 kg e "RIR 0 (Falha)" na mesma linha.
  const comCarga = { ...crucifixoRirIgual(), uid: 'crucifixo-carga', nome: 'Crucifixo com carga' };
  comCarga.series = comCarga.series.map((s, i) => ({ ...s, uid: `crucifixo-carga-${i}`, carga: { modo: 'CARGA_FIXA' as const, percentualMin: null, percentualMax: null, valorKg: 20 } }));
  const { api } = await abrirModelo(page, { largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), crucifixoRirIgual(), comCarga])) });
  const pesada = linhaSimples(page, 'Crucifixo com carga');
  await expect(pesada.getByText('Carga 20 kg', { exact: true })).toBeVisible();
  await expect(pesada.getByText('RIR 0 (Falha)', { exact: true })).toBeVisible();
  expect(await cortados(pesada)).toEqual([]);
  // Na linha do PC: os três campos ao lado do nome, dentro da linha.
  const caixa = (await caixaParada(pesada))!;
  for (const campo of ['Séries', 'Repetições', 'Descanso'] as const) {
    const b = (await caixaParada(controle(pesada, campo)))!;
    expect(b.x + b.width).toBeLessThanOrEqual(caixa.x + caixa.width + 1);
    expect(b.y + b.height).toBeLessThanOrEqual(caixa.y + caixa.height + 1);
  }
  // O ⓘ abre o balão com a frase, inteiro na janela.
  await pesada.getByRole('button', { name: 'Sobre o RIR', exact: true }).click();
  const balao = page.getByText(/^RIR é quantas repetições você ainda conseguiria fazer/).last();
  await expect(balao).toBeVisible();
  const b = (await caixaParada(balao))!;
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(1280);
  await page.keyboard.press('Escape');
  await semRolagemHorizontal(page);

  // 390: empilha (nome em cima, campos embaixo), sem rolagem horizontal, alvos de 44 e nada cortado.
  await page.setViewportSize({ width: 390, height: 844 });
  for (const nome of ['Supino reto', 'Crucifixo', 'Crucifixo com carga']) {
    const linha = linhaSimples(page, nome);
    await linha.scrollIntoViewIfNeeded();
    const nomeDaLinha = (await caixaParada(linha.getByText(nome, { exact: true }).first()))!;
    for (const campo of ['Séries', 'Repetições', 'Descanso'] as const) {
      const botao = controle(linha, campo);
      await botao.scrollIntoViewIfNeeded();
      await expect(botao).toBeVisible();
      const c = (await caixaParada(botao))!;
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.width).toBeLessThanOrEqual(390);
      expect(c.height).toBeGreaterThanOrEqual(44);
      expect(c.y).toBeGreaterThanOrEqual(nomeDaLinha.y + nomeDaLinha.height - 1);
      expect(await cortados(botao), `${nome} · ${campo} cortado`).toEqual([]);
    }
    expect(await cortados(linha), `${nome} cortado`).toEqual([]);
  }
  await expect(controle(linhaSimples(page, 'Supino reto'), 'Descanso')).toHaveAccessibleName('Descanso: 90 s. Escolher.');
  await expect(linhaSimples(page, 'Crucifixo').getByText('RIR 0 (Falha)', { exact: true })).toBeVisible();
  await expect(linhaSimples(page, 'Supino reto').getByText(/RIR|Carga/)).toHaveCount(0);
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
    // Sanfona (15/12): a série 1 aberta com o ✓ e as outras 3 em linha fechada.
    await expect(folha.getByRole('checkbox')).toHaveCount(1);
    await expect(folha.getByRole('button', { name: /^Série \d, .*abrir para registrar$/ })).toHaveCount(3);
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
  const linha = linhaSimples(page, 'Supino reto');
  await controle(linha, 'Repetições').click();
  await page.getByRole('textbox', { name: 'Digite ou escolha', exact: true }).fill('abc');
  await expect(page.getByText(MENSAGEM_DE_REPS_INVALIDAS, { exact: true })).toBeVisible();
  await expect(page.getByRole('option')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('textbox', { name: 'Digite ou escolha', exact: true })).toHaveCount(0);
  await expect(controle(linha, 'Repetições')).toHaveAccessibleName('Repetições: 10 a 12. Escolher.');
  await expect(naoSalvo(page)).toHaveCount(0);
  await salvar(page);
  await page.waitForTimeout(500);
  expect(salvos).toHaveLength(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('cardio no simples: só a Duração; com zona fica Avançado', async ({ page }) => {
  const { api, salvos } = await abrirModelo(page, { largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Cardio', 1, [bikeSoDuracao(), esteiraComZona()])) });
  const bike = linhaSimples(page, 'Bike');
  await expect(controle(bike, 'Duração')).toHaveAccessibleName('Duração: 20 min. Escolher.');
  await expect(controle(bike, 'Séries')).toHaveCount(0);
  await expect(controle(bike, 'Descanso')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /Distância/ })).toHaveCount(0);
  await digitarNaLinha(bike, 'Duração', '35');
  await expect(controle(bike, 'Duração')).toHaveAccessibleName('Duração: 35 min. Escolher.');

  const esteira = linhaSimples(page, 'Esteira');
  await expect(esteira.getByText('Avançado', { exact: true })).toBeVisible();
  await expect(esteira.getByRole('button', { name: 'Editar no Avançado: Esteira', exact: true })).toBeVisible();
  await expect(controle(esteira, 'Duração')).toHaveCount(0);

  await salvar(page);
  await expect.poll(() => salvos.length).toBe(1);
  const [b, e] = salvos[0].sessoes[0].exercicios;
  expect(b.series.map((s) => s.cardio?.duracaoMin)).toEqual([35]);
  expect(e.series[0].cardio).toMatchObject({ duracaoMin: 25, zona: 2 });
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('pendência no Simples: "Ir à primeira pendência" leva o foco ao campo da linha; o resumo da faixa só traz as séries por grupo (1280)', async ({ page }) => {
  // Exercício sem séries (o treinador apagou): a pendência "Sem séries" que o exercício novo do Simples nunca tem.
  const semSeries: ExercicioPlano = exercicio('sem-series', { exercicioId: null, nome: 'Rosca fictícia', series: [] });
  const { api } = await abrirModelo(page, { largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Braço', 1, [supinoSimples(), semSeries])) });
  const linha = linhaSimples(page, 'Rosca fictícia');
  await expect(linha.getByTestId('campo-invalido')).toHaveCount(1);
  await page.getByRole('button', { name: /Ir à primeira pendência$/ }).first().click();
  await expect(controle(linha, 'Séries')).toBeFocused();
  // Abaixo de 1440 o resumo é a faixa do cartão da sessão, sem "Séries por tipo".
  await expect(page.getByTestId('coluna-direita-simples')).toHaveCount(0);
  await expect(page.getByText('Séries por grupo', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Séries por tipo e por grupo', { exact: true })).toHaveCount(0);
  // Escolher as séries tira a pendência.
  await escolherNaLinha(linha, 'Séries', '3');
  await expect(linha.getByTestId('campo-invalido')).toHaveCount(0);
  await expect(page.getByText('Sem pendências', { exact: true })).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('1440: coluna da direita só com o Resumo da sessão (sem "Prévia para o aluno"; o "Ver como o aluno" fica no topo)', async ({ page }) => {
  const { api } = await abrirModelo(page, { largura: 1440, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), crucifixoSimples(), bikeSoDuracao()])) });
  const coluna = page.getByTestId('coluna-direita-simples');
  await expect(coluna).toBeVisible();
  await expect(coluna.getByText('Resumo da sessão', { exact: true })).toBeVisible();
  // Sem "Séries por tipo" no Simples e, com a sessão toda simples, sem "de trabalho" (2.4): as séries por grupo (Supino 4 + Crucifixo 3).
  await expect(coluna.getByText('Séries por grupo', { exact: true })).toBeVisible();
  await expect(coluna.getByText('Séries de trabalho por grupo', { exact: true })).toHaveCount(0);
  await expect(coluna.getByLabel('Peito: 7', { exact: true })).toBeVisible();
  await expect(coluna.getByText('Séries por tipo', { exact: true })).toHaveCount(0);
  // Nada de prévia por exercício na coluna (nem o "Descanso de X s depois da série"): quem quer ver como o aluno usa o botão do topo.
  await expect(page.getByText('Prévia para o aluno')).toHaveCount(0);
  await expect(page.getByRole('group', { name: /^Prévia para o aluno/ })).toHaveCount(0);
  await expect(page.getByText(/depois da série$/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Ver como o aluno/ }).first()).toBeVisible();
  // Tocar no nome ainda escolhe a linha (destaque e "Editar no Avançado"), só não há mais prévia para seguir.
  const crucifixo = linhaSimples(page, 'Crucifixo');
  const botaoDoNome = crucifixo.getByRole('button', { name: /^Crucifixo/ });
  // No canto de cima (sobre o nome, que deixa o clique passar): o meio do botão esticado fica sob o "Adicionar observação" (2.2).
  await botaoDoNome.click({ position: { x: 8, y: 8 } });
  await expect(botaoDoNome).toHaveAttribute('aria-current', 'true');
  await semRolagemHorizontal(page);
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

// ---- Rodada 2 (03/12): o que o `EditorDeTreino` faz no Simples (sem jest viável do editor, a cobertura é por aqui) ----

const irAPrimeiraPendencia = (page: Page) => page.getByRole('button', { name: /Ir à primeira pendência$/ }).first().click();
const botaoDoNome = (linha: Locator, nome: string) => linha.getByRole('button', { name: new RegExp(`^${nome}`) });

test('1.1: pendência de nome em outra sessão: estando na Segunda, "Ir à primeira pendência" abre a Quarta e a folha "Nome de exibição e vídeo" com o erro', async ({ page }) => {
  const semNome = exercicio('sem-nome', { exercicioId: null, nome: '', series: [1, 2, 3].map((n) => serie(`sem-nome-${n}`, { repsMin: 10, repsMax: 12, descansoSegundos: 60 })) });
  const { api } = await abrirModelo(page, { largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples()]), dia('qua', 'Costas', 3, [semNome])) });
  await expect(linhaSimples(page, 'Supino reto')).toBeVisible();
  await expect(linhaSimples(page, 'Exercício sem nome')).toHaveCount(0);
  await irAPrimeiraPendencia(page);
  await expect(linhaSimples(page, 'Exercício sem nome')).toBeVisible();
  await expect(linhaSimples(page, 'Supino reto')).toHaveCount(0);
  const folha = page.getByRole('dialog', { name: 'Nome de exibição e vídeo' });
  await expect(folha).toBeVisible();
  await expect(folha.getByText('Exercício sem nome.', { exact: true })).toBeVisible();
  await folha.getByRole('textbox', { name: 'Nome de exibição' }).fill('Remada fictícia');
  await folha.getByRole('button', { name: 'Concluir', exact: true }).click();
  await expect(folha).toHaveCount(0);
  await expect(linhaSimples(page, 'Remada fictícia')).toBeVisible();
  await expect(page.getByText('Sem pendências', { exact: true })).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('1.2a: pendência só do grupo (descanso do superset inválido): a linha do primeiro membro fica escolhida e o foco vai ao "Editar no Avançado" dele', async ({ page }) => {
  const ss = superset();
  // Só o grupo tem erro (descanso depois do grupo fora da faixa); os membros e o supino são válidos.
  const { api } = await abrirModelo(page, {
    largura: 1280, modo: 'simples', conteudo: conteudo(dia('seg', 'Costas', 1, [supinoSimples(), ...ss.exercicios], [{ ...ss.grupo, descansoAposSegundos: 99999 }])),
  });
  const remada = linhaSimples(page, 'Remada curvada');
  // Sem escolha, a primeira linha (Supino) fica escolhida: a Remada, segunda, ainda não.
  await expect(botaoDoNome(remada, 'Remada curvada')).not.toHaveAttribute('aria-current', 'true');
  await irAPrimeiraPendencia(page);
  await expect(remada.getByRole('button', { name: 'Editar no Avançado: Remada curvada', exact: true })).toBeFocused();
  await expect(botaoDoNome(remada, 'Remada curvada')).toHaveAttribute('aria-current', 'true');
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('1.2b e 3.2: carga fixa sem valor é linha "Avançado" com "Falta a carga"; a pendência foca o "Editar no Avançado"; sem Carga/RIR no ⋯; editar outra linha não a toca', async ({ page }) => {
  const semCarga = exercicio('sem-carga', {
    exercicioId: null, nome: 'Crucifixo sem carga',
    series: [1, 2, 3].map((n) => serie(`sem-carga-${n}`, { repsMin: 12, repsMax: 15, descansoSegundos: 60, carga: { modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: null } })),
  });
  const { api, salvos } = await abrirModelo(page, { largura: 1280, conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), semCarga])) });
  // O aviso de voltar ao Simples o lista como recurso ("Carga fixa ainda sem valor"), não como erro.
  await radioDoModo(page, 'Simples').click();
  const painel = painelDeVoltar(page);
  await expect(painel.getByText(UM_AVANCADO, { exact: true })).toBeVisible();
  await expect(linhaDoAviso(painel, 'Crucifixo sem carga').getByText('Carga fixa ainda sem valor', { exact: true })).toBeVisible();
  await painel.getByRole('button', { name: 'Mudar para o Simples', exact: true }).click();
  await expect(radioDoModo(page, 'Simples')).toBeChecked();

  const linha = linhaSimples(page, 'Crucifixo sem carga');
  await expect(linha.getByText('Falta a carga', { exact: true })).toBeVisible();
  // Só por isso é "Avançado": o selo "Avançado" sairia repetido com o "Falta a carga".
  await expect(linha.getByText('Avançado', { exact: true })).toHaveCount(0);
  await expect(linha.getByRole('button', { name: /^(Séries|Repetições|Descanso): / })).toHaveCount(0);
  const editar = linha.getByRole('button', { name: 'Editar no Avançado: Crucifixo sem carga', exact: true });
  await expect(editar).toBeVisible();

  // A pendência (a carga obrigatória) está numa linha sem campo: o foco vai ao "Editar no Avançado".
  await irAPrimeiraPendencia(page);
  await expect(editar).toBeFocused();
  await expect(botaoDoNome(linha, 'Crucifixo sem carga')).toHaveAttribute('aria-current', 'true');

  const menu = await menuDaLinha(page, 'Crucifixo sem carga');
  await expect(acaoDoMenu(menu, 'Observação para o aluno')).toBeVisible();
  await expect(acaoDoMenu(menu, 'Carga (opcional)')).toHaveCount(0);
  await expect(acaoDoMenu(menu, 'RIR (opcional)')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // Editar outra linha e gravar: a carga fixa sem valor segue como estava.
  await escolherNaLinha(linhaSimples(page, 'Supino reto'), 'Séries', '3');
  await salvar(page);
  await expect.poll(() => salvos.length).toBe(1);
  const gravado = salvos[0].sessoes[0].exercicios.find((e) => e.nome === 'Crucifixo sem carga')!;
  // `serieNormalizada` omite o `valorKg` nulo ao gravar (ausente = nulo): compara pelo valor, não pela chave.
  const semValor = (x: ExercicioPlano) => x.series.map(({ carga: c, ...resto }) => ({ ...resto, carga: c && { ...c, valorKg: c.valorKg ?? null } }));
  expect(semValor(gravado)).toMatchObject(semValor(semCarga));
  expect(salvos[0].sessoes[0].exercicios.find((e) => e.nome === 'Supino reto')!.series).toHaveLength(3);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

for (const largura of [1280, 390]) {
  test(`2.2: observação na própria linha: "Adicionar observação" abre a folha, o texto aparece na linha e tocar nele reabre (${largura}px)`, async ({ page }) => {
    const { api, salvos } = await abrirModelo(page, { largura, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), crucifixoSimples()])) });
    const linha = linhaSimples(page, 'Crucifixo');
    await expect(botaoDoNome(linha, 'Crucifixo')).not.toHaveAttribute('aria-current', 'true');
    await linha.getByRole('button', { name: 'Adicionar observação para Crucifixo', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Observação para o aluno' });
    await expect(folha).toBeVisible();
    await folha.getByRole('textbox', { name: 'Observação para o aluno' }).fill('Desça em 3 segundos');
    await folha.getByRole('button', { name: 'Concluir', exact: true }).click();
    await expect(folha).toHaveCount(0);

    const naLinha = linha.getByRole('button', { name: 'Desça em 3 segundos. Editar a observação de Crucifixo', exact: true });
    await expect(naLinha).toBeVisible();
    await expect(naLinha).toContainText('“Desça em 3 segundos”');
    await expect(linha.getByRole('button', { name: /^Adicionar observação/ })).toHaveCount(0);
    // Tocar na observação escolhe a linha; o botão do nome não leva a observação no nome acessível (2.2).
    await expect(botaoDoNome(linha, 'Crucifixo')).toHaveAttribute('aria-current', 'true');
    await expect(botaoDoNome(linha, 'Crucifixo')).not.toHaveAccessibleName(/Desça/);

    await naLinha.click();
    await expect(folha).toBeVisible();
    await expect(folha.getByRole('textbox', { name: 'Observação para o aluno' })).toHaveValue('Desça em 3 segundos');
    await folha.getByRole('button', { name: 'Concluir', exact: true }).click();
    await expect(folha).toHaveCount(0);
    await semRolagemHorizontal(page);

    await salvar(page);
    await expect.poll(() => salvos.length).toBe(1);
    expect(salvos[0].sessoes[0].exercicios.map((e) => e.observacao ?? null)).toEqual([null, 'Desça em 3 segundos']);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('2.4: sessão toda simples sem "de trabalho" na faixa e no resumo; com avançado na sessão, e no modo Avançado, com (1440)', async ({ page }) => {
  // Segunda: 4 + 3 séries, toda simples. Quarta: Desenvolvimento com dois descansos (Avançado, 2 WS) e o Crucifixo de RIR igual (3).
  const { api } = await abrirModelo(page, {
    largura: 1440, modo: 'simples',
    conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples(), crucifixoSimples()]), dia('qua', 'Ombros', 3, [desenvolvimentoDescansos(), crucifixoRirIgual()])),
  });
  const coluna = page.getByTestId('coluna-direita-simples');
  // 11/12: os totais em selos, no cabeçalho da sessão (depois de "Segunda · …") e no resumo da coluna.
  await expect(linhaDoCabecalho(page)).toContainText(/^Segunda · /);
  await esperarSelos(totaisDoCabecalho(page), ['2 exercícios', '7 séries'], { semTrabalho: true });
  await esperarSelos(totaisDoResumo(coluna), ['2 exercícios', '7 séries'], { semTrabalho: true });
  await expect(coluna.getByText('Séries por grupo', { exact: true })).toBeVisible();
  await expect(coluna.getByText('Séries de trabalho por grupo', { exact: true })).toHaveCount(0);

  // Com um avançado na sessão, os textos do Avançado.
  await page.getByRole('tab', { name: /Ombros/ }).click();
  await expect(linhaDoCabecalho(page)).toContainText(/^Quarta · /);
  await esperarSelos(totaisDoCabecalho(page), ['2 exercícios', '5 séries', '5 de trabalho']);
  await esperarSelos(totaisDoResumo(coluna), ['2 exercícios', '5 séries', '5 de trabalho']);
  await expect(coluna.getByText('Séries de trabalho por grupo', { exact: true })).toBeVisible();
  await expect(coluna.getByText('Séries por grupo', { exact: true })).toHaveCount(0);

  // No Avançado, a sessão toda simples também diz "de trabalho".
  await radioDoModo(page, 'Avançado').click();
  await expect(radioDoModo(page, 'Avançado')).toBeChecked();
  await page.getByRole('tab', { name: /Peito/ }).click();
  await expect(linhaDoCabecalho(page)).toContainText(/^Segunda · /);
  await esperarSelos(totaisDoCabecalho(page), ['2 exercícios', '7 séries', '7 de trabalho']);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

/** O menor bloco que tem o seletor do modo e o `junto` (o título "Sessões" ou o "Trazer pronto"): o pai comum mais fundo. */
const linhaDoSeletor = (page: Page, junto: Locator) => page.locator('div').filter({ has: junto }).filter({ has: segmentoDoModo(page) }).last();
const TRAZER = 'Trazer pronto';
// "Sem pendências" saiu da linha das Sessões e mora no botão da validação do topo (#218, `EditorDeTreino`).
const validacaoDoTopo = (page: Page) => page.getByTestId('botao-da-validacao');

for (const largura of [1280, 390]) {
  test(`2.5: o seletor Simples · Avançado mora na linha "Sessões" (com o selo e o "Trazer pronto") nos dois modos e troca o modo (${largura}px)`, async ({ page }) => {
    const { api } = await abrirModelo(page, { largura, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples()])) });
    const conferir = async () => {
      const linha = linhaDoSeletor(page, page.getByRole('heading', { name: 'Sessões', level: 2, exact: true }));
      await expect(linha.getByRole('button', { name: TRAZER, exact: true })).toBeVisible();
      await expect(validacaoDoTopo(page)).toHaveText('Sem pendências');
      // A linha não leva as abas das sessões (o seletor não ganhou faixa própria acima delas).
      await expect(linha.getByRole('tablist')).toHaveCount(0);
      await expect(segmentoDoModo(page)).toBeVisible();
    };
    await expect(radioDoModo(page, 'Simples')).toBeChecked();
    await conferir();
    await radioDoModo(page, 'Avançado').click();
    await expect(radioDoModo(page, 'Avançado')).toBeChecked();
    await expect(page).toHaveURL(/modo=avancado/);
    await conferir();
    await radioDoModo(page, 'Simples').click();
    await expect(radioDoModo(page, 'Simples')).toBeChecked();
    await expect(linhaSimples(page, 'Supino reto')).toBeVisible();
    await semRolagemHorizontal(page);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('2.5: no dia de treino único (sem a linha "Sessões"), o seletor fica na linha do "Trazer pronto" e troca o modo', async ({ page }) => {
  const { api } = await abrirModelo(page, { largura: 1280, modo: 'simples', tipo: 'SESSAO_TREINO', conteudo: conteudo(dia('seg', 'Peito', 1, [supinoSimples()])) });
  await expect(page.getByRole('heading', { name: 'Sessões', level: 2, exact: true })).toHaveCount(0);
  const linha = linhaDoSeletor(page, page.getByRole('button', { name: TRAZER, exact: true }));
  await expect(linha.getByRole('button', { name: TRAZER, exact: true })).toBeVisible();
  await expect(validacaoDoTopo(page)).toHaveText('Sem pendências');
  await expect(linhaSimples(page, 'Supino reto')).toBeVisible();
  await radioDoModo(page, 'Avançado').click();
  await expect(radioDoModo(page, 'Avançado')).toBeChecked();
  await expect(linhaDoSeletor(page, page.getByRole('button', { name: TRAZER, exact: true }))).toBeVisible();
  await expect(validacaoDoTopo(page)).toHaveText('Sem pendências');
  await radioDoModo(page, 'Simples').click();
  await expect(linhaSimples(page, 'Supino reto')).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});
