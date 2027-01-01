import { listarEmblemas, obterExtratoDeXp, obterResumoDaGamificacao } from '../../api/gamificacao';
import { conquistasDoTreino, type ConquistasDoTreino } from '../../dominio/conquistasDoCartao';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { useCarregar } from '../../ui/useCarregar';

const SEM_LANCAMENTO = { itens: [], temMais: false };

/** Os emblemas e o elo deste treino, para a imagem de compartilhar. `sessaoId` nulo: o treino ainda não chegou ao servidor. */
export function useConquistasDoTreino({ sessaoId, data, hoje }: { sessaoId: string | null; data: string; hoje: string }): ConquistasDoTreino {
  const { retornoHabilitado } = useSessao();
  const { online, pendentes } = useAluno();
  const naFila = !sessaoId || pendentes > 0;
  const { dados, erro } = useCarregar(retornoHabilitado && online && !naFila ? `conquistas-do-treino:${sessaoId}` : null, async () => {
    const resumo = await obterResumoDaGamificacao();
    if (!resumo.ativa) return { resumo, emblemas: [], extrato: SEM_LANCAMENTO };
    const [emblemas, extrato] = await Promise.all([listarEmblemas(), data === hoje ? obterExtratoDeXp(0) : SEM_LANCAMENTO]);
    return { resumo, emblemas, extrato };
  });
  return conquistasDoTreino({ habilitado: retornoHabilitado, online, naFila, falhou: !!erro, resposta: dados, data, hoje });
}
