import { ANO_MAXIMO, ANO_MINIMO, nomeDoMes, somarMeses } from './agendaCalendario';
import type { Periodo } from './filtrosComuns';
import { periodoDoMes } from './financeiro';
import { dataParaTela } from './formatos';

/**
 * O seletor de mês do painel (22/12, `ui/SeletorDeMes`): o que vale numa lista por data (um mês, os próximos 7 dias, um
 * período ou tudo), o texto de cada caso, a grade de 12 meses e a escolha do período. Funções puras; mês é `AAAA-MM`.
 */
export type EscolhaDeMes = { mes: string } | { proximos7Dias: true } | { periodo: Periodo } | null;

/** Quantos itens o mês tem; a API só devolve os meses com algum, do mais antigo para o mais novo. */
export interface QuantidadeDoMes { mes: string; quantidade: number }

/** "Dezembro 2026". */
export function mesPorExtenso(mes: string): string {
  const nome = nomeDoMes(Number(mes.slice(5, 7)));
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} ${mes.slice(0, 4)}`;
}

export const mesVizinho = (mes: string, meses: number): string => somarMeses(`${mes}-01`, meses).slice(0, 7);

/** O mês dono do período, quando ele é o mês inteiro (dia 1 ao último); senão `null`. */
export function mesDoPeriodo({ de, ate }: Periodo): string | null {
  if (!de?.endsWith('-01') || !ate) return null;
  const mes = de.slice(0, 7);
  return ate === periodoDoMes(mes).ate ? mes : null;
}

/** "05/12 a 20/12"; com data fora do ano de hoje, as duas levam o ano ("20/12/26 a 05/01/27"). */
function textoCurtoDoPeriodo({ de, ate }: Periodo, hoje: string): string {
  const comAno = [de, ate].some((d) => d && d.slice(0, 4) !== hoje.slice(0, 4));
  const curta = (iso: string) => {
    const [dia, mes, ano] = dataParaTela(iso).split('/');
    return comAno ? `${dia}/${mes}/${ano.slice(2)}` : `${dia}/${mes}`;
  };
  if (de && ate) return de === ate ? curta(de) : `${curta(de)} a ${curta(ate)}`;
  return de ? `Desde ${curta(de)}` : ate ? `Até ${curta(ate)}` : 'Todos os meses';
}

/** O que o seletor mostra: "Dezembro 2026", "Próximos 7 dias", "Todos os meses" ou "05/12 a 20/12". */
export function textoDaEscolha(escolha: EscolhaDeMes, hoje: string): string {
  if (!escolha) return 'Todos os meses';
  if ('mes' in escolha) return mesPorExtenso(escolha.mes);
  return 'periodo' in escolha ? textoCurtoDoPeriodo(escolha.periodo, hoje) : 'Próximos 7 dias';
}

/** O texto mais largo que {@link textoDaEscolha} devolve (dígitos tabulares): a largura que o seletor reserva. */
export const TEXTO_MAIS_LARGO = '00/00/00 a 00/00/00';

export interface LimiteDosAnos { de: number; ate: number }

/**
 * Os anos que o seletor alcança: do primeiro ao último mês com algum item, sempre com o ano atual e o do mês em vigor. Sem as
 * contagens (a tela não as tem, ou a chamada falhou), todos os do calendário.
 */
export function limiteDosAnos(meses: readonly QuantidadeDoMes[] | null | undefined, hoje: string, escolhido: string | null): LimiteDosAnos {
  if (!meses) return { de: ANO_MINIMO, ate: ANO_MAXIMO };
  const anos = [...meses.map((m) => m.mes), hoje, ...(escolhido ? [escolhido] : [])].map((m) => Number(m.slice(0, 4)));
  return { de: Math.min(...anos), ate: Math.max(...anos) };
}

export const noLimite = (mes: string, { de, ate }: LimiteDosAnos): boolean => Number(mes.slice(0, 4)) >= de && Number(mes.slice(0, 4)) <= ate;

export interface MesNaGrade {
  mes: string;
  /** "Dez". */
  curto: string;
  /** Sem as contagens, `null`: a grade não mostra número nem apaga mês. */
  quantidade: number | null;
  atual: boolean;
  escolhido: boolean;
}

export function mesesDaGrade(ano: number, { meses, hoje, escolhido }: { meses?: readonly QuantidadeDoMes[] | null; hoje: string; escolhido: string | null }): MesNaGrade[] {
  const quantos = meses ? new Map(meses.map((m) => [m.mes, m.quantidade])) : null;
  return Array.from({ length: 12 }, (_, i) => {
    const mes = `${ano}-${String(i + 1).padStart(2, '0')}`;
    return {
      mes, curto: mesPorExtenso(mes).slice(0, 3), quantidade: quantos ? quantos.get(mes) ?? 0 : null, atual: mes === hoje.slice(0, 7), escolhido: mes === escolhido,
    };
  });
}

const SALTOS_NA_GRADE: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3, PageUp: -12, PageDown: 12 };

/** O mês em que a tecla põe o foco na grade 3 × 4 (vira o ano dentro do limite); tecla que não anda, `null`. */
export function mesPelaTecla(mes: string, tecla: string, limite: LimiteDosAnos): string | null {
  if (tecla === 'Home') return `${mes.slice(0, 4)}-01`;
  if (tecla === 'End') return `${mes.slice(0, 4)}-12`;
  const salto = SALTOS_NA_GRADE[tecla];
  if (salto === undefined) return null;
  const destino = mesVizinho(mes, salto);
  return noLimite(destino, limite) ? destino : mes;
}

/**
 * Toque num dia do calendário do período: o primeiro é o início e o segundo o fim (antes do início, os dois trocam de lugar);
 * com o período completo, recomeça. O mesmo dia duas vezes é o período de um dia.
 */
export function periodoAoTocar(p: Periodo, dia: string): Periodo {
  if (!p.de || p.ate) return { de: dia, ate: null };
  return dia < p.de ? { de: dia, ate: p.de } : { de: p.de, ate: dia };
}

/** O período inteiro para o calendário abrir marcado; aberto numa ponta (endereço digitado), começa vazio. */
export const periodoParaEditar = (escolha: EscolhaDeMes): Periodo =>
  (escolha && 'periodo' in escolha && escolha.periodo.de && escolha.periodo.ate ? escolha.periodo : { de: null, ate: null });
