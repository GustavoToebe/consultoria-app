import { useEffect } from 'react';
import { AppState } from 'react-native';

import { encerrarSinalAberto, enviarSinal } from '../../api/treinoAoVivo';
import { INTERVALO_AO_VIVO_MS } from '../../dominio/treinandoAgora';
import { treinoEsquecido } from '../../dominio/treinoEmAndamento';
import { useAluno } from '../../offline/AlunoProvider';
import { useTreinoEmAndamentoAtual } from './TreinoEmAndamento';

/**
 * Presença do "Treinando agora" do treinador, sem tela: avisa ao começar ou retomar o treino, renova a cada 30 s com o app
 * aberto e encerra ao concluir ou descartar (o treino sai de andamento). Treino esquecido aberto para de renovar.
 */
export function SinalDoTreinoAoVivo() {
  const em = useTreinoEmAndamentoAtual();
  const { online } = useAluno();
  const andamento = em?.andamento ?? null;
  const versaoId = andamento?.versaoId ?? null;
  const sessaoUid = andamento?.sessao.uid ?? null;
  const data = andamento?.data ?? null;
  const inicio = andamento?.inicio ?? null;
  const ultimaSerieEm = andamento?.ultimaSerieEm ?? null;
  const exercicioUid = andamento ? em!.exercicioAtual(andamento.sessao.uid, andamento.data) ?? em!.serieEmFoco?.exercicioUid ?? null : null;

  useEffect(() => {
    if (!versaoId || !sessaoUid || !data || !online) return undefined;
    const treino = { planoVersaoId: versaoId, sessaoUid, data, exercicioUid, iniciadoEm: inicio };
    const renovar = () => {
      if (AppState.currentState === 'background' || treinoEsquecido({ inicio, ultimaSerieEm }, new Date())) return;
      void enviarSinal(treino, true);
    };
    renovar();
    const relogio = setInterval(renovar, INTERVALO_AO_VIVO_MS);
    const app = AppState.addEventListener('change', (estado) => { if (estado === 'active') renovar(); });
    return () => {
      clearInterval(relogio);
      app.remove();
    };
  }, [versaoId, sessaoUid, data, inicio, ultimaSerieEm, exercicioUid, online]);

  // Concluir ou descartar: a limpeza roda quando o treino deixa de ser este. No "Sair" o fim vai antes, pelo SessaoProvider
  // (aqui a sessão já não valeria).
  useEffect(() => {
    if (!versaoId || !sessaoUid || !data) return undefined;
    return () => { void encerrarSinalAberto(); };
  }, [versaoId, sessaoUid, data]);

  return null;
}
