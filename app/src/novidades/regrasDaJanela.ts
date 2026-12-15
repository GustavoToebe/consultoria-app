import { irPara } from './regras';

/** Selo do cabeçalho da janela de entrada: "1 destaque", "2 destaques". */
export const textoDosDestaques = (total: number): string => `${total} ${total === 1 ? 'destaque' : 'destaques'}`;

export interface TeclaDaJanela { key: string; ctrl: boolean; alt: boolean; shift: boolean; emCampo: boolean }

/**
 * ← e → trocam de novidade na janela de entrada. Devolve o novo índice, ou `null` quando a tecla não é da janela (outra
 * tecla, foco num campo de texto, Alt/Ctrl/Shift de quem usa atalho, ou já na ponta): aí a tecla segue para quem a quiser.
 * Esc nunca entra aqui: é o fechar da `Folha` ("Lembrar amanhã").
 */
export function indiceDaTecla(tecla: TeclaDaJanela, indice: number, total: number): number | null {
  if (tecla.emCampo || tecla.ctrl || tecla.alt || tecla.shift) return null;
  const passo = tecla.key === 'ArrowLeft' ? -1 : tecla.key === 'ArrowRight' ? 1 : 0;
  if (!passo) return null;
  const novo = irPara(indice + passo, total);
  return novo === indice ? null : novo;
}
