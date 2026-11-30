import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { G, Line, Rect, Text as SvgTexto } from 'react-native-svg';

import { escalar, fatorDoGrafico } from '../dominio/preferencias';
import { descricaoDoGrafico, graficoTemDados, linhasDaTabelaDoGrafico, maiorValorDoGrafico, reaisCompactos, type BarraDoMes } from '../dominio/financeiro';
import { marcasDoEixo } from '../dominio/grafico';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { useDestaques } from './NumeroDeDestaque';
import { MarcaDeZero } from './MarcaDeZero';
import { Tabela } from './Tabela';
import { Texto } from './Texto';

const ALTURA_BASE = 240;
const MARGEM_BASE = { topo: 14, base: 24, esq: 70, dir: 12 };
/** Abaixo desta largura as barras ficam apertadas demais para ler: o gráfico vira tabela. */
const LARGURA_MINIMA_DO_GRAFICO = 420;
/** Vão de cada lado do centro entre recebido (cheia) e previsto (só contorno): o fundo as separa. */
const FOLGA = 2;

/**
 * Gráfico de barras mês a mês (SVG): recebido (verde de `sucesso`, barra cheia) e previsto (só contorno tracejado neutro; 25/11: sem
 * azul nem roxo no Financeiro, e o previsto não é situação) lado a lado. O que as distingue é o desenho (cheia × vazada), não só a
 * cor, e a legenda repete o desenho e tem texto. Com a preferência "Mostrar gráficos" desligada, ou numa tela estreita, vira tabela com os mesmos valores.
 * O leitor de tela recebe a lista de valores em texto (o SVG é decorativo). Valor ausente fica sem barra e "—" na tabela; zero
 * (realizado e previsto, igual) é um traço fino na base com "R$ 0" (`MarcaDeZero`), nunca uma barra preenchida.
 */
export function GraficoBarras({ barras, rotulo = 'Recebido e previsto por mês' }: { barras: BarraDoMes[]; rotulo?: string }) {
  const { cores, fatorTexto, preferencias } = useTema();
  const destaques = useDestaques();
  const [largura, setLargura] = useState(0);
  const aoMedir = (e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width);
  const descricao = `${rotulo}. ${descricaoDoGrafico(barras)}`;
  const comTabela = !preferencias.graficos || (largura > 0 && largura < LARGURA_MINIMA_DO_GRAFICO) || !graficoTemDados(barras);

  const fatorEixo = fatorDoGrafico(fatorTexto);
  const fonte = escalar(11, fatorEixo);
  const MARGEM = { ...MARGEM_BASE, base: escalar(MARGEM_BASE.base, fatorEixo), esq: escalar(MARGEM_BASE.esq, fatorEixo) };
  const ALTURA = ALTURA_BASE + (MARGEM.base - MARGEM_BASE.base);

  if (barras.length === 0) return null;

  return (
    <View onLayout={aoMedir} style={{ gap: espaco(1) }}>
      {comTabela ? (
        <Tabela
          rotulo={rotulo}
          linhas={linhasDaTabelaDoGrafico(barras)}
          chave={(l) => l.rotulo}
          colunas={[
            { chave: 'mes', titulo: 'Mês', principal: true, flex: 1.4, render: (l) => <Texto numerico>{l.rotulo}</Texto> },
            { chave: 'realizado', titulo: 'Recebido', alinhar: 'direita', render: (l) => <Texto numerico>{l.realizado}</Texto> },
            { chave: 'previsto', titulo: 'Previsto', alinhar: 'direita', render: (l) => <Texto numerico>{l.previsto}</Texto> },
          ]}
        />
      ) : largura > 0 ? (
        <View accessible accessibilityRole="image" accessibilityLabel={descricao}>
          <Svg width={largura} height={ALTURA} aria-hidden>
            {desenho({ barras, largura, ALTURA, MARGEM, fonte, cores, destaques })}
          </Svg>
        </View>
      ) : (
        <View style={{ height: ALTURA }} />
      )}
      {comTabela ? null : (
        <View style={{ flexDirection: 'row', gap: espaco(2), flexWrap: 'wrap' }}>
          <Legenda cor={destaques.verde.cor} texto="Recebido" />
          <Legenda contorno={cores.textoSuave} texto="Previsto (cobranças já geradas)" />
        </View>
      )}
    </View>
  );
}

