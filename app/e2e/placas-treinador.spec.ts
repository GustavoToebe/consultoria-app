import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Page, type Route } from '@playwright/test';

import type {
  AlunoDetalhe, ComparacaoDoTreino, ConsultoriaResponse, DiaDeTreino, Exercicio, Modalidade, PainelAluno, PlacasDoExercicio, ProgressoPonto, Receita, RegistroEnvio, SerieFeita, SessoesConcluidasResponse,
  TreinoAtual,
} from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { fixarHoje } from './aluno';
import {
  ALUNO, erroApi, json, MARCA, PERMISSOES_TREINADOR, rotasDaConsultoria, rotasDePlacasETrocaLivre, sessao, simularApi, TREINADOR,
  type ConsultoriaFalsa, type PlacasETrocaFalsas, type RespostasApi,
} from './api-falsa';

/**
 * O lado do treinador da frente "placas no aluno" (`docs/planos/placas-no-aluno.md`, D6, D8 e D9): na ficha, o progresso de
 * um exercício registrado em placas ("6 placas (≈ 30 kg, estimado)", "placa de 5 kg" por registro, gráfico e resumo em kg),
 * a folha "Ajustar peso da placa" (só com `ALUNO_ALTERAR`; o passado não muda), a troca livre "Trocou X por Y (só hoje)" no
 * cartão das trocas e no "Ver treino", e o interruptor da troca livre na Metodologia (`PUT /consultoria/marca` parcial).
 * API simulada, só dados fictícios; relógio em 19/10/2026. Capturas só com `E2E_CAPTURAS=<pasta fora do git>`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID = 'a0000000-0000-4000-8000-0000000000b1';
const VERSAO = 't0000000-0000-4000-8000-0000000000b1';
const SESSAO = 'c0000000-0000-4000-8000-0000000000b1';
const LEG = 'e0000000-0000-4000-8000-0000000000b1';
const HACK = 'e0000000-0000-4000-8000-0000000000b2';
const CADEIRA = 'e0000000-0000-4000-8000-0000000000b3';
const ESTEIRA = 'e0000000-0000-4000-8000-0000000000b4';
const ID_METODOLOGIA = 'm0000000-0000-4000-8000-0000000000b1';

const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 30, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

const TREINO: TreinoAtual = {
  planoId: 't0000000-0000-4000-8000-0000000000b0', versaoId: VERSAO, numero: 1, titulo: 'Treino de outubro', inicio: '2026-10-05', fim: '2026-11-01',
  publicadoEm: '2026-10-05T12:00:00Z',
  conteudo: {
    objetivo: null, orientacoes: null,
    sessoes: [{
      uid: 'sa', nome: 'Treino A', diaSemana: 1, tipo: 'TREINO', frequenciaSemanal: null, observacao: null, cardio: null, grupos: [],
      exercicios: [
        { uid: 'ex-leg', exercicioId: LEG, nome: 'Leg press', modalidade: 'MAQUINA', videoUrl: null, observacao: null, progressao: false, unidade: 'kg',
          series: ['leg-1', 'leg-2'].map((uid) => ({ uid, tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: null, esforco: null, descansoSegundos: null })) },
        { uid: 'ex-cad', exercicioId: CADEIRA, nome: 'Cadeira extensora', modalidade: 'MAQUINA', videoUrl: null, observacao: null, progressao: false, unidade: 'kg',
          series: [{ uid: 'cad-1', tipo: 'WORKING', repsMin: 12, repsMax: 15, carga: null, esforco: null, descansoSegundos: null }] },
      ],
    }],
  },
};

const serie = (id: string, serieUid: string, carga: number, repeticoes: number, placas?: number): SerieFeita => ({
  id, serieUid, tipo: 'WS', trabalho: true, carga, unidade: 'kg', repeticoes, concluida: true, observacao: null,
  placas: placas ?? null, pesoDaPlacaKg: placas ? 5 : null,
});
const dia = (data: string, exercicios: DiaDeTreino['sessoes'][number]['exercicios']): DiaDeTreino =>
  ({ data, sessoes: [{ sessaoUid: 'sa', sessao: 'Treino A', planoVersaoId: VERSAO, exercicios }] });
/** Leg press em placas de 5 kg (5 e 6 placas); no dia 18 o aluno trocou por Hack (troca livre, em kg) e fez a cadeira em placas. */
const dias = (): DiaDeTreino[] => [
  dia('2026-10-05', [{ exercicioUid: 'ex-leg', exercicioId: LEG, nome: 'Leg press', grupoMuscular: 'Pernas', series: [serie('s1', 'leg-1', 25, 10, 5)] }]),
  dia('2026-10-12', [{ exercicioUid: 'ex-leg', exercicioId: LEG, nome: 'Leg press', grupoMuscular: 'Pernas', series: [serie('s2', 'leg-1', 30, 12, 6)] }]),
  dia('2026-10-18', [
    { exercicioUid: 'ex-leg', exercicioId: HACK, nome: 'Hack', grupoMuscular: 'Pernas', series: [serie('s3', 'leg-1', 80, 10)] },
    { exercicioUid: 'ex-cad', exercicioId: CADEIRA, nome: 'Cadeira extensora', grupoMuscular: 'Pernas', series: [serie('s4', 'cad-1', 20, 12, 4)] },
  ]),
];

