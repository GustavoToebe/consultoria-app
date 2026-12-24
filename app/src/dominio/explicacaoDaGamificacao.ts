import type {
  EmblemaDasRegras, FaceDoEmblema, FamiliaDoEmblema, PatenteDasRegras, PatenteDoAluno, PosicaoDoMes, Raridade, RegrasDaGamificacao, XpDasRegras,
} from '../api/gamificacaoTipos';
import { NOME_DA_RARIDADE } from './gamificacao';

/** Textos da explicação da gamificação. Todo número vem da API (as mesmas constantes que calculam); aqui só se escreve a frase. */

/** A semana de exemplo, igual à do `Calculo.java` que estima o tempo das patentes (`explicacaoDaGamificacao.test.ts` confere). */
export const TREINOS_DA_SEMANA_DE_EXEMPLO = 4;

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "1 mês", "1 ano e 3 meses"; de 2 anos em diante, só anos. Nulo onde todo mundo começa. */
export function tempoEstimado(semanas: number): string | null {
  if (semanas <= 0) return null;
  const meses = Math.round(semanas / (52 / 12));
  if (meses < 1) return plural(semanas, 'semana', 'semanas');
  if (meses < 12) return plural(meses, 'mês', 'meses');
  if (meses >= 24) return plural(Math.round(meses / 12), 'ano', 'anos');
  const resto = meses % 12;
  return resto ? `1 ano e ${plural(resto, 'mês', 'meses')}` : '1 ano';
}

export const RITMO_DA_ESTIMATIVA = `treinando ${TREINOS_DA_SEMANA_DE_EXEMPLO} vezes por semana`;

export const regrasDasPatentes = (xp: XpDasRegras) => [
  'A ordem é III, II, I e depois a próxima patente.',
  'Parar de treinar não derruba a patente.',
  `Reabrir um treino tira o XP dele e, se a semana deixar de estar cumprida, os ${xp.semanaCumprida} dela também.`,
] as const;

/** Todos os degraus em ordem, no formato da patente do aluno (com o início do próximo). */
export function degraus(patentes: readonly PatenteDasRegras[]): PatenteDoAluno[] {
  const todos = patentes.flatMap((p) => p.divisoes.map((d) => ({ codigo: p.codigo, nome: p.nome, divisao: d.divisao, inicio: d.xp })));
  return todos.map((d, i) => ({ ...d, proximo: todos[i + 1]?.inicio ?? null }));
}

/** O exemplo fixo de "O que o aluno vê", só com dados fictícios. A divisão é uma das reais (`explicacaoDaGamificacao.test.ts` confere). */
export const EXEMPLO_DA_PATENTE = { xp: 467, patente: { codigo: 'BRONZE', nome: 'Bronze', divisao: 2, inicio: 410, proximo: 580 } } as const satisfies { xp: number; patente: PatenteDoAluno };
export const EXEMPLO_DOS_EMBLEMAS: readonly Pick<FaceDoEmblema, 'familia' | 'grau' | 'raridade'>[] = [
  { familia: 'PRESENCA', grau: 1, raridade: 'COMUM' }, { familia: 'SEQUENCIA', grau: 2, raridade: 'RARO' }, { familia: 'RECORDE', grau: 3, raridade: 'EPICO' },
];
export const EXEMPLO_DO_RANKING: readonly PosicaoDoMes[] = [
  { posicao: 1, nome: 'Aluno A', xp: 240, ehVoce: false }, { posicao: 2, nome: 'Aluno B', xp: 215, ehVoce: true }, { posicao: 3, nome: 'Aluno C', xp: 190, ehVoce: false },
];

export type FonteDeXp = 'TREINO' | 'PARCIAL' | 'SEMANA' | 'RECORDE' | 'EMBLEMA';

export const RARIDADES = Object.keys(NOME_DA_RARIDADE) as Raridade[];

export function fontesDeXp(xp: XpDasRegras): { fonte: FonteDeXp; nome: string; regra: string; pontos: string }[] {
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
  return {
    conta: `${TREINOS_DA_SEMANA_DE_EXEMPLO} treinos completos + semana cumprida + 1 recorde`,
    total: TREINOS_DA_SEMANA_DE_EXEMPLO * xp.treinoCompleto + xp.semanaCumprida + xp.recorde,
  };
}

export const NUNCA_CONTA = 'O que nunca conta: peso, medidas, fotos, exames e suplementos.';

/** Quem lê: a equipe ("o aluno ganha") ou o próprio aluno ("você ganha"). */
export type Leitor = 'equipe' | 'aluno';

export function regrasDaSemana(s: RegrasDaGamificacao['sequencia']) {
  return [
    'Plano com dias fixos: fazer todos os treinos de dia fixo, em qualquer dia da semana.',
    `Sem dias fixos: treinar em tantos dias quantos treinos o plano tem, até ${s.tetoDiasSemDiaFixo}.`,
    'Treino feito em parte também conta.',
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

export function regrasDoRanking(r: RegrasDaGamificacao['ranking'], leitor: Leitor) {
  return [
    'Só entra quem escolheu participar e ganhou XP no mês.',
    'Ficam fora: menor de idade, cadastro sem data de nascimento, perfil reservado e aluno inativo.',
    `Mostra os ${r.tamanho} primeiros e ${leitor === 'aluno' ? 'a sua posição' : 'a posição do próprio aluno'}. Empate divide a posição.`,
    `Conta o XP ganho no mês, ${r.xpDeEmblemaConta ? 'inclusive o' : 'menos o'} de emblema.`,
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
