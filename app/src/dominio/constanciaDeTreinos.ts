import { somarDias } from './formatos';
import { periodoDoMapa } from './mapaDeTreinos';
import { periodoDaSemana } from './progressoSemana';
import type { ConclusaoDoTreino } from './sessoesConcluidas';

export interface ConstanciaDeTreinos { semanasSeguidas: number; treinouNestaSemana: boolean }

/**
 * Constância do cartão "Dias de treino" (decisão do Gustavo, 05/12; no resumo do mês de hoje desde 18/12, `resumoDoMes`): semanas seguidas (segunda a domingo)
 * com ao menos um dia treinado. A semana em andamento sem treino ainda não quebra a sequência: conta a partir da anterior;
 * só uma semana inteira sem treino zera. Recebe as conclusões já juntadas (`juntarConclusoes`) e usa o mesmo filtro de
 * `treinosPorDia`: reaberta, só-guia, fora do mapa ou depois de hoje não conta.
 */
export function constanciaDeTreinos(conclusoes: readonly ConclusaoDoTreino[], hoje: string): ConstanciaDeTreinos {
  const { inicio } = periodoDoMapa(hoje);
  const semanas = new Set<string>();
  for (const c of conclusoes) if (c.concluida && !c.soGuia && c.resultado && c.data >= inicio && c.data <= hoje) semanas.add(periodoDaSemana(c.data).inicio);
  const atual = periodoDaSemana(hoje).inicio;
  const treinouNestaSemana = semanas.has(atual);
  let semanasSeguidas = 0;
  // shortcut: a conta para no início do mapa (53 semanas, e a primeira pode vir sem até 4 dias, pelo alcance da API); trocar se a API passar a devolver a sequência.
  for (let s = treinouNestaSemana ? atual : somarDias(atual, -7); s >= inicio && semanas.has(s); s = somarDias(s, -7)) semanasSeguidas++;
  return { semanasSeguidas, treinouNestaSemana };
}

