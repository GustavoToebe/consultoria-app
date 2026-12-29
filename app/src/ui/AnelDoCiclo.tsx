import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { trechosDoAnel, type SegmentoDaFaixa, type TrechoDoAnel } from '../dominio/cicloMenstrual';
import { useTema } from '../tema/TemaProvider';
import { corDaFase } from './FaixaDoCiclo';

/**
 * O ciclo de agora numa volta: um arco por fase, a janela da previsão pontilhada e o dia de hoje marcado. Sem `arcos` (não dá para
 * prever), só o trilho. O desenho é decorativo: o dia, a fase e a previsão vão em texto, no centro (`children`) e ao lado.
 */
export function AnelDoCiclo({ arcos, diaDoCiclo, tamanho, espessura, children }: {
  arcos: readonly SegmentoDaFaixa[]; diaDoCiclo: number | null; tamanho: number; espessura: number; children: ReactNode;
}) {
  const { cores } = useTema();
  const centro = tamanho / 2;
  // O marcador de hoje é mais largo que o traço e precisa caber na caixa.
  const raio = centro - espessura;
  const volta = 2 * Math.PI * raio;
  const { trechos, hoje } = trechosDoAnel(arcos, diaDoCiclo);
  const ponto = (fracao: number) => {
    const angulo = fracao * 2 * Math.PI;
    return { x: centro + raio * Math.sin(angulo), y: centro - raio * Math.cos(angulo) };
  };
  // A ponta redonda passa do fim do traço: recua meia espessura e deixa um vão de 2 px entre as fases.
  const recuo = (espessura / 2 + 1) / volta;
  const arco = (t: TrechoDoAnel, i: number) => {
    const meio = (t.de + t.ate) / 2;
    const de = Math.min(t.de + recuo, meio);
    const ate = Math.max(t.ate - recuo, meio);
    if (t.previsao) {
      const quantos = Math.max(2, Math.floor(((ate - de) * volta) / (espessura * 1.1)) + 1);
      return Array.from({ length: quantos }, (_, n) => ponto(de + ((ate - de) * n) / (quantos - 1)))
        .map((p, n) => <Circle key={`${i}-${n}`} cx={p.x} cy={p.y} r={espessura * 0.36} fill={cores.fase1} />);
    }
    if (!t.fase) return null;
    const cor = corDaFase(cores, t.fase);
    const inicio = ponto(de);
    if (ate - de < 0.001) return <Circle key={i} cx={inicio.x} cy={inicio.y} r={espessura / 2} fill={cor} />;
    const fim = ponto(ate);
    return (
      <Path key={i} d={`M ${inicio.x} ${inicio.y} A ${raio} ${raio} 0 ${ate - de > 0.5 ? 1 : 0} 1 ${fim.x} ${fim.y}`} stroke={cor} strokeWidth={espessura}
        strokeLinecap="round" fill="none" />
    );
  };
  const marcador = hoje === null ? null : ponto(hoje);
  return (
    <View style={{ width: tamanho, height: tamanho }}>
      <Svg width={tamanho} height={tamanho} aria-hidden>
        <Circle cx={centro} cy={centro} r={raio} stroke={cores.superficie3} strokeWidth={espessura} fill="none" />
        {trechos.map(arco)}
        {marcador ? (
          <Circle cx={marcador.x} cy={marcador.y} r={espessura * 0.78} fill={cores.superficie} stroke={cores.texto} strokeWidth={Math.max(2, espessura / 4)} />
        ) : null}
      </Svg>
      <View style={[StyleSheet.absoluteFill, estilos.centro]}>{children}</View>
    </View>
  );
}

const estilos = StyleSheet.create({
  centro: { alignItems: 'center', justifyContent: 'center' },
});