const PROGRESSO: Record<string, ProgressoPonto[]> = {
  [LEG]: [{ data: '2026-10-05', maiorCargaTrabalho: 25, repeticoes: 10 }, { data: '2026-10-12', maiorCargaTrabalho: 30, repeticoes: 12 }],
  [HACK]: [{ data: '2026-10-18', maiorCargaTrabalho: 80, repeticoes: 10 }],
  [CADEIRA]: [{ data: '2026-10-18', maiorCargaTrabalho: 20, repeticoes: 12 }],
};

const SESSOES: SessoesConcluidasResponse = {
  totalConcluidos: 3,
  sessoes: [{ id: SESSAO, planoVersaoId: VERSAO, sessaoUid: 'sa', sessaoNome: 'Treino A', data: '2026-10-18', concluida: true, resultado: 'COMPLETA',
    duracaoSegundos: 3000, comentario: null, nome: 'Pernas fictício', inicioEm: null, esforco: null, comNota: false, midias: 0, vistoEm: null }],
};

/** O plano daquele dia: no lugar do Leg press o aluno fez o Hack. */
const COMPARACAO: ComparacaoDoTreino = {
  plano: TREINO.conteudo.sessoes[0].exercicios.map((e) => ({ exercicioUid: e.uid, exercicioId: e.exercicioId, nome: e.nome, pedeRegistro: true })),
  anteriores: {}, recordes: [],
};

const placasDoAluno = (): PlacasDoExercicio[] => [
  { exercicioId: LEG, emPlacas: true, pesoDaPlacaKg: 5, alteradoEm: '2026-10-12T12:00:00Z' },
  { exercicioId: CADEIRA, emPlacas: true, pesoDaPlacaKg: 5, alteradoEm: '2026-10-18T12:00:00Z' },
];

type Tema = 'CLARO' | 'ESCURO';

function estado(): PlacasETrocaFalsas {
  return {
    alunoId: ID, trocaLivre: true, placas: placasDoAluno(), dias: dias(), treino: TREINO,
    biblioteca: [
      { id: LEG, nome: 'Leg press', grupoMuscular: 'Pernas', modalidade: 'MAQUINA' },
      { id: HACK, nome: 'Hack', grupoMuscular: 'Pernas', modalidade: 'MAQUINA' },
      { id: CADEIRA, nome: 'Cadeira extensora', grupoMuscular: 'Pernas', modalidade: 'MAQUINA' },
      { id: ESTEIRA, nome: 'Esteira', grupoMuscular: null, modalidade: 'CARDIO' },
      { id: 'e0000000-0000-4000-8000-0000000000b5', nome: 'Bicicleta', grupoMuscular: null, modalidade: 'CARDIO' },
      { id: 'e0000000-0000-4000-8000-0000000000b6', nome: 'Elevação pélvica', grupoMuscular: 'Glúteos', modalidade: 'LIVRE' },
      { id: 'e0000000-0000-4000-8000-0000000000b7', nome: 'Agachamento antigo', grupoMuscular: 'Pernas', modalidade: 'LIVRE', ativo: false },
    ],
  };
}

async function preferencias(page: Page, largura: number, tema: Tema) {
  await fixarHoje(page);
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t, graficos: true })), [TREINADOR.id, tema] as const);
}

/** `GET /exercicios` como a API: os ativos da biblioteca simulada, com a modalidade de cada um. */
const bibliotecaDoTreinador = (f: PlacasETrocaFalsas): Exercicio[] => f.biblioteca.filter((e) => e.ativo !== false).map((e) => ({
  id: e.id, nome: e.nome, grupoMuscular: e.grupoMuscular, equipamento: null, modalidade: e.modalidade as Modalidade, videoUrl: null, observacoes: null,
  origem: 'CONSULTORIA', imagens: [], imagemPropriaEm: null,
}));

