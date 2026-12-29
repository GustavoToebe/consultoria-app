import { Image } from 'expo-image';
import { Package } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { urlDaApi } from '../../api/cliente';
import { caminhoDaFotoDaLoja } from '../../api/rotas';
import { useTema } from '../../tema/TemaProvider';
import { RAIO_CONTROLE } from '../../tema/tokens';

/**
 * Foto pública do item (página da loja e vitrine de consultorias), sem token (`urlDaApi`), nunca pelo cliente da API: inteira, sem
 * cortar o produto, sobre a superfície elevada. Sem foto, ou se ela não carregar, o quadro neutro com o ícone. O tamanho vem de `style`; `largura` é a
 * versão reduzida pedida à API (miniatura por padrão).
 */
export function FotoPublicaDoItem({ codigo, item, style, largura = 480 }: {
  codigo: string;
  item: { id: string; nome: string; foto: boolean; fotoAtualizadaEm: string | null };
  style: StyleProp<ViewStyle>;
  largura?: 480 | 800;
}) {
  const { cores } = useTema();
  const [falhou, setFalhou] = useState(false);
  return (
    <View style={[estilos.quadro, { backgroundColor: cores.superficie2 }, style]}>
      {falhou || !item.foto ? (
        <Package size={32} color={cores.textoSuave} aria-hidden />
      ) : (
        <Image source={{ uri: urlDaApi(caminhoDaFotoDaLoja(codigo, item.id, item.fotoAtualizadaEm, largura)) }} style={estilos.imagem} loading="lazy"
          contentFit="contain" accessibilityLabel={`Foto de ${item.nome}`} onError={() => setFalhou(true)} />
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  quadro: { borderRadius: RAIO_CONTROLE, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  imagem: { width: '100%', height: '100%' },
});
