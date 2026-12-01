import { DIAS_DA_SEMANA_CURTOS, segundaDaSemana } from './agendaCalendario';
import { dataCurta, diaDaSemanaIso, somarDias } from './formatos';
import type { ConclusaoDoTreino } from './sessoesConcluidas';

/**
 * Divisão feita na semana (pedido do Saraiva, 01/12): a tela Treino marca em verde a divisão concluída com "Fiz tudo" e em
 * âmbar a concluída com "Fiz em parte", com o texto e o dia. A semana é a do Histórico (segunda a domingo,
 * `segundaDaSemana`); a fonte são as conclusões que o aparelho já tem (`sessaoConcluidaDe`, local e servidor fundidos),
 * então vale sem internet. Divisão sem dia fixo segue a mesma regra. Duas conclusões na semana: "Fiz tudo" vence "Fiz em
 * parte"; entre iguais, a mais recente. Conclusão sem resultado (anterior ao "Fiz tudo/Fiz em parte") conta como feita.
 */
export interface FeitoNaSemana {
  tipo: 'tudo' | 'parte';
  data: string;
}

export function feitoNaSemana(hoje: string, conclusaoNoDia: (data: string) => Pick<ConclusaoDoTreino, 'concluida' | 'resultado'> | null): FeitoNaSemana | null {
  const segunda = segundaDaSemana(hoje);
  let achado: FeitoNaSemana | null = null;
  // Da segunda até hoje: dia que ainda não chegou não pode ter conclusão (`podeConcluirEm`).
  for (let data = segunda; data <= hoje; data = somarDias(data, 1)) {
    const c = conclusaoNoDia(data);
    if (!c?.concluida) continue;
    const tipo = c.resultado === 'PARCIAL' ? 'parte' : 'tudo';
    if (!achado || tipo === 'tudo' || achado.tipo === 'parte') achado = { tipo, data };
  }
  return achado;
}

/** "Concluído · ter. 20/10" e "Feito em parte · seg. 19/10": o texto que acompanha a cor (nunca só a cor). */
export function textoDoFeito(f: FeitoNaSemana): string {
  return `${f.tipo === 'tudo' ? 'Concluído' : 'Feito em parte'} · ${DIAS_DA_SEMANA_CURTOS[diaDaSemanaIso(f.data) - 1]} ${dataCurta(f.data)}`;
}
