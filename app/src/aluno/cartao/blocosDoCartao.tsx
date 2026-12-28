import { Fragment, type ReactNode } from 'react';
import { G, Image as SvgImagem, Path, Rect, Text as SvgTexto, TSpan } from 'react-native-svg';

import { coresDoFundo, corLegivel, dimensoesDoCartao, textoQueCabe, type CoresDoCartao, type Proporcao } from '../../dominio/cartaoDoTreino';
import { iniciais } from '../../dominio/fotoDePerfil';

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

/** Altura do desenho (360 de largura) na proporção escolhida: 640 no Stories, 450 no Feed. */
export const alturaDoDesenho = (proporcao: Proporcao) => {
  const { largura, altura } = dimensoesDoCartao(proporcao);
  return (LARGURA * altura) / largura;
};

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
  /** Fundo transparente: o mesmo texto por baixo, com um traço desta cor, para ler sobre foto clara e escura. */
  contorno?: string;
  /** A unidade pequena logo depois do número, na mesma linha de base: quem posiciona é o texto, não a largura estimada. */
  unidade?: { texto: string; tamanho: number };
}

/** Largura do traço do contorno: acompanha a letra, sem sumir na pequena nem engordar a grande. */
const tracoDoContorno = (tamanho: number) => Math.min(8, Math.max(3, tamanho * 0.2));

export function texto(conteudo: string, { tamanho, peso = 400, cor, opacidade = 1, x = MARGEM, ancora = 'start', linha: alturaDaLinha = LINHA, entreLetras = 0, sombra = 0, contorno, unidade }: Escrita): Bloco {
  return {
    altura: tamanho * alturaDaLinha,
    desenhar: (topo) => {
      const comum = { x, fontFamily: FONTE, fontSize: tamanho, fontWeight: peso, textAnchor: ancora, letterSpacing: entreLetras * tamanho };
      const y = topo + tamanho * (alturaDaLinha / 2 + 0.364);
      // Lista, e não fragmento: no Android e no iOS o texto do SVG só embrulha os filhos diretos.
      const escrito = (traco?: number) => (unidade ? [conteudo, <TSpan key="unidade" dx={unidade.tamanho * 0.25} fontSize={unidade.tamanho} fontWeight={700} {...(traco ? { strokeWidth: traco } : null)}>{unidade.texto}</TSpan>] : conteudo);
      return (
        <>
          {sombra ? CONTORNOS_DA_SOMBRA.map((w) => (
            <SvgTexto key={w} {...comum} y={y + 1} fill="none" stroke="#000000" strokeOpacity={sombra * (tamanho > 24 ? 0.07 : 0.12)} strokeWidth={w} strokeLinejoin="round">{escrito()}</SvgTexto>
          )) : null}
          {contorno ? <SvgTexto {...comum} y={y} fill="none" stroke={contorno} strokeWidth={tracoDoContorno(tamanho)} strokeLinejoin="round">{escrito(unidade && tracoDoContorno(unidade.tamanho))}</SvgTexto> : null}
          <SvgTexto {...comum} y={y} fill={cor} fillOpacity={opacidade}>{escrito()}</SvgTexto>
        </>
      );
    },
  };
}

export const VERMELHO = '#E11D2A';

export type Parada = [y: number, opacidade: number];
export interface Parte { y: number; bloco: Bloco }

/** A consultoria em cima; `meio` e `pe` juntos embaixo sobre a foto; sem foto, `meio` no centro do espaço que sobra. */
export function compor({ consultoria, meio, pe, vao, altura, naFoto }: { consultoria: Bloco; meio: Bloco; pe: (Bloco | null)[]; vao: number; altura: number; naFoto: boolean }): { partes: Parte[]; inicioDosTextos: number } {
  const embaixo = coluna(vao, naFoto ? [meio, ...pe] : pe);
  const yDeBaixo = altura - MARGEM - embaixo.altura;
  const centro = MARGEM + consultoria.altura + (yDeBaixo - MARGEM - consultoria.altura - meio.altura) / 2;
  return {
    partes: [{ y: MARGEM, bloco: consultoria }, ...(naFoto ? [] : [{ y: centro, bloco: meio }]), { y: yDeBaixo, bloco: embaixo }],
    inicioDosTextos: yDeBaixo,
  };
}

type CorESombra = Pick<Escrita, 'cor' | 'sombra' | 'contorno'>;

/** Ícone de traço desenhado em 24 × 24. `contorno`: o do texto no fundo transparente. */
export const icone = (d: string, x: number, lado: number, cor: string, traco: number, contorno?: string): Bloco => ({
  altura: lado,
  desenhar: (y) => (
    <G transform={`translate(${x} ${y}) scale(${lado / 24})`}>
      {contorno ? <Path d={d} fill="none" stroke={contorno} strokeWidth={traco + (4 * 24) / lado} strokeLinecap="round" strokeLinejoin="round" /> : null}
      <Path d={d} fill="none" stroke={cor} strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" />
    </G>
  ),
});

