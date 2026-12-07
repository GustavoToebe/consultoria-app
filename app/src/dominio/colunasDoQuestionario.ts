import { VAO_ENTRE_COLUNAS, type ColunasComPrevia } from './colunasDoEditor';

// Regra pura das colunas do editor de questionário (arquivo à parte para o e2e importá-la sem puxar o app inteiro).

/** Índice "Nesta página" do questionário: 240 fixos (decisão de 07/12; o da mobilidade segue em `LARGURA_DO_INDICE_DO_EDITOR`). */
export const LARGURA_DO_INDICE_DO_QUESTIONARIO = 240;
/** A prévia nunca fica menor que isto (regra "sem faixa vazia", 07/12). */
export const PREVIA_MINIMA_DO_QUESTIONARIO = 420;
/** Proporção entre o formulário e a prévia: 1,2 para 1. */
export const PROPORCAO_DO_FORMULARIO = 1.2;

/**
 * Larguras da linha [índice |] editor | prévia do questionário, por PROPORÇÃO e sem teto (regra "sem faixa vazia" de 07/12,
 * que substitui o teto de 1000 e o respiro à direita): vãos fixos de 24, índice fixo de 240 (só em `tres`) e o resto dividido
 * em 1,2 para o formulário e 1 para a prévia, que não passa de baixo de 420. A linha ocupa a área toda ao lado do menu; só
 * a fração do `onLayout` da web sobra (`sobra` < 1).
 */
export function colunasDoQuestionario(largura: number, arranjo: 'previa' | 'tres'): ColunasComPrevia {
  const indice = arranjo === 'tres' ? LARGURA_DO_INDICE_DO_QUESTIONARIO : 0;
  const vaos = (arranjo === 'tres' ? 2 : 1) * VAO_ENTRE_COLUNAS;
  const livre = Math.max(0, Math.floor(largura) - indice - vaos);
  const previa = Math.min(livre, Math.max(PREVIA_MINIMA_DO_QUESTIONARIO, Math.floor(livre / (PROPORCAO_DO_FORMULARIO + 1))));
  const editor = livre - previa;
  return { indice, editor, previa, vao: VAO_ENTRE_COLUNAS, sobra: largura - indice - vaos - editor - previa };
}

/** Largura da linha toda (índice, vãos, formulário e prévia): a da barra de status, com os botões na borda da prévia. */
export const larguraDoConjunto = (c: ColunasComPrevia): number => c.indice + c.editor + c.previa + c.vao * (c.indice > 0 ? 2 : 1);
