import { Platform } from 'react-native';

/**
 * Roda `fazer` quando o toque ou a tecla que tirou o foco termina (web). A mensagem que o "sair do campo" mostra empurra o que vem
 * embaixo: no meio do clique, o botão sairia de baixo do mouse e o clique se perderia. No nativo, na hora.
 */
export function depoisDoToque(fazer: () => void): void {
  if (Platform.OS !== 'web') { fazer(); return; }
  const fim = () => {
    document.removeEventListener('click', fim, true);
    document.removeEventListener('keyup', fim, true);
    setTimeout(fazer);
  };
  document.addEventListener('click', fim, true);
  document.addEventListener('keyup', fim, true);
}
