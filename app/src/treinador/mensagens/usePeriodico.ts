import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * Chama `fazer` a cada `ms` só com o app à vista (na web, a aba visível) e na hora em que ele volta, como o
 * `useCarregarAoVivo`. `jaNoComeco`: também ao montar. As telas do treinador desmontam ao sair (`Slot`): fora dela nada roda.
 */
export function usePeriodico(ms: number, fazer: () => void, jaNoComeco = false): void {
  const atual = useRef(fazer);
  useEffect(() => { atual.current = fazer; });
  useEffect(() => {
    let relogio: ReturnType<typeof setInterval> | undefined;
    const parar = () => clearInterval(relogio);
    const ligar = () => {
      parar();
      relogio = setInterval(() => atual.current(), ms);
    };
    if (jaNoComeco) atual.current();
    if (AppState.currentState !== 'background') ligar();
    const app = AppState.addEventListener('change', (estado) => {
      if (estado !== 'active') return parar();
      atual.current();
      ligar();
    });
    return () => {
      parar();
      app.remove();
    };
  }, [ms, jaNoComeco]);
}
