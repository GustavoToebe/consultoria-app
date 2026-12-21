import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { expect, type Locator, type Page } from '@playwright/test';

import type { PosicaoNoRanking } from '../src/api/comunidadeTipos';
import type { Carga, ConteudoDieta, ExercicioPlano, MeusDadosResponse, PainelAluno, Serie, Sessao, Tecnica, TipoSessao } from '../src/api/tipos';
import { ALUNO, erroApi, MARCA, sessao, type RespostasApi } from './api-falsa';

/**
 * Sessão de aluno com o mínimo que o layout pede: painel sem treino nem atualização, sem mobilidade (404) e fotos
 * desligadas. Cada teste soma as rotas da tela que confere.
 */
export async function sessaoDeAluno(page: Page): Promise<RespostasApi> {
  return sessaoDeAlunoComTreino(page, null);
}

const CARGA_DE_TRABALHO: Carga = { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null };

/** Exercício com séries simples, só para o plano ter o que contar. */
function exercicioFalso(uid: string): ExercicioPlano {
  return {
    uid, exercicioId: null, nome: `Exercício ${uid}`, modalidade: null, videoUrl: null, observacao: null, progressao: false, unidade: 'kg',
    series: [1, 2, 3].map((n) => ({ uid: `${uid}-s${n}`, tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: CARGA_DE_TRABALHO, esforco: null, descansoSegundos: null })),
  };
}

/** Divisão do plano: `diaSemana` 1 = segunda ... 7 = domingo; nulo = sem dia fixo. */
export function sessaoFalsa(uid: string, nome: string, diaSemana: number | null, exercicios = 5, tipo: TipoSessao = 'TREINO'): Sessao {
  return {
    uid, nome, diaSemana, tipo, frequenciaSemanal: null, observacao: null, cardio: null,
    exercicios: Array.from({ length: exercicios }, (_, i) => exercicioFalso(`${uid}e${i + 1}`)),
    grupos: [],
  };
}

/** Plano com segunda (A), quarta (B) e sexta (C). Na segunda-feira de 19/10 o treino de hoje é o A. */
export const SESSOES_COM_DIAS = [
  sessaoFalsa('sa', 'Peito e tríceps', 1, 5),
  sessaoFalsa('sb', 'Costas e bíceps', 3, 4),
  sessaoFalsa('sc', 'Pernas', 5, 6),
];

/** Dieta publicada com `refeicoes` refeições e a água dada (nulo = o treinador não escreveu). */
export function dietaFalsa(refeicoes: number, aguaLitros: number | null) {
  const conteudo: ConteudoDieta = {
    objetivo: null, dataInicio: null, profissional: null, observacoes: null, orientacoes: [], suplementacao: [], ergogenicos: null, aguaLitros, variacoes: [],
    refeicoes: Array.from({ length: refeicoes }, (_, i) => ({ uid: `r${i}`, nome: `Refeição ${i + 1}`, horario: null, observacao: null, opcoes: [] })),
  };
  return {
    dieta: { id: 'd0000000-0000-4000-8000-000000000001', planoId: 'd0000000-0000-4000-8000-000000000002', numero: 1, titulo: 'Dieta', inicio: '2026-10-05', fim: '2026-11-01', publicadoEm: '2026-10-05T12:00:00Z', conteudo },
  };
}

/**
 * Como `sessaoDeAluno`, mas com o plano de treino publicado (período de 5/10 a 1/11/2026). Com `sessoes` nulo o painel
 * vem sem treino. Quem confere o início também fixa o relógio em 19/10/2026 (`fixarHoje`).
 */
