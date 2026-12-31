import { forwardRef, type Ref } from 'react';
import { View } from 'react-native';
import Svg, { Defs, G, Image as SvgImagem, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { textoQueCabe } from '../../../dominio/cartaoDoTreino';
import { textosDoCartaoDaPatente } from '../../../dominio/comemoracaoDaPatente';
import { raiosDeLuz } from '../../../dominio/desenhoDaPatente';
import type { PatenteDoAluno } from '../../../api/gamificacaoTipos';
import { ESCURO, LUZ_DA_PATENTE, PEDRA_DA_PATENTE } from '../../../tema/tokens';
import { DesenhoComEnfeites, tonsDaPatente } from '../../../ui/EnfeitesDaPatente';
import { useIdDaTinta } from '../../../ui/Patente';
import { coluna, consultoriaNoCartao, LARGURA, MARGEM, rodapeOvertraining, texto, UTIL, VERMELHO } from '../../cartao/blocosDoCartao';

/** `id` de quem envolve o cartão: na web a imagem sai do `<svg>` dentro dele. */
export const ID_DO_CARTAO_DA_PATENTE = 'cartao-da-patente';
const ALTURA = 640;
const LADO_DA_ARTE = 304;
const CENTRO = { x: LARGURA / 2, y: 268 };

export interface DadosDoCartaoDaPatente {
  patente: PatenteDoAluno;
  /** A arte do estilo do aluno, pronta para a exportação; sem ela, o elo sai no Lapidado. */
  imagem?: number | string;
  primeiroNome: string;
  nomeDaConsultoria: string;
  corPrimaria: string | null;
  logo: string | null;
  via: boolean;
}

/**
 * O cartão da patente nova para os Stories (9:16), no mesmo desenho do cartão do treino: a consultoria em cima, a patente
 * com os enfeites, "Ana chegou à" e o nome. Só o primeiro nome e a patente: nada de treino, peso ou saúde. Fica montado
 * atrás do fundo da comemoração, porque a imagem do celular sai do `Svg` desenhado.
 */
export const CartaoDaPatenteNova = forwardRef(function CartaoDaPatenteNova({ dados, largura }: { dados: DadosDoCartaoDaPatente; largura: number }, ref: Ref<Svg>) {
  const id = useIdDaTinta();
  const { patente, primeiroNome } = dados;
  const { codigo } = patente;
  const [luz, pedra] = [LUZ_DA_PATENTE[codigo], PEDRA_DA_PATENTE[codigo]];
  const { antes, nome } = textosDoCartaoDaPatente(patente, primeiroNome);
  const noMeio = { x: CENTRO.x, ancora: 'middle' } as const;
  const [linhaDeCima, titulo] = [textoQueCabe(antes, UTIL, 20, 400, 1), textoQueCabe(nome, UTIL, 54, 800, 1)];
  const textos = coluna(4, [
    ...linhaDeCima.linhas.map((l) => texto(l, { tamanho: linhaDeCima.fonte, cor: ESCURO.textoSuave, ...noMeio })),
    ...titulo.linhas.map((l) => texto(l, { tamanho: titulo.fonte, peso: 800, cor: ESCURO.texto, ...noMeio })),
  ]);
  const rodape = rodapeOvertraining({ cor: ESCURO.texto, corDoSimbolo: VERMELHO });
  return (
    <View nativeID={ID_DO_CARTAO_DA_PATENTE} aria-hidden importantForAccessibility="no-hide-descendants">
      <Svg ref={ref} width={largura} height={(largura * ALTURA) / LARGURA} viewBox={`0 0 ${LARGURA} ${ALTURA}`}>
        <Defs>
          {([['halo', pedra, 0.62], ['raios', luz, 0.34]] as const).map(([nomeDaLuz, cor, opacidade]) => (
            <RadialGradient key={nomeDaLuz} id={`${id}${nomeDaLuz}`} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={330} fx={0} fy={0}>
              <Stop offset={0} stopColor={cor} stopOpacity={opacidade} />
              <Stop offset={1} stopColor={cor} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        <Rect width={LARGURA} height={ALTURA} fill={ESCURO.fundo} />
        <G transform={`translate(${CENTRO.x} ${CENTRO.y})`}>
          <Rect x={-CENTRO.x} y={-CENTRO.y} width={LARGURA} height={ALTURA} fill={`url(#${id}halo)`} />
          <Path d={raiosDeLuz(codigo, 330)} fill={`url(#${id}raios)`} />
          {dados.imagem
            ? <SvgImagem x={-LADO_DA_ARTE / 2} y={-LADO_DA_ARTE / 2} width={LADO_DA_ARTE} height={LADO_DA_ARTE} href={dados.imagem} />
            : <G transform="scale(1.45)"><DesenhoComEnfeites patente={patente} tons={tonsDaPatente(codigo, 'ESCURO')} /></G>}
        </G>
        {consultoriaNoCartao({ nome: dados.nomeDaConsultoria, logo: dados.logo, corPrimaria: dados.corPrimaria, cor: ESCURO.texto, grande: true }).desenhar(MARGEM)}
        {textos.desenhar(430)}
        {dados.via ? rodape.desenhar(ALTURA - MARGEM - rodape.altura) : null}
      </Svg>
    </View>
  );
});
