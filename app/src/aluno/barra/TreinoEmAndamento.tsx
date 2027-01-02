import { router, usePathname } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Sessao } from '../../api/tipos';
import { ehSerieSomenteGuia } from '../../dominio/metodologia';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { exercicioParaVoltar, treinoIniciado, type SerieOpcional, type TreinoIniciado } from '../../dominio/treinoEmAndamento';
import { serieEmFocoDeReserva, type SerieEmFoco } from '../../dominio/treinoForaDoApp';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { caminhoDaSessao } from '../useSessaoDoDia';
import { todasAsSessoes } from '../../dominio/semanasDoTreino';
import { useHojeIso } from '../useDiaDeHoje';

/** O treino em andamento e o que a barra, o "Ainda treinando?" e o "Começar treino" fazem com ele. */
export interface ValorDoTreinoEmAndamento {
  /** O treino começado e não concluído (`dominio/treinoEmAndamento.treinoIniciado`); `null` sem treino ou com a chave desligada. */
  andamento: (TreinoIniciado & { versaoId: string }) | null;
  /** O exercício em que o aluno estava nesse treino (só nesta abertura do app); `null` = ainda não abriu nenhum. */
  exercicioAtual: (sessaoUid: string, data: string) => string | null;
  /** A tela do exercício avisa onde o aluno está (a barra volta para ele). */
  marcarExercicio: (sessaoUid: string, data: string, exercicioUid: string) => void;
  /**
   * A série ativa (a próxima por fazer) que a tela do exercício publicou, ou, sem publicação deste treino (app reaberto), a
   * primeira por fazer sem carga (`serieEmFocoDeReserva`); `null` sem treino em andamento ou com tudo feito. Alimenta a
   * notificação fixa fora do app (`aluno/treinoForaDoApp`).
   */
  serieEmFoco: SerieEmFoco | null;
  /** A tela do exercício publica a série ativa (só em memória, como `marcarExercicio`); `null` = tudo feito neste exercício. */
  publicarSerieEmFoco: (serie: SerieEmFoco | null) => void;
  /** Volta para a execução, no exercício em que o aluno estava (ou no primeiro por fazer). */
  voltarAoTreino: (exercicioUid: string | null, treino?: Pick<TreinoIniciado, 'sessao' | 'data'> & { versaoId: string }) => void;
  /** "Descartar treino em andamento": tira só o andamento, as séries e as notas ficam (ponte `descartarAndamento`); devolve se descartou. */
  descartar: (treino?: TreinoIniciado & { versaoId: string }) => Promise<boolean>;
}

const Contexto = createContext<ValorDoTreinoEmAndamento | null>(null);

/** Fora do layout do aluno (prévia do treinador, testes) não há treino em andamento. */
export const useTreinoEmAndamentoAtual = () => useContext(Contexto);

/** "Continuar treino" do Início: o mesmo caminho da barra, direto ao exercício em que o aluno estava. Sem o provedor, a lista do dia. */
export function useContinuarTreino(versaoId: string, data: string) {
  const contexto = useTreinoEmAndamentoAtual();
  return (sessao: Sessao) => {
    if (contexto) contexto.voltarAoTreino(contexto.exercicioAtual(sessao.uid, data), { sessao, data, versaoId });
    else router.push(caminhoDaSessao(sessao.uid, data));
  };
}

/**
 * Treino em andamento do aluno (pedido de 30/11, referência Hevy), calculado num ponto só, no layout: a barra acima da
 * navegação, o "Ainda treinando?" e o aviso ao começar outro leem daqui. Só o aparelho (inícios e registros do SQLite),
 * então sobrevive a fechar o app e a ficar sem internet; nada disso vai a log. O exercício em que o aluno estava fica só em
 * memória: depois de reabrir o app, a barra volta ao primeiro exercício com série por fazer.
 */
