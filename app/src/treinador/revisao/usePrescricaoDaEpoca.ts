import { prescricaoDaAtualizacao } from '../../api/rotas';
import type { Atualizacao, PrescricaoDaAtualizacao, TipoPlano } from '../../api/tipos';
import { useCarregar } from '../../ui/useCarregar';

/**
 * O único acesso da revisão à prescrição de um tipo (treino, dieta ou mobilidade) da pasta desta atualização
 * (`GET /atualizacoes/{id}/prescricao/{tipo}`): a `versao` que o aluno via no envio (sem envio, a de agora; `null` = nada
 * publicado na pasta até lá) e a `atual`, para avisar que o plano mudou. A chave leva o id da atualização: o "Próxima" não
 * reaproveita a prescrição de outra.
 */
export function usePrescricaoDaEpoca(a: Pick<Atualizacao, 'id' | 'pastaId'>, tipo: TipoPlano | null) {
  const { id, pastaId } = a;
  return useCarregar<PrescricaoDaAtualizacao<unknown>>(tipo && id && pastaId ? `prescrito:${tipo}:${id}` : null,
    () => prescricaoDaAtualizacao<unknown>(id!, tipo!));
}
