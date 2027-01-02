import { Platform } from 'react-native';

/**
 * Se a última navegação foi pelo teclado (Tab ou setas) e não pelo mouse ou dedo. O `:focus-visible` não basta quando a `Folha` fecha: ela
 * devolve o foco por script, e o navegador desenha o anel também para quem abriu com o mouse.
 *
 * `data-ponteiro` na raiz: o último gesto foi o mouse ou o dedo; qualquer tecla (menos Shift, Ctrl, Alt e Meta sozinhas) o tira. O
 * `global.css` o usa para não desenhar o anel em quem só clicou. O `_layout` importa este arquivo, então vale desde a abertura.
 */
let peloTeclado = false;
if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  const raiz = document.documentElement;
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' || e.key.startsWith('Arrow')) peloTeclado = true;
    if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) raiz.removeAttribute('data-ponteiro');
  }, true);
  window.addEventListener('pointerdown', () => { peloTeclado = false; raiz.setAttribute('data-ponteiro', ''); }, true);
}
export const focoVeioDoTeclado = () => peloTeclado;
