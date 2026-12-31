import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import type { RegiaoDoMovimento } from '../dominio/perfilDeResistencia';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { Texto } from './Texto';

type PropsDoIcone = { size?: number; color?: string; strokeWidth?: number };
const curva = (d: string) => (({ size = 24, color, strokeWidth = 2 }: PropsDoIcone) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden><Path d={d} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" /></Svg>
)) as unknown as LucideIcon;

/**
 * As curvas da resistência ao longo do movimento (desce, sobe no meio, sobe no fim), na grade do Lucide para servirem também
 * de ícone do `Botao`. Decorativas: o texto ao lado diz o mesmo.
 */
export const CURVA_DA_RESISTENCIA: Record<RegiaoDoMovimento, LucideIcon> = {
  COMECO: curva('M2 7c7 0 11 9 20 10'),
  MEIO: curva('M2 18c5 0 6-12 10-12s5 12 10 12'),
  FINAL: curva('M2 17c9-1 13-10 20-10'),
};

/** A curva ao lado do nome do ponto. */
export function CurvaDaResistencia({ regiao }: { regiao: RegiaoDoMovimento }) {
  const { cores } = useTema();
  const Curva = CURVA_DA_RESISTENCIA[regiao];
  return <View aria-hidden><Curva size={32} color={cores.acao} strokeWidth={1.75} /></View>;
}

const BRACO = 62;
/** Do centro do maior peso até a borda do desenho. */
const FOLGA = 28;
/** Girando (`posicao`), o eixo fica no meio da altura; parada, o braço de cima está deitado e tudo cabe do eixo para baixo. */
const GIRANDO = { eixo: { x: 16, y: 75 }, altura: 150 };
const PARADA = { eixo: { x: FOLGA, y: FOLGA }, altura: FOLGA + BRACO + FOLGA };
/** A linha do nome do ponto de baixo, que fica embaixo dele: à direita está o peso do meio. */
const ALTURA_DO_NOME = 24;
const LARGURA_DO_NOME = 96;
/** Graus acima da horizontal de cada braço (de cima para baixo). A máquina gira: o braço deitado é o que pesa mais. */
const BRACOS: Record<RegiaoDoMovimento, readonly [number, number, number]> = { COMECO: [0, -45, -90], MEIO: [45, 0, -45], FINAL: [90, 45, 0] };

const ponta = (eixo: { x: number; y: number }, graus: number) => ({ x: eixo.x + BRACO * Math.cos((graus * Math.PI) / 180), y: eixo.y - BRACO * Math.sin((graus * Math.PI) / 180) });
/** Área proporcional ao peso, com um mínimo onde o número ainda cabe. */
const raio = (peso: number, soma: number) => (peso > 0 && soma > 0 ? 13 + 12 * Math.sqrt(peso / soma) : 6);

/**
 * A máquina de três pontos vista de lado: o eixo, um braço por ponto e o peso em cada um, maior onde pesa mais (perfil de
 * resistência, no editor do treinador e no treino do aluno). `textos` é o que vai dentro de cada peso; sem peso, a ponta fica
 * vazia. Parada, mostra a posição inicial: o braço de cima deitado, o do meio na diagonal e o de baixo reto para baixo. `posicao` gira
 * os braços: em qual parte do movimento a máquina está. O leitor de tela ouve só o `rotulo`.
 */
export function TresPontos({ pesos, textos, nomes, posicao, rotulo }: {
  pesos: readonly number[];
  textos?: readonly string[];
  nomes?: readonly string[];
  posicao?: RegiaoDoMovimento;
  rotulo: string;
}) {
  const { cores } = useTema();
  const soma = pesos.reduce((a, b) => a + b, 0);
  const { eixo, altura } = posicao ? GIRANDO : PARADA;
  const largura = eixo.x + BRACO + FOLGA;
  const alturaToda = altura + (nomes ? ALTURA_DO_NOME : 0);
  const pontos = BRACOS[posicao ?? 'COMECO'].map((graus, i) => ({ ...ponta(eixo, graus), r: raio(pesos[i] ?? 0, soma), cheio: (pesos[i] ?? 0) > 0 }));
  // Parada e com os nomes, a guia para no ponto de baixo: o nome dele fica logo embaixo e a linha o cortaria.
  const fimDaGuia = nomes && !posicao ? pontos[2]!.y : altura - 2;
  return (
    <View role="img" accessible accessibilityLabel={rotulo} style={{ width: largura + (nomes ? LARGURA_DO_NOME : 0), height: alturaToda }}>
      <Svg width={largura} height={altura} viewBox={`0 0 ${largura} ${altura}`}>
        <Line x1={eixo.x} y1={2} x2={eixo.x} y2={fimDaGuia} stroke={cores.bordaCampo} strokeWidth={1.5} strokeDasharray="4 4" />
        {pontos.map((p, i) => <Line key={`b${i}`} x1={eixo.x} y1={eixo.y} x2={p.x} y2={p.y} stroke={cores.bordaCampo} strokeWidth={10} strokeLinecap="round" />)}
        {pontos.map((p, i) => <Line key={`d${i}`} x1={eixo.x} y1={eixo.y} x2={p.x} y2={p.y} stroke={cores.superficie3} strokeWidth={6} strokeLinecap="round" />)}
        {pontos.map((p, i) => <Circle key={`p${i}`} cx={p.x} cy={p.y} r={p.r} fill={p.cheio ? cores.acao : cores.superficie} stroke={p.cheio ? cores.superficie : cores.textoSuave} strokeWidth={2} />)}
        <Circle cx={eixo.x} cy={eixo.y} r={10} fill={cores.superficie} stroke={cores.textoSuave} strokeWidth={3} />
        <Circle cx={eixo.x} cy={eixo.y} r={3} fill={cores.textoSuave} />
      </Svg>
      {pontos.map((p, i) => (
        <View key={i} pointerEvents="none" style={StyleSheet.absoluteFill}>
          {textos?.[i] && p.cheio ? (
            <View style={[estilos.dentro, { left: p.x - 27, top: p.y - 9 }]}>
              <Texto numerico maxFontSizeMultiplier={1} numberOfLines={1} cor={cores.sobreAcao} style={estilos.numero}>{textos[i]}</Texto>
            </View>
          ) : null}
          {nomes?.[i] ? (
            <Texto maxFontSizeMultiplier={1} numberOfLines={i === 2 ? 1 : 2} style={[estilos.nome, i === 2 ? { left: espaco(0.5), top: p.y + p.r + espaco(0.5) } : { left: p.x + p.r + espaco(1), top: p.y - 10 }]}>{nomes[i]}</Texto>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  dentro: { position: 'absolute', width: 54, height: 18, alignItems: 'center', justifyContent: 'center' },
  numero: { fontFamily: fontes.semi, fontSize: 12, lineHeight: 18, letterSpacing: -0.3 },
  nome: { position: 'absolute', fontFamily: fontes.semi, fontSize: 14, lineHeight: 20 },
});
