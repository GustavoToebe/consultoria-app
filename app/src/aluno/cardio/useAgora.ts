import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * O instante de agora, relido enquanto `ativo`. O relógio é o de parede: o intervalo e a volta do aplicativo só redesenham,
 * então a aba em segundo plano não atrasa a contagem. Chame no menor componente que mostra o tempo.
 */
export function useAgora(ativo: boolean): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!ativo) return;
    const ler = () => setAgora(Date.now());
    const primeiro = setTimeout(ler, 0);
    const intervalo = setInterval(ler, 250);
    const app = AppState.addEventListener('change', ler);
    return () => {
      clearTimeout(primeiro);
      clearInterval(intervalo);
      app.remove();
    };
  }, [ativo]);
  return agora;
}
