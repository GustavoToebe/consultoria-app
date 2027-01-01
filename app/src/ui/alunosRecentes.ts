import { gravarNaSessao, lerDaSessao, lerNaVersao, useVersaoDaSessao } from './cacheDaSessao';

/** O que a busca precisa para listar e abrir o aluno. */
export interface AlunoRecente { id: string; nome: string }

const CHAVE = 'alunos-recentes';
const MAXIMO = 5;
const NENHUM: readonly AlunoRecente[] = [];

/**
 * Últimos alunos abertos, para a busca global com o campo vazio. Só em memória (`cacheDaSessao`, limpo ao sair e ao trocar
 * de conta): nome de aluno não vai para o armazenamento do aparelho, então recarregar a página começa do zero.
 */
export function lembrarAluno({ id, nome }: AlunoRecente): void {
  gravarNaSessao(CHAVE, [{ id, nome }, ...outros(id)].slice(0, MAXIMO));
}

/** O anonimizado sai da lista: o nome guardado era o de antes. */
export function esquecerAluno(id: string): void {
  gravarNaSessao(CHAVE, outros(id));
}

const outros = (id: string) => (lerDaSessao<readonly AlunoRecente[]>(CHAVE) ?? NENHUM).filter((a) => a.id !== id);

export const useAlunosRecentes = (): readonly AlunoRecente[] => lerNaVersao<readonly AlunoRecente[]>(CHAVE, useVersaoDaSessao()) ?? NENHUM;
