import type { MarcacaoDoDia, Refeicao, RefeicaoDoDiaMarcado, RefeicaoMarcada } from '../api/tipos';
import { somar } from './dieta';
import { hojeEmBrasilia } from './financeiro';
import { proximaRefeicao } from './resumoDoInicio';

/**
 * Marcação da dieta (18/12): o aluno marca a REFEIÇÃO como feita (um toque no check do cabeçalho; o item a item saiu). Regras
 * puras: marcar e desmarcar, a barra do dia, o que faltou e a adesão da semana. Os valores de cada refeição marcada são os do
 * momento (a primeira opção), então republicar a dieta não muda o que já foi marcado. Nada aqui vai a log.
 */

/** O dia da marcação é o de Brasília (meia-noite de America/Sao_Paulo), nunca o do aparelho. */
export const diaDaMarcacao = (agora: Date = new Date()): string => hojeEmBrasilia(agora);

/** "HH:MM" em Brasília (UTC−3 fixo, como `hojeEmBrasilia`). */
export const horaEmBrasilia = (agora: Date = new Date()): string =>
  new Date(agora.getTime() - 3 * 3600 * 1000).toISOString().slice(11, 16);

export const refeicaoComItens = (r: Refeicao): boolean => (r.opcoes[0]?.itens.length ?? 0) > 0;

/** "Almoço", ou "Refeição 4" quando a refeição não tem nome (`numero` conta a partir de 1, na ordem do dia). */
export const nomeDaRefeicao = (r: Pick<Refeicao, 'nome'>, numero: number): string => r.nome.trim() || `Refeição ${numero}`;

/** A refeição marcada, com os valores de agora (a primeira opção, a mesma que o "Total do dia" soma). */
export function marcadaDaRefeicao(refeicao: Refeicao): RefeicaoMarcada {
  const t = somar(refeicao.opcoes[0]?.itens ?? []);
  return { refeicaoUid: refeicao.uid, kcal: t.kcal, proteina: t.proteina, carboidrato: t.carboidrato, gordura: t.gordura };
}

export const refeicaoMarcada = (marcadas: RefeicaoMarcada[], refeicaoUid: string): RefeicaoMarcada | undefined =>
  marcadas.find((m) => m.refeicaoUid === refeicaoUid);

/** Toque no check da refeição: marca (com os valores de agora) ou, se já estava marcada, desmarca. Refeição sem itens não marca. */
export function alternarRefeicao(marcadas: RefeicaoMarcada[], refeicao: Refeicao): RefeicaoMarcada[] {
  if (refeicaoMarcada(marcadas, refeicao.uid)) return marcadas.filter((m) => m.refeicaoUid !== refeicao.uid);
  return refeicaoComItens(refeicao) ? [...marcadas, marcadaDaRefeicao(refeicao)] : marcadas;
}

/** "3 de 5 refeições" (as feitas, entre as que têm item). */
export function refeicoesFeitas(refeicoes: Refeicao[], marcadas: RefeicaoMarcada[]): { feitas: number; total: number } {
  const com = refeicoes.filter(refeicaoComItens);
  return { feitas: com.filter((r) => refeicaoMarcada(marcadas, r.uid)).length, total: com.length };
}

/** Por que um dia não aceita marcar. */
export type TravaDoDia = 'ANTES_DO_INICIO' | 'OUTRA_VERSAO';

/**
 * Dia **passado** que não aceita marcar: anterior ao início da dieta em uso, ou já marcado com outra dieta (o que está gravado
 * não é o daquele dia nesta, e marcar gravaria o dia inteiro por cima). Hoje sempre aceita. `refeicoes`: as da dieta naquele
 * dia da semana; `inicio` nulo = sem limite.
 */
export function travaDoDia(dia: MarcacaoDoDia, hoje: string, inicio: string | null, refeicoes: Refeicao[]): TravaDoDia | null {
  if (dia.data >= hoje) return null;
  if (inicio && dia.data < inicio) return 'ANTES_DO_INICIO';
  if (!dia.refeicoesMarcadas.length) return null;
  const daDieta = new Set(refeicoesDoDiaMarcado(refeicoes).map((r) => r.uid));
  // Sem as refeições gravadas (registro sem elas), valem só as marcadas.
  const mesmas = !dia.refeicoes.length || (dia.refeicoes.length === daDieta.size && dia.refeicoes.every((r) => daDieta.has(r.uid)));
  return mesmas && dia.refeicoesMarcadas.every((m) => daDieta.has(m.refeicaoUid)) ? null : 'OUTRA_VERSAO';
}

