import { fundirConclusoes, chaveDaConclusao, type ConclusaoDoTreino, type ConclusaoLocal } from './sessoesConcluidas';
import { nomeDoMes } from './agendaCalendario';
import { diaDaSemanaIso, somarDias } from './formatos';
import { periodoDaSemana } from './progressoSemana';

// Dias de treino do aluno (plano `calendario-do-mes-18-12`; antes, o mapa anual do plano `comunidade-organizada-e-mapa`):
// calendário de um mês (segunda a domingo, como o "Sua semana"), a partir das conclusões que a API devolve e das que ainda
// estão só no aparelho. A leitura continua sendo a dos 12 meses (`periodoDoMapa`), que limita até onde se volta.

export const DIAS_DO_MAPA = 365;
/** A API aceita no máximo 366 dias entre `de` e `ate` (`SessaoConcluidaService.PERIODO_MAXIMO_DIAS`). */
const ALCANCE_DA_API_EM_DIAS = 366;
const TEXTO_DO_RESULTADO = { COMPLETA: 'fiz tudo', PARCIAL: 'fiz em parte' } as const;
const TEXTO_DO_ESTADO = { TUDO: 'treino concluído', PARTE: 'treino feito em parte', SEM: 'sem treino' } as const;

export type ResultadoDoTreino = 'COMPLETA' | 'PARCIAL';
export interface TreinoDoDia { nome: string; resultado: ResultadoDoTreino }
/** `TUDO` = ao menos um "fiz tudo" no dia; `PARTE` = só "fiz em parte"; `SEM` = nenhum treino concluído. */
export type EstadoDoDia = 'TUDO' | 'PARTE' | 'SEM';
export interface DiaDoMes {
  data: string;
  dia: number;
  estado: EstadoDoDia;
  treinos: TreinoDoDia[];
  hoje: boolean;
  futuro: boolean;
  /** O plano em uso tem treino com dia fixo neste dia da semana, dentro do período dele. */
  previsto: boolean;
}
/** `semanas`: linhas de segunda a domingo; `null` nos dias dos meses vizinhos (de 4 a 6 linhas). `mes` = "AAAA-MM". */
export interface MesDeTreinos { mes: string; semanas: (DiaDoMes | null)[][]; diasTreinados: number }
/** Dias da semana (1 = segunda … 7 = domingo) com treino de dia fixo no plano em uso, e o período do plano. */
export interface DiasPrevistos { diasDaSemana: ReadonlySet<number>; inicio: string | null; fim: string | null }

/**
 * Do início da semana de `hoje − 364` até `hoje`. `de` é o que se pede à API: o início do mapa limitado ao alcance dela (até
 * 4 dias da primeira semana, anteriores aos 12 meses, podem ficar sem dado).
 */
export function periodoDoMapa(hoje: string): { inicio: string; fim: string; de: string } {
  const inicio = periodoDaSemana(somarDias(hoje, 1 - DIAS_DO_MAPA)).inicio;
  const limite = somarDias(hoje, -ALCANCE_DA_API_EM_DIAS);
  return { inicio, fim: hoje, de: inicio > limite ? inicio : limite };
}

/**
 * O período de UMA leitura de `GET /aluno/sessoes-concluidas` que serve a todo o app do aluno (o mapa e as conclusões do
 * `AlunoProvider`): do início do mapa até o mais longe que a API deixa (366 dias), no máximo hoje + 60. A API não guarda
 * conclusão depois de hoje (Brasília), então a folga à frente só cobre a diferença de fuso do aparelho.
 */
export function periodoDasConclusoes(hoje: string): { de: string; ate: string } {
  const { de } = periodoDoMapa(hoje);
  const limite = somarDias(de, ALCANCE_DA_API_EM_DIAS);
  const folga = somarDias(hoje, 60);
  return { de, ate: folga < limite ? folga : limite };
}

/**
 * Conclusões da API e do aparelho numa lista só (`fundirConclusoes`: a do aparelho ganha, a que falhou não conta), mantendo o
 * nome da sessão que a API trouxe. Conclusão só do aparelho fica sem nome (o mapa mostra "Treino").
 */
export function juntarConclusoes(doServidor: readonly ConclusaoDoTreino[], locais: readonly ConclusaoLocal[]): ConclusaoDoTreino[] {
  const nomes = new Map(doServidor.map((c) => [chaveDaConclusao(c), c.sessaoNome ?? null]));
  return fundirConclusoes(locais, doServidor).map((c) => ({ ...c, sessaoNome: nomes.get(chaveDaConclusao(c)) ?? null }));
}

/** Treinos concluídos por data ("AAAA-MM-DD"). Reaberta (`concluida` falso) e só-guia (`soGuia`) não contam; antes do mapa ou depois de hoje também não. */
export function treinosPorDia(conclusoes: readonly ConclusaoDoTreino[], hoje: string): Map<string, TreinoDoDia[]> {
  const { inicio } = periodoDoMapa(hoje);
  const porDia = new Map<string, TreinoDoDia[]>();
  for (const c of conclusoes) {
    if (!c.concluida || c.soGuia || !c.resultado || c.data < inicio || c.data > hoje) continue;
    porDia.set(c.data, [...(porDia.get(c.data) ?? []), { nome: c.sessaoNome || 'Treino', resultado: c.resultado }]);
  }
  return porDia;
}

const mesDe = (iso: string) => iso.slice(0, 7);

