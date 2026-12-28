import { createContext, useContext, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { larguraMaximaDoConteudo, respiroLateralDaTela } from '../dominio/larguraDoConteudo';
import { useTema } from '../tema/TemaProvider';
import { espaco, faixaDeLargura, LARGURA_MAXIMA, type FaixaDeLargura } from '../tema/tokens';
import { useFundoDaArea } from './fundoDaArea';
import { RolagemComTopo } from './RolagemComTopo';
import { useNoPainelDoTreinador } from './painelDoTreinador';
import { AreaDaTelaContexto } from './useAreaDaTela';
import { useFaixaDeLargura } from './useFaixaDeLargura';

interface Props {
  children: ReactNode;
  /** Rolagem própria (padrão). Telas com lista virtualizada passam `false`. */
  rolar?: boolean;
  /** Largura máxima do conteúdo (720 no aluno); sem teto de 1800 px quando `larguraConteudo` for Automática. No painel do treinador é ignorada: o conteúdo ocupa a área toda (`PainelDoTreinador`). */
  largura?: number;
  bordas?: Edge[];
  /** Conteúdo curto no meio da tela (Entrar em janela alta). */
  centrado?: boolean;
  /** Folga das laterais e do topo; padrão `espaco(2)` (16). Só as telas que pedem respiro maior no PC passam outro valor. */
  folga?: number;
  /** Camada decorativa atrás do conteúdo, na tela toda (o fundo das telas de entrada). Fica por baixo da rolagem. */
  decoracao?: ReactNode;
  /** O "Voltar ao início" só na margem ao lado do conteúdo, nunca por cima dele (`RolagemComTopo.topoSoAoLadoDe`). */
  topoSoAoLado?: boolean;
}

/**
 * A faixa da área de conteúdo como a `Tela` a mede (o que sobra ao lado do menu, antes do recuo lateral): a régua de 4.10
 * para quem decide o layout dentro da tela. Medir por dentro do recuo nunca chegaria à `ultralarga` em 2560 px (o recuo
 * de 48 px tira 96). Fora de uma `Tela`, `compacta`. Com a largura útil junto: `useAreaDaTela`.
 */
export const useFaixaDaTela = (): FaixaDeLargura => useContext(AreaDaTelaContexto).faixa;

/**
 * A faixa da última medida real (0 não conta), ou `null` enquanto a `Tela` não mediu: para quem não pode montar um arranjo e trocar por outro um instante
 * depois (remontaria blocos que leem a API). O `onLayout` da `Tela` pode chegar depois do de um filho.
 */
export const useFaixaMedidaDaTela = (): FaixaDeLargura | null => useContext(AreaDaTelaContexto).faixaMedida;

/**
 * De que lado fica a sobra quando um bloco por dentro da `Tela` tem teto próprio menor que a área: no centro (padrão) ou à
 * direita, com o bloco colado à esquerda. Configurações (06/12) passa `flex-start` com a lista ao lado: o item começa junto
 * da lista, sem faixa vazia entre os dois. Lê quem centraliza um bloco próprio (`TelaDaConsultoria`, assistente da planilha,
 * Aviso para quem sumiu); a própria `Tela` não (o teto de 1800 da "Limitada" continua no centro da área).
 */
export const AlinhamentoDoBlocoContexto = createContext<'center' | 'flex-start'>('center');
export const useAlinhamentoDoBloco = () => useContext(AlinhamentoDoBlocoContexto);

/**
 * Base de toda tela: SafeAreaView do react-native-safe-area-context (o do react-native está obsoleto e quebrou o
 * topo no protótipo), fundo da área (`painel` ao lado do menu no PC, `fundo` no resto) e conteúdo centralizado até a
 * largura configurada (sem teto em Automática, 1800 px em Limitada). Com rolagem própria, mostra o botão
 * "voltar ao início da página" (`RolagemComTopo`).
 */
export function Tela({ children, rolar = true, largura = LARGURA_MAXIMA, bordas = ['top', 'bottom'], centrado, folga, decoracao, topoSoAoLado }: Props) {
  const fundo = useFundoDaArea();
  const { preferencias } = useTema();
  const { faixa, aoMedir } = useFaixaDeLargura();
  const util = useFaixaDeLargura();
  // A última medida real: a tela escondida que meça 0 não volta a "não medi" (desmontaria o que está aberto) nem passa a
  // informar `compacta`, que ao voltar montaria o arranjo errado antes de a `Tela` medir de novo.
  const [faixaMedida, setFaixaMedida] = useState<FaixaDeLargura | null>(null);
  const aoMedirArea = (evento: LayoutChangeEvent) => {
    aoMedir(evento);
    const { width } = evento.nativeEvent.layout;
    if (width > 0) setFaixaMedida(faixaDeLargura(width));
  };
  const larguraUtil = larguraMaximaDoConteudo(largura, preferencias.larguraConteudo, useNoPainelDoTreinador());
  const lateral = respiroLateralDaTela(faixa, folga);
  const preenchimento =
    folga === undefined && lateral === undefined
      ? undefined
      : { ...(folga !== undefined ? { padding: folga } : null), ...(lateral !== undefined ? { paddingHorizontal: lateral } : null) };
  const conteudo = (
    <View onLayout={util.aoMedir} style={[estilos.conteudo, larguraUtil === undefined ? null : { maxWidth: larguraUtil }, !rolar && { flex: 1, minHeight: 0 }]}>
      <AreaDaTelaContexto.Provider value={{ faixa, largura: util.largura, faixaMedida }}>{children}</AreaDaTelaContexto.Provider>
    </View>
  );
  return (
    <SafeAreaView edges={bordas} onLayout={aoMedirArea} style={[estilos.raiz, { backgroundColor: fundo }]}>
      {decoracao}
      {/* Edge-to-edge (Android 15+) ignora o `adjustResize`: sem `padding` aqui o teclado cobria o campo. Se a janela já
          encolher sozinha o KAV não soma nada (mede a sobreposição com o teclado). */}
      <KeyboardAvoidingView style={estilos.raiz} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        {rolar ? (
          <RolagemComTopo preencher topoSoAoLadoDe={topoSoAoLado ? largura : undefined} contentContainerStyle={[estilos.rolagem, preenchimento, centrado && estilos.centrado]}>{conteudo}</RolagemComTopo>
        ) : (
          <View style={[estilos.raiz, estilos.rolagem, preenchimento]}>{conteudo}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  rolagem: { flexGrow: 1, padding: espaco(2) },
  centrado: { justifyContent: 'center' },
  conteudo: { width: '100%', alignSelf: 'center', gap: espaco(3) },
});