/** O que está gravado no dia, com o nome que a refeição tinha na marcação (não o da dieta de agora). */
export const marcadasDoRegistro = (dia: MarcacaoDoDia): { refeicaoUid: string; nome: string; kcal: number | null }[] =>
  dia.refeicoesMarcadas.map((m) => {
    const i = dia.refeicoes.findIndex((r) => r.uid === m.refeicaoUid);
    return { refeicaoUid: m.refeicaoUid, nome: i < 0 ? 'Refeição' : nomeDaRefeicao(dia.refeicoes[i], i + 1), kcal: m.kcal };
  });

export interface ValoresMarcados {
  kcal: number;
  proteina: number;
  carboidrato: number;
  gordura: number;
}

const soma = (xs: (number | null)[]): number => xs.reduce<number>((a, x) => a + (x ?? 0), 0);

/** As marcadas que ainda existem na dieta de hoje (uma refeição que saiu da dieta não entra na barra nem na proteína). */
const dasRefeicoes = (refeicoes: Refeicao[], marcadas: RefeicaoMarcada[]): RefeicaoMarcada[] =>
  marcadas.filter((m) => refeicoes.some((r) => r.uid === m.refeicaoUid));

/** A soma do que foi marcado (valor ausente não soma; o aluno nunca vê "—" na barra). */
export const valoresMarcados = (marcadas: RefeicaoMarcada[]): ValoresMarcados => ({
  kcal: soma(marcadas.map((m) => m.kcal)), proteina: soma(marcadas.map((m) => m.proteina)),
  carboidrato: soma(marcadas.map((m) => m.carboidrato)), gordura: soma(marcadas.map((m) => m.gordura)),
});

/** O planejado do dia: a primeira opção de cada refeição, a mesma soma do "Total do dia" da dieta (sem campo novo de meta). */
export function planejadoDoDia(refeicoes: Refeicao[]): ValoresMarcados {
  const t = somar(refeicoes.flatMap((r) => r.opcoes[0]?.itens ?? []));
  return { kcal: t.kcal ?? 0, proteina: t.proteina ?? 0, carboidrato: t.carboidrato ?? 0, gordura: t.gordura ?? 0 };
}

export interface BlocoDaBarra {
  refeicaoUid: string;
  nome: string;
  /** Kcal da refeição marcada (os valores do momento da marcação). */
  kcal: number;
}

export interface BarraDoDia {
  kcal: number;
  meta: number;
  /** Kcal que faltam para a meta (0 passando dela). */
  faltam: number;
  /** Kcal acima da meta (0 antes dela): bloco âmbar, nunca vermelho. */
  excedente: number;
  /** Um bloco por refeição marcada, na ordem do dia. */
  blocos: BlocoDaBarra[];
}

/** A barra de calorias do dia: um bloco por refeição marcada, o que falta e o excedente (sem meta, nada falta nem sobra). */
export function barraDoDia(refeicoes: Refeicao[], marcadas: RefeicaoMarcada[]): BarraDoDia {
  const blocos = refeicoes.flatMap((r, i) => {
    const m = refeicaoMarcada(marcadas, r.uid);
    return m ? [{ refeicaoUid: r.uid, nome: nomeDaRefeicao(r, i + 1), kcal: m.kcal ?? 0 }] : [];
  });
  const kcal = blocos.reduce((a, b) => a + b.kcal, 0);
  const meta = planejadoDoDia(refeicoes).kcal;
  return { kcal, meta, faltam: Math.max(0, meta - kcal), excedente: meta > 0 ? Math.max(0, kcal - meta) : 0, blocos };
}

/** "Proteína 156,8 / 200 g · faltam 43 g": o marcado, a meta (o planejado) e o que falta. */
export function proteinaDoDia(refeicoes: Refeicao[], marcadas: RefeicaoMarcada[]): { marcada: number; meta: number; faltam: number } {
  const marcada = valoresMarcados(dasRefeicoes(refeicoes, marcadas)).proteina;
  const meta = planejadoDoDia(refeicoes).proteina;
  return { marcada, meta, faltam: Math.max(0, meta - marcada) };
}

/** As refeições do dia como a dieta as pedia, para a adesão sair sem reabrir a dieta daquele dia. */
export const refeicoesDoDiaMarcado = (refeicoes: Refeicao[]): RefeicaoDoDiaMarcado[] =>
  refeicoes.filter(refeicaoComItens).map((r) => ({ uid: r.uid, nome: r.nome, itens: r.opcoes[0].itens.length }));

export interface QueFaltou {
  refeicaoUid: string;
  /** Posição da refeição no dia, de 1. */
  numero: number;
  /** O nome da refeição ("Refeição 4" quando não tem nome). */
  nome: string;
  horario: string | null;
  /** Kcal planejadas da refeição (a primeira opção); nulo quando os itens não têm kcal. */
  kcal: number | null;
}

/**
 * As refeições anteriores que ficaram sem marcar (as de horário já passado; sem horário, as antes da última marcada). Só
 * refeição com item entra; a marcada, não.
 */
