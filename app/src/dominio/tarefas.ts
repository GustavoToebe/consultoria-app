import type { Tarefa } from '../api/tipos';
import { diaDaSemana } from './agenda';
import { instanteDeBrasilia } from './agendaPresencial';
import { dataCurta, somarDias } from './formatos';

export interface GruposDeTarefas {
  /** Abertas de ontem para trás (a de hoje com a hora já passada segue em Hoje). */
  atrasadas: Tarefa[];
  hoje: Tarefa[];
  depois: Tarefa[];
  semData: Tarefa[];
  concluidas: Tarefa[];
}

/** Quanto depois da hora o aviso ainda sai (o tique pode atrasar com a janela escondida). */
export const TOLERANCIA_DO_AVISO_MS = 5 * 60_000;

/** Por dia e hora; sem hora vai para o fim do dia. O empate fica na ordem de criação, que é a da API. */
const porQuando = (a: Tarefa, b: Tarefa) => `${a.data} ${a.hora ?? '99'}`.localeCompare(`${b.data} ${b.hora ?? '99'}`);

/** `hoje`: o de Brasília (`hojeEmBrasilia`). */
export function gruposDeTarefas(tarefas: readonly Tarefa[], hoje: string): GruposDeTarefas {
  const abertas = tarefas.filter((t) => !t.concluidaEm);
  const comData = abertas.filter((t) => t.data).sort(porQuando);
  return {
    atrasadas: comData.filter((t) => t.data! < hoje),
    hoje: comData.filter((t) => t.data === hoje),
    depois: comData.filter((t) => t.data! > hoje),
    semData: abertas.filter((t) => !t.data),
    concluidas: tarefas.filter((t) => t.concluidaEm).sort((a, b) => b.concluidaEm!.localeCompare(a.concluidaEm!)),
  };
}

/** "ontem", "18:00" (hoje), "amanhã", "quinta · 09:30" (até 6 dias) ou "08/01". */
function quando({ data, hora }: Tarefa, hoje: string): string | null {
  if (!data) return null;
  if (data === hoje) return hora ?? 'hoje';
  const dia = data === somarDias(hoje, -1) ? 'ontem'
    : data === somarDias(hoje, 1) ? 'amanhã'
      : data > hoje && data <= somarDias(hoje, 6) ? diaDaSemana(data).toLowerCase().replace('-feira', '')
        : dataCurta(data);
  return hora && data > hoje ? `${dia} · ${hora}` : dia;
}

/** A linha de baixo do título: a pessoa (sem acesso, só o tipo) e o quando. */
export function legendaDaTarefa(tarefa: Tarefa, hoje: string): string {
  const { pessoa } = tarefa;
  const nome = pessoa && (pessoa.nome ?? (pessoa.tipo === 'ALUNO' ? 'Aluno' : 'Interessado'));
  return [nome, quando(tarefa, hoje)].filter(Boolean).join(' · ');
}

/**
 * As com hora que acabaram de vencer: depois de o programa abrir e há no máximo `TOLERANCIA_DO_AVISO_MS` (programa fechado
 * ou PC suspenso não avisa atrasado). `chave` é o id do aviso, sem texto da tarefa.
 */
export function tarefasParaAvisar(
  tarefas: readonly Tarefa[],
  { agora, abertoEm, avisadas }: { agora: number; abertoEm: number; avisadas: ReadonlySet<string> },
): { chave: string; tarefa: Tarefa }[] {
  return tarefas.flatMap((tarefa) => {
    const { id, data, hora, concluidaEm } = tarefa;
    if (concluidaEm || !data || !hora) return [];
    const vence = Date.parse(instanteDeBrasilia(data, hora));
    const chave = `tarefa:${id}:${data}T${hora}`;
    if (vence <= abertoEm || vence > agora || agora - vence > TOLERANCIA_DO_AVISO_MS || avisadas.has(chave)) return [];
    return [{ chave, tarefa }];
  });
}
