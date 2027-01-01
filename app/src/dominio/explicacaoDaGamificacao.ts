import type {
  EmblemaDasRegras, FaceDoEmblema, FamiliaDoEmblema, ModoDaGamificacao, PatenteDasRegras, PatenteDoAluno, PosicaoNoRanking, Raridade, RegrasDaGamificacao, Temporada,
  XpDasRegras,
} from '../api/gamificacaoTipos';
import { NOME_DA_RARIDADE, periodoDaTemporada, textoDoFimDaTemporada } from './gamificacao';

/**
 * Textos da explicação da gamificação. `modo` (da API) escolhe a regra inteira, a permanente ou a da temporada: as duas nunca
 * se misturam. Todo número vem da API (as mesmas constantes que calculam); aqui só se escreve a frase.
 */

/** A semana de exemplo, igual à do `Calculo.java` que estima o tempo das patentes (`explicacaoDaGamificacao.test.ts` confere). */
export const TREINOS_DA_SEMANA_DE_EXEMPLO = 4;
/** A duração e a espera do resultado, iguais às do `Temporada.java` (o mesmo teste confere). */
export const SEMANAS_DA_TEMPORADA = 13;
export const HORAS_ATE_O_RESULTADO = 72;

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "1 mês", "1 ano e 3 meses"; de 2 anos em diante, só anos. Na temporada, sempre em semanas. Nulo onde todo mundo começa. */
export function tempoEstimado(semanas: number, modo: ModoDaGamificacao): string | null {
  if (semanas <= 0) return null;
  if (modo === 'TEMPORADA') return plural(semanas, 'semana', 'semanas');
  const meses = Math.round(semanas / (52 / 12));
  if (meses < 1) return plural(semanas, 'semana', 'semanas');
  if (meses < 12) return plural(meses, 'mês', 'meses');
  if (meses >= 24) return plural(Math.round(meses / 12), 'ano', 'anos');
  const resto = meses % 12;
  return resto ? `1 ano e ${plural(resto, 'mês', 'meses')}` : '1 ano';
}

export const RITMO_DA_ESTIMATIVA: Record<ModoDaGamificacao, string> = {
  PERMANENTE: `treinando ${TREINOS_DA_SEMANA_DE_EXEMPLO} vezes por semana`,
  TEMPORADA: 'cumprindo a semana inteira e batendo 1 recorde em cada uma',
};

export const regrasDasPatentes = ({ xp, modo }: Pick<RegrasDaGamificacao, 'xp' | 'modo'>) => [
  'A ordem é III, II, I e depois o próximo elo.',
  modo === 'TEMPORADA' ? 'Toda temporada recomeça em Ferro III. No meio dela, parar de treinar não derruba o elo.' : 'Parar de treinar não derruba o elo.',
  `Reabrir um treino tira o XP dele e, se a semana deixar de estar cumprida, os ${xp.semanaCumprida} dela também.`,
] as const;

/** "A temporada": as datas são as que a API mandou. */
export function regrasDaTemporada(t: Temporada, leitor: Leitor) {
  const [historico, moldura] = leitor === 'aluno' ? ['seu histórico', 'sua foto'] : ['histórico do aluno', 'foto dele'];
  return [
    `${t.nome}: ${periodoDaTemporada(t)}. ${textoDoFimDaTemporada(t)}.`,
    `Cada temporada tem ${SEMANAS_DA_TEMPORADA} semanas, igual para todo mundo, e começa logo depois da outra.`,
    `O resultado sai ${HORAS_ATE_O_RESULTADO} horas depois do fim, para dar tempo ao treino feito sem internet. Depois disso não muda mais.`,
    `O elo final fica no ${historico} para sempre e vira moldura da ${moldura} durante a temporada seguinte.`,
  ] as const;
}

/** Todos os degraus em ordem, no formato do elo do aluno (com o início do próximo). */
export function degraus(patentes: readonly PatenteDasRegras[]): PatenteDoAluno[] {
  const todos = patentes.flatMap((p) => p.divisoes.map((d) => ({ codigo: p.codigo, nome: p.nome, divisao: d.divisao, inicio: d.xp })));
  return todos.map((d, i) => ({ ...d, proximo: todos[i + 1]?.inicio ?? null }));
}

