import type { PreviaNoEditor } from './preferencias';

/**
 * A prévia por item no editor só ficou na mobilidade (D7 de 01/12: séries e dieta passaram ao "Ver como o aluno"), com a
 * régua dela (`colunasDaMobilidade.lugarDaPreviaDoItem`). O clique no editor grava a escolha fixa: "Minimizar prévia"
 * grava Sempre minimizada; "Prévia", Sempre aberta.
 */
export function preferenciaDoClique(abrir: boolean): PreviaNoEditor {
  return abrir ? 'SEMPRE_ABERTA' : 'SEMPRE_MINIMIZADA';
}
