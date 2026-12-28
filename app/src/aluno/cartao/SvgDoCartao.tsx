import { forwardRef, Fragment } from 'react';
import { View } from 'react-native';
import Svg, { Defs, Image as SvgImagem, LinearGradient, Rect, Stop } from 'react-native-svg';

import { coresDoFundo, type FundoDoCartao, type Proporcao } from '../../dominio/cartaoDoTreino';
import { alturaDoDesenho, LARGURA, type Parada, type Parte } from './blocosDoCartao';

/**
 * O `<svg>` de um cartão de compartilhar: o fundo (cor, foto escurecida em cima e embaixo ou nada, no transparente) e as
 * partes já posicionadas. Na web a imagem sai do `<svg>` dentro de `id`: nada que seja só da tela (o quadriculado do
 * transparente) pode morar aqui.
 */
export const SvgDoCartao = forwardRef<Svg, {
  id: string; rotulo: string; fundo: FundoDoCartao; corPrimaria: string | null; foto: string | null; largura: number; proporcao: Proporcao;
  partes: readonly Parte[]; emCima: readonly Parada[]; embaixo: readonly Parada[];
}>(function SvgDoCartao({ id, rotulo, fundo, corPrimaria, foto, largura, proporcao, partes, emCima, embaixo }, ref) {
  const H = alturaDoDesenho(proporcao);
  const degrades: [string, readonly Parada[]][] = [['escuro-em-cima', emCima], ['escuro-embaixo', embaixo]];
  return (
    <View nativeID={id} accessible accessibilityRole="image" accessibilityLabel={rotulo}>
      <Svg ref={ref} width={largura} height={(largura * H) / LARGURA} viewBox={`0 0 ${LARGURA} ${H}`}>
        {fundo === 'transparente' ? null : <Rect x={0} y={0} width={LARGURA} height={H} fill={coresDoFundo(fundo, corPrimaria).fundo} />}
        {fundo === 'foto' && foto ? (
          <>
            <Defs>
              {degrades.map(([chave, paradas]) => (
                <LinearGradient key={chave} id={chave} x1="0" y1="0" x2="0" y2="1">
                  {paradas.map(([y, opacidade]) => <Stop key={y} offset={Math.max(0, y / H)} stopColor="#000000" stopOpacity={opacidade} />)}
                </LinearGradient>
              ))}
            </Defs>
            <SvgImagem x={0} y={0} width={LARGURA} height={H} href={foto} preserveAspectRatio="xMidYMid slice" />
            {degrades.map(([chave]) => <Rect key={chave} x={0} y={0} width={LARGURA} height={H} fill={`url(#${chave})`} />)}
          </>
        ) : null}
        {partes.map(({ y, bloco }, i) => <Fragment key={i}>{bloco.desenhar(y)}</Fragment>)}
      </Svg>
    </View>
  );
});
