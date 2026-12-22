import { nomeDoMes, somarMeses } from './agendaCalendario';
import { comOAtalho } from './atalhosDeCobrancas';
import { temPeriodo, textoDoPeriodo } from './filtrosComuns';
import {
  CHAVES_DE_COBRANCAS, cobrancasParaEndereco, lerCobrancasDoEndereco, SEM_FILTROS_DE_COBRANCAS,
  type FiltrosDeCobrancas, type ParametrosDeCobrancas,
} from './filtrosDoFinanceiro';

/**
 * Filtro padrão das cobranças (Gustavo, 19/11; o atalho "A receber" no lugar de "Ativas" em 30/11): a aba abre no atalho
 * A receber (A vencer + Vencidas) e no Mês de vencimento = mês atual de Brasília.
 * Só no app, sem mudar a API: o mês vai como vencimento do dia 1 ao último dia do mês (`vencimentoDaApi`), então
 * a avulsa e a parcela de acordo (sem competência) entram pelo mês em que vencem e a avulsa recém-criada para este mês
 * não some. O padrão só vale com o endereço sem nenhuma chave das cobranças: quem chega com filtro próprio (Vencidas e
 * Vencendo do Início, "Ver no Financeiro" da ficha) fica com o dele, mesmo com valor desconhecido. Tirar todos os filtros
 * grava `filtro=nenhum`, para o recarregar e o voltar continuarem sem filtro. Funções puras.
 */
export const MARCA_SEM_FILTRO = { filtro: 'nenhum' } as const;

/** Atalho A receber; Mês de vencimento: o mês de `hoje` (`AAAA-MM-DD` de Brasília, `hojeEmBrasilia`). */
export function filtroPadraoDasCobrancas(hoje: string): FiltrosDeCobrancas {
  return { ...comOAtalho(SEM_FILTROS_DE_COBRANCAS, 'A_RECEBER'), mesVencimento: hoje.slice(0, 7) };
}

/** O endereço traz alguma chave das cobranças (presença, não validade: `?situacao=QUALQUER` também conta). */
export function temChaveDasCobrancas(q: ParametrosDeCobrancas): boolean {
  return CHAVES_DE_COBRANCAS.some((k) => q[k] !== undefined);
}

/** Os filtros em vigor na aba: os do endereço ou, sem nenhuma chave lá, o padrão. */
export function filtrosDaAbaDeCobrancas(q: ParametrosDeCobrancas, hoje: string): FiltrosDeCobrancas {
  return temChaveDasCobrancas(q) ? lerCobrancasDoEndereco(q) : filtroPadraoDasCobrancas(hoje);
}

/** O endereço dos filtros aplicados; sem nenhum, a marca `filtro=nenhum` (senão o padrão voltaria). */
export function enderecoDasCobrancas(f: FiltrosDeCobrancas): Record<string, string> {
  const e = cobrancasParaEndereco(f);
  return Object.keys(e).length > 0 ? e : { ...MARCA_SEM_FILTRO };
}

/** "Dezembro 2026": o nome do mês `AAAA-MM` no seletor do topo. */
export function mesPorExtenso(mes: string): string {
  const nome = nomeDoMes(Number(mes.slice(5, 7)));
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} ${mes.slice(0, 4)}`;
}

/** O mês vizinho (`AAAA-MM`), para as setas ‹ › do topo. */
export const mesVizinho = (mes: string, sentido: 1 | -1): string => somarMeses(`${mes}-01`, sentido).slice(0, 7);

/**
 * Os meses da lista do topo, do mais novo para o mais antigo: o mês seguinte (a cobrança do próximo mês já pode ter sido
 * gerada), o atual e os 11 anteriores. O escolhido que ficou fora (setas, endereço) entra no lugar dele.
 */
export function mesesDoFiltro(hoje: string, escolhida: string | null = null): { valor: string; rotulo: string }[] {
  const atual = `${hoje.slice(0, 7)}-01`;
  const meses = Array.from({ length: 13 }, (_, i) => somarMeses(atual, 1 - i).slice(0, 7));
  if (escolhida && !meses.includes(escolhida)) meses.push(escolhida);
  return meses.sort().reverse().map((valor) => ({ valor, rotulo: mesPorExtenso(valor) }));
}

/** O que o seletor do topo mostra: o mês, "Próximos 7 dias", o período ou "Todos os meses". */
export function rotuloDoVencimento(f: Pick<FiltrosDeCobrancas, 'mesVencimento' | 'proximos7Dias' | 'periodo'>): string {
  if (f.proximos7Dias) return 'Próximos 7 dias';
  if (temPeriodo(f.periodo)) return textoDoPeriodo(f.periodo);
  return f.mesVencimento ? mesPorExtenso(f.mesVencimento) : 'Todos os meses';
}
