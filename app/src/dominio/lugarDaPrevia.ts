import type { PreviaNoEditor } from './preferencias';

/**
 * Onde fica a prévia do aluno na série aberta do editor de séries (28/11; substitui o 920 de antes), pela preferência
 * "Prévia do aluno no editor de séries" e pela largura medida da coluna das séries (não da janela):
 * - Automática: aberta ao lado a partir de 1360 px; abaixo disso, minimizada (no notebook ela apertava o formulário).
 * - Sempre aberta: ao lado a partir de 1100 px; abaixo, embaixo do formulário (alinhada à direita, antes do rodapé).
 * - Sempre minimizada: minimizada; o formulário usa a largura toda.
 * Sem medida ainda (1º quadro), a Automática minimiza e a Sempre aberta fica embaixo: nunca pula de lado para baixo.
 */
export type LugarDaPrevia = 'lado' | 'embaixo' | 'minimizada';

export const LARGURA_PARA_ABRIR_NA_AUTOMATICA = 1360;
export const LARGURA_PARA_A_PREVIA_AO_LADO = 1100;

export function lugarDaPrevia(preferencia: PreviaNoEditor, largura: number | null): LugarDaPrevia {
  if (preferencia === 'SEMPRE_MINIMIZADA') return 'minimizada';
  if (preferencia === 'AUTOMATICA') return largura !== null && largura >= LARGURA_PARA_ABRIR_NA_AUTOMATICA ? 'lado' : 'minimizada';
  return largura !== null && largura >= LARGURA_PARA_A_PREVIA_AO_LADO ? 'lado' : 'embaixo';
}

/** O clique no editor grava a escolha fixa: "Minimizar prévia" grava Sempre minimizada; "Prévia", Sempre aberta. */
export function preferenciaDoClique(abrir: boolean): PreviaNoEditor {
  return abrir ? 'SEMPRE_ABERTA' : 'SEMPRE_MINIMIZADA';
}