async function abrirFicha(page: Page, o: { largura: number; tema: Tema; aba: string; semAlterar?: boolean; f?: PlacasETrocaFalsas; comBiblioteca?: boolean }) {
  await preferencias(page, o.largura, o.tema);
  const f = o.f ?? estado();
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR.filter((p) => !o.semAlterar || p !== 'ALUNO_ALTERAR'), 'REGISTRO_LER', 'REGISTRO_REAGIR',
        ...(o.comBiblioteca ? ['BIBLIOTECA_LER'] : [])], retornoHabilitado: true,
    })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    // A ficha pré-carrega as outras abas 800 ms depois de abrir (texto D, 15/12): as listas que este spec não confere vêm vazias.
    [`GET /alunos/${ID}/anamneses`]: { corpo: [] },
    [`GET /alunos/${ID}/lesoes`]: { corpo: [] },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    [`GET /alunos/${ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ID}/pastas`]: { corpo: [] },
    [`GET /alunos/${ID}/pesos`]: { corpo: [] },
    [`GET /alunos/${ID}/agua`]: { corpo: [] },
    [`GET /alunos/${ID}/marcacoes-da-dieta`]: { corpo: { ativa: true, dias: [] } },
    [`GET /alunos/${ID}/recordes/semana`]: { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    [`GET /alunos/${ID}/sessoes-concluidas`]: { corpo: SESSOES },
    [`GET /alunos/${ID}/sessoes-concluidas/${SESSAO}/comparacao`]: { corpo: COMPARACAO },
    [`GET /alunos/${ID}/notas-de-exercicio`]: { corpo: { notas: [], regraNotaNoTreino: false } },
    [`GET /alunos/${ID}/progresso`]: (p, route) => json(route, PROGRESSO[p.busca.get('exercicioId') ?? ''] ?? []),
    [`GET /alunos/${ID}/avaliacoes-fisicas`]: { corpo: [] },
    [`GET /alunos/${ID}/fotos`]: { corpo: [] },
    ...(o.comBiblioteca ? { 'GET /exercicios': { corpo: bibliotecaDoTreinador(f) } } : {}),
    ...rotasDePlacasETrocaLivre(f),
  });
  await page.goto(`/treinador/alunos/${ID}?aba=${o.aba}`);
  return { ...api, f };
}

/** A consultoria lida pela Metodologia: sem `alunoTrocaLivre` (vale o padrão ligado) e com o resto preenchido, para conferir que nada muda. */
const consultoriaGravada = (): ConsultoriaResponse => ({
  marca: MARCA, versao: 5, diasAtualizacaoPadrao: 30, metaDoPeso: 'AUMENTAR',
  whatsapp: '(45) 99999-0000', emailRemetenteNome: 'Equipe Fictícia', emailResponderPara: 'contato@exemplo.test',
});

async function abrirMetodologia(page: Page, o: { largura: number; tema: Tema; c: ConsultoriaFalsa; administrador?: boolean }) {
  await preferencias(page, o.largura, o.tema);
  const administrador = o.administrador ?? true;
  const receita: Receita = {
    id: ID_METODOLOGIA, tipo: 'METODOLOGIA', origem: 'CONSULTORIA', nome: 'Metodologia fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1,
    conteudo: structuredClone(CONFIGURACAO_PADRAO),
  };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', ...(administrador ? ['MARCA_ALTERAR'] : [])],
      perfil: { id: 'p1', nome: administrador ? 'Administrador' : 'Treinador', acessoTotal: administrador },
    })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /receitas': { corpo: [receita] },
    [`GET /receitas/${ID_METODOLOGIA}`]: { corpo: receita },
    ...rotasDaConsultoria(o.c),
  });
  await page.goto(`/treinador/planejamento/modelo/${ID_METODOLOGIA}/editar`);
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true })).toBeVisible();
  return api;
}

async function capturar(page: Page, nome: string) {
  const base = process.env.E2E_CAPTURAS;
  if (!base) return;
  fs.mkdirSync(base, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(base, `${nome}.png`), fullPage: true });
}

const semRolagemHorizontal = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
const abrirProgresso = (page: Page) => page.getByRole('button', { name: /^Progresso por exercício, recolhido/ }).click();
const NOTA_EM_PLACAS = 'Registrado em placas: os kg são estimados pelo peso da placa.';
const NOME_DO_INTERRUPTOR = 'Aluno pode trocar por qualquer exercício do catálogo';

