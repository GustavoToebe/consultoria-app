import { Image } from 'expo-image';
import { useId, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, G, Path, RadialGradient, Rect, Stop, Text as SvgTexto } from 'react-native-svg';

import { ajustarTexto, DESFOQUE_DA_ARTE, SOMBRA_DO_DESFOQUE, type Arte, type BrilhoDaArte, type ElementoDaArte, type FonteDaArte, type Retangulo, type TextoDaArte } from '../dominio/arte';
import { FAMILIA_SERIFADA, useFamiliaCarregada } from '../tema/fontesDaMarca';
import { fontes } from '../tema/tokens';
import { FAMILIAS } from '../ui/MarcaTitulo';

const FAMILIAS_DA_ARTE: Record<FonteDaArte, string> = { ...FAMILIAS, TEXTO: fontes.semi, TEXTO_LEVE: fontes.normal, SERIFADA: FAMILIA_SERIFADA };

/** Lugar de uma foto na tela, já na escala; o canto e o preto de fundo são os do arquivo. */
export interface LugarNaTela {
  left: number;
  top: number;
  width: number;
  height: number;
  borderRadius: number;
  backgroundColor: string;
}

/**
 * Prévia de uma `Arte` (`dominio/arte`) na escala da tela: o mesmo desenho que o servidor faz no JPEG (`RenderizadorDeArte`),
 * elemento por elemento. Não sabe de aluno, de comparação nem de rota: quem usa monta a arte e desenha cada foto em `foto`.
 * As cores são as do arquivo, não as do tema.
 */
export function PreviaDaArte({ arte, largura, nome, logoUrl, aoMedirLogo, foto, desfocada }: {
  arte: Arte;
  /** Largura na tela; a altura segue a proporção. */
  largura: number;
  /** Nome do grupo para o leitor de tela, com o que está escrito na imagem. */
  nome: string;
  logoUrl: string | null;
  /** Medidas naturais da logo, para a arte que depende delas (a logo por cima das fotos). */
  aoMedirLogo?: (largura: number, altura: number) => void;
  foto: (indice: number, lugar: LugarNaTela, noArquivo: Retangulo) => ReactNode;
  /** A foto do fundo desfocado, num lugar do tamanho dado e que o corta; `raio` é o do desfoque na escala da tela. */
  desfocada?: (indice: number, lugar: { largura: number; altura: number; raio: number }) => ReactNode;
}) {
  const escala = largura / arte.largura;
  const altura = Math.round(arte.altura * escala);
  const naTela = (r: Retangulo) => ({
    left: Math.round(r.x * escala), top: Math.round(r.y * escala), width: Math.round(r.largura * escala), height: Math.round(r.altura * escala),
  });
  return (
    <View role="group" accessibilityLabel={nome} style={[estilos.quadro, { width: largura, height: altura, backgroundColor: arte.fundo }]}>
      {arte.elementos.map((e, i) => {
        if (e.tipo === 'halo') {
          return <Halo key={i} lugar={e.lugar} cor={e.cor} opacidade={e.opacidade / 100} largura={largura} altura={altura} proporcao={`0 0 ${arte.largura} ${arte.altura}`} />;
        }
        if (e.tipo === 'foto') {
          return foto(e.indice, { ...naTela(e.lugar), borderRadius: e.raio * escala, backgroundColor: '#000' }, e.lugar);
        }
        if (e.tipo === 'desfoque') {
          const lugar = naTela(e.lugar);
          return (
            <View key="desfoque" testID="fundo-desfocado" pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.absoluto, estilos.recorte, lugar]}>
              {desfocada?.(e.indice, { largura: lugar.width, altura: lugar.height, raio: DESFOQUE_DA_ARTE * escala })}
              <View style={[StyleSheet.absoluteFill, { backgroundColor: SOMBRA_DO_DESFOQUE }]} />
            </View>
          );
        }
        if (e.tipo === 'forma') {
          if (e.raio > 0) {
            // No SVG, uma forma dentro da outra (o contorno do botão) guarda a borda igual dos quatro lados; arredondar o pixel comeria um deles.
            const { x, y, largura: w, altura: h } = e.lugar;
            return (
              <View key={i} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
                <Svg width={largura} height={altura} viewBox={`0 0 ${arte.largura} ${arte.altura}`}><Rect x={x} y={y} width={w} height={h} rx={Math.min(e.raio, w / 2, h / 2)} fill={e.cor} /></Svg>
              </View>
            );
          }
          const lugar = naTela(e.lugar);
          // Fio fino não some na miniatura.
          const tamanho = { width: Math.max(1, lugar.width), height: Math.max(1, lugar.height) };
          return <View key={i} pointerEvents="none" style={[estilos.absoluto, lugar, tamanho, { backgroundColor: e.cor }]} />;
        }
        if (e.tipo === 'logo') {
          return logoUrl ? (
            <Image key={i} source={{ uri: logoUrl }} contentFit="contain" contentPosition={e.alinhar === 'ESQUERDA' ? 'left' : e.alinhar === 'DIREITA' ? 'right' : 'center'} accessibilityLabel="Logo da consultoria" pointerEvents="none"
              onLoad={({ source }) => { if (source.width > 0 && source.height > 0) aoMedirLogo?.(source.width, source.height); }}
              style={[estilos.absoluto, naTela(e.lugar)]} />
          ) : null;
        }
        if (e.tipo === 'traco') {
          return <Traco key={i} traco={e} largura={largura} altura={altura} proporcao={`0 0 ${arte.largura} ${arte.altura}`} />;
        }
        const texto = ajustarTexto(e);
        return (
          <LinhasDeTexto key={i} fonte={e.fonte} cor={e.cor} brilho={e.brilho} tamanho={texto.tamanho} linhas={texto.linhas} {...ancora(e)}
            largura={largura} altura={altura} proporcao={`0 0 ${arte.largura} ${arte.altura}`} />
        );
      })}
    </View>
  );
}

