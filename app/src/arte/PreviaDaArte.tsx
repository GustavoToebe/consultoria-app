import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Text as SvgTexto } from 'react-native-svg';

import { ajustarTexto, type Arte, type FonteDaArte, type Retangulo, type TextoDaArte } from '../dominio/arte';
import { useFamiliaCarregada } from '../tema/fontesDaMarca';
import { fontes } from '../tema/tokens';
import { FAMILIAS } from '../ui/MarcaTitulo';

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
export function PreviaDaArte({ arte, largura, nome, logoUrl, aoMedirLogo, foto }: {
  arte: Arte;
  /** Largura na tela; a altura segue a proporção. */
  largura: number;
  /** Nome do grupo para o leitor de tela, com o que está escrito na imagem. */
  nome: string;
  logoUrl: string | null;
  /** Medidas naturais da logo, para a arte que depende delas (a logo por cima das fotos). */
  aoMedirLogo?: (largura: number, altura: number) => void;
  foto: (indice: number, lugar: LugarNaTela, noArquivo: Retangulo) => ReactNode;
}) {
  const escala = largura / arte.largura;
  const altura = Math.round(arte.altura * escala);
  const naTela = (r: Retangulo) => ({
    left: Math.round(r.x * escala), top: Math.round(r.y * escala), width: Math.round(r.largura * escala), height: Math.round(r.altura * escala),
  });
  return (
    <View role="group" accessibilityLabel={nome} style={[estilos.quadro, { width: largura, height: altura, backgroundColor: arte.fundo }]}>
      {arte.elementos.map((e, i) => {
        if (e.tipo === 'foto') {
          return foto(e.indice, { ...naTela(e.lugar), borderRadius: e.raio * escala, backgroundColor: '#000' }, e.lugar);
        }
        if (e.tipo === 'forma') {
          return <View key={i} pointerEvents="none" style={[estilos.absoluto, naTela(e.lugar), { backgroundColor: e.cor, borderRadius: e.raio * escala }]} />;
        }
        if (e.tipo === 'logo') {
          return logoUrl ? (
            <Image key={i} source={{ uri: logoUrl }} contentFit="contain" accessibilityLabel="Logo da consultoria" pointerEvents="none"
              onLoad={({ source }) => { if (source.width > 0 && source.height > 0) aoMedirLogo?.(source.width, source.height); }}
              style={[estilos.absoluto, naTela(e.lugar)]} />
          ) : null;
        }
        const texto = ajustarTexto(e);
        return (
          <LinhasDeTexto key={i} fonte={e.fonte} cor={e.cor} tamanho={texto.tamanho} linhas={texto.linhas} {...ancora(e)}
            largura={largura} altura={altura} proporcao={`0 0 ${arte.largura} ${arte.altura}`} />
        );
      })}
    </View>
  );
}

/** De onde as linhas saem: o mesmo `alinhar` do arquivo (`RenderizadorDeArte`). */
function ancora({ lugar, alinhar }: TextoDaArte): { x: number; ancorado: 'start' | 'middle' | 'end' } {
  if (alinhar === 'ESQUERDA') return { x: lugar.x, ancorado: 'start' };
  if (alinhar === 'DIREITA') return { x: lugar.x + lugar.largura, ancorado: 'end' };
  return { x: lugar.x + lugar.largura / 2, ancorado: 'middle' };
}

/** As linhas na linha de base do arquivo (SVG: o `Text` do React Native não deixa escolher a base). O `nome` do grupo já as lê. */
function LinhasDeTexto({ fonte, cor, tamanho, linhas, x, ancorado, largura, altura, proporcao }: {
  fonte: FonteDaArte; cor: string; tamanho: number; linhas: { texto: string; base: number }[]; x: number; ancorado: 'start' | 'middle' | 'end'; largura: number; altura: number; proporcao: string;
}) {
  const familia = useFamiliaCarregada(fonte === 'TEXTO' ? fontes.semi : FAMILIAS[fonte]);
  return (
    <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Svg width={largura} height={altura} viewBox={proporcao}>
        {linhas.map((linha, i) => (
          <SvgTexto key={i} x={x} y={linha.base} fontSize={tamanho} fontFamily={familia} fill={cor} textAnchor={ancorado}>{linha.texto}</SvgTexto>
        ))}
      </Svg>
    </View>
  );
}

const estilos = StyleSheet.create({
  quadro: { position: 'relative', overflow: 'hidden' },
  absoluto: { position: 'absolute' },
});
