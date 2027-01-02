import type { PercursoDaLista } from '../dominio/percursoDaLista';
import { gravarNaSessao, lerNaVersao, useVersaoDaSessao } from './cacheDaSessao';

const CHAVE = 'percurso-da-lista-de-alunos';

/**
 * O percurso da lista de alunos (`dominio/percursoDaLista`), só em memória (`cacheDaSessao`, limpo ao sair e ao trocar de conta):
 * recarregar a página ou abrir a ficha por outro caminho deixa a ficha sem as setas.
 */
export const guardarPercurso = (percurso: PercursoDaLista): void => gravarNaSessao(CHAVE, percurso);

/** O percurso, se este é o aluno aberto nele. */
export function usePercursoDoAluno(alunoId: string | undefined): PercursoDaLista | null {
  const p = lerNaVersao<PercursoDaLista>(CHAVE, useVersaoDaSessao());
  return p && p.atual === alunoId ? p : null;
}
