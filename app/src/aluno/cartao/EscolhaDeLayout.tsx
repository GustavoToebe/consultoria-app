import type { ReactNode } from 'react';
import Svg, { Circle, Rect } from 'react-native-svg';

import { LAYOUTS_DO_CARTAO, motivoSemLayout, type LayoutDoCartao } from '../../dominio/layoutsDoCartao';
import { useTema } from '../../tema/TemaProvider';
import { GradeDeOpcoes } from '../../ui/GradeDeOpcoes';
import { OpcaoCartao } from '../../ui/OpcaoCartao';

/** O esqueleto do layout: diz onde fica o texto, sem repetir o cartão. O viewBox alinha a borda esquerda ao rótulo de baixo. */
function Miniatura({ layout }: { layout: LayoutDoCartao }) {
  const { cores } = useTema();
  const barra = (x: number, y: number, width: number, height = 2) => <Rect key={`${x}-${y}`} x={x} y={y} width={width} height={height} rx={height / 2} fill={cores.texto} />;
  const ponto = (x: number, y: number, r: number) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={cores.texto} />;
  const desenho: Record<LayoutDoCartao, ReactNode> = {
    classico: [barra(10, 25, 14, 4), barra(10, 32, 4), barra(16, 32, 4), barra(22, 32, 4)],
    lista: [...[6, 11, 16, 21].flatMap((y) => [ponto(11, y + 1, 1.2), barra(14, y, 12)]), barra(10, 30, 12, 4)],
    melhores: [barra(10, 17, 12, 4), ...[24, 28.5, 33].flatMap((y) => [barra(10, y, 8), barra(21, y, 5)])],
    semana: [barra(10, 20, 12, 4), ...[11, 14.5, 18, 21.5, 25].map((x) => ponto(x, 31, 1.4))],
  };
  return (
    <Svg width={40} height={40} viewBox="6 -3.5 47 47" aria-hidden>
      <Rect x={6.5} y={0.5} width={23} height={39} rx={4} fill={cores.superficie2} stroke={cores.bordaCampo} />
      {desenho[layout]}
    </Svg>
  );
}

/** O que o cartão mostra (21/12). Layout sem dado fica à vista, desabilitado, com o motivo. */
export function EscolhaDeLayout({ atual, aoMudar, dados }: {
  atual: LayoutDoCartao;
  aoMudar: (l: LayoutDoCartao) => void;
  dados: Parameters<typeof motivoSemLayout>[1];
}) {
  return (
    <GradeDeOpcoes rotulo="Layout" minimo={110} maximo={4}>
      {LAYOUTS_DO_CARTAO.map(({ id, rotulo }) => (
        <OpcaoCartao key={id} titulo={rotulo} motivo={motivoSemLayout(id, dados)} selecionada={id === atual} aoEscolher={() => aoMudar(id)}
          amostra={<Miniatura layout={id} />} disposicao="colunaLarga" />
      ))}
    </GradeDeOpcoes>
  );
}
