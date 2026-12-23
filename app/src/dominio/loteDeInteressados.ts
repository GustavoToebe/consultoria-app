/** Quantas inscrições a API aceita por ação em lote. */
export const MAXIMO_NO_LOTE = 100;

export function textoDaSelecaoDeInscricoes(quantas: number): string {
  if (quantas === 0) return 'Nenhuma inscrição marcada';
  return quantas === 1 ? '1 inscrição marcada' : `${quantas} inscrições marcadas`;
}
