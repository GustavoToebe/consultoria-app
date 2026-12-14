import * as Updates from 'expo-updates';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { useAluno } from '../offline/AlunoProvider';

export interface AtualizacaoOtaDoAluno {
  /** Há atualização baixada e o aluno não está treinando nem descansando: o Início mostra "Atualização pronta". */
  mostrar: boolean;
  reiniciando: boolean;
  /** Fecha o banco do aparelho (espera toda gravação da fila terminar) e só então reinicia na versão nova. */
  reiniciar: () => Promise<void>;
}

/**
 * Atualização pelo ar (expo-updates) no app instalado. O `checkAutomatically: ON_LOAD` já baixa na abertura; aqui também
 * confere quando o app volta para a frente. Baixada (`isUpdatePending`), só aparece fora de treino (`emTreino`, o
 * andamento que o Início já calcula) e sem descanso ativo: o cronômetro vive na memória e o reinício o perderia.
 * Web, desenvolvimento e build sem updates: nunca aparece.
 */
export function useAtualizacaoOtaDoAluno(emTreino: boolean): AtualizacaoOtaDoAluno {
  const { isUpdatePending } = Updates.useUpdates();
  const { descanso, repositorio } = useAluno();
  const [reiniciando, setReiniciando] = useState(false);
  const conferindo = useRef(false);
  const ligado = Platform.OS !== 'web' && Updates.isEnabled && !__DEV__;

  useEffect(() => {
    if (!ligado) return;
    const conferir = async () => {
      if (conferindo.current) return;
      conferindo.current = true;
      try {
        const verificacao = await Updates.checkForUpdateAsync();
        if (verificacao.isAvailable) await Updates.fetchUpdateAsync();
      } catch {
        // Sem rede ou servidor fora: tenta de novo na próxima volta do app.
      } finally {
        conferindo.current = false;
      }
    };
    const assinatura = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void conferir();
    });
    return () => assinatura.remove();
  }, [ligado]);

  const reiniciar = async () => {
    if (reiniciando) return;
    setReiniciando(true);
    try {
      // `fechar` entra na fila do repositório: só resolve depois das gravações pendentes (séries, notas, água).
      await repositorio.fechar();
      await Updates.reloadAsync();
    } catch {
      // Não reiniciou: o banco reabre na próxima operação e nada se perde.
      setReiniciando(false);
    }
  };

  return { mostrar: ligado && isUpdatePending && !emTreino && !descanso, reiniciando, reiniciar };
}
