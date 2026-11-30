import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../../tema/TemaProvider';
import { espaco } from '../../../tema/tokens';
import { Texto } from '../../../ui/Texto';

/**
 * Rodapé fixo da planilha completa (30/11), na largura do conteúdo: à esquerda o estado ("Nada foi gravado ainda."), à
 * direita os botões, com o motivo do principal desabilitado AO LADO deles (exceção à P5 pedida pelo Gustavo: o motivo não
 * fica embaixo do botão, para o rodapé não crescer). Por isso quem chama não passa `motivo` ao `Botao`: o motivo vem aqui,
 * uma vez só, numa região viva (o leitor de tela ouve quando ele muda). No celular (`estreita`) cabe uma linha de texto só:
 * o motivo, se houver, senão o estado; os botões ficam na linha de baixo.
 */
export function RodapeDoAssistente({ estado, motivo, estreita, children }: {
  estado: string | null;
  motivo: string | null;
  estreita: boolean;
  /** Os botões (secundário antes do principal). */
  children: ReactNode;
}) {
  const { cores } = useTema();
  const nota = estreita ? motivo ?? estado : estado;
  return (
    <View style={[estilos.rodape, estreita && estilos.estreito]}>
      <View accessibilityLiveRegion="polite" style={estreita ? null : estilos.estado}>
        {nota ? <Texto variante="pequeno" cor={estreita && motivo ? cores.texto : cores.textoSuave}>{nota}</Texto> : null}
      </View>
      <View style={estilos.acoes}>
        {estreita ? null : (
          <View accessibilityLiveRegion="polite" style={estilos.motivo}>
            {motivo ? <Texto variante="pequeno" style={estilos.textoDoMotivo}>{motivo}</Texto> : null}
          </View>
        )}
        {children}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  rodape: { width: '100%', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(3), rowGap: espaco(1) },
  estreito: { flexDirection: 'column', alignItems: 'stretch' },
  estado: { flexGrow: 1, flexShrink: 1, flexBasis: 200 },
  acoes: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: espaco(1), flexShrink: 1, marginLeft: 'auto' },
  motivo: { flexShrink: 1, maxWidth: 360 },
  textoDoMotivo: { textAlign: 'right' },
});
