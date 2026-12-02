import { consultoria } from '../api/rotas';
import type { ModoDoEditor } from '../dominio/preferencias';
import { useCarregar } from './useCarregar';

/**
 * Modo padrão do editor de treino da consultoria (`GET /consultoria`, `docs/planos/modo-simples-padrao-e-conta.md`), para quem
 * não escolheu o próprio: `undefined` enquanto carrega, nulo se falhou ou a API não o traz (quem usa cai no Avançado, pela
 * `modoDoEditorEfetivo`). Só busca com `ativo` (só o treinador tem editor; o aluno nunca chama).
 */
export function usePadraoDoEditor(ativo: boolean): ModoDoEditor | null | undefined {
  const lido = useCarregar(ativo ? 'consultoria:modo-do-editor' : null, () => consultoria().then((c) => c.modoDoEditor ?? null));
  return lido.erro ? null : lido.dados;
}
