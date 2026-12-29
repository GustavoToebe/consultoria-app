import { forwardRef, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

/** O texto inteiro na dica do mouse, para quando a linha corta (o react-native-web não repassa `title`; vai direto no elemento). */
const comDica = (texto: string) => (el: View | null) => {
  if (Platform.OS === 'web' && el && 'setAttribute' in el && typeof el.setAttribute === 'function') el.setAttribute('title', texto);
};

/**
 * Faixa de título dos blocos do painel, SEMPRE em uma linha: o título, a linha pequena ao lado dele ("Últimos 7 dias"), o
 * `meio` e as ações à direita. Faltando largura, a descrição corta antes do título, os dois com "…" e o texto inteiro na
 * dica; nada desce para uma segunda linha. Por isso todas as faixas têm a mesma altura só por estilo: não medir nem igualar
 * altura em JS aqui (22/12: a medida guardada por linha da grade deixava ~60 px vazios sob o título; guarda em
 * `e2e/cabecalho-dos-cartoes-do-inicio.spec.ts`). `ref`: o passeio aponta para a faixa dos Primeiros passos.
 */
export const FaixaDoPainel = forwardRef<View, { titulo: string; descricao?: string | null; acoes?: ReactNode; meio?: ReactNode; antes?: ReactNode }>(
  function FaixaDoPainel({ titulo, descricao, acoes, meio, antes }, ref) {
    const { cores, bordas } = useTema();
    const { width } = useWindowDimensions();
    const recuo = espaco(width >= LARGURA_MENU_LATERAL ? 2.5 : 2);
    return (
      <View ref={ref} collapsable={false}
        style={[estilos.faixa, { backgroundColor: cores.superficie, borderBottomColor: cores.divisor, borderBottomWidth: bordas.bloco, paddingHorizontal: recuo }]}>
        {antes ?? null}
        <View style={estilos.textos}>
          <View ref={comDica(titulo)} style={estilos.titulo}><Texto variante="bloco" nivel={2} numberOfLines={1}>{titulo}</Texto></View>
          {descricao ? <View ref={comDica(descricao)} style={estilos.descricao}><Texto variante="pequeno" numberOfLines={1} cor={cores.textoSuave}>{descricao}</Texto></View> : null}
        </View>
        {meio ?? null}
        {acoes ? <View style={estilos.acoes}>{acoes}</View> : null}
      </View>
    );
  },
);

const estilos = StyleSheet.create({
  // A altura sai do conteúdo: a dos ícones (44) mais o recuo, com ou sem ações.
  faixa: { flexDirection: 'row', alignItems: 'center', columnGap: espaco(1), paddingVertical: espaco(1), minHeight: ALVO_TOQUE + 2 * espaco(1) },
  textos: { flexDirection: 'row', alignItems: 'baseline', columnGap: espaco(1), flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  // O título só corta quando sozinho já não cabe: quem encolhe é a descrição (com `flexShrink` nos dois, uma fração de pixel já punha "…" nele).
  titulo: { flexShrink: 0, maxWidth: '100%' },
  descricao: { flexShrink: 1, minWidth: 0 },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 0 },
});
