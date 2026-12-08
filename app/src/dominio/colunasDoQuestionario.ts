import { VAO_ENTRE_COLUNAS, type ColunasComPrevia } from './colunasDoEditor';

// Regra pura das colunas do editor de questionário (arquivo à parte para o e2e importá-la sem puxar o app inteiro).

/** Índice "Nesta página" do questionário: 240 fixos (decisão de 07/12; o da mobilidade segue em `LARGURA_DO_INDICE_DO_EDITOR`). */
export const LARGURA_DO_INDICE_DO_QUESTIONARIO = 240;
/** A prévia nunca fica menor que isto (regra "sem faixa vazia", 07/12). */
export const PREVIA_MINIMA_DO_QUESTIONARIO = 420;
/**
 * A prévia nunca fica maior que isto: é a largura em que o aluno vê o questionário (`PreviaDoQuestionario`). Coluna mais
 * larga que o conteúdo dela deixava duas faixas vazias, uma de cada lado da prévia (3440 px, 08/12); o que passa vai para o
 * formulário, que em tela larga põe as perguntas da seção em colunas.
 */
export const PREVIA_MAXIMA_DO_QUESTIONARIO = 720;
/** Proporção entre o formulário e a prévia: 1,2 para 1. */
export const PROPORCAO_DO_FORMULARIO = 1.2;

/**
 * Larguras da linha [índice |] editor | prévia do questionário, por PROPORÇÃO e sem sobra (regra "sem faixa vazia" de 07/12,
 * que substitui o teto de 1000 e o respiro à direita): vãos fixos de 24, índice fixo de 240 (só em `tres`) e o resto dividido
 * em 1,2 para o formulário e 1 para a prévia, que fica entre 420 e 720 (a largura do conteúdo dela); o que a prévia não usa
 * vai para o formulário. A linha ocupa a área toda ao lado do menu; só a fração do `onLayout` da web sobra (`sobra` < 1).
 */
export function colunasDoQuestionario(largura: number, arranjo: 'previa' | 'tres'): ColunasComPrevia {
  const indice = arranjo === 'tres' ? LARGURA_DO_INDICE_DO_QUESTIONARIO : 0;
  const vaos = (arranjo === 'tres' ? 2 : 1) * VAO_ENTRE_COLUNAS;
  const livre = Math.max(0, Math.floor(largura) - indice - vaos);
  const previa = Math.min(livre, PREVIA_MAXIMA_DO_QUESTIONARIO, Math.max(PREVIA_MINIMA_DO_QUESTIONARIO, Math.floor(livre / (PROPORCAO_DO_FORMULARIO + 1))));
  const editor = livre - previa;
  return { indice, editor, previa, vao: VAO_ENTRE_COLUNAS, sobra: largura - indice - vaos - editor - previa };
}

/** Largura da linha toda (índice, vãos, formulário e prévia): a da barra de status, com os botões na borda da prévia. */
export const larguraDoConjunto = (c: ColunasComPrevia): number => c.indice + c.editor + c.previa + c.vao * (c.indice > 0 ? 2 : 1);

/** Largura mínima de cada pergunta lado a lado na seção (o cartão aberto tem campos e opções: abaixo disto aperta). */
export const PERGUNTA_MINIMA_EM_COLUNAS = 560;

/**
 * Colunas das perguntas dentro da seção, pela largura medida da própria lista: 1 até caberem duas de 560, depois 2 e, com
 * três de 560, 3. É o que usa o formulário largo do ultrawide (2560 e 3440) em vez de esticar cada pergunta.
 */
export function colunasDasPerguntas(largura: number, vao: number): 1 | 2 | 3 {
  if (largura >= 3 * PERGUNTA_MINIMA_EM_COLUNAS + 2 * vao) return 3;
  if (largura >= 2 * PERGUNTA_MINIMA_EM_COLUNAS + vao) return 2;
  return 1;
}
