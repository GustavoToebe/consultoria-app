import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, G, Line, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import type { Festa } from '../abertura/festas';
import { desenhoDoFundoDaEntrada } from '../dominio/fundoDaEntrada';
import { useTema } from '../tema/TemaProvider';
import { EnfeitesDaFesta, useFestaDeHoje } from './EnfeitesDaFesta';
import { useFundoDaArea } from './fundoDaArea';
import { VERMELHO_MARCA } from './MarcaDoProduto';
import { useMovimentoReduzido } from './useMovimentoReduzido';

const MEIO_DO_MARCADOR = 5;

/**
 * O desenho do fundo numa área já medida (separado da medição para os testes). Decorativo: fora da acessibilidade e sem
 * `focusable` (na web ele virava `focusable="false"` no `<svg>` e o React avisava "Received `false` for a non-boolean
 * attribute").
 */
export function DesenhoDoFundoDaEntrada({ largura, altura, corDeDestaque }: {
  largura: number;
  altura: number;
  /** Cor da consultoria, quando a tela já a conhece (convite); sem ela, o vermelho da marca. */
  corDeDestaque?: string | null;
}) {
  const { cores, modo } = useTema();
  const fundo = useFundoDaArea();
  const d = desenhoDoFundoDaEntrada(largura, altura, modo);
  if (!d) return null;
  const op = d.opacidades;
  const tinta = cores.texto;
  const destaque = corDeDestaque || VERMELHO_MARCA;
  return (
    <Svg width={d.largura} height={d.altura} viewBox={`0 0 ${d.largura} ${d.altura}`} aria-hidden accessible={false}>
      <Defs>
        <RadialGradient id="fundo-da-entrada-brilho" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor={destaque} stopOpacity={String(op.brilho)} />
          <Stop offset="100%" stopColor={destaque} stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="fundo-da-entrada-almofada" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor={fundo} stopOpacity={String(op.almofadaCentro)} />
          <Stop offset="60%" stopColor={fundo} stopOpacity={String(op.almofadaMeio)} />
          <Stop offset="100%" stopColor={fundo} stopOpacity="0" />
        </RadialGradient>
      </Defs>

      {d.brilho.rx > 0 ? (
        <Rect x={d.brilho.cx - d.brilho.rx} y={d.brilho.cy - d.brilho.ry} width={d.brilho.rx * 2} height={d.brilho.ry * 2}
          fill="url(#fundo-da-entrada-brilho)" />
      ) : null}

      <G>
        {d.verticais.map((x) => <Line key={`v-${x}`} x1={x} y1={0} x2={x} y2={d.altura} stroke={tinta} strokeOpacity={op.grade} strokeWidth={1} />)}
        {d.horizontais.map((y) => <Line key={`h-${y}`} x1={0} y1={y} x2={d.largura} y2={y} stroke={tinta} strokeOpacity={op.grade} strokeWidth={1} />)}
      </G>

      <G>
        {d.marcadores.map(({ x, y }) => (
          <Path key={`m-${x}-${y}`} d={`M${x - MEIO_DO_MARCADOR} ${y} L${x + MEIO_DO_MARCADOR} ${y} M${x} ${y - MEIO_DO_MARCADOR} L${x} ${y + MEIO_DO_MARCADOR}`}
            stroke={tinta} strokeOpacity={op.marcador} strokeWidth={1} />
        ))}
      </G>

      {d.cantoneiras.map((c, i) => (
        <Path key={`c-${i}`} d={c} fill="none" stroke={tinta} strokeOpacity={op.cantoneira} strokeWidth={1} />
      ))}

      {d.fantasmas.map((f) => (
        <G key={`f-${f.x}-${f.y}`}>
          {f.destaque ? (
            <Line x1={Math.max(0, f.x - 24)} y1={f.y + f.altura / 2} x2={Math.min(d.largura, f.x + f.largura + 24)} y2={f.y + f.altura / 2}
              stroke={tinta} strokeOpacity={op.linhaDoDestaque} strokeWidth={1} />
          ) : null}
          <Rect x={f.x} y={f.y} width={f.largura} height={f.altura} rx={12}
            fill={f.destaque ? destaque : tinta} fillOpacity={f.destaque ? op.destaqueFundo : op.fantasmaFundo}
            stroke={f.destaque ? destaque : tinta} strokeOpacity={f.destaque ? op.destaqueBorda : op.fantasmaBorda} strokeWidth={1} />
        </G>
      ))}

      <Rect x={d.almofada.cx - d.almofada.rx} y={d.almofada.cy - d.almofada.ry} width={d.almofada.rx * 2} height={d.almofada.ry * 2}
        fill="url(#fundo-da-entrada-almofada)" />
    </Svg>
  );
}

/** Os enfeites da festa por cima da grade; a almofada do formulário apaga a neve e o confete atrás dele. */
function FestaNaEntrada({ festa, largura, altura }: { festa: Festa; largura: number; altura: number }) {
  const { modo } = useTema();
  const fundo = useFundoDaArea();
  const reduzido = useMovimentoReduzido();
  const d = desenhoDoFundoDaEntrada(largura, altura, modo);
  if (!d) return null;
  return <EnfeitesDaFesta festa={festa} modo={modo} largura={d.largura} altura={d.altura} animar={!reduzido} miolo={{ ...d.almofada, cor: fundo }} />;
}

/**
 * Papel de parede das telas de entrada (Entrar, convites, esqueci/redefinir senha), na tela toda, atrás do formulário.
 * Mede a própria área e redesenha quando a janela muda. Parado (sem animação), menos no Natal e no Ano Novo, quando ganha os
 * enfeites da tela de carregamento (`EnfeitesDaFesta`), parados com o movimento reduzido.
 */
export function FundoDaEntrada({ corDeDestaque }: { corDeDestaque?: string | null }) {
  const [medida, setMedida] = useState({ largura: 0, altura: 0 });
  const festa = useFestaDeHoje();
  const aoMedir = (e: LayoutChangeEvent) => {
    const largura = Math.floor(e.nativeEvent.layout.width);
    const altura = Math.floor(e.nativeEvent.layout.height);
    setMedida((atual) => (atual.largura === largura && atual.altura === altura ? atual : { largura, altura }));
  };
  return (
    <View testID="fundo-da-entrada" aria-hidden accessible={false} importantForAccessibility="no-hide-descendants"
      onLayout={aoMedir} style={estilos.camada}>
      {medida.largura > 0 && medida.altura > 0
        ? <DesenhoDoFundoDaEntrada largura={medida.largura} altura={medida.altura} corDeDestaque={corDeDestaque} />
        : null}
      {festa && medida.largura > 0 && medida.altura > 0 ? <FestaNaEntrada festa={festa} {...medida} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  camada: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden', pointerEvents: 'none' },
});
