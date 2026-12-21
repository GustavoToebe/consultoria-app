/**
 * Só celular e tablet abrem a câmera pelo navegador (`<input capture>`); no computador o mesmo pedido abre a pasta de
 * arquivos, e o botão "Câmera" mentiria. Notebook com tela de toque tem mouse (`hover: hover`) e fica de fora.
 */
export const aparelhoComCamera = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
