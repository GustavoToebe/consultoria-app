import NetInfo from '@react-native-community/netinfo';
import { AppState, Platform } from 'react-native';

/**
 * Avisa quando o app volta à tela (`AppState` `active`; na web, também o foco da janela) ou a internet volta.
 * Devolve como parar. Quem usa cuida do intervalo mínimo: idas e voltas seguidas avisam várias vezes.
 */
export function aoVoltarAoApp(avisar: () => void): () => void {
  const app = AppState.addEventListener('change', (estado) => { if (estado === 'active') avisar(); });
  const web = Platform.OS === 'web' && typeof window !== 'undefined';
  if (web) window.addEventListener('focus', avisar);
  let anterior: boolean | null = null;
  const cancelarRede = NetInfo.addEventListener((estado) => {
    const conectado = estado.isConnected !== false;
    if (conectado && anterior === false) avisar();
    anterior = conectado;
  });
  return () => {
    app.remove();
    if (web) window.removeEventListener('focus', avisar);
    cancelarRede();
  };
}
