/**
 * Atalhos do desfazer no editor (web, R1128-C08): Ctrl+Z desfaz; Ctrl+Shift+Z e Ctrl+Y refazem (Cmd no Mac). Dentro de
 * um campo de texto o atalho é do próprio campo (desfaz a digitação), e o editor não age.
 */
export interface TeclaDoAtalho {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  /** O foco está num campo de texto (input, textarea, contenteditable). */
  emCampo: boolean;
}

export function acaoDoAtalho(t: TeclaDoAtalho): 'desfazer' | 'refazer' | null {
  if (t.emCampo || t.altKey || !(t.ctrlKey || t.metaKey)) return null;
  const tecla = t.key.toLowerCase();
  if (tecla === 'z') return t.shiftKey ? 'refazer' : 'desfazer';
  if (tecla === 'y' && !t.shiftKey) return 'refazer';
  return null;
}