type Estilo = Omit<Escrita, 'cor' | 'sombra' | 'contorno'> & { cor?: string };

/** Os textos de um cartão com as cores do fundo dele; `sombra` só vale sobre a foto. */
export function escritor(c: CoresDoCartao, naFoto: boolean, sombra: number) {
  const base = { cor: c.texto, sombra: naFoto ? sombra : 0, contorno: c.contorno };
  const t = (conteudo: string, e: Estilo) => texto(conteudo, { ...base, ...e });
  /** Texto de apoio: branco com a opacidade da referência sobre a foto, a cor suave do fundo sem ela. */
  const apoio = (opacidade: number) => (naFoto ? { opacidade } : { cor: c.suave });
  /** Texto inteiro em até `maximo` linhas (a fonte diminui se preciso). */
  const cabendo = (conteudo: string, largura: number, e: Estilo, maximo = 1) => {
    const r = textoQueCabe(conteudo, largura, e.tamanho, e.peso ?? 400, maximo);
    return coluna(0, r.linhas.map((l) => t(l, { ...e, tamanho: r.fonte })));
  };
  /** Os números lado a lado, valor em cima do rótulo; um número só fica maior (D3, 21/12). */
  const numeros = (lista: readonly { rotulo: string; valor: string }[], rotulo: number): Bloco | null => {
    const n = lista.length;
    if (!n) return null;
    const larguraDoNumero = (UTIL - 12 * (n - 1)) / n;
    const fonte = n === 1 ? 32 : 20;
    return linha(lista.map((x, i) => {
      const onde = { x: MARGEM + i * (larguraDoNumero + 12) };
      return coluna(2, [
        linha([cabendo(x.valor, larguraDoNumero, { ...onde, tamanho: fonte, peso: 800 })], fonte * 1.21),
        t(x.rotulo, { ...onde, tamanho: rotulo, ...apoio(0.8) }),
      ]);
    }));
  };
  return { base, t, apoio, cabendo, numeros };
}

/** A logo (ou as iniciais) e o nome da consultoria, no alto do cartão. `borda`: contorno da placa branca no fundo claro. */
export function consultoriaNoCartao({ nome, logo, corPrimaria, borda = false, grande = false, ...estilo }: CorESombra & {
  nome: string; logo: string | null; corPrimaria: string | null; borda?: boolean; grande?: boolean;
}): Bloco {
  const lado = grande ? 36 : 32;
  const tamanho = grande ? 14 : 13;
  const cabe = textoQueCabe(nome.toLocaleUpperCase('pt-BR'), (UTIL - lado - 10) * 0.95, tamanho, 700, 1);
  return linha([
    { altura: lado, desenhar: (y) => <Rect x={MARGEM} y={y} width={lado} height={lado} rx={grande ? 9 : 8} fill="#FFFFFF" stroke={borda ? '#DADCE0' : estilo.contorno ?? 'none'} strokeWidth={estilo.contorno ? 3 : 1} /> },
    logo
      ? { altura: lado - 6, desenhar: (y) => <SvgImagem x={MARGEM + 3} y={y} width={lado - 6} height={lado - 6} href={logo} preserveAspectRatio="xMidYMid meet" /> }
      : texto(iniciais(nome), { tamanho: grande ? 12 : 11, peso: 800, cor: corLegivel(coresDoFundo('marca', corPrimaria).fundo, '#FFFFFF', 4.5), x: MARGEM + lado / 2, ancora: 'middle' }),
    coluna(0, cabe.linhas.map((l) => texto(l, { ...estilo, tamanho: cabe.fonte, peso: 700, x: MARGEM + lado + 10, entreLetras: grande ? 0.02 : 0.04 }))),
  ]);
}

/** O símbolo e "Overtraining", no pé do cartão. */
export function rodapeOvertraining({ corDoSimbolo, ...estilo }: CorESombra & { corDoSimbolo: string }): Bloco {
  return linha([
    texto('Overtraining', { ...estilo, tamanho: 11, peso: 600, entreLetras: 0.04, x: LARGURA - MARGEM, ancora: 'end' }),
    // 72 é a largura do nome na referência.
    { altura: 12, desenhar: (y) => [0, 4.5, 9].map((dy) => <Rect key={dy} x={LARGURA - MARGEM - 72 - 20} y={y + dy} width={14} height={3} rx={1} fill={corDoSimbolo} stroke={estilo.contorno ?? 'none'} strokeWidth={estilo.contorno ? 1.5 : 0} />) },
  ]);
}