export async function sessaoDeAlunoComTreino(page: Page, sessoes: Sessao[] | null): Promise<RespostasApi> {
  const painel: PainelAluno = {
    atualizacao: null,
    marca: MARCA,
    aluno: { nome: ALUNO.nome },
    treino: sessoes
      ? {
          planoId: 't0000000-0000-4000-8000-000000000001',
          versaoId: 't0000000-0000-4000-8000-000000000002',
          numero: 1,
          titulo: 'Treino de outubro',
          inicio: '2026-10-05',
          fim: '2026-11-01',
          publicadoEm: '2026-10-05T12:00:00Z',
          conteudo: { metodologia: { id: 'metodo-ficticio', nome: 'Metodologia de teste', configuracao: CONFIGURACAO_PADRAO }, objetivo: null, orientacoes: null, sessoes },
        }
      : null,
    ultimasCargas: {},
    configuracao: { arredondamentoKg: 1, tipoTrabalho: 'WS' },
    geradoEm: '2026-10-19T12:00:00Z',
  };
  return {
    ...(await sessao(page, ALUNO)),
    'GET /aluno/painel': { corpo: painel },
    'GET /aluno/mobilidade': erroApi(404, 'Sem mobilidade publicada.'),
    'GET /aluno/pastas': { corpo: [] },
    'GET /aluno/fotos/configuracao': { corpo: { habilitado: false, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 } },
    // "Meus dados" na Conta: cadastro fictício só com nome e e-mail (o teste da tela troca).
    'GET /aluno/meus-dados': { corpo: MEUS_DADOS_VAZIOS },
    // "Convidar um amigo" na Conta: sem link de inscrição aberto o cartão some (o `convidar-amigo.spec.ts` troca).
    'GET /aluno/indicacao': erroApi(404, 'Sem link de inscrição aberto.', 'NAO_ENCONTRADO'),
    // Agenda presencial no Início: sem compromissos o bloco some (o teste da agenda troca).
    'GET /aluno/compromissos': { corpo: [] },
    // Avisos de compromisso não vistos (ponto na aba e item nas pendências): nenhum, salvo no teste dos avisos.
    'GET /aluno/avisos-de-compromisso': { corpo: [] },
    // Água marcada: nenhuma, salvo no teste da água; recipientes e meta: os de fábrica (o mesmo padrão do servidor).
    'GET /aluno/agua': { corpo: [] },
    'GET /aluno/agua/preferencia': { corpo: { recipientes: [{ id: 'padrao-copo', nome: 'Copo', ml: 250 }, { id: 'padrao-garrafa', nome: 'Garrafa', ml: 500 }], metaMl: null } },
    'GET /aluno/marcacoes-da-dieta': { corpo: { ativa: true, dias: [] } },
    // "Seu nível" no Início (só com o retorno ligado): nível 1 sem nada ainda, salvo no teste do nível.
    'GET /aluno/comunidade/ranking': { corpo: RANKING_SEM_TREINO },
  };
}

/** Ranking do próprio aluno de quem ainda não concluiu treino: nível 1, barra vazia. Só dados fictícios. */
export const RANKING_SEM_TREINO: PosicaoNoRanking = { posicao: 1, treinosConcluidos: 0, pontuacao: 0, participantes: 1, nivel: 1, xp: 0, xpNoNivel: 0, faltam: 100 };

/** Cadastro do aluno em "Meus dados" sem telefone, CPF, endereço nem sexo. Só dados fictícios. */
export const MEUS_DADOS_VAZIOS: MeusDadosResponse = {
  nome: ALUNO.nome, email: ALUNO.email, emailDeAcesso: ALUNO.email, telefone: null, cpf: null, endereco: null, sexo: null, versao: 0,
};

/** Segunda-feira, 19/10/2026, meio-dia em São Paulo: o "hoje" do aparelho. Os temporizadores seguem reais. */
export async function fixarHoje(page: Page): Promise<void> {
  await page.clock.setFixedTime(new Date('2026-10-19T12:00:00-03:00'));
}

const SEM_TECNICA = { pausaSegundos: null, pausaRespiracoes: null, pausas: null, blocos: null, quedas: null, reducaoPercentual: null, repsPorQueda: null };

