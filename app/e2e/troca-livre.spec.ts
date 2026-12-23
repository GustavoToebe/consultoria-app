import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe, ComparacaoDoTreino, SessoesConcluidasResponse } from '../src/api/tipos';
import { TEXTO_BUSCA_SEM_CONEXAO, TEXTO_TROCA_LIVRE_DESLIGADA } from '../src/dominio/trocaLivre';
import { fixarHoje } from './aluno';
import { ALUNO, erroApi, PERMISSOES_TREINADOR, rotasDePlacasETrocaLivre, sessao, simularApi, TREINADOR, type PlacasETrocaFalsas } from './api-falsa';
import {
  ALUNO_ID, capturar, diaComExercicio, EXERCICIO_LEG, EXERCICIO_SUPINO, HACK, LEG, LISTA_DO_DIA, prepararAluno, semRolagemHorizontal, serieFeita,
  ultimoDaSerie,
} from './placasDoAluno';

/**
 * "Trocar por outro exercício" (troca livre, `docs/planos/placas-no-aluno.md`, D9 a D13): com a opção da consultoria ligada,
 * a folha "Trocar só hoje" ganha a busca na biblioteca (só online), também no exercício sem alternativa; o escolhido vale
 * como uma alternativa (séries, carga, histórico e kg ⇄ placas são dele) e o treinador vê "Trocou X por Y (só hoje)".
 * API simulada, só dados fictícios; relógio em 19/10/2026. Capturas só com `E2E_CAPTURAS=<pasta fora do git>`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const botaoTrocar = (page: Page) => page.getByRole('button', { name: "Trocar exercício", exact: true });
const folhaDeOpcoes = (page: Page) => page.getByRole('dialog', { name: 'Trocar só hoje' }).filter({ hasNot: page.getByRole('textbox', { name: 'Buscar exercício' }) });
const folhaDeBusca = (page: Page) => page.getByRole('dialog', { name: 'Trocar só hoje' }).filter({ has: page.getByRole('textbox', { name: 'Buscar exercício' }) });
const outroExercicio = (page: Page) => page.getByRole('button', { name: 'Trocar por outro exercício' });
const marcar = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const carga = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });

/** Leg press 120 kg em 14/10 e Hack 80 kg em 12/10: a carga e o histórico do dia trocado têm de ser os do Hack. */
const HISTORICO = () => [
  diaComExercicio('2026-10-12', 'ex-leg', HACK, 'Hack', [serieFeita('h1', 'leg-1', 80, 10)]),
  diaComExercicio('2026-10-14', 'ex-leg', LEG, 'Leg press', [serieFeita('l1', 'leg-1', 120, 10)]),
];

async function fazer(page: Page, n: number, kg: string) {
  await carga(page, n).fill(kg);
  await reps(page, n).fill('10');
  await marcar(page, n).click();
  await expect(marcar(page, n)).toBeChecked();
}

async function trocarPeloNome(page: Page, busca: string, resultado: string) {
  await botaoTrocar(page).click();
  await outroExercicio(page).click();
  const folha = folhaDeBusca(page);
  await folha.getByRole('textbox', { name: 'Buscar exercício' }).fill(busca);
  await folha.getByRole('button', { name: resultado }).click();
  await expect(folha).toHaveCount(0);
}

