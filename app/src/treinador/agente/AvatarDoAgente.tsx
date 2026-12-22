import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { urlDaApi } from '../../api/cliente';
import { baixarAvatarDoAgente } from '../../api/rotas';
import type { IdentidadeDoAgente } from '../../api/tipos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { useEnderecoDoBlob } from '../../ui/ImagemProtegida';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';

/** O desenho de cada forma na caixa de 24, na cor do texto sobre a marca. */
function Forma({ estilo, cor }: { estilo: IdentidadeDoAgente['estiloAvatar']; cor: string }) {
  const traco = { stroke: cor, strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;
  switch (estilo) {
    case 'PRISMA': return <><Path d="M12 5 18.5 17h-13z" {...traco} /><Path d="M12 5v12" {...traco} /></>;
    case 'PULSO': return <Path d="M5 12h3l2-5 4 10 2-5h3" {...traco} />;
    case 'ESCUDO': return <><Path d="M12 5l6 2v5c0 3.5-2.5 6-6 7.5C8.5 18 6 15.5 6 12V7z" {...traco} /><Path d="M9.5 12l2 2 3.25-3.5" {...traco} /></>;
    default: return <><Circle cx={12} cy={12} r={3} fill={cor} /><Circle cx={12} cy={12} r={6.5} {...traco} /></>;
  }
}

/**
 * O rosto do assistente: uma forma na cor da marca da consultoria, a logo dela ou a imagem que ela enviou (bytes pela API,
 * com token). Decorativo: o nome vai ao lado ou no botão. `trabalhando`: respira enquanto o pedido está no servidor (parado
 * com movimento reduzido).
 */
export function AvatarDoAgente({ identidade, tamanho = 28, trabalhando = false }: { identidade: IdentidadeDoAgente; tamanho?: number; trabalhando?: boolean }) {
  const { marca, sobreMarca, cores } = useTema();
  const { marca: consultoria } = useSessao();
  const reduzido = useMovimentoReduzido();
  const propria = identidade.estiloAvatar === 'AVATAR_PROPRIO' && identidade.temAvatarProprio;
  // A chave leva a versão: trocar a imagem nas Configurações troca aqui na hora.
  const imagem = useCarregarDaSessao(propria ? `agente-avatar:${identidade.versao ?? 0}` : null, () => baixarAvatarDoAgente(), { validade: Number.POSITIVE_INFINITY });
  const { endereco } = useEnderecoDoBlob(propria ? imagem.dados : undefined);
  const figura = propria ? endereco : identidade.estiloAvatar === 'LOGO_CONSULTORIA' && consultoria?.logoUrl ? urlDaApi(consultoria.logoUrl) : undefined;

  const respiro = useSharedValue(1);
  const anima = trabalhando && !reduzido;
  useEffect(() => {
    if (!anima) return undefined;
    respiro.set(withRepeat(withTiming(0.82, { duration: 700 }), -1, true));
    return () => {
      cancelAnimation(respiro);
      respiro.set(1);
    };
  }, [anima, respiro]);
  const estilo = useAnimatedStyle(() => ({ transform: [{ scale: respiro.get() }] }));

  return (
    <Animated.View aria-hidden importantForAccessibility="no-hide-descendants" testID={`avatar-do-agente-${identidade.estiloAvatar}`}
      style={[estilos.disco, { width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: figura ? cores.superficie : marca }, figura ? { borderWidth: 1, borderColor: cores.divisor } : null, estilo]}>
      {figura
        ? <Image source={{ uri: figura }} style={StyleSheet.absoluteFill} contentFit={propria ? 'cover' : 'contain'} />
        : <View><Svg width={tamanho} height={tamanho} viewBox="0 0 24 24"><Forma estilo={identidade.estiloAvatar} cor={sobreMarca} /></Svg></View>}
    </Animated.View>
  );
}

const estilos = StyleSheet.create({ disco: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexShrink: 0 } });
