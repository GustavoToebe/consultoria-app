import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { passosDoHaptico, VIBRACAO_PADRAO, type IntensidadeDaVibracao, type PassoDoHaptico } from '../dominio/treinoForaDoApp';

let intensidade: IntensidadeDaVibracao = VIBRACAO_PADRAO;

/** Preferência da pessoa ("Vibração": forte, média, fraca ou sem); o provedor do tema chama ao carregar e ao mudar. */
export function definirIntensidadeDaVibracao(valor: IntensidadeDaVibracao) {
  intensidade = valor;
}

const tocar = (p: PassoDoHaptico) => {
  const fazer = () => {
    const estilo = p.estilo === 'Heavy' ? Haptics.ImpactFeedbackStyle.Heavy : p.estilo === 'Medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light;
    void (p.estilo === 'Success' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.impactAsync(estilo)).catch(() => undefined);
  };
  if (p.esperaMs > 0) setTimeout(fazer, p.esperaMs);
  else fazer();
};

const vibrarPassos = (tipo: 'leve' | 'sucesso') => {
  if (Platform.OS === 'web') return;
  // Espera acumulada: cada passo conta a partir do anterior.
  let atraso = 0;
  for (const p of passosDoHaptico(intensidade, tipo)) {
    atraso += p.esperaMs;
    tocar({ ...p, esperaMs: atraso });
  }
};

/** Falta de suporte ou vibração desativada nunca impede o registro. */
export const vibrar = {
  leve: () => vibrarPassos('leve'),
  sucesso: () => vibrarPassos('sucesso'),
};
