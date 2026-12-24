import type { RelatorioDoAluno, SessaoPrescrita, TrechoDoPlano } from '../api/relatorioTipos';
import { diaDaSemanaIso, domingoDaSemana, segundaDaSemana, somarDias } from './formatos';
import { semanaSugerida } from './semanasDoTreino';
import { serieMarcada } from './totaisDoTreino';

/**
 * Previsto × realizado do relatório da ficha (23/12). Regra única, por semana (segunda a domingo) e por treino:
 * - só conta sessão do tipo TREINO; descanso, descanso ativo e acessórios ficam fora das duas pontas;
 * - realizado = treino com ao menos uma série marcada no dia, ou concluído pelo aluno (a sessão só de guia não tem série);
 * - treino com DIA DEFINIDO: um previsto em cada data que já passou. Feito em outro dia da mesma semana, vale para ele;
 * - treino por VEZES NA SEMANA: só em semana inteira, já terminada e sem pausa, com a mesma quantidade a semana toda. A semana
 *   incompleta fica fora da conta, com o motivo;
 * - o que o aluno faz antes da hora (o treino de hoje, ou o de outro dia da semana cortada pelo período) entra no previsto junto
 *   com o feito: não vira falta nem extra. O que passa do previsto é extra;
 * - dia sem plano, com o acesso pausado ou com plano sem dia nem vezes não tem previsto: o feito nele fica fora da conta.
 */

export interface TreinoFeito {
  data: string;
  nome: string;
}

export type MotivoSemConta =
  | 'SEM_PERMISSAO' | 'SEM_PLANO' | 'PAUSADO' | 'SEM_DIA_NEM_VEZES' | 'SEMANA_INCOMPLETA' | 'NADA_PREVISTO';

export interface SemanaDaAdesao {
  /** Já cortadas pelo período. */
  de: string;
  ate: string;
  /** `null` = sem base para o previsto (nunca zero no lugar da ausência). */
  previstas: number | null;
  cumpridas: number;
  extras: number;
  /** Feitos em dia sem previsto: aparecem, mas não entram na adesão. */
  foraDaConta: number;
  motivo: MotivoSemConta | null;
}

export interface FaixaDeDias {
  de: string;
  ate: string;
}

export interface AdesaoDoAluno {
  semanas: SemanaDaAdesao[];
  previstas: number;
  cumpridas: number;
  extras: number;
  foraDaConta: number;
  /** Todos os treinos com registro: cumpridas + extras + fora da conta. */
  realizadas: number;
  /** Treinos feitos por mês (`AAAA-MM`). */
  feitosPorMes: Record<string, number>;
  /** De 0 a 1; `null` sem previsto (nunca divide por zero). */
  taxa: number | null;
  motivo: MotivoSemConta | null;
  /** Quantas das previstas vieram de dia definido e quantas de vezes na semana. */
  porDia: number;
  porVezes: number;
  faltas: { semana: string; data: string | null; nome: string; faltaram: number; de: number }[];
  semPlano: FaixaDeDias[];
  pausados: FaixaDeDias[];
  semDiaNemVezes: FaixaDeDias[];
  /** Semanas em que o treino por vezes na semana não entrou na conta. */
  semanasIncompletas: FaixaDeDias[];
}

const ehTreino = (s: SessaoPrescrita) => s.tipo === 'TREINO' || s.tipo === null;
const chaveDe = (nome: string | null | undefined, uid: string) => nome?.trim().toLowerCase() || uid;
const nomeDe = (nome: string | null | undefined) => nome?.trim() || 'Treino sem nome';
const sessoesDoTrecho = (t: TrechoDoPlano) => t.semanas.flat();

/** O trecho não diz quando treinar: uma sessão de treino sem dia nem vezes já deixa o previsto desconhecido. */
const semBase = (t: TrechoDoPlano) => {
  const treinos = sessoesDoTrecho(t).filter(ehTreino);
  return t.planoVersaoId === null || treinos.length === 0 || treinos.some((s) => !s.diaSemana && !s.frequenciaSemanal);
};

