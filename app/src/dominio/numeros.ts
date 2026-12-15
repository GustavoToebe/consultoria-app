import type { MesDeNumeros, NumerosDaConsultoria } from '../api/tipos';
import { inteiroComMilhar, SEM_DADO } from './formatos';

/**
 * Regras puras da tela Números (`GET /numeros`): só contagens da consultoria, sem nomes. `null` da API é "sem dado" e
 * aparece como "—"; zero só quando a API manda 0. Nenhuma soma ou resumo sai com valor faltando (nada de média com buraco).
 */

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'] as const;

/** Marca do mês corrente, que ainda não terminou. */
export const MARCA_PARCIAL = 'até hoje';

/**
 * Explicações da tela, em linguagem simples: cada uma é um termo e o que ele conta. O glossário "Como contamos" mostra os
 * itens (termo em negrito); as frases `REGRA_*` (o ⓘ dos cartões e das tabelas) são os mesmos itens juntos, palavra por
 * palavra (14/12).
 */
export const DEFINICOES_DOS_NUMEROS = [
  { termo: 'Alunos ativos no fim do mês', explicacao: 'quem já estava cadastrado e não tinha sido inativado até o último dia do mês.' },
  { termo: 'Atualização no prazo', explicacao: 'enviada até a data limite.' },
  { termo: 'Atrasada', explicacao: 'enviada depois dela ou ainda não enviada com a data já vencida.' },
  {
    termo: 'Equipe',
    explicacao: 'situação de hoje. Alunos ativos de cada membro como responsável, com o limite ao lado; "Sem responsável" junta quem não tem responsável ou tem um que não é mais membro ativo.',
  },
  { termo: 'Na equipe, atrasadas', explicacao: 'ainda não enviadas, com a data limite vencida, nos últimos 6 meses.' },
  { termo: 'Para revisar', explicacao: 'enviadas e ainda não revisadas, de qualquer data.' },
] as const;

export type TermoDosNumeros = (typeof DEFINICOES_DOS_NUMEROS)[number]['termo'];

/** "Termo: explicação", o texto de um item como ele sempre foi escrito. */
export function fraseDoTermo(termo: TermoDosNumeros): string {
  const d = DEFINICOES_DOS_NUMEROS.find((x) => x.termo === termo)!;
  return `${d.termo}: ${d.explicacao}`;
}

/** Os termos da parte dos meses e os da equipe (o glossário mostra só os da parte que a tela tem). */
export const TERMOS_DOS_MESES: readonly TermoDosNumeros[] = ['Alunos ativos no fim do mês', 'Atualização no prazo', 'Atrasada'];
export const TERMOS_DA_EQUIPE: readonly TermoDosNumeros[] = ['Equipe', 'Na equipe, atrasadas', 'Para revisar'];

export const REGRA_ALUNOS_ATIVOS = fraseDoTermo('Alunos ativos no fim do mês');
export const REGRA_ATUALIZACOES = `${fraseDoTermo('Atualização no prazo')} ${fraseDoTermo('Atrasada')}`;

/**
 * Meses sem dado no começo da série (14/12): os anteriores ao primeiro mês com algum número (nenhum dos três campos). A tela
 * os recolhe em "Mostrar meses sem dados (N)"; no meio do histórico o "—" continua (sem dado no mês, não é zero). Sem nenhum
 * mês com dado, 0 (a tabela fica inteira). `meses` do mais antigo ao mais recente, como a API manda.
 */
export function mesesSemDadoNoInicio(meses: readonly MesDeNumeros[]): number {
  const primeiro = meses.findIndex((m) => valor(m.alunosAtivos) !== null || valor(m.atualizacoesNoPrazo) !== null || valor(m.atualizacoesAtrasadas) !== null);
  return primeiro < 0 ? 0 : primeiro;
}

/** Só número finito conta como dado; qualquer outra coisa (nulo, ausente, texto) é "sem dado". */
function valor(v: number | null | undefined): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Contagem na tela: o número inteiro com ponto de milhar, ou "—" quando não há dado. Zero é zero. */
export function contagemParaTela(v: number | null | undefined): string {
  const n = valor(v);
  return n === null ? SEM_DADO : inteiroComMilhar(Math.round(n));
}