/** Os exemplos fixos de "O que o aluno vê", só com dados fictícios. A divisão é uma das reais do modo (`explicacaoDaGamificacao.test.ts` confere). */
export const EXEMPLO_DA_PATENTE = {
  PERMANENTE: { xp: 467, patente: { codigo: 'BRONZE', nome: 'Bronze', divisao: 2, inicio: 410, proximo: 580 } },
  TEMPORADA: { xp: 227, patente: { codigo: 'BRONZE', nome: 'Bronze', divisao: 2, inicio: 208, proximo: 267 } },
} as const satisfies Record<ModoDaGamificacao, { xp: number; patente: PatenteDoAluno }>;
export const EXEMPLO_DOS_EMBLEMAS: readonly Pick<FaceDoEmblema, 'familia' | 'grau' | 'raridade'>[] = [
  { familia: 'PRESENCA', grau: 1, raridade: 'COMUM' }, { familia: 'SEQUENCIA', grau: 2, raridade: 'RARO' }, { familia: 'RECORDE', grau: 3, raridade: 'EPICO' },
];
/** O ranking soma o mesmo XP do elo (temporada ou pré-temporada): o de "você" é o do exemplo acima. */
export const exemploDoRanking = (modo: ModoDaGamificacao): PosicaoNoRanking[] => {
  const { patente, xp } = EXEMPLO_DA_PATENTE[modo];
  const [primeiro, terceiro] = modo === 'TEMPORADA' ? [240, 190] : [520, 370];
  return [
    { posicao: 1, nome: 'Aluno A', xp: primeiro, ehVoce: false, patente },
    { posicao: 2, nome: 'Aluno B', xp, ehVoce: true, patente },
    { posicao: 3, nome: 'Aluno C', xp: terceiro, ehVoce: false, patente: { codigo: patente.codigo, nome: patente.nome, divisao: 3 } },
  ];
};

export type FonteDeXp = 'TREINO' | 'PARCIAL' | 'SEMANA' | 'RECORDE' | 'EMBLEMA';

export const RARIDADES = Object.keys(NOME_DA_RARIDADE) as Raridade[];

export function fontesDeXp(xp: XpDasRegras): { fonte: FonteDeXp; nome: string; regra: string; pontos: string }[] {
  if (xp.treinosNaSemana !== undefined) {
    return [
      { fonte: 'TREINO', nome: 'Treinos da semana', regra: 'Proporcional à meta: treino em parte vale metade e passar da meta não soma.', pontos: `até ${xp.treinosNaSemana}` },
      { fonte: 'SEMANA', nome: 'Semana cumprida', regra: 'Uma por semana.', pontos: String(xp.semanaCumprida) },
      { fonte: 'RECORDE', nome: 'Recorde de carga', regra: `Até ${xp.recordesPorSemana} por semana.`, pontos: String(xp.recorde) },
    ];
  }
  const porRaridade = RARIDADES.map((r) => xp.emblema[r]);
  return [
    { fonte: 'TREINO', nome: 'Treino completo', regra: 'Um por dia: vale o melhor.', pontos: String(xp.treinoCompleto) },
    { fonte: 'PARCIAL', nome: 'Treino em parte', regra: 'Entra no mesmo limite de um por dia.', pontos: String(xp.treinoParcial) },
    { fonte: 'SEMANA', nome: 'Semana cumprida', regra: 'Uma por semana.', pontos: String(xp.semanaCumprida) },
    { fonte: 'RECORDE', nome: 'Recorde de carga', regra: `Até ${xp.recordesPorDia} por dia.`, pontos: String(xp.recorde) },
    {
      fonte: 'EMBLEMA', nome: 'Emblema', pontos: `${Math.min(...porRaridade)} a ${Math.max(...porRaridade)}`,
      regra: `Uma vez cada: ${RARIDADES.map((r) => `${NOME_DA_RARIDADE[r].toLowerCase()} ${xp.emblema[r]}`).join(', ')}.`,
    },
  ];
}

export function semanaDeExemplo(xp: XpDasRegras): { conta: string; total: number } {
  if (xp.treinosNaSemana !== undefined) return { conta: 'Todos os treinos da meta + semana cumprida + 1 recorde', total: xp.treinosNaSemana + xp.semanaCumprida + xp.recorde };
  return {
    conta: `${TREINOS_DA_SEMANA_DE_EXEMPLO} treinos completos + semana cumprida + 1 recorde`,
    total: TREINOS_DA_SEMANA_DE_EXEMPLO * xp.treinoCompleto + xp.semanaCumprida + xp.recorde,
  };
}