/** Os treinos feitos no período: um por data e sessão, com o nome da prescrição quando ela está no relatório. */
export function treinosFeitos(r: Pick<RelatorioDoAluno, 'dias' | 'conclusoes' | 'programacao'>): (TreinoFeito & { chave: string })[] {
  const prescritas = new Map((r.programacao ?? []).flatMap(sessoesDoTrecho).map((s) => [s.uid, s]));
  const feitos = new Map<string, TreinoFeito & { chave: string }>();
  const juntar = (data: string, uid: string, nomeGravado: string | null) => {
    const s = prescritas.get(uid);
    if (feitos.has(`${data}|${uid}`) || (s && !ehTreino(s))) return;
    const nome = s?.nome ?? nomeGravado;
    feitos.set(`${data}|${uid}`, { data, nome: nomeDe(nome), chave: chaveDe(nome, uid) });
  };
  for (const d of r.dias) for (const s of d.sessoes) {
    if (s.exercicios.some((e) => e.series.some(serieMarcada))) juntar(d.data, s.sessaoUid, s.sessao);
  }
  for (const c of r.conclusoes) juntar(c.data, c.sessaoUid, null);
  return [...feitos.values()].sort((a, b) => a.data.localeCompare(b.data));
}

/** Junta os dias que passam no teste em faixas seguidas. */
function faixas(dias: readonly string[], passa: (dia: string) => boolean): FaixaDeDias[] {
  const lista: FaixaDeDias[] = [];
  let anterior: string | null = null;
  for (const dia of dias) {
    if (!passa(dia)) continue;
    if (anterior !== null && somarDias(anterior, 1) === dia) lista[lista.length - 1].ate = dia;
    else lista.push({ de: dia, ate: dia });
    anterior = dia;
  }
  return lista;
}

const diasDe = (de: string, ate: string) => {
  const dias: string[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) dias.push(d);
  return dias;
};

const somar = <T>(lista: readonly T[], valor: (x: T) => number) => lista.reduce((n, x) => n + valor(x), 0);