/** Exercício fictício para conferir carga, pausas e explicações do formato atual: a técnica vai dentro da série WS. */
/**
 * WS, WS com Rest-pause (20 s, 1 pausa), WS com Cluster 4+2 (pausa em respirações; o bloco 2 a 90% da WS) e WS até a
 * falha. O Rest-pause e o Cluster se registram por etapa.
 */
export function sessaoComTecnicas(): Sessao[] {
  const sessao = sessaoFalsa('tecnicas', 'Treino de técnicas', 1, 1);
  const base = { tipo: 'WORKING', repsMin: 6, repsMax: 8, descansoSegundos: null, carga: CARGA_DE_TRABALHO };
  const tecnica = (valores: Partial<Tecnica> & Pick<Tecnica, 'tipo'>): Tecnica => ({ ...SEM_TECNICA, ...valores });
  sessao.exercicios[0] = { ...sessao.exercicios[0], uid: 'exemplo', nome: 'Remada de teste', series: [
    { ...base, uid: 'ws', esforco: { rir: 1 }, tecnica: null },
    { ...base, uid: 'rest', esforco: { rir: 0 }, tecnica: tecnica({ tipo: 'REST_PAUSE', pausaSegundos: 20, pausas: 1 }) },
    { ...base, uid: 'cluster', repsMin: 6, repsMax: 6, esforco: null,
      tecnica: tecnica({ tipo: 'CLUSTER', blocos: [4, 2], pausaRespiracoes: 5, cargasDosBlocos: [{ modo: 'DA_SERIE', percentual: null }, { modo: 'PERCENTUAL_WS', percentual: 90 }] }) },
    { ...base, uid: 'falha', esforco: { rir: 0 }, tecnica: null },
  ] };
  return [sessao];
}

const serie = (uid: string, resto: Partial<Serie>): Serie => ({
  uid, tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: CARGA_DE_TRABALHO, esforco: null, descansoSegundos: null, ...resto,
});

/**
 * Exercício com WS, Top set e Back off: o Top set (sem forma de carga, não é série de trabalho) sugere 1% acima da série
 * anterior (exercício livre) e o Back off fica a 90% da WS. A carga do Back off sai da WS, nunca do Top set.
 */
export function sessaoComTopSetEBackOff(): Sessao[] {
  const sessao = sessaoFalsa('topo', 'Treino de top set', 1, 1);
  sessao.exercicios[0] = { ...sessao.exercicios[0], uid: 'agacho', nome: 'Agachamento de teste', series: [
    serie('ws', { repsMin: 5, repsMax: 5, esforco: { rir: 1 } }),
    serie('top', { tipo: 'TOP_SET', repsMin: 3, repsMax: 3, carga: { modo: 'NENHUMA', percentualMin: null, percentualMax: null } }),
    serie('back', { tipo: 'BACK_OFF', repsMin: 6, repsMax: 8, carga: { modo: 'PERCENTUAL_WS', percentualMin: 90, percentualMax: null } }),
  ] };
  return [sessao];
}

/** Superset de dois exercícios com 90 s de descanso depois da volta (e 60 s por série, que não deve aparecer) e um exercício solto. */
export function sessaoComGrupo(): Sessao[] {
  const sessao = sessaoFalsa('grupo', 'Treino de superset', 1, 3);
  const nomes = ['Supino de teste', 'Remada de teste', 'Abdominal de teste'];
  const uids = ['sup', 'rem', 'abd'];
  sessao.exercicios = sessao.exercicios.map((e, i) => ({
    ...e,
    uid: uids[i],
    nome: nomes[i],
    grupoUid: i < 2 ? 'g1' : null,
    series: [1, 2].map((n) => serie(`${uids[i]}-s${n}`, { descansoSegundos: 60 })),
  }));
  sessao.grupos = [{ uid: 'g1', tecnica: 'SUPERSET', descansoAposSegundos: 90, voltas: null }];
  return [sessao];
}

