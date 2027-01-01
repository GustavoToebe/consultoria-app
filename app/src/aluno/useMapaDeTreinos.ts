import { useMemo } from 'react';

import { constanciaDeTreinos } from '../dominio/constanciaDeTreinos';
import { normalizarTreino } from '../dominio/editorTreino';
import { diasPrevistos, juntarConclusoes, limitesDoCalendario, treinosPorDia } from '../dominio/mapaDeTreinos';
import { todasAsSessoes } from '../dominio/semanasDoTreino';
import { useAluno } from '../offline/AlunoProvider';
import { useSessao } from '../sessao/SessaoProvider';
import { useHojeEmBrasilia } from './useDiaDeHoje';

/**
 * Dias de treino do aluno (calendário do mês): os 12 meses que o `AlunoProvider` já leu da API (uma leitura só para o app
 * todo, sem chamada própria aqui) mais as conclusões ainda só do aparelho, e os dias previstos do plano em uso. Dentro do
 * `AlunoProvider`. Com `retornoHabilitado` falso (`visivel` falso) a tela não mostra o calendário. Falha de rede ou o 503
 * `RETORNO_INDISPONIVEL` nunca vira erro: o provedor dá a leitura por feita e fica o que há no aparelho (a fila local,
 * últimos 60 dias) ou vazio.
 */
export function useMapaDeTreinos(hojeDado?: string) {
  const hojeDoRelogio = useHojeEmBrasilia();
  const hoje = hojeDado ?? hojeDoRelogio;
  const { retornoHabilitado } = useSessao();
  const { sessoesConcluidasNoAparelho, conclusoesDoServidor, conclusoesDoServidorLidas, pacote } = useAluno();
  const treino = pacote?.pacote.treino ?? null;

  // A constância nasce da mesma lista juntada do calendário (inclui o que está só no aparelho) e some com ele.
  const dados = useMemo(() => {
    const conclusoes = juntarConclusoes(retornoHabilitado ? conclusoesDoServidor : [], sessoesConcluidasNoAparelho);
    const porDia = treinosPorDia(conclusoes, hoje);
    return { porDia, limites: limitesDoCalendario(porDia, hoje), semanasSeguidas: constanciaDeTreinos(conclusoes, hoje).semanasSeguidas };
  }, [retornoHabilitado, conclusoesDoServidor, sessoesConcluidasNoAparelho, hoje]);
  const previstos = useMemo(
    () => (treino ? diasPrevistos(todasAsSessoes(normalizarTreino(treino.conteudo)), treino) : null),
    [treino],
  );
  return { visivel: retornoHabilitado, carregando: retornoHabilitado && !conclusoesDoServidorLidas, hoje, previstos, ...dados };
}