/** As paradas do degradê são as do arquivo (`RenderizadorDeArte.desenharHalo`): cheio no meio, 40% disso na metade do caminho. */
function Halo({ lugar, cor, opacidade, largura, altura, proporcao }: { lugar: Retangulo; cor: string; opacidade: number; largura: number; altura: number; proporcao: string }) {
  // Várias prévias na mesma página: cada uma com o seu degradê. Os ":" do `useId` não valem em `url(#...)`.
  const id = `halo-${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  return (
    <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Svg width={largura} height={altura} viewBox={proporcao}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={cor} stopOpacity={opacidade} />
            <Stop offset="0.5" stopColor={cor} stopOpacity={opacidade * 0.4} />
            <Stop offset="1" stopColor={cor} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={lugar.x} y={lugar.y} width={lugar.largura} height={lugar.altura} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** O mesmo caminho do arquivo (`RenderizadorDeArte.tracar`): os contornos do brilho do mais largo ao mais fino e o traço por cima. */
function Traco({ traco, largura, altura, proporcao }: { traco: Extract<ElementoDaArte, { tipo: 'traco' }>; largura: number; altura: number; proporcao: string }) {
  const { lugar, pontos, cor, espessura, cheio, brilho } = traco;
  const caminho = `${pontos.map((p, i) => `${i ? 'L' : 'M'}${lugar.x + p.x} ${lugar.y + p.y}`).join(' ')}${cheio ? ' Z' : ''}`;
  const redondo = { strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
  return (
    <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Svg width={largura} height={altura} viewBox={proporcao}>
        {brilho ? Array.from({ length: brilho.camadas }, (_, i) => (
          <Path key={i} d={caminho} fill="none" stroke={brilho.cor} strokeOpacity={brilho.opacidade / 100} strokeWidth={espessura + (2 * brilho.raio * (brilho.camadas - i)) / brilho.camadas} {...redondo} />
        )) : null}
        <Path d={caminho} fill={cheio ? cor : 'none'} stroke={cor} strokeWidth={espessura} {...redondo} />
      </Svg>
    </View>
  );
}

/** De onde as linhas saem: o mesmo `alinhar` do arquivo (`RenderizadorDeArte`). */
function ancora({ lugar, alinhar }: TextoDaArte): { x: number; ancorado: 'start' | 'middle' | 'end' } {
  if (alinhar === 'ESQUERDA') return { x: lugar.x, ancorado: 'start' };
  if (alinhar === 'DIREITA') return { x: lugar.x + lugar.largura, ancorado: 'end' };
  return { x: lugar.x + lugar.largura / 2, ancorado: 'middle' };
}

/** Sem isto o Chromium no Linux mede a letra no tamanho da tela e arredonda cada avanço: o texto sai com outra largura que a do arquivo. */
const MEDIDA_DO_ARQUIVO = { textRendering: 'geometricPrecision' };

/** As linhas na linha de base do arquivo (SVG: o `Text` do React Native não deixa escolher a base). O `nome` do grupo já as lê. */
function LinhasDeTexto({ fonte, cor, brilho, tamanho, linhas, x, ancorado, largura, altura, proporcao }: {
  fonte: FonteDaArte; cor: string; brilho?: BrilhoDaArte; tamanho: number; linhas: { texto: string; base: number }[]; x: number; ancorado: 'start' | 'middle' | 'end'; largura: number; altura: number; proporcao: string;
}) {
  const familia = useFamiliaCarregada(FAMILIAS_DA_ARTE[fonte]);
  const escrever = (traco: object) => linhas.map((linha, i) => (
    <SvgTexto key={i} x={x} y={linha.base} fontSize={tamanho} fontFamily={familia} textAnchor={ancorado} {...MEDIDA_DO_ARQUIVO} {...traco}>{linha.texto}</SvgTexto>
  ));
  return (
    <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Svg width={largura} height={altura} viewBox={proporcao}>
        {/* A opacidade é do grupo: os contornos de letras vizinhas não somam, como no arquivo. Do mais largo ao mais fino. */}
        {brilho ? Array.from({ length: brilho.camadas }, (_, i) => (
          <G key={`brilho-${i}`} opacity={brilho.opacidade / 100}>
            {escrever({ fill: 'none', stroke: brilho.cor, strokeWidth: (2 * brilho.raio * (brilho.camadas - i)) / brilho.camadas, strokeLinejoin: 'round', strokeLinecap: 'round' })}
          </G>
        )) : null}
        {escrever({ fill: cor })}
      </Svg>
    </View>
  );
}

const estilos = StyleSheet.create({
  quadro: { position: 'relative', overflow: 'hidden' },
  absoluto: { position: 'absolute' },
  recorte: { overflow: 'hidden' },
});
