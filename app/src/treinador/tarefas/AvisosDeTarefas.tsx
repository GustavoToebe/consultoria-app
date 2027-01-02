import { useEffect } from 'react';

import type { Tarefa } from '../../api/tipos';
import { tarefasParaAvisar } from '../../dominio/tarefas';
import { ehDesktop } from '../../plataforma/ambiente';
import { invocarComandoDesktop } from '../../plataforma/ponteDesktop';
import { buscarDaSessao, lerDaSessao } from '../../ui/cacheDaSessao';
import { buscarTarefas, CHAVE_DAS_TAREFAS } from './useTarefas';

const TIQUE_MS = 30_000;
/** Quanto a lista vale sem nova busca (tarefa criada em outro computador). */
const VALIDADE_MS = 5 * 60_000;

/**
 * Tarefa com hora vira notificação do computador, com o programa aberto (inclusive na bandeja). Montado no layout do
 * treinador; fora do app de computador não faz nada. Duas janelas avisam uma vez só: o Rust descarta a chave repetida.
 */
export function AvisosDeTarefas() {
  useEffect(() => {
    if (!ehDesktop()) return;
    const abertoEm = Date.now();
    const avisadas = new Set<string>();
    let vivo = true;
    const olhar = async () => {
      // Sem internet vale o último carregado.
      let lista: Tarefa[] | undefined;
      try {
        lista = await buscarDaSessao(CHAVE_DAS_TAREFAS, buscarTarefas, VALIDADE_MS);
      } catch {
        lista = lerDaSessao<Tarefa[]>(CHAVE_DAS_TAREFAS);
      }
      if (!vivo || !lista) return;
      for (const { chave, tarefa } of tarefasParaAvisar(lista, { agora: Date.now(), abertoEm, avisadas })) {
        avisadas.add(chave);
        invocarComandoDesktop('sistema_notificar', { chave, titulo: 'Tarefa', corpo: tarefa.titulo }).catch(() => undefined);
      }
    };
    void olhar();
    const relogio = setInterval(() => void olhar(), TIQUE_MS);
    return () => {
      vivo = false;
      clearInterval(relogio);
    };
  }, []);
  return null;
}
