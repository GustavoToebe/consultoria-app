import type { PodResumo } from '../api/comunidadeTipos';

/**
 * "Excluir o grupo" (pod) da Comunidade (`DELETE /comunidade/pods/{id}`): os alunos voltam a ficar sem grupo e as
 * publicações do grupo (com as fotos) são apagadas. A API é quem apaga; aqui se decide o que a confirmação diz e quando o
 * botão final libera (só com publicações a perder pede-se o nome do grupo).
 */

export type GrupoParaExcluir = Pick<PodResumo, 'nome' | 'membros' | 'publicacoes'>;

export const TITULO_DA_EXCLUSAO_DO_GRUPO = 'Excluir o grupo?';
export const ROTULO_DE_EXCLUIR_GRUPO = 'Excluir grupo';

/** Com publicações, o botão final só libera depois de digitar o nome do grupo. */
export const pedeONomeParaExcluir = (g: Pick<GrupoParaExcluir, 'publicacoes'>): boolean => g.publicacoes > 0;

const comparavel = (t: string) => t.trim().normalize('NFC').toLocaleLowerCase('pt-BR');

/** O nome vale sem diferença de maiúsculas e sem espaços nas pontas. */
export const digitouONomeDoGrupo = (digitado: string, nome: string): boolean => comparavel(digitado) === comparavel(nome);

/** Por que o botão final está bloqueado (`null` = liberado). */
export function motivoParaNaoExcluirGrupo(g: GrupoParaExcluir, digitado: string): string | null {
  if (!pedeONomeParaExcluir(g)) return null;
  return digitouONomeDoGrupo(digitado, g.nome) ? null : 'Digite o nome do grupo para confirmar.';
}

/** Quantos alunos saem do grupo; `null` com o grupo vazio. Sem a contagem (`membros` nulo), a frase sem número. */
export const avisoDosAlunosDoGrupo = (membros: number | null): string | null =>
  membros === null ? 'Os alunos do grupo voltam a ficar sem grupo.' : membros > 0 ? `${membros} ${membros === 1 ? 'aluno volta' : 'alunos voltam'} a ficar sem grupo.` : null;

/** O que se perde com as publicações; `null` sem nenhuma. */
export const avisoDasPublicacoesDoGrupo = (publicacoes: number): string | null =>
  publicacoes > 0
    ? `${publicacoes} ${publicacoes === 1 ? 'publicação e as fotos dela serão apagadas' : 'publicações e as fotos delas serão apagadas'} para sempre.`
    : null;

/** A mensagem do painel: o grupo, os alunos que saem e, havendo, o que será apagado para sempre. */
export function mensagemDaExclusaoDoGrupo(g: GrupoParaExcluir): string {
  return [
    `O grupo «${g.nome}» será excluído.`,
    avisoDosAlunosDoGrupo(g.membros),
    avisoDasPublicacoesDoGrupo(g.publicacoes),
  ].filter(Boolean).join(' ');
}