/** Até onde o calendário anda: do primeiro mês com treino até o mês de hoje; sem treino, só o mês de hoje. */
export function limitesDoCalendario(porDia: ReadonlyMap<string, unknown>, hoje: string): { primeiro: string; ultimo: string } {
  const ultimo = mesDe(hoje);
  const primeiro = [...porDia.keys()].reduce((menor, d) => (mesDe(d) < menor ? mesDe(d) : menor), ultimo);
  return { primeiro, ultimo };
}

/** O mês `passo` meses depois (ou antes) de `mes`; fora dos limites, `null`. */
export function outroMes(mes: string, passo: number, limites: { primeiro: string; ultimo: string }): string | null {
  const [a, m] = mes.split('-').map(Number);
  const total = a * 12 + (m - 1) + passo;
  const alvo = `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
  return alvo < limites.primeiro || alvo > limites.ultimo ? null : alvo;
}

/** Os dias da semana com treino de dia fixo do plano em uso (descanso e sessão sem dia fixo não entram). */
export function diasPrevistos(
  sessoes: readonly { tipo?: string | null; diaSemana?: number | null }[],
  periodo: { inicio?: string | null; fim?: string | null },
): DiasPrevistos | null {
  // shortcut: plano de várias semanas soma os dias de todas (não sabe qual semana cai em cada data); trocar se o aluno estranhar o ponto.
  const dias = new Set(sessoes.filter((s) => s.tipo === 'TREINO' && s.diaSemana).map((s) => s.diaSemana as number));
  return dias.size ? { diasDaSemana: dias, inicio: periodo.inicio ?? null, fim: periodo.fim ?? null } : null;
}

/** Calendário do mês "AAAA-MM": linhas de segunda a domingo, só com os dias do mês (os vizinhos ficam `null`). */
export function montarMes(mes: string, porDia: ReadonlyMap<string, TreinoDoDia[]>, hoje: string, previstos: DiasPrevistos | null = null): MesDeTreinos {
  const primeiro = `${mes}-01`;
  const semanas: (DiaDoMes | null)[][] = [];
  let diasTreinados = 0;
  for (let segunda = periodoDaSemana(primeiro).inicio; mesDe(segunda) <= mes; segunda = somarDias(segunda, 7)) {
    semanas.push(Array.from({ length: 7 }, (_, i): DiaDoMes | null => {
      const data = somarDias(segunda, i);
      if (mesDe(data) !== mes) return null;
      const treinos = porDia.get(data) ?? [];
      const estado: EstadoDoDia = treinos.some((t) => t.resultado === 'COMPLETA') ? 'TUDO' : treinos.length ? 'PARTE' : 'SEM';
      if (estado !== 'SEM') diasTreinados++;
      const previsto = !!previstos?.diasDaSemana.has(diaDaSemanaIso(data))
        && (!previstos.inicio || data >= previstos.inicio) && (!previstos.fim || data <= previstos.fim);
      return { data, dia: Number(data.slice(8, 10)), estado, treinos, hoje: data === hoje, futuro: data > hoje, previsto };
    }));
  }
  return { mes, semanas, diasTreinados };
}

/** "Dezembro 2026". */
export function tituloDoMes(mes: string): string {
  const nome = nomeDoMes(Number(mes.slice(5, 7)));
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} ${mes.slice(0, 4)}`;
}

/**
 * "7 dias de treino em dezembro · 2 semanas seguidas". A sequência é a de agora (`constanciaDeTreinos`), então só entra no
 * mês de hoje; nos meses passados fica só a contagem.
 */
export function resumoDoMes({ mes, diasTreinados: n }: MesDeTreinos, semanasSeguidas: number | null): string {
  const nome = nomeDoMes(Number(mes.slice(5, 7)));
  const dias = n === 0 ? `Nenhum treino em ${nome}` : `${n} ${n === 1 ? 'dia' : 'dias'} de treino em ${nome}`;
  return semanasSeguidas ? `${dias} · ${semanasSeguidas} ${semanasSeguidas === 1 ? 'semana seguida' : 'semanas seguidas'}` : dias;
}

const diaPorExtenso = (data: string) => `${Number(data.slice(8, 10))} de ${nomeDoMes(Number(data.slice(5, 7)))}`;

/** Nome do dia para o leitor de tela: "7 de dezembro, treino concluído, hoje"; o futuro "ainda não chegou". */
export function rotuloDoDia(d: DiaDoMes): string {
  const partes = [diaPorExtenso(d.data), d.futuro ? 'ainda não chegou' : TEXTO_DO_ESTADO[d.estado]];
  if (d.hoje) partes.push('hoje');
  if (d.previsto && d.estado === 'SEM') partes.push('treino previsto');
  return partes.join(', ');
}

/**
 * O que aparece abaixo do calendário ao tocar no dia: um treino na mesma linha ("7 de dezembro · Treino A · fiz em parte");
 * dois ou mais, o título "7 de dezembro · 2 treinos" e uma linha por treino.
 */
export function detalheDoDia(d: DiaDoMes): { titulo: string; linhas: string[] } {
  const dia = diaPorExtenso(d.data);
  const linha = (t: TreinoDoDia) => `${t.nome} · ${TEXTO_DO_RESULTADO[t.resultado]}`;
  if (d.treinos.length === 0) return { titulo: `${dia} · sem treino${d.previsto ? ' · previsto no plano' : ''}`, linhas: [] };
  if (d.treinos.length === 1) return { titulo: `${dia} · ${linha(d.treinos[0])}`, linhas: [] };
  return { titulo: `${dia} · ${d.treinos.length} treinos`, linhas: d.treinos.map(linha) };
}
