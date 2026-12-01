import type { ExercicioPlano } from '../api/tipos';

/**
 * Cadência e isometria do exercício (pesquisa de técnicas de 19/10): cadência e isometria valem para o exercício todo e são só o
 * que o treinador escreveu. Mesmas regras do `ValidadorTreino`: cadência em 4 partes separadas por hífen, cada uma de
 * 0 a 9 segundos ou X (explosivo), na ordem descida-pausa embaixo-subida-pausa em cima; isometria de 1 a 120 s.
 */

export const CADENCIA = /^[0-9X](-[0-9X]){3}$/;
export const ISOMETRIA_MINIMA = 1;
export const ISOMETRIA_MAXIMA = 120;

/** Como o treinador digita: espaços saem e "x" vira "X". Vazio vira nulo (sem cadência). */
export function normalizarCadencia(texto: string): string | null {
  const limpo = texto.replace(/\s+/g, '').toUpperCase();
  return limpo ? limpo : null;
}

export function cadenciaValida(cadencia: string | null | undefined): boolean {
  return !cadencia || CADENCIA.test(cadencia);
}

export function erroDaCadencia(cadencia: string | null | undefined): string | undefined {
  return cadenciaValida(cadencia) ? undefined : 'Use 4 partes separadas por hífen, de 0 a 9 ou X (ex.: 3-1-1-0).';
}

export function erroDaIsometria(segundos: number | null | undefined): string | undefined {
  if (segundos == null) return undefined;
  return segundos >= ISOMETRIA_MINIMA && segundos <= ISOMETRIA_MAXIMA ? undefined : `De ${ISOMETRIA_MINIMA} a ${ISOMETRIA_MAXIMA} s.`;
}

const PARTES = ['descendo', 'parado embaixo', 'subindo', 'em cima'];

/** "3-1-1-0: 3 s descendo, 1 s parado embaixo, 1 s subindo, 0 s em cima." X = "o mais rápido que puder". */
export function textoCadenciaPorExtenso(cadencia: string | null | undefined): string {
  if (!cadencia || !CADENCIA.test(cadencia)) return '';
  const partes = cadencia.split('-').map((v, i) => (v === 'X' ? `${PARTES[i]} o mais rápido que puder` : `${v} s ${PARTES[i]}`));
  return `Cadência ${cadencia}: ${partes.join(', ')}.`;
}

export function textoIsometriaPorExtenso(segundos: number | null | undefined): string {
  return segundos ? `Isometria: segure ${segundos} s.` : '';
}

/** Exercício com a modalidade (opcional: quem não a tem é musculação). */
type ComExecucao = Pick<ExercicioPlano, 'cadencia' | 'isometriaSegundos'> & Partial<Pick<ExercicioPlano, 'modalidade'>>;

/**
 * Cadência e isometria são da musculação (R1128-C13): o cardio não mostra os campos no editor, e o que tiver ficado gravado
 * (exercício trocado para cardio) não aparece no resumo, no PDF nem para o aluno. O dado não é apagado.
 */
export function temCadenciaEIsometria(e: Partial<Pick<ExercicioPlano, 'modalidade'>>): boolean {
  return e.modalidade !== 'CARDIO';
}

/** Texto curto para o PDF e o resumo do editor: "Cadência 3-1-1-0 · Isometria 10 s". */
export function textoExecucao(e: ComExecucao): string {
  if (!temCadenciaEIsometria(e)) return '';
  const partes: string[] = [];
  if (e.cadencia) partes.push(`Cadência ${e.cadencia}`);
  if (e.isometriaSegundos) partes.push(`Isometria ${e.isometriaSegundos} s`);
  return partes.join(' · ');
}

/** Linhas para o aluno ler antes das séries (vazio quando o treinador não escreveu nada). */
export function textosDeExecucao(e: ComExecucao): string[] {
  if (!temCadenciaEIsometria(e)) return [];
  return [textoCadenciaPorExtenso(e.cadencia), textoIsometriaPorExtenso(e.isometriaSegundos)].filter(Boolean);
}
