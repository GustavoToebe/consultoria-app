import { type ReactNode, useState, useSyncExternalStore } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, { type CSSAnimationKeyframes } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, Path, Polygon, RadialGradient, Rect, Stop, Text as TextoSvg } from 'react-native-svg';

import { ANO_NOVO, anoDaVirada, CHAO, CHAPEU, estrela, festaDoInstante, type Festa, LACO, type ModoDaAbertura, NATAL, PINHEIRO, raiosDoFogo, sorteioFixo } from '../abertura/festas';
import { COR } from '../abertura/medidas';

/*
 * Os enfeites do Natal e do Ano Novo no celular (abertura e carregamento) e nas telas de entrada, com o mesmo desenho do
 * `public/index.html`. Tudo decorativo: fora da acessibilidade e do toque. O movimento são animações CSS do Reanimated
 * (na web viram CSS de verdade; no celular rodam fora do JS), que nem existem quando `animar` é falso.
 */

/** A festa de hoje, decidida quando a tela monta (não troca no meio do uso). */
export function useFestaDeHoje(): Festa | null {
  const [festa] = useState(() => festaDoInstante(Date.now()));
  return festa;
}

const aoVoltarAoApp = (avisar: () => void) => {
  const escuta = AppState.addEventListener('change', avisar);
  return () => escuta.remove();
};
const festaAgora = () => festaDoInstante(Date.now());

/** Para o que fica dias na tela sem remontar (o Over): confere a data de novo quando a pessoa volta ao app ou à aba. */
export const useFestaAgora = (): Festa | null => useSyncExternalStore(aoVoltarAoApp, festaAgora, festaAgora);

const laco = (animar: boolean, nome: CSSAnimationKeyframes, duracaoMs: number, atrasoMs = 0, curva: 'linear' | 'ease-in-out' | 'ease-out' = 'linear') =>
  animar ? { animationName: nome, animationDuration: duracaoMs, animationDelay: atrasoMs, animationIterationCount: 'infinite' as const, animationTimingFunction: curva } : null;

const LAMPADA = { '0%': { opacity: 1 }, '50%': { opacity: 0.35 }, '100%': { opacity: 1 } };
const FOGO = {
  '0%': { opacity: 0, transform: [{ scale: 0.12 }] }, '12%': { opacity: 1, transform: [{ scale: 0.45 }] },
  '55%': { opacity: 0.9, transform: [{ scale: 1 }] }, '100%': { opacity: 0, transform: [{ scale: 1.04 }] },
};

export interface MioloDaFesta { cx: number; cy: number; rx: number; ry: number; cor: string }

type Props = {
  festa: Festa;
  modo: ModoDaAbertura;
  largura: number;
  altura: number;
  animar: boolean;
  /** Onde fica o texto ou o formulário: a neve e o confete quase somem ali, sob um véu da cor do fundo. */
  miolo: MioloDaFesta;
  /** Área segura de cima (o varal começa abaixo dela). */
  topoSeguro?: number;
};

export function EnfeitesDaFesta(props: Props) {
  return (
    <View testID={`enfeites-${props.festa}`} aria-hidden accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={estilos.tudo}>
      {props.festa === 'natal' ? <Natal {...props} /> : <AnoNovo {...props} />}
    </View>
  );
}

const decorativo = { 'aria-hidden': true, accessible: false } as const;
/** Na janela larga os enfeites das laterais chegam perto do centro, como no `index.html`. */
const recuoDoLado = (largura: number) => Math.max(0, largura / 2 - 560);

// ── Neve e confete ───────────────────────────────────────────────────────────────────────────────────────────────────

const CAMADAS = [{ base: 26, maximo: 130, ms: 26000 }, { base: 16, maximo: 80, ms: 18000 }, { base: 8, maximo: 40, ms: 12000 }] as const;