export function queFaltou(refeicoes: Refeicao[], marcadas: RefeicaoMarcada[], agora: Date = new Date()): QueFaltou[] {
  const hhmm = horaEmBrasilia(agora);
  const ultimaMarcada = refeicoes.reduce((u, r, i) => (refeicaoMarcada(marcadas, r.uid) ? i : u), -1);
  return refeicoes.flatMap((r, i) => {
    const anterior = r.horario ? r.horario < hhmm : i < ultimaMarcada;
    if (!anterior || !refeicaoComItens(r) || refeicaoMarcada(marcadas, r.uid)) return [];
    return [{ refeicaoUid: r.uid, numero: i + 1, nome: nomeDaRefeicao(r, i + 1), horario: r.horario ?? null, kcal: marcadaDaRefeicao(r).kcal }];
  });
}

/**
 * A próxima refeição do dia, para marcar no Início (`agora` = "HH:MM" de Brasília): a de `proximaRefeicao`, só quando tem
 * item. Nenhuma sem horário (não se adivinha a ordem do dia); a que passou sem marcar fica com `queFaltou`.
 */
export function proximaParaMarcar(refeicoes: Refeicao[], agora: string): QueFaltou | null {
  const uid = proximaRefeicao(refeicoes, agora);
  const i = refeicoes.findIndex((r) => r.uid === uid);
  const r = refeicoes[i];
  if (!r || !refeicaoComItens(r)) return null;
  return { refeicaoUid: r.uid, numero: i + 1, nome: nomeDaRefeicao(r, i + 1), horario: r.horario, kcal: marcadaDaRefeicao(r).kcal };
}

/** "Faltou: Pré-treino" (sem tom de bronca). */
export const textoDoQueFaltou = (f: QueFaltou): string => `Faltou: ${f.nome}`;

/** A linha de baixo do lembrete: "10:00 · 466 kcal" (a kcal só quando a dieta mostra kcal ao aluno; sem nada, vazia). */
export const detalheDoQueFaltou = (f: QueFaltou, comKcal: boolean): string =>
  [f.horario, comKcal && f.kcal != null ? `${Math.round(f.kcal)} kcal` : null].filter(Boolean).join(' · ');

/** As linhas do cartão de lembrete: até `maximo` refeições e quantas ficaram de fora ("e mais 1"). */
export const linhasDoLembrete = (faltas: QueFaltou[], maximo = 3): { linhas: QueFaltou[]; restantes: number } =>
  ({ linhas: faltas.slice(0, maximo), restantes: Math.max(0, faltas.length - maximo) });

export type AdesaoDaDieta =
  | { usa: false }
  | { usa: true; semDados: true }
  | { usa: true; semDados: false; feitas: number; planejadas: number; diasComMarcacao: number };

/**
 * A adesão da semana na ficha do treinador, por refeição ("18 de 21 refeições"): refeições marcadas ÷ refeições planejadas,
 * só nos dias com registro (dia sem linha é "não marcou", nunca zero). Aluno com a marcação desligada é "não usa" (nunca 0%).
 */
export function adesaoDaDieta(ativa: boolean, dias: MarcacaoDoDia[]): AdesaoDaDieta {
  if (!ativa) return { usa: false };
  const comRegistro = dias.filter((d) => d.refeicoesMarcadas.length > 0 && d.refeicoes.length > 0);
  if (comRegistro.length === 0) return { usa: true, semDados: true };
  const planejadas = comRegistro.reduce((a, d) => a + d.refeicoes.length, 0);
  // Só conta a marcada que a dieta daquele dia pedia (uma refeição que saiu da dieta depois não passa de 100%).
  const feitas = comRegistro.reduce((a, d) => a + d.refeicoes.filter((r) => refeicaoMarcada(d.refeicoesMarcadas, r.uid)).length, 0);
  return { usa: true, semDados: false, feitas, planejadas, diasComMarcacao: comRegistro.length };
}

/**
 * O que o `AlunoProvider` oferece às telas (`useAluno().marcacaoDaDieta`). O dia sai fundido (servidor + aparelho, o do aparelho
 * ganha); `gravarDia` grava no aparelho na hora e entra na fila de envio; desligar a preferência também grava no aparelho e envia
 * quando houver internet. Em prévia ("Ver como o aluno") a tela não grava.
 */
export interface MarcacaoDaDietaDoAluno {
  /** Preferência "Marcar alimentos da dieta" (ligada por padrão). */
  ativa: boolean;
  definirAtiva: (ativa: boolean) => void;
  /** As refeições marcadas do dia (`data` = `diaDaMarcacao()`); dia sem registro devolve `refeicoesMarcadas` e `refeicoes` vazios. */
  diaDaMarcacao: (data: string) => MarcacaoDoDia;
  gravarDia: (data: string, refeicoesMarcadas: RefeicaoMarcada[], refeicoes: RefeicaoDoDiaMarcado[]) => void;
}
