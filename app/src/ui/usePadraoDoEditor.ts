import { consultoria } from '../api/rotas';
import type { ModoDoEditor } from '../dominio/preferencias';
import { useCarregarDaSessao } from './cacheDaSessao';

/** Chave e busca do padrão da consultoria no cache da sessão (o pré-carregamento do editor de treino usa as mesmas). */
export const CHAVE_DO_PADRAO_DO_EDITOR = 'consultoria:modo-do-editor';
export const buscarPadraoDoEditor = () => consultoria().then((c) => c.modoDoEditor ?? null);

/**
 * Modo padrão do editor de treino da consultoria (`GET /consultoria`, `docs/planos/modo-simples-padrao-e-conta.md`), para quem
 * não escolheu o próprio: `undefined` enquanto carrega, nulo se falhou ou a API não o traz (quem usa cai no Avançado, pela
 * `modoDoEditorEfetivo`). Só busca com `ativo` (só o treinador tem editor; o aluno nunca chama). Fica no cache da sessão
 * (troca entre editores sem nova busca); salvar a consultoria (`useSalvarConsultoria`) grava o novo valor nele.
 */
export function usePadraoDoEditor(ativo: boolean): ModoDoEditor | null | undefined {
  const lido = useCarregarDaSessao(ativo ? CHAVE_DO_PADRAO_DO_EDITOR : null, buscarPadraoDoEditor);
  return lido.erro ? null : lido.dados;
}