/** Três camadas que descem uma altura inteira, cada uma desenhada duas vezes: o laço não tem emenda. */
function Queda({ largura, altura, animar, miolo, peca }: Pick<Props, 'largura' | 'altura' | 'animar' | 'miolo'> & {
  peca: (camada: 0 | 1 | 2, sorteio: () => number, x: number, y: number, i: number) => { chave: string; estilo: object };
}) {
  return (
    <>
      {CAMADAS.map((c, n) => {
        const camada = n as 0 | 1 | 2;
        const sorteio = sorteioFixo(7 + n);
        const quantos = Math.min(c.maximo, Math.round((c.base * largura * altura) / (390 * 844)));
        const pecas = Array.from({ length: quantos }, (_, i) => peca(camada, sorteio, 12 + sorteio() * Math.max(0, largura - 28), 4 + sorteio() * (altura - 16), i));
        const cai = { from: { transform: [{ translateY: 0 }] }, to: { transform: [{ translateY: altura }] } };
        return (
          <Animated.View key={n} style={[estilos.camada, { top: -altura, height: altura * 2 }, laco(animar, cai, c.ms)]}>
            {[0, altura].map((desce) => (
              <View key={desce} style={[estilos.camada, { top: desce, height: altura }]}>
                {pecas.map((p) => <View key={p.chave} style={[estilos.solto, p.estilo]} />)}
              </View>
            ))}
          </Animated.View>
        );
      })}
      <Veu largura={largura} altura={altura} miolo={miolo} />
    </>
  );
}

function Veu({ largura, altura, miolo }: { largura: number; altura: number; miolo: MioloDaFesta }) {
  const x = Math.max(0, miolo.cx - miolo.rx);
  const y = Math.max(0, miolo.cy - miolo.ry);
  const w = Math.min(largura, miolo.cx + miolo.rx) - x;
  const h = Math.min(altura, miolo.cy + miolo.ry) - y;
  return (
    <Svg width={w} height={h} style={[estilos.solto, { left: x, top: y }]} {...decorativo}>
      <Defs>
        <RadialGradient id="veu-da-festa" gradientUnits="userSpaceOnUse" cx={miolo.cx - x} cy={miolo.cy - y} fx={miolo.cx - x} fy={miolo.cy - y} rx={miolo.rx} ry={miolo.ry}>
          <Stop offset={0} stopColor={miolo.cor} stopOpacity={0.9} />
          <Stop offset={0.7} stopColor={miolo.cor} stopOpacity={0.85} />
          <Stop offset={1} stopColor={miolo.cor} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} fill="url(#veu-da-festa)" />
    </Svg>
  );
}

// ── Natal ────────────────────────────────────────────────────────────────────────────────────────────────────────────

function Natal({ largura, altura, modo, animar, miolo, topoSeguro = 0 }: Props) {
  const c = NATAL[modo];
  const lado = recuoDoLado(largura);
  const comArvores = altura > 560;
  const dosDoisLados = largura >= 900 && altura >= 900;
  return (
    <>
      {comArvores && <Pinheiro x={largura - lado - 128} base={50} escala={0.72} cor={c.arvoreDeTras} c={c} />}
      {dosDoisLados && <Pinheiro x={lado + 128} base={50} escala={0.72} cor={c.arvoreDeTras} c={c} />}
      <Chao largura={largura} d={CHAO.tras} cor={c.chaoDeTras} />
      {comArvores && <Pinheiro x={largura - lado - 62} base={44} escala={1.15} cor={c.arvore} c={c} />}
      {dosDoisLados && <Pinheiro x={lado + 62} base={44} escala={1.15} cor={c.arvore} c={c} />}
      <Chao largura={largura} d={CHAO.frente} cor={c.chao} />
      <Queda largura={largura} altura={altura} animar={animar} miolo={miolo} peca={(camada, sorteio, x, y, i) => {
        const [menor, maior] = ([[0.9, 1.5], [1.6, 2.3], [2.6, 3.3]] as const)[camada];
        const d = 2 * (menor + sorteio() * (maior - menor));
        return { chave: String(i), estilo: { left: x, top: y, width: d, height: d, borderRadius: d, backgroundColor: c.neve, opacity: c.neveOpacidade[camada] } };
      }} />
      <Varal largura={largura} topo={topoSeguro + 24} animar={animar} c={c} />
    </>
  );
}