/** Quadrado cheio (`cor`) ou vazado e tracejado (`contorno`): o mesmo desenho das barras. */
function Legenda({ cor, contorno, texto }: { cor?: string; contorno?: string; texto: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) }}>
      <View style={{ width: 12, height: 12, borderRadius: 3, ...(contorno ? { borderWidth: 1.5, borderStyle: 'dashed', borderColor: contorno } : { backgroundColor: cor }) }} />
      <Texto variante="pequeno">{texto}</Texto>
    </View>
  );
}

function desenho({ barras, largura, ALTURA, MARGEM, fonte, cores, destaques }: {
  barras: BarraDoMes[];
  largura: number;
  ALTURA: number;
  MARGEM: { topo: number; base: number; esq: number; dir: number };
  fonte: number;
  cores: ReturnType<typeof useTema>['cores'];
  destaques: ReturnType<typeof useDestaques>;
}) {
  const maxReais = Math.max(maiorValorDoGrafico(barras) / 100, 1);
  const marcas = marcasDoEixo(0, maxReais * 1.08);
  const topo = Math.max(...marcas, maxReais);
  const areaW = largura - MARGEM.esq - MARGEM.dir;
  const areaH = ALTURA - MARGEM.topo - MARGEM.base;
  const y = (reais: number) => MARGEM.topo + (1 - reais / topo) * areaH;
  const faixa = areaW / barras.length;
  const larguraBarra = Math.max(Math.min(faixa * 0.36, 28), 3);
  const passoRotulo = Math.max(1, Math.ceil(barras.length / Math.max(Math.floor(areaW / 64), 1)));
  return (
    <>
      {marcas.map((m) => (
        <Line key={m} x1={MARGEM.esq} x2={largura - MARGEM.dir} y1={y(m)} y2={y(m)} stroke={cores.borda} strokeWidth={1} />
      ))}
      {marcas.map((m) => (
        <SvgTexto key={`t${m}`} x={MARGEM.esq - 6} y={y(m) + 4} fontSize={fonte} fill={cores.textoSuave} textAnchor="end">
          {reaisCompactos(m)}
        </SvgTexto>
      ))}
      {barras.map((b, i) => {
        const centro = MARGEM.esq + faixa * i + faixa / 2;
        return (
          <G key={b.rotulo}>
            {/* Zero de verdade é o traço com "R$ 0" (sem barra preenchida); sem dado (`null`) não desenha nada. */}
            {b.realizado === null ? null : b.realizado > 0 ? (
              <Rect x={centro - larguraBarra - FOLGA} y={y(b.realizado / 100)} width={larguraBarra} height={Math.max(y(0) - y(b.realizado / 100), 1)} fill={destaques.verde.cor} rx={2} />
            ) : <MarcaDeZero x={centro - larguraBarra - FOLGA} largura={larguraBarra} yBase={y(0)} ancora="end" fonte={fonte} cor={cores.textoSuave} />}
            {b.previsto === null ? null : b.previsto > 0 ? (
              <Rect x={centro + FOLGA} y={y(b.previsto / 100)} width={larguraBarra} height={Math.max(y(0) - y(b.previsto / 100), 1)} fill="none" stroke={cores.textoSuave} strokeWidth={1.5} strokeDasharray="3 2" rx={2} />
            ) : <MarcaDeZero x={centro + FOLGA} largura={larguraBarra} yBase={y(0)} ancora="start" fonte={fonte} cor={cores.textoSuave} />}
          </G>
        );
      })}
      {barras.map((b, i) =>
        i % passoRotulo === 0 || i === barras.length - 1 ? (
          // Mês em MM/AAAA na fonte numérica (financeiro 19/11): "11/2026" em 11 px ocupa ~46 px, dentro da faixa mínima de 64.
          <SvgTexto key={`r${i}`} x={MARGEM.esq + faixa * i + faixa / 2} y={ALTURA - 6} fontSize={fonte} fontFamily={fontes.mono} fill={cores.textoSuave} textAnchor="middle">
            {b.rotulo.replace(' (até hoje)', '')}
          </SvgTexto>
        ) : null,
      )}
    </>
  );
}
