import type { Sessao } from '../api/tipos';
import { dataCurta, diaDaSemanaIso, somarDias } from './formatos';
import { DIAS_DA_SEMANA_CURTOS } from './agendaCalendario';
import { DIAS_PARA_TRAS, datasDaSessao } from './semana';

/** O que a divisão tem numa data: `TUDO` (concluída), `PARTE` (concluída em parte ou com série marcada) ou nada. */
export type SituacaoDaData = 'TUDO' | 'PARTE' | null;

/**
 * Datas do cartão "Outras datas" (pedido do Saraiva, 17/12): as previstas do dia da semana fixo dentro do período (como
 * antes), as que já têm registro e "hoje". Nunca data futura (hotfix de 17/12: o registro em data futura não se conclui).
 * Com dia fixo, em ordem de calendário; sem dia fixo não há datas previstas, então vem "hoje" e depois os registros, os mais
 * recentes primeiro.
 */
export function datasDoCartao(
  s: Pick<Sessao, 'diaSemana'>,
  inicio: string | null,
  fim: string | null,
  hoje: string,
  comRegistro: readonly string[],
): string[] {
  const previstas = datasDaSessao(s as Sessao, inicio, fim, hoje).filter((d) => d <= hoje);
  const extras = [...new Set([...comRegistro, hoje])].filter((d) => d <= hoje && !previstas.includes(d));
  if (s.diaSemana) return [...previstas, ...extras].sort();
  const registros = extras.filter((d) => d !== hoje).sort().reverse();
  return [hoje, ...registros];
}

/** "qua. 16/12": o dia da semana e a data, como o selo "Feito em parte" da lista. */
export function dataComDia(data: string): string {
  return `${DIAS_DA_SEMANA_CURTOS[diaDaSemanaIso(data) - 1]} ${dataCurta(data)}`;
}

/** Primeiro dia que o calendário de "Escolher data" aceita (a API recusa mais que 60 dias para trás); o último é hoje. */
export const primeiroDiaEscolhivel = (hoje: string) => somarDias(hoje, -DIAS_PARA_TRAS);