/** `2026-05` → `mai/2026`; mês fora do formato → "—". */
export function rotuloDoMes(mes: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})/.exec(mes ?? '');
  const indice = m ? Number(m[2]) - 1 : -1;
  return m && indice >= 0 && indice < 12 ? `${MESES_CURTOS[indice]}/${m[1]}` : SEM_DADO;
}

/** Rótulo do mês com a marca "até hoje" no corrente: `jun/2026 (até hoje)`. */
export function rotuloDoMesCompleto(m: Pick<MesDeNumeros, 'mes' | 'parcial'>): string {
  const rotulo = rotuloDoMes(m.mes);
  return m.parcial ? `${rotulo} (${MARCA_PARCIAL})` : rotulo;
}

/** No prazo + atrasadas do mês, só quando as duas existem; senão `null` (um lado faltando não vira total). */
export function totalDoMes(m: Pick<MesDeNumeros, 'atualizacoesNoPrazo' | 'atualizacoesAtrasadas'>): number | null {
  const noPrazo = valor(m.atualizacoesNoPrazo);
  const atrasadas = valor(m.atualizacoesAtrasadas);
  return noPrazo === null || atrasadas === null ? null : noPrazo + atrasadas;
}

export interface ResumoDasAtualizacoes {
  /** Meses fechados somados. */
  meses: number;
  noPrazo: number;
  atrasadas: number;
  total: number;
}

/**
 * Soma das atualizações dos meses **fechados** (o corrente está pela metade e não entra). Só existe quando há ao menos um
 * mês fechado e todos eles trazem os dois números: com um buraco, `null` (a tela não mostra resumo).
 */
