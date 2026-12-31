import { forwardRef, type Ref } from 'react';
import { View } from 'react-native';
import Svg, { ClipPath, Defs, G, Image as SvgImagem, LinearGradient, Rect, Stop } from 'react-native-svg';

import { ROTULO_DA_PROPORCAO, type Proporcao } from '../../../dominio/cartaoDoTreino';
import { conteudoFalado, type ConteudoDoCartao } from '../../../dominio/conteudoDoCartao';
import { ESTILOS_DO_CARTAO, JANELA_DA_FOTO, type EstiloComArte } from '../../../dominio/estilosDoCartao';
import { alturaDoDesenho, LARGURA } from '../blocosDoCartao';
import { acido } from './acido';
import type { EstiloCarregado, NomeDaArte, PedidoDoEstilo } from './artes';
import type { EstiloDesenhado, Palco } from './estilo';
import { fofoSombrio } from './fofoSombrio';
import { ehDeTreino } from './meio';
import { neonRetro } from './neonRetro';
import { cibersigilismo, deathMetal, neoTribal } from './riscados';

const DESENHOS: Record<EstiloComArte, EstiloDesenhado> = {
  'neon-retro': neonRetro, 'fofo-sombrio': fofoSombrio, acido, cibersigilismo, 'neo-tribal': neoTribal, 'death-metal': deathMetal,
};

export interface PedidoDaImagem { estilo: EstiloComArte; conteudo: ConteudoDoCartao; proporcao: Proporcao; comFoto: boolean }

const palcoDe = ({ conteudo, proporcao, comFoto }: PedidoDaImagem, letras: EstiloCarregado['letras']): Palco => ({
  H: alturaDoDesenho(proporcao), alto: proporcao === '9:16', comFoto, c: conteudo, letras,
});
const nomeDaArte = (p: PedidoDaImagem): NomeDaArte => `${DESENHOS[p.estilo].arte(palcoDe(p, null)).nome}-${p.proporcao === '9:16' ? 'stories' : 'feed'}` as NomeDaArte;

/** O que baixar antes de desenhar: uma imagem e as fontes do estilo. */
export function pedidoDoEstilo(p: PedidoDaImagem): PedidoDoEstilo {
  const { familias, letras } = DESENHOS[p.estilo];
  return { artes: [nomeDaArte(p)], familias, letras: !!letras };
}

/** A foto precisa ser lida por baixo da lista: 58% de preto, como no pacote. */
const ESCURO_DA_LISTA = 0.58;

/**
 * O cartão num dos estilos com arte: a foto (se houver) recortada na janela do estilo, a imagem do estilo por cima e os textos
 * no fim. O mesmo desenho é a prévia e a imagem que sai. Cores e fontes fixas: é uma imagem, não segue o tema.
 */
export const CartaoEstilizado = forwardRef(function CartaoEstilizado(
  { id, largura, carregado, foto, ...pedido }: PedidoDaImagem & { id: string; largura: number; carregado: EstiloCarregado; foto: string | null }, ref: Ref<Svg>,
) {
  const { estilo, conteudo, proporcao } = pedido;
  const { arte, Textos } = DESENHOS[estilo];
  const palco = palcoDe(pedido, carregado.letras);
  const { H, comFoto } = palco;
  const { base, veu } = arte(palco);
  const janela = JANELA_DA_FOTO[estilo][proporcao];
  const quadro = { x: janela.x, y: janela.y, width: janela.largura, height: janela.altura };
  const imagem = carregado.imagens[nomeDaArte(pedido)];
  const nome = ESTILOS_DO_CARTAO.find((e) => e.id === estilo)!.rotulo;
  return (
    <View nativeID={id} accessible accessibilityRole="image"
      accessibilityLabel={`Imagem no estilo ${nome}${comFoto ? ', com a sua foto' : ''}, ${ROTULO_DA_PROPORCAO[proporcao]}: ${conteudoFalado(conteudo)}.`}>
      <Svg ref={ref} width={largura} height={(largura * H) / LARGURA} viewBox={`0 0 ${LARGURA} ${H}`}>
        <Defs>
          <ClipPath id="janela-da-foto"><Rect {...quadro} rx={janela.raio} /></ClipPath>
          {veu ? (
            <LinearGradient id="veu" x1="0" y1="0" x2="0" y2="1">
              {[[0, 0], [0.05, 1], [0.86, 1], [1, 0]].map(([em, quanto]) => <Stop key={em} offset={em} stopColor={veu.cor} stopOpacity={veu.opacidade * quanto!} />)}
            </LinearGradient>
          ) : null}
        </Defs>
        <Rect width={LARGURA} height={H} fill={base} />
        {comFoto && foto ? (
          <G clipPath="url(#janela-da-foto)">
            <SvgImagem {...quadro} href={foto} preserveAspectRatio="xMidYMid slice" />
            {ehDeTreino(conteudo.meio) ? <Rect {...quadro} fill="#000000" fillOpacity={ESCURO_DA_LISTA} /> : null}
          </G>
        ) : null}
        {imagem ? <SvgImagem width={LARGURA} height={H} href={imagem} preserveAspectRatio="none" /> : null}
        {veu ? <Rect y={veu.de} width={LARGURA} height={veu.ate - veu.de} fill="url(#veu)" /> : null}
        <Textos {...palco} />
      </Svg>
    </View>
  );
});
