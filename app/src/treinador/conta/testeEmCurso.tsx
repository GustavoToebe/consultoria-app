import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DIA_MS, DIAS_DO_TESTE, estadoDoPrazo, type RelogioDoTeste } from '../../dominio/prazoTeste';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';

/** O prazo do teste para quem o acompanha (etiqueta do canto, cartão do Início e janela); `null` = nada a mostrar. */
export function useTesteDaConsultoria(): RelogioDoTeste | null {
  const { usuario, prazoTeste, suporte, testeJaUsado, pode } = useSessao();
  return usuario?.papel === 'TREINADOR' && !suporte && !testeJaUsado && pode('CONTA_LER') ? prazoTeste ?? null : null;
}

/** Dias que faltam, pelo relógio do servidor (0 = acabou ou sem teste); só muda quando o número muda. */
export function useDiasDoTeste(relogio: RelogioDoTeste | null): number {
  const [instante, setInstante] = useState(() => performance.now());
  const dias = relogio ? estadoDoPrazo(relogio, instante).dias : 0;
  useEffect(() => {
    if (!relogio || dias === 0) return;
    const resta = relogio.fim - relogio.servidor - (performance.now() - relogio.ancora);
    const timer = setTimeout(() => setInstante(performance.now()), Math.max(16, resta - (dias - 1) * DIA_MS));
    return () => clearTimeout(timer);
  }, [relogio, dias, instante]);
  return dias;
}

/** A barra de 7 partes. */
export function BarraDoTeste({ dias, cor, altura = 3 }: { dias: number; cor: string; altura?: number }) {
  const { cores } = useTema();
  return (
    <View style={estilos.barra} accessibilityRole="progressbar" accessibilityLabel="Dias restantes"
      accessibilityValue={{ min: 0, max: DIAS_DO_TESTE, now: Math.min(dias, DIAS_DO_TESTE) }}>
      {Array.from({ length: DIAS_DO_TESTE }, (_, i) => (
        <View key={i} style={[estilos.segmento, { height: altura, backgroundColor: i < dias ? cor : cores.divisor }]} />
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { flexDirection: 'row', gap: 3 },
  segmento: { flex: 1, borderRadius: 3 },
});
