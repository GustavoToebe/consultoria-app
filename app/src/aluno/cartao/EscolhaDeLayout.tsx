import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import type { LayoutDaImagem } from '../../dominio/layoutsDoCartao';
import { useTema } from '../../tema/TemaProvider';
import { GradeDeOpcoes } from '../../ui/GradeDeOpcoes';
import { OpcaoCartao } from '../../ui/OpcaoCartao';

/** O esqueleto do layout: diz onde fica o texto, sem repetir o cartão. O viewBox alinha a borda esquerda ao rótulo de baixo. */
function Miniatura({ layout }: { layout: LayoutDaImagem }) {
  const { cores } = useTema();
  const barra = (x: number, y: number, width: number, height = 2) => <Rect key={`${x}-${y}`} x={x} y={y} width={width} height={height} rx={height / 2} fill={cores.texto} />;
  const ponto = (x: number, y: number, r: number) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={cores.texto} />;
  const desenho: Record<LayoutDaImagem, ReactNode> = {
    classico: [barra(10, 25, 14, 4), barra(10, 32, 4), barra(16, 32, 4), barra(22, 32, 4)],
    lista: [...[6, 11, 16, 21].flatMap((y) => [ponto(11, y + 1, 1.2), barra(14, y, 12)]), barra(10, 30, 12, 4)],
    melhores: [barra(10, 17, 12, 4), ...[24, 28.5, 33].flatMap((y) => [barra(10, y, 8), barra(21, y, 5)])],
    cardio: [ponto(12, 13, 2), barra(16, 12, 8), barra(10, 18, 16, 6), barra(10, 28, 6), barra(19, 28, 6)],
    hoje: [barra(10, 9, 12, 4), ...[18, 24, 30].flatMap((y) => [ponto(12, y + 1, 1.8), barra(16, y, 10)])],
    semana: [barra(10, 20, 12, 4), ...[11, 14.5, 18, 21.5, 25].map((x) => ponto(x, 31, 1.4))],
    conquistas: [ponto(18, 11, 5), barra(11.5, 19, 13, 4), ...[12, 18, 24].map((x) => ponto(x, 31, 2.4))],
    elo: [<Path key="elo" d="M18 7l7 4v8.5L18 24l-7-4.5V11z" fill={cores.texto} />, barra(11.5, 29, 13, 4)],
  };
  return (
    <Svg width={40} height={40} viewBox="6 -3.5 47 47" aria-hidden>
      <Rect x={6.5} y={0.5} width={23} height={39} rx={4} fill={cores.superficie2} stroke={cores.bordaCampo} />
      {desenho[layout]}
    </Svg>
  );
}

/** O que o cartão mostra (21/12). Layout sem dado fica à vista, desabilitado, com o motivo. */
export function EscolhaDeLayout<L extends LayoutDaImagem>({ titulo = 'Layout', atual, aoMudar, opcoes, motivo }: {
  titulo?: string;
  atual: L;
  aoMudar: (l: L) => void;
  opcoes: readonly { id: L; rotulo: string }[];
  /** `null` = o layout pode ser usado. */
  motivo: (l: L) => string | null;
}) {
  return (
    <GradeDeOpcoes rotulo={titulo} minimo={110} maximo={4}>
      {opcoes.map(({ id, rotulo }) => (
        <OpcaoCartao key={id} titulo={rotulo} motivo={motivo(id)} selecionada={id === atual} aoEscolher={() => aoMudar(id)}
          amostra={<Miniatura layout={id} />} disposicao="colunaLarga" />
      ))}
    </GradeDeOpcoes>
  );
}