for (const largura of [360, 390]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    const sufixo = `${largura}-${tema.toLowerCase()}`;

    test(`sem alternativa: busca sem acento, escolhe Hack, registra 2 séries com o id do Hack (${sufixo})`, async ({ page }) => {
      const api = await prepararAluno(page, { largura, tema, estado: { dias: HISTORICO() } });
      await page.goto(EXERCICIO_LEG);
      await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
      // Sem alternativa cadastrada, a troca agora aparece (antes não havia nada).
      await botaoTrocar(page).click();
      await expect(folhaDeOpcoes(page).getByRole('radio', { name: /Leg press/ })).toHaveAttribute('aria-checked', 'true');
      await outroExercicio(page).click();
      const busca = folhaDeBusca(page);
      const campo = busca.getByRole('textbox', { name: 'Buscar exercício' });
      await campo.fill('elevacao');
      await expect(busca.getByRole('button', { name: 'Elevação pélvica, Glúteos' })).toBeVisible();
      // O próprio, o cardio e o inativo nunca aparecem.
      await campo.fill('');
      await expect(busca.getByRole('button', { name: 'Hack, Pernas' })).toBeVisible();
      await expect(busca.getByRole('button', { name: /^(Leg press|Esteira|Agachamento antigo)/ })).toHaveCount(0);
      await campo.fill('hack');
      await expect(busca.getByRole('button')).toContainText(['Hack']);
      await semRolagemHorizontal(page);
      await capturar(page, `depois-aluno-troca-busca-${sufixo}`);
      await busca.getByRole('button', { name: 'Hack, Pernas' }).click();
      await expect(busca).toHaveCount(0);

      await expect(page.getByRole('heading', { level: 1, name: 'Hack' })).toBeVisible();
      await expect(page.getByText('Só hoje · no lugar de Leg press', { exact: true })).toBeVisible();
      await expect(page.getByText('Hoje: Hack no lugar de Leg press.')).toBeVisible();
      // A carga parte do Hack (80 kg), nunca do Leg press (120 kg).
      await expect(carga(page, 1)).toHaveAttribute('placeholder', /^8\d$/);
      await semRolagemHorizontal(page);
      await capturar(page, `depois-aluno-troca-trocado-${sufixo}`);

      await fazer(page, 1, '80');
      await fazer(page, 2, '82');
      await expect.poll(() => ultimoDaSerie(api.pedidos, 'leg-2')).toMatchObject({ exercicioId: HACK, carga: 82, concluida: true });
      expect(ultimoDaSerie(api.pedidos, 'leg-1')).toMatchObject({ exercicioId: HACK, carga: 80 });

      // Série marcada prende a troca: a folha diz como destravar, sem opções nem busca.
      await botaoTrocar(page).click();
      await expect(folhaDeOpcoes(page).getByText(/Para trocar, desmarque as séries feitas\./)).toBeVisible();
      await expect(folhaDeOpcoes(page).getByRole('radio')).toHaveCount(0);
      await expect(outroExercicio(page)).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(folhaDeOpcoes(page)).toHaveCount(0);

      // O histórico é o do Hack.
      await page.getByRole('button', { name: 'Histórico de Hack' }).click();
      const historico = page.getByRole('dialog', { name: 'Histórico' });
      await expect(historico.getByText(/Carga de trabalho: 8\d kg × 10/)).toBeVisible();
      await expect(historico.getByText(/120 kg/)).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(historico).toHaveCount(0);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

test('lista do dia: o exercício trocado mostra a carga do Hack, nunca a do Leg press', async ({ page }) => {
  const api = await prepararAluno(page, { estado: { dias: HISTORICO() } });
  await page.goto(EXERCICIO_LEG);
  await trocarPeloNome(page, 'hack', 'Hack, Pernas');
  const voltarALista = async () => {
    await page.getByRole('button', { name: 'Voltar à lista do dia' }).or(page.getByRole('button', { name: 'Lista do dia', exact: true })).first().click();
    await expect(page).toHaveURL(new RegExp(`${LISTA_DO_DIA.replace('?', '\\?')}$`));
    await expect(page.getByText('1. Hack', { exact: true })).toBeVisible();
  };
  // Antes de marcar, a base é a última carga do Hack (80 kg), não a do Leg press.
  await expect(carga(page, 1)).toHaveAttribute('placeholder', /^8\d$/);
  await fazer(page, 1, '85');
  await expect.poll(() => api.f.dias.some((d) => d.data === '2026-10-19')).toBe(true);
  // Com a série marcada, o cartão mostra a carga de hoje (16/12), a do Hack.
  await voltarALista();
  await expect(page.getByText('Carga hoje: 85 kg', { exact: true })).toBeVisible();
  await expect(page.getByText(/(Última carga|Carga hoje): 120 kg/)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('com alternativas cadastradas, a busca aparece junto delas', async ({ page }) => {
  const api = await prepararAluno(page);
  await page.goto(EXERCICIO_SUPINO);
  await botaoTrocar(page).click();
  const folha = folhaDeOpcoes(page);
  await expect(folha.getByRole('radio', { name: /Supino reto/ })).toHaveAttribute('aria-checked', 'true');
  await expect(folha.getByRole('radio', { name: /Supino com halteres/ })).toBeVisible();
  await expect(outroExercicio(page)).toBeEnabled();
  await capturar(page, 'depois-aluno-troca-com-alternativas-390');
  expect(api.errosDaPagina).toEqual([]);
});

test('o treinador vê "Trocou Leg press por Hack (só hoje)" na ficha e "Trocou por Hack" no "Ver treino"', async ({ page, browser }) => {
  const api = await prepararAluno(page);
  await page.goto(EXERCICIO_LEG);
  await trocarPeloNome(page, 'hack', 'Hack, Pernas');
  await fazer(page, 1, '80');
  await fazer(page, 2, '80');
  await expect.poll(() => api.f.dias[0]?.sessoes[0]?.exercicios[0]?.series.length).toBe(2);

  const contexto = await browser.newContext({ reducedMotion: 'reduce' });
  const treinador = await contexto.newPage();
  const tApi = await abrirFichaDoTreinador(treinador, api.f);
  await expect(treinador.getByRole('heading', { name: 'Trocas de exercício' })).toBeVisible();
  await expect(treinador.getByText('Trocou Leg press por Hack (só hoje)', { exact: true })).toBeVisible();
  await treinador.getByRole('button', { name: 'Ver treino: Pernas fictício · hoje' }).click();
  const verTreino = treinador.getByRole('dialog', { name: 'Pernas fictício' });
  await expect(verTreino.getByText('Trocou por Hack', { exact: true })).toBeVisible();
  await expect(verTreino.getByText('WS 2× · 80 kg × 10', { exact: true })).toBeVisible();
  await capturar(treinador, 'depois-treinador-troca-livre-ver-treino-1366');
  expect(tApi.naoTratadas).toEqual([]);
  expect(tApi.errosDaPagina).toEqual([]);
  await contexto.close();
});

for (const largura of [360, 390]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    const sufixo = `${largura}-${tema.toLowerCase()}`;
    test(`opção da consultoria desligada: só as alternativas, sem a busca (${sufixo})`, async ({ page }) => {
      const api = await prepararAluno(page, { largura, tema, eu: { alunoTrocaLivre: false } });
      await page.goto(EXERCICIO_LEG);
      await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
      await expect(botaoTrocar(page)).toHaveCount(0);
      await page.goto(EXERCICIO_SUPINO);
      await botaoTrocar(page).click();
      await expect(folhaDeOpcoes(page).getByRole('radio', { name: /Supino com halteres/ })).toBeVisible();
      await expect(outroExercicio(page)).toHaveCount(0);
      await capturar(page, `depois-aluno-troca-desligada-${sufixo}`);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

test('opção desligada depois: o 403 TROCA_LIVRE_DESLIGADA na busca avisa e a ação some', async ({ page }) => {
  const api = await prepararAluno(page, { estado: { trocaLivre: false } });
  await page.goto(EXERCICIO_LEG);
  await botaoTrocar(page).click();
  await outroExercicio(page).click();
  const folha = page.getByRole('dialog', { name: 'Trocar só hoje' });
  await expect(folha.getByText(TEXTO_TROCA_LIVRE_DESLIGADA, { exact: true })).toBeVisible();
  await expect(folha.getByRole('textbox', { name: 'Buscar exercício' })).toHaveCount(0);
  await capturar(page, 'depois-aluno-troca-403-390');
  await page.keyboard.press('Escape');
  await expect(folha).toHaveCount(0);
  // Leg press não tem alternativa: sem a busca, o "Trocar" some de vez.
  await expect(botaoTrocar(page)).toHaveCount(0);
  expect(api.pedidos.filter((p) => p.caminho === '/aluno/exercicios/busca')).toHaveLength(1);
  expect(api.errosDaPagina).toEqual([]);
});

test('sem internet: a busca fica desabilitada com o motivo; a troca já escolhida registra offline e envia depois', async ({ page }) => {
  const api = await prepararAluno(page);
  await page.goto(EXERCICIO_LEG);
  await trocarPeloNome(page, 'hack', 'Hack, Pernas');
  await page.context().setOffline(true);
  await botaoTrocar(page).click();
  await expect(outroExercicio(page)).toBeDisabled();
  await expect(folhaDeOpcoes(page).getByText(TEXTO_BUSCA_SEM_CONEXAO, { exact: true })).toBeVisible();
  await capturar(page, 'depois-aluno-troca-offline-390');
  await page.keyboard.press('Escape');
  await expect(folhaDeOpcoes(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Hack' })).toBeVisible();
  await fazer(page, 1, '80');
  await expect(page.getByLabel('Série 1 feita: 80 kg × 10', { exact: true })).toBeVisible();
  await page.context().setOffline(false);
  await expect.poll(() => api.f.dias[0]?.sessoes[0]?.exercicios[0], { timeout: 30_000 }).toMatchObject({ exercicioId: HACK });
  expect(ultimoDaSerie(api.pedidos, 'leg-1')).toMatchObject({ exercicioId: HACK, carga: 80 });
  expect(api.errosDaPagina).toEqual([]);
});

test('kg ⇄ placas segue o exercício ESCOLHIDO: Hack em placas, Leg press em kg', async ({ page }) => {
  const api = await prepararAluno(page, { estado: { placas: [{ exercicioId: HACK, emPlacas: true, pesoDaPlacaKg: 5, alteradoEm: '2026-10-12T12:00:00Z' }] } });
  await page.goto(EXERCICIO_LEG);
  await expect(page.getByRole('radiogroup', { name: 'Registrar a carga de Leg press em' }).getByRole('radio', { name: 'kg' })).toBeChecked();
  await trocarPeloNome(page, 'hack', 'Hack, Pernas');
  await expect(page.getByRole('radiogroup', { name: 'Registrar a carga de Hack em' }).getByRole('radio', { name: 'Placas' })).toBeChecked();
  await expect(page.getByText('placa de 5 kg', { exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Placas da série 1', exact: true }).fill('16');
  await reps(page, 1).fill('10');
  await marcar(page, 1).click();
  await expect(page.getByLabel('Série 1 feita: 16 placas × 10', { exact: true })).toBeVisible();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'leg-1')).toMatchObject({ exercicioId: HACK, carga: 80, placas: 16, pesoDaPlacaKg: 5 });
  // Nada mexe na escolha do Leg press.
  expect(api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === `/aluno/placas/${LEG}`)).toHaveLength(0);
  expect(api.f.placas.find((p) => p.exercicioId === LEG)).toBeUndefined();
  expect(api.errosDaPagina).toEqual([]);
});

/** A ficha do aluno no treinador (1366 px), lendo o mesmo estado da API falsa do aluno. */
async function abrirFichaDoTreinador(page: Page, f: PlacasETrocaFalsas) {
  await fixarHoje(page);
  await page.setViewportSize({ width: 1366, height: 900 });
  const ficha: AlunoDetalhe = {
    id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
    ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 30, anonimizado: false,
    emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
  };
  const concluidas: SessoesConcluidasResponse = {
    totalConcluidos: 1,
    sessoes: [{ id: 'c0000000-0000-4000-8000-0000000000d1', planoVersaoId: f.treino!.versaoId, sessaoUid: 'sa', sessaoNome: 'Pernas', data: '2026-10-19', concluida: true,
      resultado: 'COMPLETA', duracaoSegundos: 2400, comentario: null, nome: 'Pernas fictício', inicioEm: null, esforco: null, comNota: false, midias: 0, vistoEm: null }],
  };
  const comparacao: ComparacaoDoTreino = {
    plano: f.treino!.conteudo.sessoes.find((s) => s.uid === 'sa')!.exercicios.map((e) => ({ exercicioUid: e.uid, exercicioId: e.exercicioId, nome: e.nome, pedeRegistro: true })),
    anteriores: {}, recordes: [],
  };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'REGISTRO_REAGIR'], retornoHabilitado: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: ficha },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/agua`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/marcacoes-da-dieta`]: { corpo: { ativa: true, dias: [] } },
    [`GET /alunos/${ALUNO_ID}/recordes/semana`]: { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    [`GET /alunos/${ALUNO_ID}/sessoes-concluidas`]: { corpo: concluidas },
    [`GET /alunos/${ALUNO_ID}/sessoes-concluidas/${concluidas.sessoes[0].id}/comparacao`]: { corpo: comparacao },
    [`GET /alunos/${ALUNO_ID}/notas-de-exercicio`]: { corpo: { notas: [], regraNotaNoTreino: false } },
    ...rotasDePlacasETrocaLivre(f),
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=acompanhamento`);
  return api;
}
