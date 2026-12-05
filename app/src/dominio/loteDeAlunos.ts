/** Mesmo teto da API (`AlunoLoteService.LIMITE`): o app fatia em chamadas deste tamanho (`dominio/manutencaoColetiva`). */
export const LIMITE_LOTE = 100;

/** Barra do Selecionar: "1 aluno marcado" / "N alunos marcados"; zero vira o convite a marcar. Sem teto: o app fatia. */
export function textoDaSelecao(quantos: number): string {
  if (quantos === 0) return 'Nenhum aluno marcado.';
  return `${quantos} ${quantos === 1 ? 'aluno marcado' : 'alunos marcados'}`;
}
