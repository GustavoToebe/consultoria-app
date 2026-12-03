import { X } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { LARGURA_DO_PAINEL_DA_ESCOLHA, VAO_ATE_O_PAINEL } from '../../dominio/painelDeFiltrosDaEscolha';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';

/** Entrada curta, como a do painel lateral da `Folha` (D1 de filtros-laterais); com movimento reduzido nasce no lugar. */
const DURACAO = 180;
const DESLOCAMENTO = 24;
const web = Platform.OS === 'web';

/** O painel entra da direita (deslizando e aparecendo); a saída é imediata, e o foco volta ao botão "Filtros" na hora. */
function useEntradaDaDireita() {
  const reduzido = useMovimentoReduzido();
  const animar = !reduzido;
  const entrada = useSharedValue(animar ? 0 : 1);
  useEffect(() => {
    entrada.set(animar ? withTiming(1, { duration: DURACAO, easing: Easing.out(Easing.cubic) }) : 1);
  }, [animar, entrada]);
  return useAnimatedStyle(() => {
    const t = entrada.get();
    // Na web, transform em repouso vira `[]` (um transform zero cria camada e pintava a folha cortada, ver `ui/Folha`).
    if (web && t === 1) return { opacity: 1, transform: [] };
    return { opacity: t, transform: [{ translateX: (1 - t) * DESLOCAMENTO }] };
  });
}

/** "Filtros" e, com `aoFechar`, o ✕ que fecha só o painel (a folha continua); com `aoLimpar`, o "Limpar filtros" antes dele. */
function Cabecalho({ aoFechar, aoLimpar }: { aoFechar?: () => void; aoLimpar?: () => void }) {
  return (
    <View style={estilos.cabecalho}>
      <Texto variante="bloco" nivel={3} style={estilos.titulo}>Filtros</Texto>
      {aoLimpar ? <Botao rotulo="Limpar filtros" tipo="fantasma" tamanho="pequeno" aoTocar={aoLimpar} /> : null}
      {aoFechar ? <IconeBotao Icone={X} rotulo="Fechar filtros" aoTocar={aoFechar} moldura /> : null}
    </View>
  );
}

/**
 * Painel "Filtros" ao lado da lista (janela ≥ 1440; coluna `aoLado` da `Folha`): 400 px a 24 px da lista, a borda
 * esquerda em `divisor` e a própria rolagem, para o cabeçalho e os filtros ficarem à vista enquanto a lista rola. Fica
 * sempre aberto (sem ✕ e sem o botão "Filtros" na barra, 03/12). Região nomeada ("Filtros de exercícios"). `aoLimpar` some
 * sem filtro ligado.
 */
export function PainelAoLado({ id, rotulo, aoLimpar, children }: {
  id: string; rotulo: string; aoLimpar?: () => void; children: ReactNode;
}) {
  const { cores, bordas } = useTema();
  const entrada = useEntradaDaDireita();
  return (
    <Animated.View nativeID={id} role="region" aria-label={rotulo}
      style={[estilos.aoLado, { borderLeftWidth: bordas.bloco, borderLeftColor: cores.divisor }, entrada]}>
      <View style={[estilos.topoDoLado, { borderBottomColor: cores.divisor }]}>
        <Cabecalho aoLimpar={aoLimpar} />
      </View>
      <ScrollView style={estilos.rolagem} contentContainerStyle={estilos.corpoDoLado} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </Animated.View>
  );
}

/** Cabeçalho do painel por cima da lista (janela de 1024 a 1439): vai na `faixa` da `Folha`, fixo fora da rolagem. */
export function CabecalhoPorCima({ aoFechar }: { aoFechar: () => void }) {
  return <Cabecalho aoFechar={aoFechar} />;
}

/** Corpo do painel por cima da lista: entra da direita; a região que o botão "Filtros" aponta. */
export function CorpoPorCima({ id, rotulo, children }: { id: string; rotulo: string; children: ReactNode }) {
  const entrada = useEntradaDaDireita();
  return <Animated.View nativeID={id} role="region" aria-label={rotulo} style={entrada}>{children}</Animated.View>;
}

const estilos = StyleSheet.create({
  aoLado: { width: LARGURA_DO_PAINEL_DA_ESCOLHA, marginLeft: VAO_ATE_O_PAINEL, minHeight: 0 },
  topoDoLado: { paddingLeft: espaco(2), paddingRight: espaco(1.5), paddingVertical: espaco(1), borderBottomWidth: 1 },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  titulo: { flex: 1 },
  rolagem: { flexShrink: 1, minHeight: 0 },
  // Margem de 16 como o corpo da folha: o miolo de ~367 põe os grupos em duas colunas (≥ 320) e Vídeo e Imagem na mesma
  // linha (precisam de ~358, a largura do celular).
  corpoDoLado: { padding: espaco(2), gap: espaco(3) },
});
