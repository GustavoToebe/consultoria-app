import { Image } from 'expo-image';
import { ExternalLink, Play } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { urlNoYoutube } from '../dominio/comunidade';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../tema/tokens';
import { abrirLinkExterno } from './abrirLinkExterno';
import { useAviso } from './Aviso';
import { sobre } from './sobre';
import { Texto } from './Texto';

/** Miniatura pública do YouTube pelo id (sem token nem cookie nosso). */
export const miniaturaDoYoutube = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/**
 * A miniatura de um vídeo do YouTube (pelo id já validado em `dominio/`), 16:9, que abre o vídeo fora do app (na web, em
 * outra aba). Sem a miniatura (bloqueada ou fora do ar) fica o cartão neutro com o play, e continua abrindo. A pílula
 * "Abrir no YouTube" fica sempre à vista: o toque e o teclado não dependem de passar o mouse. Papel de botão, como os outros
 * "Abrir no YouTube" do app: no react-native-web o Enter só aciona o `onPress` de botão (o de link espera um `href`).
 */
export function MiniaturaDoYoutube({ id, titulo, style }: { id: string; titulo: string; style?: StyleProp<ViewStyle> }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const [falhou, setFalhou] = useState(false);
  const abrir = () => void abrirLinkExterno(urlNoYoutube(id)).then((ok) => { if (!ok) avisar('Não foi possível abrir o vídeo.', 'perigo'); });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir no YouTube: ${titulo}`} onPress={abrir}
      style={(estado) => [
        estilos.quadro, { borderColor: cores.divisor, backgroundColor: cores.superficie2 },
        // Foco do teclado: a borda vira o anel de foco, mais grossa (a miniatura sozinha não mostra onde o foco está).
        (estado as { focused?: boolean }).focused ? { borderColor: cores.anelFoco, borderWidth: 2 } : null, style,
      ]}>
      {(estado) => (
        <>
          {falhou ? (
            <View aria-hidden style={[estilos.play, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie }]}>
              <Play size={16} color={cores.textoSuave} fill={cores.textoSuave} />
            </View>
          ) : (
            <Image source={{ uri: miniaturaDoYoutube(id) }} accessibilityLabel={`Miniatura do vídeo: ${titulo}`} contentFit="cover"
              cachePolicy="none" onError={() => setFalhou(true)} style={StyleSheet.absoluteFill} />
          )}
          <View aria-hidden style={[estilos.pilula, { backgroundColor: sobre(estado) ? cores.superficie2 : cores.superficie, borderColor: cores.bordaCampo }]}>
            <ExternalLink size={14} color={cores.texto} />
            <Texto variante="pequeno" cor={cores.texto} style={estilos.rotulo}>Abrir no YouTube</Texto>
          </View>
        </>
      )}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  quadro: { width: '100%', aspectRatio: 16 / 9, borderWidth: 1, borderRadius: RAIO, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  play: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  // No canto de baixo, por cima da miniatura: diz o que o toque faz sem cobrir o vídeo.
  pilula: {
    position: 'absolute', left: espaco(1), bottom: espaco(1), flexDirection: 'row', alignItems: 'center', gap: espaco(0.5),
    paddingHorizontal: espaco(1), paddingVertical: espaco(0.5), borderWidth: 1, borderRadius: 999,
  },
  rotulo: { fontFamily: fontes.semi },
});
