import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { respiroLateralDaTela } from '../../../dominio/larguraDoConteudo';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, faixaDeLargura } from '../../../tema/tokens';
import { useFundoDaArea } from '../../../ui/fundoDaArea';
import { RolagemComTopo } from '../../../ui/RolagemComTopo';
import { useRegistroDoRodapeFixo } from '../../../ui/rodapeFixoDaPagina';
import { useAlinhamentoDoBloco } from '../../../ui/Tela';
import { useFaixaDeLargura } from '../../../ui/useFaixaDeLargura';
import { cabecalhoUnico } from '../../plano/TelaDoEditor';

/**
 * Teto da largura útil do assistente (30/11): o título, as etapas, o conteúdo e os botões do rodapé ficam nas mesmas bordas,
 * centralizados; as faixas de cima e de baixo continuam na largura inteira. Em 1920 e 2560 as linhas não esticam até
 * ficarem ilegíveis (cartão de 1770 px, botão a 2000 px do título); até 1366 de janela não muda nada.
 */
export const LARGURA_DO_ASSISTENTE = 1280;

/** `position: sticky` existe no react-native-web (CSS), mas não no tipo do React Native. */
const GRUDADA = { position: 'sticky', top: 0, zIndex: 2 } as unknown as ViewStyle;
// Fora da rolagem o `sticky` não move nada: só deixa o rodapé visível ao aviso (`topoDoRodapeFixo` procura `fixed`/`sticky`).
const VISIVEL_AO_AVISO = { position: 'sticky', bottom: 0 } as unknown as ViewStyle;

/**
 * Moldura da planilha completa em tela inteira (30/11): uma coluna com a faixa de cima (título e etapas), a rolagem e o
 * rodapé, as duas faixas FORA da rolagem. Existe porque o rodapé `sticky` da `TelaDoEditor` vive dentro do conteúdo: com
 * pouco conteúdo ele parava no fim do conteúdo (em 2560 sobravam até 836 px abaixo dele), era vidro (o campo de busca
 * aparecia atrás) e nenhuma faixa dentro da rolagem cobre a calha da barra de rolagem. Aqui o rodapé encosta sempre no fim
 * da janela, as faixas são opacas (a cor sólida do vidro dos editores, a mesma família) e o conteúdo rola entre elas, sem
 * nada escondido atrás. A calha medida (largura da raiz menos a da área rolável) entra no recuo direito das faixas, para os
 * botões ficarem na mesma borda do conteúdo.
 * - Web a partir do menu lateral (`cabecalhoUnico`): título e etapas na faixa de cima.
 * - Web estreita: o título rola e as etapas grudam no topo da rolagem (faixa opaca), como antes.
 * - Celular nativo: as etapas na faixa de cima e o título na rolagem (sem `sticky`); o rodapé publica onde está para o aviso.
 */
export function MolduraDoAssistente({ cabecalho, etapas, rodape, children }: {
  cabecalho: ReactNode;
  etapas: ReactNode;
  rodape: ReactNode;
  children: ReactNode;
}) {
  const { cores, stndrd } = useTema();
  const fundo = useFundoDaArea();
  const janela = useWindowDimensions().width;
  const web = Platform.OS === 'web';
  const { largura: larguraDaRaiz, faixa, aoMedir } = useFaixaDeLargura();
  const [larguraDaArea, setLarguraDaArea] = useState(0);
  const recuo = respiroLateralDaTela(larguraDaRaiz > 0 ? faixa : faixaDeLargura(janela)) ?? espaco(2);
  const calha = web && larguraDaRaiz > 0 && larguraDaArea > 0 ? Math.max(0, Math.round(larguraDaRaiz - larguraDaArea)) : 0;
  const cabecalhoNaFaixa = cabecalhoUnico(janela, web);
  const etapasGrudadas = web && !cabecalhoNaFaixa;
  const faixaOpaca = { backgroundColor: stndrd.glass.cor, borderColor: cores.borda };
  const recuoDaFaixa = { paddingLeft: recuo, paddingRight: recuo + calha };
  const alinhamento = useAlinhamentoDoBloco();
  const coluna = [estilos.coluna, { alignSelf: alinhamento }];
  return (
    <SafeAreaView edges={['top']} style={[estilos.raiz, { backgroundColor: fundo }]} onLayout={aoMedir}>
      <KeyboardAvoidingView style={estilos.raiz} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {etapasGrudadas ? null : (
          // Por cima da rolagem: o balão do ⓘ do título abre para baixo e passa sobre o conteúdo.
          <View style={[estilos.faixaDeCima, faixaOpaca, recuoDaFaixa]}>
            <View style={[coluna, estilos.topo]}>
              {cabecalhoNaFaixa ? cabecalho : null}
              {etapas}
            </View>
          </View>
        )}
        <RolagemComTopo preencher contentContainerStyle={estilos.rolagem}>
          <View testID="area-do-assistente" onLayout={(e) => setLarguraDaArea(e.nativeEvent.layout.width)} style={[estilos.area, { paddingHorizontal: recuo }]}>
            <View style={[coluna, estilos.conteudo]}>
              {cabecalhoNaFaixa ? null : cabecalho}
              {etapasGrudadas ? (
                <View style={[GRUDADA, estilos.etapasGrudadas, faixaOpaca, { marginHorizontal: -recuo, paddingHorizontal: recuo }]}>{etapas}</View>
              ) : null}
              {children}
            </View>
          </View>
        </RolagemComTopo>
        <RodapeDaMoldura estilo={[estilos.rodape, faixaOpaca, recuoDaFaixa, web ? VISIVEL_AO_AVISO : null]}>{rodape}</RodapeDaMoldura>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** O rodapé fixo. No celular publica onde está (`useRegistroDoRodapeFixo`) e o aviso sobe acima dele; na web o aviso o acha pelo DOM. */
function RodapeDaMoldura({ estilo, children }: { estilo: StyleProp<ViewStyle>; children: ReactNode }) {
  const { ref, onLayout } = useRegistroDoRodapeFixo();
  const nativo = Platform.OS !== 'web';
  const alinhamento = useAlinhamentoDoBloco();
  return (
    <View testID="rodape-do-assistente" ref={nativo ? ref : undefined} onLayout={nativo ? onLayout : undefined} style={estilo}>
      <View style={[estilos.coluna, { alignSelf: alinhamento }]}>{children}</View>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  // Centrada; em Configurações, colada à lista (`useAlinhamentoDoBloco`, 06/12).
  coluna: { width: '100%', maxWidth: LARGURA_DO_ASSISTENTE },
  faixaDeCima: { zIndex: 2, paddingTop: espaco(2), paddingBottom: espaco(1), borderBottomWidth: 1 },
  topo: { gap: espaco(1) },
  rolagem: { flexGrow: 1 },
  area: { flexGrow: 1, paddingVertical: espaco(3) },
  conteudo: { gap: espaco(3) },
  // A 12 px do título (o vão da coluna é 24), como a barra grudada dos editores.
  etapasGrudadas: { paddingVertical: espaco(1), borderBottomWidth: 1, marginTop: -espaco(1.5) },
  rodape: { paddingVertical: espaco(1.5), borderTopWidth: 1 },
});
