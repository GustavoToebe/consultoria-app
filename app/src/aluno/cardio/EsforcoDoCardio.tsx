import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { visualDoChip } from '../../ui/ChipsDeFiltro';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

const NOTAS = Array.from({ length: 11 }, (_, i) => i);

/**
 * O esforço de 0 a 10 em botões: um toque escolhe, o mesmo toque de novo tira (é opcional). No celular são duas fileiras, porque
 * onze numa linha só ficariam com 30 px, abaixo do alvo de 44.
 */
export function EsforcoDoCardio({ valor, aoMudar }: { valor: number | null; aoMudar: (nota: number | null) => void }) {
  const { cores } = useTema();
  const largo = useWindowDimensions().width >= LARGURA_MENU_LATERAL;
  const fileiras = largo ? [NOTAS] : [NOTAS.slice(0, 6), NOTAS.slice(6)];
  return (
    <View role="group" aria-label="Esforço (opcional), 0 = muito leve, 10 = máximo" style={estilos.esforco}>
      <Texto variante="rotulo" cor={cores.texto}>Esforço (opcional)</Texto>
      {fileiras.map((notas) => (
        <View key={notas[0]} style={estilos.fileira}>
          {notas.map((n) => {
            const marcado = n === valor;
            return (
              <Pressable key={n} accessibilityRole="button" accessibilityLabel={`Esforço ${n}`} accessibilityState={{ selected: marcado }} {...({ 'aria-pressed': marcado } as object)}
                onPress={() => aoMudar(marcado ? null : n)}
                style={(estado) => {
                  const v = visualDoChip(cores, marcado, sobre(estado));
                  return [estilos.nota, { backgroundColor: v.fundo, borderColor: marcado ? cores.acao : v.borda }];
                }}>
                <Texto numerico style={estilos.numero} cor={marcado ? cores.acao : cores.texto}>{n}</Texto>
              </Pressable>
            );
          })}
          {/* A segunda fileira tem um a menos: as larguras continuam iguais às da primeira. */}
          {notas.length === 5 ? <View style={estilos.vaga} /> : null}
        </View>
      ))}
      <View aria-hidden style={estilos.pontas}><Texto variante="pequeno">muito leve</Texto><Texto variante="pequeno">máximo</Texto></View>
    </View>
  );
}

const estilos = StyleSheet.create({
  esforco: { gap: espaco(1) },
  fileira: { flexDirection: 'row', gap: espaco(0.75) },
  nota: { flex: 1, minWidth: 0, minHeight: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: RAIO_CONTROLE },
  vaga: { flex: 1, minWidth: 0, borderWidth: 1, borderColor: 'transparent' },
  numero: { fontFamily: fontes.semi },
  pontas: { flexDirection: 'row', justifyContent: 'space-between' },
});
