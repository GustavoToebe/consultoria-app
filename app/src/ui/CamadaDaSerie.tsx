import type { ReactElement } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Polygon, Rect, Text as SvgTexto } from 'react-native-svg';

import type { CorDoTipoDeSerie, FormaDoMarcador, MarcadorDoTipo as Marcador } from '../dominio/coresDeSerie';
import { useTema } from '../tema/TemaProvider';
import { fontes, type CorDeIdentificacao } from '../tema/tokens';
import { corDaSerie, LARGURA_DA_FAIXA_DA_SERIE, pinturaDaSerie, type EstadoDaSerie, type PinturaDaSerie } from './pinturaDaSerie';
import { fundoPintado } from './superficiePintada';

/**
 * A cor da série (tipo ou ação, pela preferência "Cor das séries") e a cor do selo do tipo (nula no modo de ação). `cor` é o
 * que sai de `corDoTipoDeSerie` (chave da paleta ou o HEX do treinador, derivado para o tema em uso e o contraste alto).
 */
export function useCorDaSerie(cor: CorDoTipoDeSerie | null | undefined): { cor: string | null; categoria: CorDeIdentificacao | null } {
  const { cores, identificacao, preferencias, variante } = useTema();
  return corDaSerie(preferencias?.corDasSeries ?? 'TIPO', cor, identificacao, cores, variante, preferencias?.contraste === 'ALTO');
}

const LADO_DO_MARCADOR = 18;
/** A forma no quadro de 18 × 18 e a linha de base da letra (no triângulo ela desce para caber). */
const FORMAS: Record<FormaDoMarcador, { forma: (cor: string) => ReactElement; base: number }> = {
  CIRCULO: { forma: (cor) => <Circle cx={9} cy={9} r={9} fill={cor} />, base: 12.5 },
  QUADRADO: { forma: (cor) => <Rect x={1} y={1} width={16} height={16} rx={2} fill={cor} />, base: 12.5 },
  LOSANGO: { forma: (cor) => <Polygon points="9,0 18,9 9,18 0,9" fill={cor} />, base: 12.5 },
  TRIANGULO: { forma: (cor) => <Polygon points="9,0 18,17 0,17" fill={cor} />, base: 15 },
  HEXAGONO: { forma: (cor) => <Polygon points="4.5,1 13.5,1 18,9 13.5,17 4.5,17 0,9" fill={cor} />, base: 12.5 },
  PILULA: { forma: (cor) => <Rect x={0} y={3} width={18} height={12} rx={6} fill={cor} />, base: 12.5 },
};

/**
 * O marcador que não é cor (modo daltônico, `marcadorDoTipoDeSerie`): a forma cheia na cor do tipo com a letra no fundo do
 * selo, ao lado (ou dentro) do selo do tipo. Sem a cor do tipo (modo de ação, papel "Outro"), cinza neutro. Fica escondido do
 * leitor de tela: o nome do tipo já está escrito ao lado.
 */
export function MarcadorDoTipo({ marcador, tom }: { marcador: Marcador; tom: CorDeIdentificacao | null }) {
  const { cores } = useTema();
  const { forma, base } = FORMAS[marcador.forma];
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg width={LADO_DO_MARCADOR} height={LADO_DO_MARCADOR} viewBox="0 0 18 18">
        {forma(tom?.cor ?? cores.textoSuave)}
        <SvgTexto x={9} y={base} textAnchor="middle" fontSize={10} fontFamily={fontes.negrito} fontWeight="bold" fill={tom?.fundo ?? cores.superficie}>
          {marcador.letra}
        </SvgTexto>
      </Svg>
    </View>
  );
}

/** A pintura da série com o tema em uso. */
export function usePinturaDaSerie(cor: string | null, estado: EstadoDaSerie): PinturaDaSerie {
  const { cores, variante, bordas } = useTema();
  return pinturaDaSerie(cor, estado, cores, variante, bordas.item);
}

/** O fundo do cartão pintado (degradê; sem cor, a superfície). O canto do cartão já recorta o fundo, sem `overflow`. */
export function fundoDaSerie(p: PinturaDaSerie, superficie: string): ViewStyle {
  return p.pintada ? fundoPintado(p.pintada) : { backgroundColor: superficie };
}

/**
 * A camada por cima do cartão da série: a faixa reta de 4 px à esquerda e a borda, recortadas pelo canto (`overflow:
 * hidden` só nesta camada, que não corta o anel de foco do conteúdo; nada de `borderLeft` com canto arredondado, que faz a
 * curva estranha). A faixa entra a largura da borda a mais: cobre a borda do lado esquerdo (sem emenda de 1 px) e, na
 * ativa, a borda de ação passa por cima dela e ainda sobram 4 px. Fora do fluxo: o conteúdo não se mexe quando a série
 * vira a da vez. Quem usa põe `raio` igual ao do cartão e o recuo da faixa no conteúdo. `semBorda` = só a faixa (a linha
 * aberta do editor, que tem o destaque de edição).
 */
export function CamadaDaSerie({ pintura: p, ativa, raio, semBorda = false, testID }: {
  pintura: PinturaDaSerie;
  ativa: boolean;
  raio: number;
  semBorda?: boolean;
  testID?: string;
}) {
  const borda = semBorda ? null : <View style={[StyleSheet.absoluteFill, { borderRadius: raio, borderWidth: p.larguraDaBorda, borderColor: p.borda }]} />;
  const faixa = p.faixa ? <View testID={testID ? `${testID}-faixa` : undefined} style={[estilos.faixa, { width: LARGURA_DA_FAIXA_DA_SERIE + (semBorda ? 0 : p.larguraDaBorda), backgroundColor: p.faixa }]} /> : null;
  if (!borda && !faixa) return null;
  return (
    <View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill, estilos.camada, { borderRadius: raio }]}>
      {ativa ? <>{faixa}{borda}</> : <>{borda}{faixa}</>}
    </View>
  );
}

const estilos = StyleSheet.create({
  camada: { overflow: 'hidden' },
  faixa: { position: 'absolute', left: 0, top: 0, bottom: 0 },
});
