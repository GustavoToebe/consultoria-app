import { VAO_ENTRE_COLUNAS, type ColunasComPrevia } from './colunasDoEditor';

// Regra pura das colunas do editor de questionário (arquivo à parte para o e2e importá-la sem puxar o app inteiro).

/** Índice "Nesta página" do questionário (07/12; antes 260, o da mobilidade, que continua em `LARGURA_DO_INDICE_DO_EDITOR`). */
export const LARGURA_DO_INDICE_DO_QUESTIONARIO = 240;
/** Formulário do questionário: cresce até 1000 (teto de 07/12, Gustavo: campo esticado demais cansa a leitura). */
export const EDITOR_MAXIMO_DO_QUESTIONARIO = 1000;
/** Prévia ao vivo do questionário: de 520 a 720 (07/12). */
export const PREVIA_MINIMA_DO_QUESTIONARIO = 520;
export const PREVIA_MAXIMA_DO_QUESTIONARIO = 720;

/**
 * Larguras da linha [índice |] editor | prévia do questionário (07/12, Gustavo): vãos fixos de 24, índice fixo de 240 (só
 * em `tres`), o formulário flexível até 1000 e a prévia de 520 a 720: o formulário cresce primeiro (a prévia fica no mínimo)
 * e, no teto dele, o espaço vai à prévia até 720. O que passar disso é `sobra`, respiro à direita (a linha não se
 * centraliza). Arredonda para baixo e deixa a fração em `sobra` (o `onLayout` da web traz fração).
 */
export function colunasDoQuestionario(largura: number, arranjo: 'previa' | 'tres'): ColunasComPrevia {
  const indice = arranjo === 'tres' ? LARGURA_DO_INDICE_DO_QUESTIONARIO : 0;
  const vaos = (arranjo === 'tres' ? 2 : 1) * VAO_ENTRE_COLUNAS;
  const livre = Math.max(0, Math.floor(largura) - indice - vaos);
  const previa = Math.min(livre, PREVIA_MAXIMA_DO_QUESTIONARIO, Math.max(PREVIA_MINIMA_DO_QUESTIONARIO, livre - EDITOR_MAXIMO_DO_QUESTIONARIO));
  const editor = Math.min(EDITOR_MAXIMO_DO_QUESTIONARIO, livre - previa);
  return { indice, editor, previa, vao: VAO_ENTRE_COLUNAS, sobra: largura - indice - vaos - editor - previa };
}

/** Largura da linha toda (índice, vãos, formulário e prévia): a da barra de status, com os botões na borda da prévia. */
export const larguraDoConjunto = (c: ColunasComPrevia): number => c.indice + c.editor + c.previa + c.vao * (c.indice > 0 ? 2 : 1);
