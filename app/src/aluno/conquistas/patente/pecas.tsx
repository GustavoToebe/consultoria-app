import { StyleSheet, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { alcanceDosRaios, cintilacao, cintilacoes, entrando, parte, pontosDeLuz, raiosDeLuz, riscos, saindo } from '../../../dominio/desenhoDaPatente';
import type { CodigoDaPatente, TemposDaPatente } from '../../../dominio/comemoracaoDaPatente';
import { BRANCO_DA_LUZ, CLARO_DA_PATENTE, LUZ_DA_PATENTE } from '../../../tema/tokens';
import { useIdDaTinta } from '../../../ui/Patente';
import type { RelogioDaCena } from './relogio';

/**
 * As luzes da tela cheia: halo, raios, riscos puxados, anéis, cintilações, pontos e o clarão. Cada camada é uma peça que só
 * muda transform e opacidade. `u` é o tamanho de uma medida do desenho (a prévia tem 390 de largura).
 */
export interface Palco extends RelogioDaCena { x: number; y: number; u: number; tempos: TemposDaPatente }

/** Caixa centrada em (x, y). */
export const caixa = (x: number, y: number, largura: number, altura = largura): ViewStyle =>
  ({ position: 'absolute', left: x - largura / 2, top: y - altura / 2, width: largura, height: altura });

/** Luz é mancha: desenhada pequena e ampliada, para não ocupar a memória de um desenho do tamanho da tela. */
function Mancha({ raio, reducao, cor, opacidade = 1, raios }: { raio: number; reducao: number; cor: string; opacidade?: number; raios?: string }) {
  const id = useIdDaTinta();
  const lado = (raio * 2) / reducao;
  return (
    <Svg width={lado} height={lado} viewBox="-100 -100 200 200">
      <Defs>
        <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={100} fx={0} fy={0}>
          <Stop offset={0} stopColor={cor} stopOpacity={opacidade} />
          <Stop offset={1} stopColor={cor} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {raios ? <Path d={raios} fill={`url(#${id})`} /> : <Circle r={100} fill={`url(#${id})`} />}
    </Svg>
  );
}

const REDUCAO_DO_HALO = 4;
/** Antes do estouro, a luz do símbolo antigo cresce; depois, a do novo acende. */
export function HaloAntigo({ palco: { x, y, u, cena, tempos }, cor }: { palco: Palco; cor: string }) {
  const { carrega: [de, ate], estoura } = tempos;
  const raio = 210 * u;
  const estilo = useAnimatedStyle(() => ({
    opacity: cena.get() < estoura ? 0.12 + 0.5 * entrando(parte(cena.get(), de, ate - de)) : 0,
    transform: [{ scale: REDUCAO_DO_HALO }],
  }));
  return <Animated.View style={[caixa(x, y, (raio * 2) / REDUCAO_DO_HALO), estilo]}><Mancha raio={raio} reducao={REDUCAO_DO_HALO} cor={cor} /></Animated.View>;
}
export function HaloNovo({ palco: { x, y, u, cena, tempos: { estoura } }, cor }: { palco: Palco; cor: string }) {
  const raio = 330 * u;
  const estilo = useAnimatedStyle(() => ({
    opacity: cena.get() < estoura ? 0 : 0.62 * saindo(parte(cena.get(), estoura, 0.5)), transform: [{ scale: REDUCAO_DO_HALO }],
  }));
  return <Animated.View style={[caixa(x, y, (raio * 2) / REDUCAO_DO_HALO), estilo]}><Mancha raio={raio} reducao={REDUCAO_DO_HALO} cor={cor} /></Animated.View>;
}

const REDUCAO_DOS_RAIOS = 2;
/** Duas camadas de raios girando devagar, uma para cada lado. */
export function RaiosDeLuz({ palco, codigo }: { palco: Palco; codigo: CodigoDaPatente }) {
  return (
    <>
      <CamadaDeRaios palco={palco} codigo={codigo} giro={0.16} opacidade={0.34} fatia={1} />
      <CamadaDeRaios palco={palco} codigo={codigo} giro={-0.1} opacidade={0.2} fatia={0.72} />
    </>
  );
}
function CamadaDeRaios({ palco: { x, y, u, cena, vida, tempos: { estoura } }, codigo, giro, opacidade, fatia }: {
  palco: Palco; codigo: CodigoDaPatente; giro: number; opacidade: number; fatia: number;
}) {
  const raio = alcanceDosRaios(codigo) * fatia * u;
  const estilo = useAnimatedStyle(() => {
    const aberto = saindo(parte(cena.get(), estoura + 0.05, 0.7));
    return { opacity: aberto > 0 ? 1 : 0, transform: [{ rotate: `${vida.get() * giro}rad` }, { scale: REDUCAO_DOS_RAIOS * Math.max(0.01, aberto) }] };
  });
  return (
    <Animated.View style={[caixa(x, y, (raio * 2) / REDUCAO_DOS_RAIOS), estilo]}>
      <Mancha raio={raio} reducao={REDUCAO_DOS_RAIOS} cor={LUZ_DA_PATENTE[codigo]} opacidade={opacidade} raios={raiosDeLuz(codigo, 100)} />
    </Animated.View>
  );
}

/** Riscos de luz puxados para o símbolo que vai quebrar. */
export function RiscosPuxados({ palco, quantos, cor }: { palco: Palco; quantos: number; cor: string }) {
  return riscos(quantos).map((r, k) => <Risco key={k} palco={palco} risco={r} cor={k % 3 ? cor : BRANCO_DA_LUZ} />);
}
function Risco({ palco: { x, y, u, cena, tempos }, risco: { angulo, inicio, raio }, cor }: { palco: Palco; risco: ReturnType<typeof riscos>[number]; cor: string }) {
  const ritmo = tempos.estoura / 1.1;
  const estilo = useAnimatedStyle(() => {
    const q = parte(cena.get(), inicio * ritmo, 0.34 * ritmo);
    const r = (raio * (1 - entrando(q)) + 9) * u;
    return {
      opacity: q > 0 && q < 1 ? 0.9 * Math.min(1, q * 4) : 0,
      transform: [{ translateX: r * Math.cos(angulo) }, { translateY: r * Math.sin(angulo) }, { rotate: `${angulo}rad` }],
    };
  });
  return <Animated.View style={[caixa(x, y, 17 * u, 1.8 * u), { borderRadius: u, backgroundColor: cor }, estilo]} />;
}

/** Os anéis de choque: quanto esperam, a espessura e até onde vão. */
const ANEIS = [[0, 10, 370], [0.1, 4, 450], [0.45, 3, 340]] as const;
export function AneisDeChoque({ palco, cor }: { palco: Palco; cor: string }) {
  return ANEIS.map(([espera, traco, raio]) => <Anel key={espera} palco={palco} espera={espera} traco={traco} raio={raio} cor={espera ? cor : BRANCO_DA_LUZ} />);
}
function Anel({ palco: { x, y, u, cena, tempos: { estoura } }, espera, traco, raio, cor }: { palco: Palco; espera: number; traco: number; raio: number; cor: string }) {
  const estilo = useAnimatedStyle(() => {
    const q = parte(cena.get(), estoura + espera, 0.75);
    return { opacity: q > 0 && q < 1 ? (1 - q) * 0.9 : 0, transform: [{ scale: (40 + (raio - 40) * saindo(q)) / raio }] };
  });
  return <Animated.View style={[caixa(x, y, raio * 2 * u), { borderRadius: raio * u, borderWidth: traco * u, borderColor: cor }, estilo]} />;
}

/** Estrelinhas de quatro pontas piscando em volta. */
export function Cintilacoes({ palco, quantas }: { palco: Palco; quantas: number }) {
  return cintilacoes(quantas).map((c, k) => <Cintilacao key={k} palco={palco} item={c} />);
}
function Cintilacao({ palco: { x, y, u, cena, vida, tempos }, item }: { palco: Palco; item: ReturnType<typeof cintilacoes>[number] }) {
  const [abre] = tempos.abre;
  const { fase, raio } = item;
  const estilo = useAnimatedStyle(() => {
    const s = cena.get() > abre ? Math.sin((((vida.get() + fase) % 1.6) / 1.6) * Math.PI) : 0;
    return { opacity: 0.9 * s, transform: [{ scale: Math.max(0.01, s) }] };
  });
  const lado = raio * 2 * u;
  return (
    <Animated.View testID="particula" style={[caixa(x + item.x * u, y + item.y * u, lado), estilo]}>
      <Svg width={lado} height={lado} viewBox={`${-raio} ${-raio} ${raio * 2} ${raio * 2}`}><Path d={cintilacao(raio)} fill={BRANCO_DA_LUZ} /></Svg>
    </Animated.View>
  );
}

/** Pontos de luz subindo devagar. */
export function PontosDeLuz({ palco, quantos, cor }: { palco: Palco; quantos: number; cor: string }) {
  return pontosDeLuz(quantos).map((p) => <PontoDeLuz key={p.k} palco={palco} item={p} cor={cor} />);
}
function PontoDeLuz({ palco: { x, y, u, cena, vida, tempos: { brilho } }, item, cor }: { palco: Palco; item: ReturnType<typeof pontosDeLuz>[number]; cor: string }) {
  const { velocidade, fase, k, raio } = item;
  const estilo = useAnimatedStyle(() => {
    const alto = (fase + vida.get() * velocidade) % 1;
    return {
      opacity: 0.7 * Math.sin(alto * Math.PI) * parte(cena.get(), brilho - 0.1, 0.6),
      transform: [{ translateX: Math.sin(vida.get() + k) * 8 * u }, { translateY: (250 - alto * 480) * u }],
    };
  });
  return <Animated.View testID="particula" style={[caixa(x + item.x * u, y, raio * 2 * u), { borderRadius: raio * u, backgroundColor: cor }, estilo]} />;
}

/** O clarão do estouro: um só, curto e que só diminui. */
export function Clarao({ palco: { x, y, cena, tempos: { estoura } }, codigo, raio, duracao }: { palco: Palco; codigo: CodigoDaPatente; raio: number; duracao: number }) {
  const id = useIdDaTinta();
  const lado = (raio * 2) / 8;
  const estilo = useAnimatedStyle(() => {
    const f = cena.get() < estoura ? 0 : 1 - parte(cena.get(), estoura, duracao);
    return { opacity: f * f, transform: [{ scale: 8 }] };
  });
  return (
    <Animated.View style={[caixa(x, y, lado), estilo]}>
      <Svg width={lado} height={lado} viewBox="-100 -100 200 200">
        <Defs>
          <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={100} fx={0} fy={0}>
            <Stop offset={0} stopColor={BRANCO_DA_LUZ} stopOpacity={1} />
            <Stop offset={0.35} stopColor={CLARO_DA_PATENTE[codigo]} stopOpacity={0.8} />
            <Stop offset={1} stopColor={LUZ_DA_PATENTE[codigo]} stopOpacity={0.18} />
          </RadialGradient>
        </Defs>
        <Circle r={142} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

export const cheio = StyleSheet.absoluteFill;
