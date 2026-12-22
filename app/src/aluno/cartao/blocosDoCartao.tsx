import { Fragment, type ReactNode } from 'react';
import { Text as SvgTexto } from 'react-native-svg';

/**
 * O pouco de "flexbox" que o cartão precisa: o SVG não empilha nada, então cada bloco sabe a própria altura e se desenha a
 * partir de um topo. As medidas são as da referência (360 de largura), copiadas do HTML aprovado em 21/12.
 */
export interface Bloco {
  altura: number;
  desenhar: (topo: number) => ReactNode;
}

export const LARGURA = 360;
export const MARGEM = 24;
export const UTIL = LARGURA - 2 * MARGEM;

/** Só a fonte do sistema: a imagem que sai do SVG não usa as fontes da página. */
const FONTE = 'Inter, system-ui, sans-serif';
/** Altura de linha "normal" da Inter. */
const LINHA = 1.21;
/** O `text-shadow 0 1px 6px` em contornos somados (mais leves na letra grande): filtro de SVG não é garantido na imagem do Android e do iOS. */
const CONTORNOS_DA_SOMBRA = [2, 4, 6, 8, 10];

export function coluna(vao: number, blocos: readonly (Bloco | null)[]): Bloco {
  const ficam = blocos.filter((b) => b !== null);
  const topos = ficam.map((_, i) => ficam.slice(0, i).reduce((soma, b) => soma + b.altura + vao, 0));
  return {
    altura: ficam.length ? topos[ficam.length - 1]! + ficam[ficam.length - 1]!.altura : 0,
    desenhar: (topo) => ficam.map((b, i) => <Fragment key={i}>{b.desenhar(topo + topos[i]!)}</Fragment>),
  };
}

/** Blocos na mesma linha, centrados na altura do maior (ou na `minima`). */
export function linha(blocos: readonly Bloco[], minima = 0): Bloco {
  const altura = Math.max(minima, ...blocos.map((b) => b.altura));
  return { altura, desenhar: (topo) => blocos.map((b, i) => <Fragment key={i}>{b.desenhar(topo + (altura - b.altura) / 2)}</Fragment>) };
}

export interface Escrita {
  tamanho: number;
  peso?: 400 | 600 | 700 | 800;
  cor: string;
  opacidade?: number;
  x?: number;
  ancora?: 'start' | 'middle' | 'end';
  /** Altura da linha, em vezes a fonte. */
  linha?: number;
  /** Espaço entre letras, em `em`. */
  entreLetras?: number;
  /** Opacidade da sombra (só sobre a foto). */
  sombra?: number;
}

export function texto(conteudo: string, { tamanho, peso = 400, cor, opacidade = 1, x = MARGEM, ancora = 'start', linha: alturaDaLinha = LINHA, entreLetras = 0, sombra = 0 }: Escrita): Bloco {
  return {
    altura: tamanho * alturaDaLinha,
    desenhar: (topo) => {
      const comum = { x, fontFamily: FONTE, fontSize: tamanho, fontWeight: peso, textAnchor: ancora, letterSpacing: entreLetras * tamanho };
      const y = topo + tamanho * (alturaDaLinha / 2 + 0.364);
      return (
        <>
          {sombra ? CONTORNOS_DA_SOMBRA.map((w) => (
            <SvgTexto key={w} {...comum} y={y + 1} fill="none" stroke="#000000" strokeOpacity={sombra * (tamanho > 24 ? 0.07 : 0.12)} strokeWidth={w} strokeLinejoin="round">{conteudo}</SvgTexto>
          )) : null}
          <SvgTexto {...comum} y={y} fill={cor} fillOpacity={opacidade}>{conteudo}</SvgTexto>
        </>
      );
    },
  };
}
