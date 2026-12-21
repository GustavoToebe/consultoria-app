import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Cardio, Carga, ConteudoTreino, PainelAluno, Serie, Sessao } from '../src/api/tipos';
import { exercicio, serie, sessao as sessaoDoPlano } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { abrirSerie, fixarHoje, sessaoComCardio, sessaoComTecnicas, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';
import { abrirExercicio, abrirModelo, BIBLIOTECA } from './editor-cardio-e-mover.dados';

/**
 * Capturas da reunião de 08/12 (frentes F1 e F2). Só rodam com `CAPTURAS_PASTA=<pasta>`; gravam
 * `<estado>-<largura>-<tema>.png` (tema `escuro` ou `claro`), só dados fictícios:
 * - A `aluno-series-apagadas` e `aluno-series-aviso` (390 e 1280): as cinco séries da metodologia padrão ainda não feitas, com a
 *   meta "6 a 8 até a falha", o "Último" da WS (aberta na sanfona) e, no segundo, o aviso de progressão da WS.
 * - B `aluno-feeder-aquecimento-feitos` (390): ✓ do aquecimento e do feeder sem digitar carga, com o resumo ao vivo.
 * - C `aluno-restpause-antes` e `aluno-restpause-depois` (390 e 1280): cartão com etapas, antes e depois da etapa inicial.
 * - D `editor-descanso-ativo` e `editor-descanso` (390 e 1280): sessão vazia de cada tipo no editor.
 * - E `editor-hiit` (editor, "Sem aquecimento") e `aluno-hiit-timer` (timer "Tiro" / "Intervalo 3 de 10"), em 390 e 1280.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.skip(!PASTA, 'Só com CAPTURAS_PASTA');
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const TEMAS = ['ESCURO', 'CLARO'] as const;
type Tema = typeof TEMAS[number];
const LARGURAS = [390, 1280] as const;

/** `inteira`: a página toda (o aluno rola o documento); senão a janela, com `alvo` ao centro (o editor rola numa caixa interna). */
async function tirar(page: Page, estado: string, largura: number, tema: Tema, alvo?: Locator) {
  if (alvo) await alvo.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${PASTA}/${estado}-${largura}-${tema === 'ESCURO' ? 'escuro' : 'claro'}.png`, fullPage: !alvo });
}

/** Tela do aluno com o plano dado; `painel` troca campos do pacote (última carga, anteriores) e `retorno` liga o "Concluir treino". */
async function abrirAluno(page: Page, tema: Tema, largura: number, sessoes: Sessao[], caminho: string, { retorno = false, painel = {} as Partial<PainelAluno> } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema] as const);
  const base = await sessaoDeAlunoComTreino(page, sessoes);
  const pacote = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  await simularApi(page, {
    ...base,
    ...(retorno ? await sessao(page, ALUNO, { retornoHabilitado: true }) : {}),
    'GET /aluno/painel': { corpo: { ...pacote, ...painel } },
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: { id: string }[] }).registros;
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
  });
  await page.goto(caminho);
}

// ---------------------------------------------------------------------------------------------------------------- A e B
const NENHUMA: Carga = { modo: 'NENHUMA', percentualMin: null, percentualMax: null };
const serieDoAluno = (uid: string, tipo: string, repsMin: number, repsMax: number, carga: Carga, rir: number | null): Serie =>
  ({ uid, tipo, repsMin, repsMax, carga, esforco: rir === null ? null : { rir }, descansoSegundos: null });

/** Metodologia padrão: aquecimento, FS, WS ("6 a 8 até a falha"), Top set e Back off, na ordem do plano (a WS antes do Top set). */
function sessaoDasCincoSeries(): Sessao[] {
  const [sessao] = [sessaoFalsa('sx', 'Treino curto', 1, 1)];
  sessao.exercicios[0] = { ...sessao.exercicios[0], exercicioId: 'x1', nome: 'Supino de teste', series: [
    serieDoAluno('aq', 'WARM_UP', 10, 15, NENHUMA, null),
    serieDoAluno('fs', 'FEEDER', 3, 5, { modo: 'PERCENTUAL_WS', percentualMin: 85, percentualMax: null }, null),
    serieDoAluno('ws', 'WORKING', 6, 8, { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, 0),
    serieDoAluno('top', 'TOP_SET', 6, 8, { modo: 'ACIMA_DA_ANTERIOR', percentualMin: null, percentualMax: null }, 0),
    serieDoAluno('bo', 'BACK_OFF', 6, 8, { modo: 'PERCENTUAL_WS', percentualMin: 85, percentualMax: null }, 0),
  ] };
  return [sessao];
}

/** A última vez do exercício (histórico simulado): alimenta a última carga e o "Último registro" de cada série. */
const HISTORICO: Partial<PainelAluno> = {
  ultimasCargas: { x1: { carga: 60, repeticoes: 7, data: '2026-10-16' } },
  anteriores: { ate: '2026-10-19', exercicios: { x1: { data: '2026-10-16', series: [
    { tipo: 'WARM_UP', ordem: 1, carga: 20, repeticoes: 12, etapas: null },
    { tipo: 'FEEDER', ordem: 1, carga: 50, repeticoes: 4, etapas: null },
    { tipo: 'WORKING', ordem: 1, carga: 60, repeticoes: 7, etapas: null },
    { tipo: 'TOP_SET', ordem: 1, carga: 65, repeticoes: 6, etapas: null },
    { tipo: 'BACK_OFF', ordem: 1, carga: 50, repeticoes: 8, etapas: null },
  ] } } },
};
const EXERCICIO = '/aluno/sessao/sx/sxe1?data=2026-10-19';
const campoDeReps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const marcador = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });

for (const tema of TEMAS) for (const largura of LARGURAS) {
  test(`A: cinco séries apagadas, meta, último registro e aviso (${largura}, ${tema.toLowerCase()})`, async ({ page }) => {
    await abrirAluno(page, tema, largura, sessaoDasCincoSeries(), EXERCICIO, { retorno: true, painel: HISTORICO });
    // Sanfona (15/12): a WS fica fechada enquanto o aquecimento está pendente; aberta, o rodapé traz o "Último".
    await abrirSerie(page, 3);
    await expect(page.getByLabel(/^Série 3 da última vez: 60 kg × 7/)).toBeVisible();
    await tirar(page, 'aluno-series-apagadas', largura, tema);
    // 8 repetições na WS (a meta é 6 a 8): o aviso de progressão aparece sem marcar o ✓.
    await campoDeReps(page, 3).fill('8');
    await expect(page.getByText('Meta de 8 repetições atingida! No próximo treino a sugestão sobe +1 kg.', { exact: true })).toBeVisible();
    await tirar(page, 'aluno-series-aviso', largura, tema);
  });

  test(`C: rest-pause antes e depois da etapa inicial (${largura}, ${tema.toLowerCase()})`, async ({ page }) => {
    await abrirAluno(page, tema, largura, sessaoComTecnicas(), '/aluno/sessao/tecnicas/exemplo?data=2026-10-19');
    const etapaInicial = page.getByRole('checkbox', { name: 'Etapa inicial feita, série 2', exact: true });
    await abrirSerie(page, 2);
    await expect(etapaInicial).toBeVisible();
    await tirar(page, 'aluno-restpause-antes', largura, tema);
    await page.getByRole('textbox', { name: 'Peso, etapa inicial da série 2, em quilos', exact: true }).fill('42');
    await page.getByRole('textbox', { name: 'Repetições feitas, etapa inicial da série 2', exact: true }).fill('8');
    await etapaInicial.click();
    await expect(etapaInicial).toBeChecked();
    await tirar(page, 'aluno-restpause-depois', largura, tema);
  });
}

for (const tema of TEMAS) {
  test(`B: ✓ do aquecimento e do FS sem carga, com o resumo ao vivo (390, ${tema.toLowerCase()})`, async ({ page }) => {
    await abrirAluno(page, tema, 390, sessaoDasCincoSeries(), EXERCICIO, { retorno: true, painel: HISTORICO });
    // Só as repetições, se o campo pedir; a carga fica vazia.
    for (const [n, reps] of [[1, '12'], [2, '4']] as const) {
      if (!(await campoDeReps(page, n).inputValue())) await campoDeReps(page, n).fill(reps);
      await expect(marcador(page, n)).toBeEnabled();
      await marcador(page, n).click();
      await expect(marcador(page, n)).toBeChecked();
    }
    await expect(page.getByTestId('resumo-ao-vivo')).toBeVisible();
    await tirar(page, 'aluno-feeder-aquecimento-feitos', 390, tema);
  });
}

// ---------------------------------------------------------------------------------------------------------------------- D
function semExercicios(): ConteudoTreino {
  return { objetivo: null, orientacoes: null, sessoes: [
    sessaoDoPlano('ativo', [], [], { nome: 'Descanso ativo', tipo: 'DESCANSO_ATIVO' }),
    sessaoDoPlano('descanso', [], [], { nome: 'Descanso', tipo: 'DESCANSO' }),
  ] };
}

for (const tema of TEMAS) for (const largura of LARGURAS) {
  test(`D: sessões vazias de descanso ativo e de descanso no editor (${largura}, ${tema.toLowerCase()})`, async ({ page }) => {
    await abrirModelo(page, largura, tema, semExercicios());
    await page.getByRole('tab', { name: /^Descanso ativo, 0 exercícios/ }).click();
    const frase = page.getByText(/^Descanso ativo: esta sessão não leva exercícios/);
    await expect(frase).toBeVisible();
    await expect(page.getByRole('button', { name: 'Adicionar cardio', exact: true }).first()).toBeVisible();
    await tirar(page, 'editor-descanso-ativo', largura, tema, frase);

    await page.getByRole('tab', { name: /^Descanso, 0 exercícios/ }).click();
    const descanso = page.getByText(/^Dia de descanso: esta sessão não leva exercícios/);
    await expect(descanso).toBeVisible();
    await tirar(page, 'editor-descanso', largura, tema, descanso);
  });
}

// ---------------------------------------------------------------------------------------------------------------------- E
/** HIIT curto de 10 × 30 s / 30 s, sem aquecimento (o campo mostra "Sem aquecimento"). */
const HIIT: Cardio = {
  modo: 'INTERVALADO', protocolo: 'CURTO', duracaoMin: null, distanciaKm: null, ritmo: null, zona: 5, esforcoMaximo: null,
  aquecimentoSeg: null, desaquecimentoSeg: 300, recuperacaoTipo: 'ATIVA', intervalos: { trabalhoSeg: 30, descansoSeg: 30, voltas: 10 },
};
const blocoHiit = (uid: string) => serie(uid, { tipo: null, repsMin: null, repsMax: null, carga: null, cardio: HIIT });

for (const tema of TEMAS) for (const largura of LARGURAS) {
  test(`E: editor com bloco HIIT, "Sem aquecimento" (${largura}, ${tema.toLowerCase()})`, async ({ page }) => {
    const conteudo: ConteudoTreino = { objetivo: null, orientacoes: null, sessoes: [
      sessaoDoPlano('seg', [exercicio('bike', { exercicioId: BIBLIOTECA[0].id, nome: 'Bike fictícia', modalidade: 'CARDIO', unidade: 'nenhuma', progressao: false, series: [blocoHiit('h1')] })],
        [], { nome: 'Segunda - Intervalado', diaSemana: 1 }),
    ] };
    await abrirModelo(page, largura, tema, conteudo);
    await abrirExercicio(page, largura, 1, 1, 'Bike fictícia');
    await expect(page.getByRole('button', { name: /^Aquecimento: Sem aquecimento/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Tiro: / })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Intervalos: / })).toBeVisible();
    await tirar(page, 'editor-hiit', largura, tema, page.getByText('Tempos e intervalos', { exact: true }));
  });

  test(`E: timer do aluno no intervalado, "Tiro" e "Intervalo 3 de 10" (${largura}, ${tema.toLowerCase()})`, async ({ page }) => {
    const [sessaoCardio] = sessaoComCardio();
    sessaoCardio.exercicios[1] = { ...sessaoCardio.exercicios[1], series: [{ ...blocoHiit('esteira-hiit'), uid: 'esteira-hiit' }] };
    // Relógio do Playwright (o `fixarHoje` congelaria o timer); parado antes de iniciar, só o `fastForward` move o tempo.
    await page.clock.install({ time: new Date('2026-10-19T12:00:00-03:00') });
    await page.setViewportSize({ width: largura, height: 900 });
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema] as const);
    await simularApi(page, await sessaoDeAlunoComTreino(page, [sessaoCardio]));
    await page.goto('/aluno/sessao/cardio/esteira?data=2026-10-19');
    // A tela precisa estar pronta antes de parar o relógio: parado, o React não agenda a renderização.
    await expect(page.getByRole('button', { name: 'Iniciar timer do bloco 1', exact: true })).toBeVisible();
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await page.getByRole('button', { name: 'Iniciar timer do bloco 1', exact: true }).click();
    await page.clock.fastForward('02:00');
    const timer = page.getByRole('timer', { name: 'Timer do bloco 1' });
    await expect(timer.getByText('Tiro', { exact: true })).toBeVisible();
    await expect(timer.getByText('Intervalo 3 de 10', { exact: true })).toBeVisible();
    await tirar(page, 'aluno-hiit-timer', largura, tema);
  });
}
