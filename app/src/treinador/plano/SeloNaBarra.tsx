import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, misturar, RAIO } from '../../tema/tokens';
import type { TipoSelo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

/**
 * Selo de estado com o tamanho de um item da barra de ações (a mesma altura, raio, borda, padding e texto do "Voltar à
 * pasta" ao lado): informa, não é clicável. Fundo `*Suave` do estado, contorno e texto na cor dele (o desenho do botão
 * de perigo tonal); o neutro fica com o contorno `borda` dos vizinhos. `Selo` continua sendo o chip pequeno das listas.
 */
export function SeloNaBarra({ texto, tipo, Icone }: { texto: string; tipo: TipoSelo; Icone?: LucideIcon }) {
  const { cores } = useTema();
  const neutro = tipo === 'neutro';
  const cor = neutro ? cores.textoSuave : cores[tipo];
  const fundo = neutro ? 'transparent' : cores[`${tipo}Suave`];
  const borda = neutro ? cores.borda : misturar(fundo, cor, 0.7);
  return (
    <View accessibilityRole="text" style={[estilos.barra, { backgroundColor: fundo, borderColor: borda }]}>
      {Icone ? <Icone size={18} color={cor} strokeWidth={2} /> : null}
      <Texto numberOfLines={2} style={[estilos.rotulo, { color: cor }]}>{texto}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    minHeight: ALVO_TOQUE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1),
    paddingHorizontal: espaco(2),
    paddingVertical: espaco(0.75),
    borderRadius: RAIO,
    borderWidth: 1,
  },
  rotulo: { fontFamily: fontes.semi, fontSize: 15, flexShrink: 1 },
});
