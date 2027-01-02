import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { espaco, LARGURA_FOLHA_LARGA, LARGURA_MENU_LATERAL } from '../../../tema/tokens';
import { Folha } from '../../../ui/Folha';
import { IndicadorDeEtapas, modoDasEtapas } from '../../../ui/IndicadorDeEtapas';
import { RolagemComTopo } from '../../../ui/RolagemComTopo';

export type PassoDoTrazer = 'origem' | 'conferir' | 'pronto';
const PASSOS = [{ etapa: 'origem', rotulo: 'Origem' }, { etapa: 'conferir', rotulo: 'Conferir' }, { etapa: 'pronto', rotulo: 'Pronto' }] as const;

/**
 * A janela "Trazer pronto": as três etapas, o miolo e o rodapé. O que há em cada passo é de quem usa (`FolhaTrazerPronto`, dos
 * editores, e `FolhaTrazerAlimentos`, da biblioteca).
 *
 * No PC a janela tem uma altura só, nas duas abas e nos três passos: o miolo é fixo (`ALTURA_DO_MIOLO`, até o que cabe na
 * tela) e o que passa rola dentro dele. No celular a folha já ocupa a tela inteira e rola com o rodapé fixo.
 */
export function JanelaDoTrazer({ titulo, passo, aoAbrirPasso, rodape, status, aoFechar, porCima, children }: {
  titulo: string;
  passo: PassoDoTrazer;
  aoAbrirPasso: (passo: PassoDoTrazer) => void;
  rodape: ReactNode;
  /** À esquerda, na linha dos botões. */
  status: ReactNode;
  aoFechar: () => void;
  /** Folhas e avisos por cima desta. */
  porCima?: ReactNode;
  children: ReactNode;
}) {
  const janela = useWindowDimensions();
  // O mesmo corte da `Folha`: daqui para cima ela é centralizada, na altura do conteúdo.
  const noCentro = janela.width >= LARGURA_MENU_LATERAL;
  const [largura, setLargura] = useState(0);
  // O passo novo recebe o foco (o botão que o abriu sumiu do rodapé) e o leitor de tela diz onde a pessoa está.
  const corpo = useRef<View>(null);
  const passoFocado = useRef<PassoDoTrazer>('origem');
  useEffect(() => {
    if (passoFocado.current === passo) return;
    passoFocado.current = passo;
    if (Platform.OS === 'web') (corpo.current as unknown as HTMLElement | null)?.focus?.();
  }, [passo]);

  return (
    <Folha visivel titulo={titulo} largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular aoFechar={aoFechar} rodape={rodape} statusDoRodape={status}
      faixa={(
        <View onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))}>
          <IndicadorDeEtapas etapas={PASSOS} atual={passo} modo={modoDasEtapas(largura, true)} rotuloDaLista="Etapas do Trazer pronto" aoAbrir={aoAbrirPasso} />
        </View>
      )}>
      <View ref={corpo} role="group" aria-label={`Etapa ${PASSOS.find((p) => p.etapa === passo)?.rotulo}`} tabIndex={-1}
        style={[noCentro ? [estilos.miolo, alturaDoMiolo(janela.height)] : estilos.corpo, SEM_ANEL]}>
        {noCentro ? <RolagemComTopo key={passo} preencher reservarBarra contentContainerStyle={estilos.dentroDoMiolo}>{children}</RolagemComTopo> : children}
      </View>
      {porCima}
    </Folha>
  );
}

/** O corpo só recebe foco pelo código (troca de passo): sem anel, como o título das telas, e sem rolar para fora o respiro do topo. */
const SEM_ANEL = Platform.OS === 'web' ? ({ outlineWidth: 0, scrollMarginTop: espaco(2) } as unknown as ViewStyle) : null;

/** O miolo da janela no PC: as abas, a entrada, a lista e o aviso cabem sem rolar. */
const ALTURA_DO_MIOLO = 570;
/** O que a `Folha` põe em volta dele: título, etapas e rodapé. Ela vai até 90% da janela. */
const EM_VOLTA_DO_MIOLO = 200;
/** Na web, no CSS (a janela redimensionada não espera o React); no tablet, pela janela. */
const alturaDoMiolo = (janela: number) => (Platform.OS === 'web'
  ? { height: `min(${ALTURA_DO_MIOLO}px, calc(90vh - ${EM_VOLTA_DO_MIOLO}px))` } as unknown as ViewStyle
  : { height: Math.min(ALTURA_DO_MIOLO, janela * 0.9 - EM_VOLTA_DO_MIOLO) });

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  // A margem anula o recuo da `Folha`: a barra de rolagem fica na borda da janela e o recuo passa para dentro.
  miolo: { margin: -espaco(2) },
  dentroDoMiolo: { flexGrow: 1, gap: espaco(2), padding: espaco(2) },
});