export function ProvedorDoTreinoEmAndamento({ children }: { children: ReactNode }) {
  const hoje = useHojeIso();
  const { retornoHabilitado } = useSessao();
  const { pacote, registros, iniciosDoTreino, sessaoConcluidaDe, descartarAndamento } = useAluno();
  const { avisar } = useAviso();
  const [atuais, setAtuais] = useState<Record<string, string>>({});
  const [publicada, setPublicada] = useState<SerieEmFoco | null>(null);
  const [tinhaAndamento, setTinhaAndamento] = useState(false);
  // Fora das dependências do valor: navegar não refaz o contexto.
  const caminho = usePathname();
  const caminhoAtual = useRef(caminho);
  useEffect(() => { caminhoAtual.current = caminho; }, [caminho]);
  const treino = pacote?.pacote.treino ?? null;
  const metodologia = treino?.conteudo.metodologia?.configuracao ?? CONFIGURACAO_PADRAO;
  const guia = useCallback<SerieOpcional>((s, e) => ehSerieSomenteGuia(s, e, metodologia), [metodologia]);
  const andamento = useMemo(() => {
    if (!retornoHabilitado || !treino) return null;
    const t = treinoIniciado({
      versaoId: treino.versaoId,
      sessoes: todasAsSessoes(treino.conteudo),
      registros,
      inicios: iniciosDoTreino,
      hoje,
      concluida: (s, d) => !!sessaoConcluidaDe(treino.versaoId, s, d)?.concluida,
    });
    return t ? { ...t, versaoId: treino.versaoId } : null;
  }, [retornoHabilitado, treino, registros, iniciosDoTreino, hoje, sessaoConcluidaDe]);

  // A publicação morre quando o treino sai de andamento (concluir, descartar): outro treino não herda a série do anterior.
  if (!!andamento !== tinhaAndamento) {
    setTinhaAndamento(!!andamento);
    if (!andamento) setPublicada(null);
  }
  const serieEmFoco = useMemo(() => {
    if (!andamento) return null;
    if (publicada && publicada.sessaoUid === andamento.sessao.uid && publicada.data === andamento.data) return publicada;
    const feitas = new Set(registros.filter((r) => r.concluida && r.planoVersaoId === andamento.versaoId && r.sessaoUid === andamento.sessao.uid && r.data === andamento.data).map((r) => r.serieUid));
    return serieEmFocoDeReserva(andamento.sessao, andamento.data, (s) => feitas.has(s), guia);
  }, [andamento, publicada, registros, guia]);

  const marcarExercicio = useCallback((sessaoUid: string, data: string, exercicioUid: string) => {
    const chave = `${sessaoUid}|${data}`;
    setAtuais((antes) => (antes[chave] === exercicioUid ? antes : { ...antes, [chave]: exercicioUid }));
  }, []);
  // Publicar o mesmo conteúdo não muda o estado (nada redesenha).
  const publicarSerieEmFoco = useCallback((serie: SerieEmFoco | null) => {
    setPublicada((antes) => (JSON.stringify(antes) === JSON.stringify(serie) ? antes : serie));
  }, []);
  const valor = useMemo<ValorDoTreinoEmAndamento>(() => ({
    andamento,
    serieEmFoco,
    publicarSerieEmFoco,
    exercicioAtual: (sessaoUid, data) => atuais[`${sessaoUid}|${data}`] ?? null,
    marcarExercicio,
    voltarAoTreino: (exercicioUid, treinoDado) => {
      const alvoDaVolta = treinoDado ?? andamento;
      if (!alvoDaVolta) return;
      // Sem o exercício em memória (app reaberto ou recarregado), o primeiro por fazer, como a barra: nunca a lista.
      const feitas = new Set(registros.filter((r) => r.concluida && r.planoVersaoId === alvoDaVolta.versaoId && r.sessaoUid === alvoDaVolta.sessao.uid && r.data === alvoDaVolta.data).map((r) => r.serieUid));
      const alvo = exercicioUid ?? exercicioParaVoltar(alvoDaVolta.sessao, (s) => feitas.has(s), guia);
      const destino = caminhoDaSessao(alvoDaVolta.sessao.uid, alvoDaVolta.data, alvo ?? undefined);
      // Já na tela do exercício (toque na notificação com ela aberta): não empilha a mesma tela de novo.
      if (typeof destino === 'string' && destino.split('?')[0] === caminhoAtual.current) return;
      router.push(destino);
    },
    descartar: async (treinoDado) => {
      const alvo = treinoDado ?? andamento;
      if (!alvo) return false;
      const r = await descartarAndamento({ planoVersaoId: alvo.versaoId, sessaoUid: alvo.sessao.uid, data: alvo.data })
        .catch(() => ({ ok: false as const, motivo: 'Não foi possível descartar o treino. Tente de novo.' }));
      if (!r.ok) {
        avisar(r.motivo, 'perigo');
        return false;
      }
      avisar('Treino descartado.');
      return true;
    },
  }), [andamento, guia, serieEmFoco, publicarSerieEmFoco, atuais, registros, marcarExercicio, descartarAndamento, avisar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/**
 * Telas da execução (pedido de 30/11): cada exercício, o "Salvar treino" e a comemoração (`/aluno/sessao/<uid>/<algo>`).
 * Nelas a navegação de baixo sai e a barra do treino em andamento não aparece; nas outras telas do aluno, as duas voltam.
 * A lista do dia (`/aluno/sessao/<uid>`) não é execução.
 */
export const ehTelaDaExecucao = (caminho: string) => /^\/aluno\/sessao\/[^/]+\/[^/]+$/.test(caminho);
