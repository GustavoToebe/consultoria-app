import { Platform } from 'react-native';

/**
 * Se a última navegação foi pelo teclado (Tab ou setas) e não pelo mouse ou dedo. O `:focus-visible` não basta quando a `Folha` fecha: ela
 * devolve o foco por script, e o navegador desenha o anel também para quem abriu com o mouse.
 */
let peloTeclado = false;
if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('keydown', (e) => { if (e.key === 'Tab' || e.key.startsWith('Arrow')) peloTeclado = true; }, true);
  window.addEventListener('pointerdown', () => { peloTeclado = false; }, true);
}
export const focoVeioDoTeclado = () => peloTeclado;
