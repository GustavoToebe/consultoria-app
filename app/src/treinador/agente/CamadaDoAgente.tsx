import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { lugarDaConversa, MARGEM_DO_BALAO_DA_TELA, TAMANHO_DO_BALAO } from '../../dominio/balaoDoAgente';
import type { Retangulo } from '../../dominio/lugarDoBalao';
import { medirNaJanela } from '../../ui/Balao';
import { observarPecasDeBaixo, pecasDeBaixo } from '../../ui/rodapeFixoDaPagina';
import { useAgente } from './agente';
import { BalaoDoAgente } from './BalaoDoAgente';
import { JanelaDoAgente } from './PainelDoAgente';
import { usePreferenciasDoBalao } from './preferenciasDoBalao';

interface Medida { area: Retangulo; rodapes: Retangulo[]; soltas: Retangulo[] }

/**
 * Por cima do conteúdo, ao lado do menu e acima da barra de abas: o balão ou, no lugar dele, a conversa flutuante. Mora na
 * página (não num portal), então janelas, menus e dicas ficam sempre por cima. Mede a área e o que está embaixo da tela
 * (barra de salvar, "↑", aviso) para os dois desviarem.
 */
export function CamadaDoAgente() {
  const agente = useAgente()!;
  const { preferencias, mudar } = usePreferenciasDoBalao();
  const camada = useRef<View>(null);
  const [medida, setMedida] = useState<Medida | null>(null);
  const lado = preferencias?.lado ?? 'direita';
  const flutuante = agente.aberto && agente.modo === 'flutuante';
  const comBalao = !agente.aberto && !!preferencias?.visivel;
  const medir = () => medirNaJanela(camada.current, (area) => {
    if (area.w <= 0 || area.h <= 0) return;
    // As colunas onde ficam o balão (as duas beiradas dele) ou a conversa.
    const passos = flutuante ? [0, 200, 399] : [0, TAMANHO_DO_BALAO - 1];
    const xs = passos.map((p) => (lado === 'direita' ? area.x + area.w - MARGEM_DO_BALAO_DA_TELA - 1 - p : area.x + MARGEM_DO_BALAO_DA_TELA + p));
    const nova: Medida = { area, ...pecasDeBaixo(xs.filter((v) => v > area.x && v < area.x + area.w)) };
    setMedida((antes) => (JSON.stringify(antes) === JSON.stringify(nova) ? antes : nova));
  });
  const medirAgora = useRef(medir);
  useLayoutEffect(() => { medirAgora.current = medir; });
  const ativa = flutuante || comBalao;
  useEffect(() => {
    if (!ativa) return undefined;
    medirAgora.current();
    return observarPecasDeBaixo(() => medirAgora.current());
  }, [ativa, flutuante, lado]);

  const { area, rodapes, soltas } = medida ?? {};
  const janela = flutuante && preferencias && area && rodapes ? lugarDaConversa(area, preferencias, rodapes) : null;
  return (
    <View ref={camada} collapsable={false} onLayout={() => medirAgora.current()} style={estilos.camada}>
      {comBalao && preferencias && area && rodapes && soltas ? <BalaoDoAgente area={area} preferencias={preferencias} mudar={mudar} obstaculos={[...rodapes, ...soltas]} /> : null}
      {janela && area ? <JanelaDoAgente lugar={{ left: janela.x - area.x, top: janela.y - area.y, width: janela.w, height: janela.h }} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({ camada: { ...StyleSheet.absoluteFill, pointerEvents: 'box-none' } });
