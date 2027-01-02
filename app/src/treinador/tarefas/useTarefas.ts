import { alterarTarefa, concluirTarefa, criarTarefa, listarTarefas, reabrirTarefa } from '../../api/rotas';
import type { Tarefa, TarefaDados, TarefaNova } from '../../api/tipos';
import { aoConfirmarNaSessao, buscarNaRede, gravarNaSessao, lerDaSessao, useCarregarDaSessao } from '../../ui/cacheDaSessao';

/** A mesma lista da tela e do aviso (`AvisosDeTarefas`). */
export const CHAVE_DAS_TAREFAS = 'tarefas';

let escritas = 0;

/** A única leitura da lista: a que uma escrita ultrapassou no caminho é refeita, para a velha não voltar. */
export async function buscarTarefas(): Promise<Tarefa[]> {
  const antes = escritas;
  const lista = await listarTarefas();
  return antes === escritas ? lista : buscarTarefas();
}

/**
 * A resposta da escrita entra na lista na hora e a lista é relida (concluir e reabrir criam e apagam a próxima no servidor);
 * a lista nunca é apagada, então sem internet o aviso continua com ela. A falha da escrita sobe para quem chamou: não há fila.
 */
async function escrever(acao: Promise<Tarefa>): Promise<Tarefa> {
  // Sair da conta no meio do pedido descarta a resposta.
  const confirmar = aoConfirmarNaSessao<Tarefa>((tarefa) => {
    escritas += 1;
    const lista = lerDaSessao<Tarefa[]>(CHAVE_DAS_TAREFAS) ?? [];
    gravarNaSessao(CHAVE_DAS_TAREFAS, lista.some((t) => t.id === tarefa.id)
      ? lista.map((t) => (t.id === tarefa.id ? tarefa : t))
      : [...lista, tarefa]);
    buscarNaRede(CHAVE_DAS_TAREFAS, buscarTarefas).catch(() => undefined);
  });
  const tarefa = await acao;
  confirmar(tarefa);
  return tarefa;
}

/** As escritas, também para quem não lê a lista (o painel flutuante, atendido pela janela principal). */
export const escritasDeTarefas = {
  criar: (dados: TarefaNova) => escrever(criarTarefa(dados)),
  alterar: (id: string, dados: TarefaDados & { versao: number }) => escrever(alterarTarefa(id, dados)),
  concluir: (id: string) => escrever(concluirTarefa(id)),
  reabrir: (id: string) => escrever(reabrirTarefa(id)),
};

/** As tarefas de quem está logado, com as escritas. */
export function useTarefas() {
  const carga = useCarregarDaSessao(CHAVE_DAS_TAREFAS, buscarTarefas);
  return { ...carga, ...escritasDeTarefas };
}
