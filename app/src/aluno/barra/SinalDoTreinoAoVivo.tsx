import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { encerrarSinalAberto, enviarSinal, escolhaDoAoVivo, esquecerEscolhaDoAoVivo, lerEscolhaDoAoVivo, ouvirEscolhaDoAoVivo } from '../../api/treinoAoVivo';
import { INTERVALO_AO_VIVO_MS } from '../../dominio/treinandoAgora';
import { treinoEsquecido } from '../../dominio/treinoEmAndamento';
import { useAluno } from '../../offline/AlunoProvider';
import { useTreinoEmAndamentoAtual } from './TreinoEmAndamento';

/**
 * Presença do "Treinando agora" do treinador, sem tela: avisa ao começar ou retomar o treino, renova a cada 30 s com o app
 * aberto e encerra ao concluir ou descartar (o treino sai de andamento). Treino esquecido aberto para de renovar.
 * Só envia com a escolha do aluno lida e ligada (Conta, "Treinando agora"); quem garante o desligado é o servidor.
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

  const ligado = useSyncExternalStore(ouvirEscolhaDoAoVivo, escolhaDoAoVivo, escolhaDoAoVivo);
  // Relida a cada treino e na volta da internet: pode ter mudado em outro aparelho.
  useEffect(() => {
    if (sessaoUid && online) void lerEscolhaDoAoVivo().catch(() => undefined);
  }, [sessaoUid, data, online]);
  // Outra conta neste aparelho começa sem escolha lida.
  useEffect(() => esquecerEscolhaDoAoVivo, []);

  useEffect(() => {
    if (!versaoId || !sessaoUid || !data || !online || !ligado) return undefined;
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
  }, [versaoId, sessaoUid, data, inicio, ultimaSerieEm, exercicioUid, online, ligado]);

  // Concluir ou descartar: a limpeza roda quando o treino deixa de ser este. No "Sair" o fim vai antes, pelo SessaoProvider
  // (aqui a sessão já não valeria).
  useEffect(() => {
    if (!versaoId || !sessaoUid || !data) return undefined;
    return () => { void encerrarSinalAberto(); };
  }, [versaoId, sessaoUid, data]);

  return null;
}