export function resumoDasAtualizacoes(meses: readonly MesDeNumeros[]): ResumoDasAtualizacoes | null {
  const fechados = meses.filter((m) => !m.parcial);
  if (fechados.length === 0) return null;
  let noPrazo = 0;
  let atrasadas = 0;
  for (const m of fechados) {
    const a = valor(m.atualizacoesNoPrazo);
    const b = valor(m.atualizacoesAtrasadas);
    if (a === null || b === null) return null;
    noPrazo += a;
    atrasadas += b;
  }
  return { meses: fechados.length, noPrazo, atrasadas, total: noPrazo + atrasadas };
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/* ---------- Tabela da equipe (supervisão, D1, D16 e D17) ---------- */

/** Explicações da tabela da equipe: é a situação de hoje, não a dos 6 meses. */
export const REGRA_DA_EQUIPE = fraseDoTermo('Equipe');
export const REGRA_DA_EQUIPE_ATUALIZACOES = `${fraseDoTermo('Na equipe, atrasadas')} ${fraseDoTermo('Para revisar')}`;

/** Rótulo da linha que junta os alunos sem responsável. */
export const SEM_RESPONSAVEL = 'Sem responsável';

export interface LinhaDaTabelaDaEquipe {
  chave: string;
  nome: string;
  alunosAtivos: number;
  /** `undefined` na linha "Sem responsável" (ela não tem limite); `null` = sem limite. */
  limite: number | null | undefined;
  atrasadas: number | null;
  paraRevisar: number | null;
}

/**
 * Linhas da tabela da equipe: os membros como vieram e "Sem responsável" por último. `null` quando a API não mandou a
 * equipe (sem `EQUIPE_LER`, D17): a seção inteira some. Nunca nome nem id de aluno, só contagens.
 */
export function linhasDaEquipe(n: Pick<NumerosDaConsultoria, 'equipe' | 'semResponsavel'> | null | undefined): LinhaDaTabelaDaEquipe[] | null {
  if (!n || !Array.isArray(n.equipe)) return null;
  const linhas: LinhaDaTabelaDaEquipe[] = n.equipe.map((m) => ({
    chave: m.usuarioId, nome: m.nome, alunosAtivos: m.alunosAtivos, limite: m.limiteDeAlunos ?? null,
    atrasadas: m.atualizacoesAtrasadas, paraRevisar: m.atualizacoesParaRevisar,
  }));
  const s = n.semResponsavel;
  if (s) linhas.push({ chave: 'sem-responsavel', nome: SEM_RESPONSAVEL, alunosAtivos: s.alunosAtivos, limite: undefined,
    atrasadas: s.atualizacoesAtrasadas, paraRevisar: s.atualizacoesParaRevisar });
  return linhas;
}

/**
 * Coluna "Alunos ativos / limite": `12 / 30`; sem limite, `12 / sem limite` (limite nulo é "sem limite", D2, não falta de
 * dado, então não vira "—"); na linha "Sem responsável", que não tem limite, `3 / —` (números (19/11): a barra alinha
 * com as outras linhas).
 */
export function alunosELimite(l: Pick<LinhaDaTabelaDaEquipe, 'alunosAtivos' | 'limite'>): string {
  const alunos = contagemParaTela(l.alunosAtivos);
  if (l.limite === undefined) return `${alunos} / ${SEM_DADO}`;
  return `${alunos} / ${l.limite === null ? 'sem limite' : contagemParaTela(l.limite)}`;
}

/* ---------- Indicadores do topo (números (19/11)): só números que a tela já mostra, nada estimado ---------- */

/** O mês corrente (o `parcial`, ainda não terminou); `null` se a API não mandou. */
export function mesAtual(meses: readonly MesDeNumeros[]): MesDeNumeros | null {
  return meses.find((m) => m.parcial) ?? null;
}

/**
 * Percentual de atualizações no prazo no mês: no prazo ÷ (no prazo + atrasadas) × 100. `null` com um lado faltando ou
 * sem nenhuma atualização no mês (percentual sem base, como no Financeiro), nunca 0% inventado.
 */
export function percentualNoPrazo(m: Pick<MesDeNumeros, 'atualizacoesNoPrazo' | 'atualizacoesAtrasadas'>): number | null {
  const noPrazo = valor(m.atualizacoesNoPrazo);
  const total = totalDoMes(m);
  return noPrazo === null || total === null || total === 0 ? null : (noPrazo / total) * 100;
}

/** A base do percentual, ao lado dele (o percentual nunca sozinho): "3 de 4 atualizações"; sem base, `null`. */
export function baseDoPercentualNoPrazo(m: Pick<MesDeNumeros, 'atualizacoesNoPrazo' | 'atualizacoesAtrasadas'>): string | null {
  const noPrazo = valor(m.atualizacoesNoPrazo);
  const total = totalDoMes(m);
  if (noPrazo === null || total === null || total === 0) return null;
  return `${contagemParaTela(noPrazo)} de ${contagemParaTela(total)} ${total === 1 ? 'atualização' : 'atualizações'}`;
}

/**
 * Por que o mês não tem número de atualizações (o motivo sob o "—" do cartão); `undefined` quando há número. A API manda as
 * duas contagens nulas tanto no mês sem nenhuma atualização contável quanto para quem não tem `ATUALIZACAO_LER` +
 * `ALUNO_SENSIVEL_LER` (`veAtualizacoes`, o critério do painel). Só os cartões do mês corrente o usam, e nele só contam as
 * enviadas e as já vencidas.
 */
export function motivoSemAtualizacoes(m: Pick<MesDeNumeros, 'atualizacoesNoPrazo' | 'atualizacoesAtrasadas'>, veAtualizacoes: boolean): string | undefined {
  const total = totalDoMes(m);
  if (total !== null) return total === 0 ? 'Nenhuma atualização no mês' : undefined;
  if (!veAtualizacoes) return 'Sem permissão para ver atualizações';
  return 'Nenhuma atualização enviada ou vencida até hoje';
}

/**
 * "Para revisar" da consultoria hoje: a soma da coluna da tabela da equipe (membros e "Sem responsável" juntos cobrem
 * todos os alunos). `null` sem a equipe (sem `EQUIPE_LER`) ou com um valor faltando (nenhuma soma com buraco).
 */
export function paraRevisarDaEquipe(linhas: readonly Pick<LinhaDaTabelaDaEquipe, 'paraRevisar'>[] | null): number | null {
  if (!linhas || linhas.length === 0) return null;
  let soma = 0;
  for (const l of linhas) {
    const v = valor(l.paraRevisar);
    if (v === null) return null;
    soma += v;
  }
  return soma;
}


/** "Nos 5 meses fechados: 20 atualizações (17 no prazo, 3 atrasadas)." */
export function textoDoResumo(r: ResumoDasAtualizacoes): string {
  const periodo = r.meses === 1 ? 'No mês fechado' : `Nos ${r.meses} meses fechados`;
  return `${periodo}: ${plural(r.total, 'atualização', 'atualizações')} (${r.noPrazo} no prazo, ${plural(r.atrasadas, 'atrasada', 'atrasadas')}).`;
}