/** Exercício de cardio (30 min na zona 2, duas séries) depois de um exercício comum. */
export function sessaoComCardio(): Sessao[] {
  const sessao = sessaoFalsa('cardio', 'Treino com cardio', 1, 2);
  sessao.exercicios[1] = {
    ...sessao.exercicios[1],
    uid: 'esteira',
    nome: 'Esteira de teste',
    modalidade: 'CARDIO',
    unidade: 'nenhuma',
    series: [
      serie('esteira-s1', { tipo: null, repsMin: null, repsMax: null, carga: null, cardio: { duracaoMin: 30, distanciaKm: null, ritmo: null, zona: 2, intervalos: null } }),
      serie('esteira-s2', { tipo: null, repsMin: null, repsMax: null, carga: null, cardio: { duracaoMin: 10, distanciaKm: 1.5, ritmo: null, zona: null, intervalos: null } }),
    ],
  };
  return [sessao];
}

/** A linha fechada da sanfona da série (ou do bloco de cardio) `n`: "Série 3, Working set, ~80 kg · 3 a 6 reps, abrir para registrar". */
export function linhaFechada(page: Page, n: number, tipo: 'Série' | 'Bloco' = 'Série'): Locator {
  return page.getByRole('button', { name: new RegExp(`^${tipo} ${n}(,| ·).*abrir para registrar$`) });
}

/**
 * Sanfona da tela do exercício (15/12): só a série aberta (a primeira não feita ou a pendente tocada) tem campos e ✓; as
 * outras pendentes são uma linha fechada. Abre a série `n` se ela estiver fechada; aberta ou feita, não faz nada.
 */
export async function abrirSerie(page: Page, n: number, tipo: 'Série' | 'Bloco' = 'Série'): Promise<void> {
  const fechada = linhaFechada(page, n, tipo);
  // O cardio que não conta em blocos tem o ✓ "Marcar cardio da série N", mas a linha fechada diz "Bloco N".
  const marcar = page.getByRole('checkbox', { name: new RegExp(`^Marcar ${tipo === 'Bloco' ? `(bloco ${n}|cardio da série ${n})` : `série ${n}`} como feit`) });
  // Aberta: o ✓, o "Salvar" da edição ou, na série com etapas (Cluster, Rest-pause), o "Concluir"/"Reabrir".
  const aberta = page.getByRole('button', { name: new RegExp(`^(Salvar série ${n}|Concluir a série ${n}|Reabrir a série ${n})(:|$)`) });
  // Espera a tela assentar (o ✓ anterior pode estar redesenhando a sanfona) antes de decidir.
  await expect(marcar.or(fechada).or(aberta).first()).toBeVisible();
  if (await fechada.isVisible()) {
    await fechada.click();
    await expect(fechada).toHaveCount(0);
  }
}

/**
 * Toca o ✓ da série `n` na tela do exercício (redesenho de 25/11). O ✓ só habilita com kg e reps (digitados ou sugeridos):
 * desabilitado, preenche antes o que estiver vazio (`carga`, `reps`). Habilitado (sugestão, ou já feita), só toca. Fechada
 * na sanfona, abre antes (`abrirSerie`).
 */
export async function fazerSerie(page: Page, n: number, carga = '40', reps = '8'): Promise<void> {
  await abrirSerie(page, n);
  const ok = page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
  await ok.waitFor();
  const campoDaCarga = page.getByRole('textbox', { name: new RegExp(`^Carga da série ${n}, em `) });
  const campoDasReps = page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
  // O ✓ só habilita com kg e reps (ou as sugestões): preenche o que falta, esperando a tela assentar.
  for (let i = 0; i < 30 && (await ok.isDisabled()); i++) {
    if ((await campoDaCarga.count()) && !(await campoDaCarga.inputValue())) await campoDaCarga.fill(carga);
    if ((await campoDasReps.count()) && !(await campoDasReps.inputValue())) await campoDasReps.fill(reps);
    if (await ok.isDisabled()) await page.waitForTimeout(100);
  }
  await ok.click();
}