export const limitesDaTemporada = (maximoNaSemana: number) => [
  `No máximo ${maximoNaSemana} XP por semana.`, 'Emblema não dá XP: fica na coleção para sempre.',
] as const;

export const NUNCA_CONTA = 'O que nunca conta: peso, medidas, fotos, exames e suplementos.';

/** Quem lê: a equipe ("o aluno ganha") ou o próprio aluno ("você ganha"). */
export type Leitor = 'equipe' | 'aluno';

export function regrasDaSemana({ sequencia: s, modo }: Pick<RegrasDaGamificacao, 'sequencia' | 'modo'>) {
  return [
    'Plano com dias fixos: fazer todos os treinos de dia fixo, em qualquer dia da semana.',
    `Sem dias fixos: treinar em tantos dias quantos treinos o plano tem, até ${s.tetoDiasSemDiaFixo}.`,
    modo === 'TEMPORADA' ? 'Treino feito em parte também conta. Se o plano mudar no meio da semana, vale a menor meta.' : 'Treino feito em parte também conta.',
  ] as const;
}

export function regrasDaSequencia(s: RegrasDaGamificacao['sequencia'], leitor: Leitor) {
  const quem = leitor === 'aluno' ? 'você' : 'o aluno';
  return [
    'Conta as semanas seguidas, de segunda a domingo, com pelo menos um treino.',
    `A cada ${s.semanasPorFolga} semanas seguidas, ${quem} ganha uma folga e guarda até ${s.maximoDeFolgas}.`,
    'A folga é usada sozinha numa semana sem treino.',
    'Semana sem plano não quebra; se teve treino, conta.',
  ] as const;
}

export function regrasDoRanking({ ranking: r, modo }: Pick<RegrasDaGamificacao, 'ranking' | 'modo'>, leitor: Leitor) {
  return [
    `A entrada é automática e dá para sair quando quiser. Aparece quem ganhou XP ${modo === 'TEMPORADA' ? 'na temporada' : 'na pré-temporada'}.`,
    `Ficam fora: quem saiu, menor de idade, cadastro sem data de nascimento, perfil reservado${leitor === 'aluno' ? '' : ', aluno sem acesso ao app'}, aluno inativo. Os colegas só veem ${leitor === 'aluno' ? 'você depois que o aviso do ranking aparece no seu Início' : 'o aluno depois que o aviso do ranking aparece no Início dele'}.`,
    `Mostra os ${r.tamanho} primeiros e ${leitor === 'aluno' ? 'a sua posição' : 'a posição do próprio aluno'}. Empate divide a posição.`,
    `${modo === 'TEMPORADA' ? 'Conta o XP da temporada' : `Conta todo o XP até aqui, ${r.xpDeEmblemaConta ? 'inclusive o' : 'menos o'} de emblema`}. Em "Este mês", só o que foi ganho no mês.`,
  ] as const;
}

export const textoDosAlunos = (n: number): string => plural(n, 'aluno', 'alunos');
export const textoDosParticipantes = (n: number): string =>
  n === 0 ? 'Nenhum aluno participa hoje' : plural(n, 'aluno participa hoje', 'alunos participam hoje');
export const textoDeQuemGanhou = (n: number): string => (n === 0 ? 'Ninguém ganhou ainda' : plural(n, 'aluno ganhou', 'alunos ganharam'));

export interface FamiliaDasRegras { familia: FamiliaDoEmblema; nome: string; itens: EmblemaDasRegras[] }

/** Agrupa na ordem em que a API manda; filtro nulo = todos. */
export function emblemasPorFamilia(
  emblemas: readonly EmblemaDasRegras[], filtro: { familia: FamiliaDoEmblema | null; raridade: Raridade | null },
): FamiliaDasRegras[] {
  const grupos = new Map<FamiliaDoEmblema, FamiliaDasRegras>();
  for (const e of emblemas) {
    if ((filtro.familia && e.familia !== filtro.familia) || (filtro.raridade && e.raridade !== filtro.raridade)) continue;
    const grupo = grupos.get(e.familia) ?? { familia: e.familia, nome: e.familiaNome, itens: [] };
    grupo.itens.push(e);
    grupos.set(e.familia, grupo);
  }
  return [...grupos.values()];
}
