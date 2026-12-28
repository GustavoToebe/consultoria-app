import * as Clipboard from 'expo-clipboard';

/** Como o `setStringAsync`, mas rejeita quando o navegador recusa: na web ele não rejeita, resolve `false`. */
export const copiarOuFalhar = (texto: string): Promise<void> => Clipboard.setStringAsync(texto).then((ok) => {
  if (ok === false) throw new Error('cópia recusada');
});