type CoresDoNatal = (typeof NATAL)[ModoDaAbertura];
const ARCO = 134;
const ALTURA_DO_VARAL = 64;
/** Altura do fio em `u` (0..1) de um arco. */
const fioEm = (u: number) => (1 - u) ** 2 * 6 + 2 * u * (1 - u) * 60 + u * u * 6;

function Varal({ largura, topo, animar, c }: { largura: number; topo: number; animar: boolean; c: CoresDoNatal }) {
  // Um nó do varal no centro da janela, como na web; fio e lâmpadas só dentro da janela.
  const inicio = ((largura / 2) % ARCO) - ARCO;
  const pontos = Array.from({ length: Math.floor(largura / 6) + 1 }, (_, i) => i * 6).concat(largura);
  const naJanela = (x: number) => { const u = (x - inicio) / ARCO; return fioEm(u - Math.floor(u)); };
  const fio = pontos.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${naJanela(x).toFixed(1)}`).join('');
  const lampadas = Array.from({ length: Math.ceil(largura / ARCO) + 2 }, (_, a) => [0.16, 0.39, 0.62, 0.85].map((u, k) => ({ x: inicio + (a + u) * ARCO, y: fioEm(u), fase: k })))
    .flat().filter((l) => l.x > 13 && l.x < largura - 13);
  return (
    <View style={[estilos.solto, { left: 0, top: topo, width: largura, height: ALTURA_DO_VARAL }]}>
      <Svg width={largura} height={ALTURA_DO_VARAL} {...decorativo}>
        <Path d={fio} fill="none" stroke={c.fio} strokeWidth={2} />
        {lampadas.map((l) => <Rect key={l.x} x={l.x - 2.5} y={l.y - 1} width={5} height={5} rx={1} fill={c.fio} />)}
      </Svg>
      {c.lampadas.map((cor, fase) => (
        <Animated.View key={cor} style={[estilos.tudo, laco(animar, LAMPADA, 2000, fase * 500, 'ease-in-out')]}>
          <Svg width={largura} height={ALTURA_DO_VARAL} {...decorativo}>
            {lampadas.filter((l) => l.fase === fase).map((l) => (
              <G key={l.x}>
                <Circle cx={l.x} cy={l.y + 11} r={12} fill={cor} fillOpacity={0.18} />
                <Ellipse cx={l.x} cy={l.y + 11} rx={5} ry={7.5} fill={cor} />
              </G>
            ))}
          </Svg>
        </Animated.View>
      ))}
    </View>
  );
}

function Chao({ largura, d, cor }: { largura: number; d: string; cor: string }) {
  return (
    <Svg width={largura} height={CHAO.altura} viewBox={`0 0 390 ${CHAO.altura}`} preserveAspectRatio="none" style={estilos.chao} {...decorativo}>
      <Path d={d} fill={cor} />
    </Svg>
  );
}

/** Pinheiro com as barras da marca; `x` é o meio dele e `base` a distância do chão ao fim da janela. */
function Pinheiro({ x, base, escala: k, cor, c }: { x: number; base: number; escala: number; cor: string; c: CoresDoNatal }) {
  const { larguras, altura, espaco, tronco } = PINHEIRO;
  const w = larguras[3] * k + 2;
  const copa = 4 * altura * k + 3 * espaco * k;
  const topo = 14 * k + 2;
  const h = topo + copa + tronco[1] * k;
  return (
    <Svg width={w} height={h} style={[estilos.solto, { left: x - w / 2, bottom: base - (tronco[1] - 10) * k }]} {...decorativo}>
      <Rect x={(w - tronco[0] * k) / 2} y={topo + copa} width={tronco[0] * k} height={tronco[1] * k} fill={c.fio} />
      {larguras.map((l, i) => <Rect key={l} x={(w - l * k) / 2} y={topo + i * (altura + espaco) * k} width={l * k} height={altura * k} rx={2 * k} fill={cor} />)}
      <Polygon points={estrela(w / 2, topo - 6 * k, 8 * k)} fill={c.ouro} />
    </Svg>
  );
}

/** Fita e laço por cima de um bloco de 96×26: o bloco do fundo vira presente. */
export function LacoDoPresente({ modo }: { modo: ModoDaAbertura }) {
  const { ouro } = NATAL[modo];
  return (
    <Svg width={98} height={42} viewBox="-1 -15 98 42" style={[estilos.solto, { left: -2, top: -16 }]} {...decorativo}>
      <Rect x={44} y={1} width={8} height={24} fill={ouro} fillOpacity={0.75} />
      <Path d={LACO} fill="none" stroke={ouro} strokeOpacity={0.9} strokeWidth={2.5} strokeLinejoin="round" />
    </Svg>
  );
}

// ── Ano Novo ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function AnoNovo({ largura, altura, modo, animar, miolo, topoSeguro = 0 }: Props) {
  const c = ANO_NOVO[modo];
  const [ano] = useState(() => anoDaVirada(Date.now()));
  const vermelho = COR.marca;
  const lado = recuoDoLado(largura);
  const larguraDoAno = Math.min(largura, 760, Math.max(320, largura * 0.42));
  const largo = largura >= 900 && altura >= 900;
  const alto = altura > 740;
  const fogos: { cx: number; cy: number; r: number; a: string; b: string; atraso: number }[] = [
    { cx: lado + 92, cy: topoSeguro + 170, r: 62, a: c.ouro, b: vermelho, atraso: 0 },
    { cx: largura - lado - 90, cy: topoSeguro + 232, r: 78, a: vermelho, b: c.ouro, atraso: -900 },
    { cx: largura / 2 + 19, cy: topoSeguro + 98, r: 42, a: c.branco, b: c.ouro, atraso: -1800 },
    ...(alto ? [
      { cx: largura - lado - 60, cy: altura - 240, r: 52, a: c.ouro, b: c.branco, atraso: -1300 },
      { cx: lado + 66, cy: altura - 226, r: 44, a: vermelho, b: c.ouro, atraso: -400 },
    ] : []),
    ...(largo ? [
      { cx: largura * 0.22 + 74, cy: altura * 0.34 + 74, r: 70, a: c.branco, b: c.ouro, atraso: -1300 },
      { cx: largura * 0.78 - 88, cy: altura * 0.7 - 88, r: 84, a: c.ouro, b: vermelho, atraso: -400 },
      { cx: largura * 0.08 + 62, cy: altura * 0.82 - 62, r: 58, a: vermelho, b: c.ouro, atraso: -1800 },
      { cx: largura * 0.93 - 70, cy: altura * 0.12 + 70, r: 66, a: c.ouro, b: c.branco, atraso: -900 },
    ] : []),
  ];
  return (
    <>
      {altura > 560 && (
        <Svg width={larguraDoAno} height={(larguraDoAno * 118) / 390} viewBox="0 700 390 118" style={[estilos.solto, { left: (largura - larguraDoAno) / 2, bottom: 26 }]} {...decorativo}>
          <TextoSvg x={195} y={806} textAnchor="middle" fontSize={130} fontWeight="700" letterSpacing={2} fill={c.ouro} fillOpacity={0.07} stroke={c.ouro} strokeOpacity={c.contornoDoAno} strokeWidth={1.5}>{ano}</TextoSvg>
        </Svg>
      )}
      {fogos.map((f, i) => <Fogo key={i} {...f} animar={animar} />)}
      <Queda largura={largura} altura={altura} animar={animar} miolo={miolo} peca={(camada, sorteio, x, y, i) => {
        const k = [0.7, 1, 1.35][camada];
        return { chave: String(i), estilo: {
          left: x, top: y, width: 12 * k, height: 3.4 * k, borderRadius: 0.8 * k, opacity: [0.45, 0.65, 0.85][camada],
          backgroundColor: [vermelho, c.ouro, c.branco, c.ouroClaro][i % 4], transform: [{ rotate: `${Math.round(sorteio() * 140 - 70)}deg` }],
        } };
      }} />
    </>
  );
}

function Fogo({ cx, cy, r, a, b, atraso, animar }: { cx: number; cy: number; r: number; a: string; b: string; atraso: number; animar: boolean }) {
  return (
    <Animated.View style={[estilos.solto, { left: cx - r - 4, top: cy - r - 4 }, laco(animar, FOGO, 2800, atraso, 'ease-out')]}>
      <RaiosDoFogo r={r} a={a} b={b} />
    </Animated.View>
  );
}

/** O desenho do rojão (sem movimento), também na ponta do batimento do Ano Novo. */
export function RaiosDoFogo({ r, a, b, raios = 14 }: { r: number; a: string; b: string; raios?: number }) {
  const todos = raiosDoFogo(r, raios);
  const traco = (par: boolean): ReactNode => {
    const d = todos.filter((q) => q.par === par).map((q) => `M${q.x1.toFixed(1)} ${q.y1.toFixed(1)}L${q.x2.toFixed(1)} ${q.y2.toFixed(1)}M${q.px.toFixed(1)} ${q.py.toFixed(1)}h0.1`).join('');
    return <Path d={d} stroke={par ? a : b} strokeWidth={r < 40 ? 1.2 : 2} strokeLinecap="round" fill="none" />;
  };
  return <Svg width={2 * r + 8} height={2 * r + 8} {...decorativo}>{traco(true)}{traco(false)}</Svg>;
}

// ── Gorro e chapéu ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Medidas do chapéu para um símbolo de largura `simbolo`: ele começa na esquerda do símbolo e a base fica no topo dele. */
export const medidasDoChapeu = (simbolo: number) => {
  const k = simbolo / 56;
  return { width: 74 * k, height: 58 * k, left: 0, top: -50 * k };
};

/** O gorro do Natal ou o chapéu do Ano Novo sobre o símbolo; quem usa posiciona com `medidasDoChapeu`. */
export function Chapeu({ festa, modo, simbolo }: { festa: Festa; modo: ModoDaAbertura; simbolo: number }) {
  const { width, height } = medidasDoChapeu(simbolo);
  return (
    <Svg width={width} height={height} viewBox="0 -50 74 58" {...decorativo}>
      {festa === 'natal' ? (
        <G transform={CHAPEU.natal.lugar}>
          <Path d={CHAPEU.natal.corpo} fill={NATAL[modo].gorro} />
          <Path d={CHAPEU.natal.dobra} fill="none" stroke={NATAL[modo].dobra} strokeWidth={1.6} strokeLinecap="round" />
          <Rect x={2} y={-9} width={51} height={11} rx={5.5} fill={NATAL[modo].aba} stroke={NATAL[modo].abaBorda} strokeWidth={1} />
          <Circle cx={60.5} cy={-11} r={6} fill={NATAL[modo].aba} stroke={NATAL[modo].abaBorda} strokeWidth={1} />
        </G>
      ) : (
        <G transform={CHAPEU['ano-novo'].lugar}>
          <Path d={CHAPEU['ano-novo'].corpo} fill={ANO_NOVO[modo].ouro} />
          {CHAPEU['ano-novo'].listras.map((d) => <Path key={d} d={d} fill={COR.marca} />)}
          <Circle cx={28} cy={-41} r={5} fill={COR.marca} />
        </G>
      )}
    </Svg>
  );
}

const estilos = StyleSheet.create({
  tudo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden', pointerEvents: 'none' },
  camada: { position: 'absolute', left: 0, right: 0 },
  solto: { position: 'absolute' },
  chao: { position: 'absolute', left: 0, bottom: 0 },
});