for (const largura of [390, 1366]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    const sufixo = `${largura}-${tema.toLowerCase()}`;

    test(`progresso em placas e "Ajustar peso da placa": valida, salva 7,5 e o passado fica (${sufixo})`, async ({ page }) => {
      const api = await abrirFicha(page, { largura, tema, aba: 'evolucao' });
      await abrirProgresso(page);
      await expect(page.getByText('6 placas (≈ 30 kg, estimado)', { exact: true })).toBeVisible();
      await expect(page.getByText('5 placas (≈ 25 kg, estimado)', { exact: true })).toBeVisible();
      await expect(page.getByText('placa de 5 kg', { exact: true })).toHaveCount(2);
      await expect(page.getByText('Peso da placa: 5 kg', { exact: true })).toBeVisible();
      await expect(page.getByText(NOTA_EM_PLACAS)).toBeVisible();
      // Gráfico e resumo seguem em kg.
      await expect(page.getByRole('button', { name: '12/10: 30 kg' })).toBeVisible();
      await semRolagemHorizontal(page);
      // A rolagem é interna: a captura leva a tabela dos registros à vista.
      await page.getByText('5 placas (≈ 25 kg, estimado)', { exact: true }).scrollIntoViewIfNeeded();
      await capturar(page, `placas-progresso-antes-${sufixo}`);

      await page.getByRole('button', { name: 'Ajustar peso da placa: Leg press' }).click();
      const folha = page.getByRole('dialog', { name: 'Ajustar peso da placa' });
      const campo = folha.getByRole('textbox', { name: /Peso de cada placa/ });
      const salvar = folha.getByRole('button', { name: 'Salvar', exact: true });
      await expect(campo).toHaveValue('5');
      for (const invalido of ['0,4', '50,5']) {
        await campo.fill(invalido);
        // A mensagem fica no campo e no motivo do Salvar desabilitado.
        await expect(folha.getByText('Use de 0,5 a 50 kg por placa.').first()).toBeVisible();
        await expect(salvar).toBeDisabled();
      }
      await capturar(page, `placas-folha-erro-${sufixo}`);
      await campo.fill('7,5');
      await expect(salvar).toBeEnabled();
      await salvar.click();
      await expect(page.getByText('Peso da placa salvo.')).toBeVisible();
      await expect(folha).toHaveCount(0);
      await expect(page.getByText('Peso da placa: 7,5 kg', { exact: true })).toBeVisible();
      // Os registros antigos mantêm o peso que tinham (D3).
      await expect(page.getByText('placa de 5 kg', { exact: true })).toHaveCount(2);
      await expect(page.getByText('6 placas (≈ 30 kg, estimado)', { exact: true })).toBeVisible();
      const puts = api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === `/alunos/${ID}/placas/${LEG}`);
      expect(puts.map((p) => p.corpo)).toEqual([{ pesoDaPlacaKg: 7.5 }]);
      expect(api.f.placas.find((p) => p.exercicioId === LEG)?.pesoDaPlacaKg).toBe(7.5);
      await expect(page.getByText('Peso da placa salvo.')).toHaveCount(0, { timeout: 15_000 });
      await page.getByText('5 placas (≈ 25 kg, estimado)', { exact: true }).scrollIntoViewIfNeeded();
      await capturar(page, `placas-progresso-depois-${sufixo}`);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test(`D20: exercício que não é de máquina ignora a escolha lembrada; os registros em placas seguem lidos (${sufixo})`, async ({ page }) => {
      // Leg press vira peso livre na biblioteca: a escolha "em placas, 5 kg" lembrada some da ficha (sem "Peso da placa" nem
      // "Ajustar"), mas os registros feitos em placas continuam "6 placas (≈ 30 kg, estimado)", com a nota e o peso de cada um.
      const f = estado();
      f.biblioteca = f.biblioteca.map((e) => (e.id === LEG ? { ...e, modalidade: 'LIVRE' } : e));
      const api = await abrirFicha(page, { largura, tema, aba: 'evolucao', f, comBiblioteca: true });
      await abrirProgresso(page);
      await expect(page.getByText('6 placas (≈ 30 kg, estimado)', { exact: true })).toBeVisible();
      await expect(page.getByText('placa de 5 kg', { exact: true })).toHaveCount(2);
      await expect(page.getByText(NOTA_EM_PLACAS)).toBeVisible();
      await expect.poll(() => ['/exercicios', `/alunos/${ID}/placas`].every((c) => api.pedidos.some((p) => p.caminho === c))).toBe(true);
      await expect(page.getByText('Peso da placa: 5 kg', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Ajustar peso da placa/ })).toHaveCount(0);
      await semRolagemHorizontal(page);
      await page.getByText('5 placas (≈ 25 kg, estimado)', { exact: true }).scrollIntoViewIfNeeded();
      await capturar(page, `placas-progresso-livre-com-registro-${sufixo}`);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test(`D20: peso livre em kg com a escolha "em placas" lembrada fica só em kg (${sufixo})`, async ({ page }) => {
      // Só o Hack no histórico (em kg), de peso livre, com "em placas, 5 kg" lembrado: nada de placas na ficha.
      const f = estado();
      f.biblioteca = f.biblioteca.map((e) => (e.id === HACK ? { ...e, modalidade: 'LIVRE' } : e));
      f.dias = [dia('2026-10-18', [{ exercicioUid: 'ex-leg', exercicioId: HACK, nome: 'Hack', grupoMuscular: 'Pernas', series: [serie('s3', 'leg-1', 80, 10)] }])];
      f.placas = [{ exercicioId: HACK, emPlacas: true, pesoDaPlacaKg: 5, alteradoEm: '2026-10-18T12:00:00Z' }];
      const api = await abrirFicha(page, { largura, tema, aba: 'evolucao', f, comBiblioteca: true });
      await abrirProgresso(page);
      await expect(page.getByText('80 kg', { exact: true }).first()).toBeVisible();
      await expect.poll(() => ['/exercicios', `/alunos/${ID}/placas`].every((c) => api.pedidos.some((p) => p.caminho === c))).toBe(true);
      await expect(page.getByText('Peso da placa: 5 kg', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Ajustar peso da placa/ })).toHaveCount(0);
      await expect(page.getByText(NOTA_EM_PLACAS)).toHaveCount(0);
      await semRolagemHorizontal(page);
      await capturar(page, `placas-progresso-livre-em-kg-${sufixo}`);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test(`troca livre: "Trocou Leg press por Hack (só hoje)" no cartão e "Trocou por Hack" no "Ver treino" (${sufixo})`, async ({ page }) => {
      const api = await abrirFicha(page, { largura, tema, aba: 'acompanhamento' });
      await expect(page.getByRole('heading', { name: 'Trocas de exercício' })).toBeVisible();
      const troca = page.getByText('Trocou Leg press por Hack (só hoje)', { exact: true });
      await expect(troca).toBeVisible();
      await troca.scrollIntoViewIfNeeded();
      await capturar(page, `placas-trocas-ficha-${sufixo}`);

      await page.getByRole('button', { name: 'Ver treino: Pernas fictício · ontem' }).click();
      const folha = page.getByRole('dialog', { name: 'Pernas fictício' });
      await expect(folha.getByText('Leg press', { exact: true })).toBeVisible();
      await expect(folha.getByText('Trocou por Hack', { exact: true })).toBeVisible();
      await expect(folha.getByText('Cadeira extensora', { exact: true })).toBeVisible();
      await expect(folha.getByText('WS · 4 placas (≈ 20 kg, estimado) × 12', { exact: true })).toBeVisible();
      await expect(folha.getByText('Em placas: placa de 5 kg', { exact: true })).toBeVisible();
      await semRolagemHorizontal(page);
      await capturar(page, `placas-ver-treino-${sufixo}`);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test(`Metodologia: troca livre ligada por padrão; desligar grava só ela no PUT parcial (${sufixo})`, async ({ page }) => {
      const c: ConsultoriaFalsa = { consultoria: consultoriaGravada() };
      const api = await abrirMetodologia(page, { largura, tema, c });
      const interruptor = page.getByRole('switch', { name: NOME_DO_INTERRUPTOR });
      await expect(interruptor).toHaveAttribute('aria-checked', 'true');
      await interruptor.scrollIntoViewIfNeeded();
      await capturar(page, `placas-troca-livre-antes-${sufixo}`);
      await interruptor.click();
      await expect(page.getByText('Agora o aluno só troca pelas alternativas do plano.')).toBeVisible();
      await expect(interruptor).toHaveAttribute('aria-checked', 'false');
      const puts = api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/consultoria/marca');
      // O corpo leva os outros campos como estavam gravados (nada mudou neles) e a opção desligada.
      expect(puts.map((p) => p.corpo)).toEqual([{
        nome: MARCA.nome, corPrimaria: MARCA.corPrimaria, fonteTitulo: MARCA.fonteTitulo, temaPadrao: MARCA.temaPadrao, versao: 5,
        diasAtualizacaoPadrao: 30, textosFasesCiclo: { menstrual: null, folicular: null, ovulatoria: null, lutea: null }, metaDoPeso: 'AUMENTAR',
        whatsapp: '(45) 99999-0000', emailRemetenteNome: 'Equipe Fictícia', emailResponderPara: 'contato@exemplo.test', alunoTrocaLivre: false,
      }]);
      expect(c.consultoria).toMatchObject({ ...consultoriaGravada(), alunoTrocaLivre: false, versao: 6 });
      // O "Salvar modelo" não entra: a opção é da consultoria, não do modelo.
      expect(api.pedidos.filter((p) => p.caminho.startsWith('/receitas') && p.metodo !== 'GET')).toHaveLength(0);
      await expect(page.getByText('Agora o aluno só troca pelas alternativas do plano.')).toHaveCount(0, { timeout: 15_000 });
      await capturar(page, `placas-troca-livre-depois-${sufixo}`);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

test('D20: máquina na biblioteca mantém o peso da placa; sem BIBLIOTECA_LER (modalidade desconhecida) também', async ({ page }) => {
  // Com a biblioteca (Leg press = máquina) a linha fica; o caso sem `BIBLIOTECA_LER` é o primeiro teste do arquivo (não pede a lista).
  const api = await abrirFicha(page, { largura: 1366, tema: 'CLARO', aba: 'evolucao', comBiblioteca: true });
  await abrirProgresso(page);
  await expect(page.getByText('Peso da placa: 5 kg', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ajustar peso da placa: Leg press' })).toBeVisible();
  expect(api.pedidos.some((p) => p.caminho === '/exercicios')).toBe(true);
  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('sem BIBLIOTECA_LER a ficha nem pede a biblioteca', async ({ page }) => {
  const api = await abrirFicha(page, { largura: 1366, tema: 'CLARO', aba: 'evolucao' });
  await abrirProgresso(page);
  await expect(page.getByText('Peso da placa: 5 kg', { exact: true })).toBeVisible();
  expect(api.pedidos.some((p) => p.caminho === '/exercicios')).toBe(false);
  expect(api.errosDaPagina).toEqual([]);
});

test('sem ALUNO_ALTERAR: o peso da placa só aparece como texto', async ({ page }) => {
  const api = await abrirFicha(page, { largura: 1366, tema: 'CLARO', aba: 'evolucao', semAlterar: true });
  await abrirProgresso(page);
  await expect(page.getByText('Peso da placa: 5 kg', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Ajustar peso da placa/ })).toHaveCount(0);
  await capturar(page, 'placas-progresso-sem-permissao-1366');
  expect(api.errosDaPagina).toEqual([]);
});

test('403 da API aparece na folha e o "Salvar" tenta de novo', async ({ page }) => {
  const f = { ...estado(), erroNoPesoDoTreinador: { status: 403, codigo: 'PERMISSAO_NEGADA', mensagem: 'Sem permissão para alterar este aluno.' } };
  const api = await abrirFicha(page, { largura: 390, tema: 'CLARO', aba: 'evolucao', f });
  await abrirProgresso(page);
  await page.getByRole('button', { name: 'Ajustar peso da placa: Leg press' }).click();
  const folha = page.getByRole('dialog', { name: 'Ajustar peso da placa' });
  await folha.getByRole('textbox', { name: /Peso de cada placa/ }).fill('7,5');
  await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(folha.getByText('Sem permissão para alterar este aluno.')).toBeVisible();
  await capturar(page, 'placas-folha-403-390');
  await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(folha).toHaveCount(0);
  await expect(page.getByText('Peso da placa: 7,5 kg', { exact: true })).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('422 da API aparece no campo da folha', async ({ page }) => {
  const f = { ...estado(), erroNoPesoDoTreinador: { status: 422, codigo: 'PLACAS_INVALIDAS', mensagem: 'O peso da placa vai de 0,5 a 50 kg, com até 2 casas.', campo: 'pesoDaPlacaKg' } };
  const api = await abrirFicha(page, { largura: 1366, tema: 'ESCURO', aba: 'evolucao', f });
  await abrirProgresso(page);
  await page.getByRole('button', { name: 'Ajustar peso da placa: Leg press' }).click();
  const folha = page.getByRole('dialog', { name: 'Ajustar peso da placa' });
  await folha.getByRole('textbox', { name: /Peso de cada placa/ }).fill('7,5');
  await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(folha.getByText('O peso da placa vai de 0,5 a 50 kg, com até 2 casas.')).toBeVisible();
  await expect(page.getByText('Peso da placa: 5 kg', { exact: true })).toBeVisible();
  await capturar(page, 'placas-folha-422-1366-escuro');
  expect(api.errosDaPagina).toEqual([]);
});

test('409 no interruptor recarrega a consultoria e o segundo toque grava', async ({ page }) => {
  const c: ConsultoriaFalsa = { consultoria: { ...consultoriaGravada(), alunoTrocaLivre: true }, outraAbaSalvou: true };
  const api = await abrirMetodologia(page, { largura: 1366, tema: 'CLARO', c });
  const interruptor = page.getByRole('switch', { name: NOME_DO_INTERRUPTOR });
  await interruptor.click();
  await expect(page.getByText('Os dados da consultoria mudaram em outra aba. Recarregamos a versão atual.')).toBeVisible();
  await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'GET' && p.caminho === '/consultoria').length).toBeGreaterThanOrEqual(2);
  await expect(interruptor).toHaveAttribute('aria-checked', 'true');
  expect(c.consultoria.alunoTrocaLivre).toBe(true);
  await interruptor.click();
  await expect(interruptor).toHaveAttribute('aria-checked', 'false');
  const puts = api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/consultoria/marca');
  expect(puts.map((p) => (p.corpo as { versao: number }).versao)).toEqual([5, 6]);
  expect(c.consultoria).toMatchObject({ alunoTrocaLivre: false, versao: 7 });
  expect(api.errosDaPagina).toEqual([]);
});

test('sem MARCA_ALTERAR de administrador: o interruptor fica desabilitado com o motivo', async ({ page }) => {
  const api = await abrirMetodologia(page, { largura: 390, tema: 'CLARO', c: { consultoria: consultoriaGravada() }, administrador: false });
  const interruptor = page.getByRole('switch', { name: NOME_DO_INTERRUPTOR });
  await expect(interruptor).toBeDisabled();
  await expect(page.getByText('Só um administrador da consultoria muda esta opção.', { exact: false })).toBeVisible();
  await interruptor.scrollIntoViewIfNeeded();
  await capturar(page, 'placas-troca-livre-sem-permissao-390');
  expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(0);
  expect(api.errosDaPagina).toEqual([]);
});

/**
 * As rotas do aluno de `rotasDePlacasETrocaLivre` (a próxima onda as usa nos specs do aluno), chamadas direto, sem página: o
 * `Route` falso só guarda o que o `fulfill` recebeu.
 */
test.describe('API falsa: rotas do aluno das placas e da troca livre', () => {
  async function chamar(rotas: RespostasApi, chave: string, caminho: string, o: { busca?: string; corpo?: unknown } = {}) {
    const r = rotas[chave];
    if (typeof r !== 'function') throw new Error(`Rota não simulada: ${chave}`);
    const resposta: { status: number; corpo: unknown } = { status: 0, corpo: undefined };
    const route = {
      fulfill: async (x: { status?: number; body?: string }) => {
        resposta.status = x.status ?? 200;
        resposta.corpo = x.body ? JSON.parse(x.body) : undefined;
      },
    } as unknown as Route;
    await r({ metodo: chave.split(' ')[0], caminho, busca: new URLSearchParams(o.busca ?? ''), corpo: o.corpo ?? null }, route);
    return resposta;
  }
  const registro = (id: string, o: Partial<RegistroEnvio> = {}): RegistroEnvio => ({
    id, planoVersaoId: VERSAO, sessaoUid: 'sa', exercicioUid: 'ex-leg', serieUid: 'leg-1', data: '2026-10-19', carga: 30, repeticoes: 10,
    concluida: true, observacao: null, alteradoNoAparelhoEm: '2026-10-19T13:00:00Z', etapas: null, referenciaCarga: null, referenciaOrigem: null, ...o,
  });
  const PAINEL: PainelAluno = {
    marca: MARCA, aluno: { nome: ALUNO.nome }, treino: TREINO, ultimasCargas: {}, configuracao: { arredondamentoKg: 1, tipoTrabalho: 'WS' },
    geradoEm: '2026-10-19T12:00:00Z', anteriores: { ate: '2026-10-20', exercicios: {} },
  };
  const lote = async (rotas: RespostasApi, registros: RegistroEnvio[]) =>
    ((await chamar(rotas, 'POST /aluno/execucoes/lote', '/aluno/execucoes/lote', { corpo: { registros } })).corpo as { resultados: { situacao: string; motivo: string | null }[] }).resultados;
  const historico = async (rotas: RespostasApi) =>
    (await chamar(rotas, 'GET /aluno/execucoes', '/aluno/execucoes', { busca: 'de=2026-10-19&ate=2026-10-19' })).corpo as DiaDeTreino[];

  test('lote em placas: aceita e volta no histórico e no painel; carga que não confere e placa sem peso são recusadas', async () => {
    const rotas = rotasDePlacasETrocaLivre({ ...estado(), dias: [], painel: PAINEL });
    expect(await lote(rotas, [
      registro('r1', { placas: 6, pesoDaPlacaKg: 5 }),
      registro('r2', { serieUid: 'leg-2', placas: 6, pesoDaPlacaKg: 5, carga: 31 }),
      registro('r3', { serieUid: 'cad-1', exercicioUid: 'ex-cad', placas: 4, carga: 20 }),
    ])).toEqual([
      { id: 'r1', situacao: 'ACEITO', motivo: null },
      { id: 'r2', situacao: 'RECUSADO', motivo: 'A carga não confere com as placas.' },
      { id: 'r3', situacao: 'RECUSADO', motivo: 'Placas e peso da placa vão sempre juntos.' },
    ]);
    const [dia] = await historico(rotas);
    expect(dia.sessoes[0].exercicios[0].series).toEqual([expect.objectContaining({ id: 'r1', carga: 30, placas: 6, pesoDaPlacaKg: 5, trabalho: true })]);
    const painel = (await chamar(rotas, 'GET /aluno/painel', '/aluno/painel')).corpo as PainelAluno;
    expect(painel.ultimasCargas[LEG]).toEqual({ carga: 30, repeticoes: 10, data: '2026-10-19', placas: 6, pesoDaPlacaKg: 5 });
    expect(painel.anteriores?.exercicios[LEG].series).toEqual([{ tipo: 'WORKING', ordem: 1, carga: 30, repeticoes: 10, etapas: null, placas: 6, pesoDaPlacaKg: 5 }]);
  });

  test('troca livre no lote: desligada recusa; ligada aceita do mesmo tipo e a troca vem com o nome da biblioteca', async () => {
    const f = { ...estado(), dias: [], trocaLivre: false };
    const rotas = rotasDePlacasETrocaLivre(f);
    expect((await lote(rotas, [registro('r1', { exercicioId: HACK, carga: 80 })]))[0])
      .toEqual({ id: 'r1', situacao: 'RECUSADO', motivo: 'O exercício não é uma alternativa deste exercício nesta versão do plano.' });
    f.trocaLivre = true;
    expect(await lote(rotas, [registro('r1', { exercicioId: HACK, carga: 80 }), registro('r2', { serieUid: 'cad-1', exercicioUid: 'ex-cad', exercicioId: ESTEIRA })]))
      .toEqual([
        { id: 'r1', situacao: 'ACEITO', motivo: null },
        { id: 'r2', situacao: 'RECUSADO', motivo: 'O exercício escolhido não está disponível para esta troca.' },
      ]);
    const trocas = (await chamar(rotas, 'GET /alunos/{id}/trocas-de-exercicio', `/alunos/${ID}/trocas-de-exercicio`)).corpo as { trocas: { principal: { nome: string }; alternativa: { nome: string } }[] };
    expect(trocas.trocas.map((t) => `${t.principal.nome} → ${t.alternativa.nome}`)).toEqual(['Leg press → Hack']);
  });

  test('lote: o mais novo vence, o id não muda de série e a série reeditada volta na ordem do plano', async () => {
    const rotas = rotasDePlacasETrocaLivre({ ...estado(), dias: [] });
    await lote(rotas, [registro('r1'), registro('r2', { serieUid: 'leg-2', alteradoNoAparelhoEm: '2026-10-19T13:05:00Z' })]);
    expect((await lote(rotas, [registro('r1', { carga: 32, alteradoNoAparelhoEm: '2026-10-19T13:10:00Z' })]))[0].situacao).toBe('ACEITO');
    expect((await lote(rotas, [registro('r1', { carga: 20, alteradoNoAparelhoEm: '2026-10-19T12:00:00Z' })]))[0].situacao).toBe('IGNORADO_ANTIGO');
    expect((await lote(rotas, [registro('r1', { serieUid: 'leg-2' })]))[0].motivo).toBe('Identificador já usado por outro registro.');
    const series = (await historico(rotas))[0].sessoes[0].exercicios[0].series;
    expect(series.map((s) => [s.serieUid, s.carga])).toEqual([['leg-1', 32], ['leg-2', 30]]);
  });

  test('PUT /aluno/placas: mais antigo devolve o gravado, ausente mantém, 422 no campo e 404 fora da biblioteca', async () => {
    const rotas = rotasDePlacasETrocaLivre(estado());
    const put = (exercicioId: string, corpo: unknown) => chamar(rotas, 'PUT /aluno/placas/{exercicioId}', `/aluno/placas/${exercicioId}`, { corpo });
    expect((await put(LEG, { pesoDaPlacaKg: 7.5, alteradoNoAparelhoEm: '2026-10-10T00:00:00Z' })).corpo).toMatchObject({ emPlacas: true, pesoDaPlacaKg: 5 });
    expect((await put(LEG, { emPlacas: false, alteradoNoAparelhoEm: '2026-10-19T13:00:00Z' })).corpo)
      .toEqual({ exercicioId: LEG, emPlacas: false, pesoDaPlacaKg: 5, alteradoEm: '2026-10-19T13:00:00Z' });
    const invalido = await put(LEG, { pesoDaPlacaKg: 50.5, alteradoNoAparelhoEm: '2026-10-19T13:01:00Z' });
    expect(invalido).toMatchObject({ status: 422, corpo: { codigo: 'PLACAS_INVALIDAS', fieldErrors: [{ field: 'pesoDaPlacaKg' }] } });
    expect((await put('e0000000-0000-4000-8000-0000000000ff', { emPlacas: true, alteradoNoAparelhoEm: '2026-10-19T13:02:00Z' })).status).toBe(404);
  });

  test('busca da troca livre: 403 desligada; ligada, ativos do mesmo tipo, sem o próprio, sem acento e em ordem', async () => {
    const f = { ...estado(), trocaLivre: false };
    const rotas = rotasDePlacasETrocaLivre(f);
    const buscar = async (busca: string) => chamar(rotas, 'GET /aluno/exercicios/busca', '/aluno/exercicios/busca', { busca });
    expect(await buscar(`q=&paraExercicioId=${LEG}`)).toMatchObject({ status: 403, corpo: { codigo: 'TROCA_LIVRE_DESLIGADA' } });
    f.trocaLivre = true;
    const nomes = async (busca: string) => ((await buscar(busca)).corpo as { nome: string }[]).map((e) => e.nome);
    expect(await nomes(`q=&paraExercicioId=${LEG}`)).toEqual(['Cadeira extensora', 'Elevação pélvica', 'Hack']);
    expect(await nomes(`q=elevacao&paraExercicioId=${LEG}`)).toEqual(['Elevação pélvica']);
    expect(await nomes(`q=&paraExercicioId=${ESTEIRA}`)).toEqual(['Bicicleta']);
  });
});