export function adesaoDoAluno(r: RelatorioDoAluno, hoje: string): AdesaoDoAluno {
  const doPeriodo = diasDe(r.de, r.ate);
  const trechos = r.programacao ?? [];
  const porDiaDoTrecho = new Map<string, TrechoDoPlano>();
  for (const t of trechos) for (const d of diasDe(t.de, t.ate)) porDiaDoTrecho.set(d, t);
  const semBaseDoTrecho = new Map(trechos.map((t) => [t, semBase(t)]));
  const pausado = (dia: string) => (r.pausas ?? []).some((p) => dia >= p.de && (p.ate === null || dia <= p.ate));
  const noPeriodo = (dia: string) => dia >= r.de && dia <= r.ate;
  /** Os treinos do plano que valem no dia; `null` = o dia não tem previsto. */
  const prescritasEm = (dia: string): SessaoPrescrita[] | null => {
    const t = porDiaDoTrecho.get(dia);
    if (!t || semBaseDoTrecho.get(t) || pausado(dia)) return null;
    return (t.semanas[semanaSugerida(t.semanas.length, t.inicioDoPlano, dia)] ?? []).filter(ehTreino);
  };
  const feitos = treinosFeitos(r);

  const semanas: SemanaDaAdesao[] = [];
  const faltas: AdesaoDoAluno['faltas'] = [];
  const semanasIncompletas: FaixaDeDias[] = [];
  let porDia = 0;
  let porVezes = 0;

  for (let segunda = segundaDaSemana(r.de); segunda <= r.ate; segunda = somarDias(segunda, 7)) {
    const domingo = domingoDaSemana(segunda);
    const semana = diasDe(segunda, domingo);
    const corte = { de: segunda < r.de ? r.de : segunda, ate: domingo > r.ate ? r.ate : domingo };
    const dosDias = semana.map((dia) => ({ dia, sessoes: prescritasEm(dia) }));
    const inteira = segunda >= r.de && domingo <= r.ate && domingo < hoje && dosDias.every((d) => d.sessoes !== null);

    interface Conta { nome: string; certas: string[]; opcionais: number; vezes: number | null; incompleta: boolean; feitas: string[] }
    const contas = new Map<string, Conta>();
    const conta = (chave: string, nome: string) => {
      const c = contas.get(chave) ?? { nome, certas: [], opcionais: 0, vezes: null, incompleta: false, feitas: [] };
      contas.set(chave, c);
      return c;
    };
    const vezesPorDia = new Map<string, number[]>();
    for (const { dia, sessoes } of dosDias) {
      for (const s of sessoes ?? []) {
        const chave = chaveDe(s.nome, s.uid);
        if (s.diaSemana) {
          if (s.diaSemana !== diaDaSemanaIso(dia)) continue;
          const c = conta(chave, nomeDe(s.nome));
          if (noPeriodo(dia) && dia < hoje) c.certas.push(dia);
          else c.opcionais += 1;
        } else if (s.frequenciaSemanal && noPeriodo(dia)) {
          conta(chave, nomeDe(s.nome));
          vezesPorDia.set(chave, [...(vezesPorDia.get(chave) ?? []), s.frequenciaSemanal]);
        }
      }
    }
    for (const [chave, vezes] of vezesPorDia) {
      const c = conta(chave, '');
      // A mesma quantidade nos sete dias: republicar o plano no meio da semana sem mexer na frequência não tira a semana da conta.
      if (inteira && vezes.length === 7 && vezes.every((v) => v === vezes[0])) c.vezes = vezes[0];
      else c.incompleta = true;
    }

    let extras = 0;
    let foraDaConta = 0;
    for (const f of feitos) {
      if (f.data < corte.de || f.data > corte.ate) continue;
      const c = contas.get(f.chave);
      if (c && !(c.incompleta && !c.certas.length && !c.opcionais)) c.feitas.push(f.data);
      else if (c || prescritasEm(f.data) === null) foraDaConta += 1;
      else extras += 1;
    }

    let previstas = 0;
    let cumpridas = 0;
    let temBase = false;
    for (const c of contas.values()) {
      const certas = c.certas.length + (c.vezes ?? 0);
      const esperadas = certas + Math.min(Math.max(0, c.feitas.length - certas), c.opcionais);
      if (c.incompleta && !c.certas.length && !c.opcionais) continue;
      temBase = temBase || esperadas > 0;
      const feitas = Math.min(c.feitas.length, esperadas);
      previstas += esperadas;
      cumpridas += feitas;
      extras += c.feitas.length - feitas;
      porVezes += c.vezes ?? 0;
      porDia += esperadas - (c.vezes ?? 0);
      if (feitas >= esperadas) continue;
      if (c.vezes) {
        faltas.push({ semana: segunda, data: null, nome: c.nome, faltaram: esperadas - feitas, de: esperadas });
        continue;
      }
      // As datas em que o treino foi feito no próprio dia saem primeiro; o feito em outro dia cobre a falta mais antiga.
      const foraDoDia = c.feitas.filter((d) => !c.certas.includes(d)).length;
      c.certas.filter((d) => !c.feitas.includes(d)).slice(foraDoDia)
        .forEach((data) => faltas.push({ semana: segunda, data, nome: c.nome, faltaram: 1, de: 1 }));
    }

    const incompletas = [...contas.values()].some((c) => c.incompleta);
    if (incompletas) semanasIncompletas.push(corte);
    semanas.push({
      ...corte, previstas: temBase ? previstas : null, cumpridas, extras, foraDaConta,
      motivo: temBase ? null : motivoDosDias(diasDe(corte.de, corte.ate), incompletas),
    });
  }

  function motivoDosDias(dias: readonly string[], incompletas: boolean): MotivoSemConta {
    if (r.programacao === null) return 'SEM_PERMISSAO';
    if (incompletas) return 'SEMANA_INCOMPLETA';
    if (dias.every((d) => !porDiaDoTrecho.has(d))) return 'SEM_PLANO';
    if (dias.every((d) => !porDiaDoTrecho.has(d) || pausado(d))) return 'PAUSADO';
    if (dias.some((d) => semBaseDoTrecho.get(porDiaDoTrecho.get(d) as TrechoDoPlano))) return 'SEM_DIA_NEM_VEZES';
    return 'NADA_PREVISTO';
  }

  const previstas = somar(semanas, (s) => s.previstas ?? 0);
  const cumpridas = somar(semanas, (s) => s.cumpridas);
  return {
    semanas,
    previstas,
    cumpridas,
    extras: somar(semanas, (s) => s.extras),
    foraDaConta: somar(semanas, (s) => s.foraDaConta),
    realizadas: feitos.length,
    feitosPorMes: feitos.reduce<Record<string, number>>((m, f) => ({ ...m, [f.data.slice(0, 7)]: (m[f.data.slice(0, 7)] ?? 0) + 1 }), {}),
    taxa: previstas > 0 ? cumpridas / previstas : null,
    motivo: previstas > 0 ? null : motivoDosDias(doPeriodo, semanasIncompletas.length > 0),
    porDia,
    porVezes,
    faltas: faltas.sort((a, b) => (a.data ?? a.semana).localeCompare(b.data ?? b.semana)),
    semPlano: r.programacao === null ? [] : faixas(doPeriodo, (d) => !porDiaDoTrecho.has(d)),
    pausados: faixas(doPeriodo, pausado),
    semDiaNemVezes: faixas(doPeriodo, (d) => !!semBaseDoTrecho.get(porDiaDoTrecho.get(d) as TrechoDoPlano)),
    semanasIncompletas,
  };
}
