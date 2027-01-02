import { useEffect } from 'react';

import type { Tarefa } from '../../api/tipos';
import { ehJanelaPrincipal } from '../../desktop/estadoDaAtualizacao';
import { tarefasParaAvisar } from '../../dominio/tarefas';
import { ehDesktop } from '../../plataforma/ambiente';
import { invocarComandoDesktop } from '../../plataforma/ponteDesktop';
import { buscarDaSessao, buscarNaRede, lerDaSessao } from '../../ui/cacheDaSessao';
import { buscarTarefas, CHAVE_DAS_TAREFAS } from './useTarefas';

const TIQUE_MS = 30_000;
/** Quanto a lista vale sem nova busca (tarefa criada em outro computador). */
const VALIDADE_MS = 5 * 60_000;

/**
 * Tarefa com hora vira notificação do computador, com o programa aberto (inclusive na bandeja). Montado no layout do
 * treinador; fora do app de computador não faz nada. Só a janela principal avisa: cada janela tem o seu cache, e a outra
 * repetiria o aviso ou avisaria o que já foi concluído.
 */
export function AvisosDeTarefas() {
  useEffect(() => {
    if (!ehDesktop()) return;
    const abertoEm = Date.now();
    const avisadas = new Set<string>();
    let vivo = true;
    const aAvisar = (lista: Tarefa[]) => tarefasParaAvisar(lista, { agora: Date.now(), abertoEm, avisadas });
    const olhar = async () => {
      // Conferido a cada tique: o Rust responde depois da montagem.
      if (!ehJanelaPrincipal()) return;
      // Sem internet vale o último carregado.
      let lista: Tarefa[] | undefined;
      try {
        lista = await buscarDaSessao(CHAVE_DAS_TAREFAS, buscarTarefas, VALIDADE_MS);
      } catch {
        lista = lerDaSessao<Tarefa[]>(CHAVE_DAS_TAREFAS);
      }
      if (!vivo || !lista) return;
      // Antes de avisar, a lista de agora: pode ter sido concluída ou remarcada em outra janela ou computador.
      if (aAvisar(lista).length > 0) lista = await buscarNaRede(CHAVE_DAS_TAREFAS, buscarTarefas).catch(() => lista!);
      if (!vivo) return;
      for (const { chave, tarefa } of aAvisar(lista)) {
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
