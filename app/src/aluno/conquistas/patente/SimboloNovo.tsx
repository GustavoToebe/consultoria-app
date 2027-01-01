import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import type { EstiloDoElo } from '../../../api/gamificacaoTipos';
import { ENFEITES_DA_PATENTE, type Enfeite, type FaceDaPatente, type Particulas } from '../../../dominio/comemoracaoDaPatente';
import {
  CHAMA, chamas, COROA, CRISTAIS, estrela, ESTRELAS_DO_OURO, LOURO, macia, ORIGEM_DA_ASA, parte, PENA_FECHADA, penas, PONTOS_DO_ANEL, pulo,
  RAIO_DO_ANEL, raioDeDentro, type Pena,
} from '../../../dominio/desenhoDaPatente';
import { BRANCO_DA_LUZ, FOGO_DA_LENDA } from '../../../tema/tokens';
import { DesenhoComEnfeites, DesenhoDaCoroa, DesenhoDaPena, DesenhoDoCristal, paradasDaFolha, paradasDaPena, ParDeFolhas, Tinta, tonsDaPatente, type Tons } from '../../../ui/EnfeitesDaPatente';
import { DesenhoDaPatente, useArteDoElo, useIdDaTinta } from '../../../ui/Patente';
import { caixa, cheio, type Palco } from './pecas';

/** Metade da caixa do símbolo com os enfeites: cabe a pena mais alta. */
const MEIA = 150;
/** O lado da arte de um estilo do elo, nas mesmas medidas: a pedra do Lapidado e o símbolo da arte ficam do mesmo tamanho. */
export const LADO_DA_ARTE = 210;

/** O que as peças do símbolo dividem: o centro da caixa, o tamanho da medida e quanto os enfeites já abriram (0 a 1). */
interface Conjunto { c: number; k: number; palco: Palco; tons: Tons; inicio: number; duracao: number }
/** Quanto os enfeites já abriram. */
const aberto = (cena: SharedValue<number>, inicio: number, duracao: number) => {
  'worklet';
  return macia(parte(cena.get(), inicio, duracao));
};

/**
 * O símbolo novo: vem de longe com um quique, abre os enfeites, recebe o brilho e fica flutuando. `parado` ("Reduzir
 * animações") mostra o desenho pronto, sem nenhuma peça em movimento. Noutro estilo do elo, a arte chega e flutua inteira.
 */
export function SimboloNovo({ palco, patente, estiloDoElo, escala, particulas, parado }: {
  palco: Palco; patente: FaceDaPatente; estiloDoElo?: EstiloDoElo; escala: number; particulas: Particulas; parado: boolean;
}) {
  const { x, y, u, cena, vida, tempos } = palco;
  const { codigo } = patente;
  const { arte, aoFalhar } = useArteDoElo(estiloDoElo, patente);
  const tons = tonsDaPatente(codigo, 'ESCURO');
  const { chega: [de, ate], abre, brilho } = tempos;
  const estilo = useAnimatedStyle(() => {
    const q = parte(cena.get(), de, ate - de);
    return {
      opacity: Math.min(1, q * 5),
      transform: [{ translateY: Math.sin(vida.get() * 1.9) * 3 * u * parte(cena.get(), brilho - 0.1, 0.6) }, { scale: q < 1 ? 1 + 1.4 * (1 - pulo(q)) : 1 }],
    };
  });
  if (arte) {
    const daArte = LADO_DA_ARTE * escala;
    return (
      <Animated.View testID="simbolo-novo" style={[caixa(x, y, daArte), parado ? null : estilo]}>
        <Image source={arte} onError={aoFalhar} accessible={false} style={{ width: daArte, height: daArte }} />
      </Animated.View>
    );
  }
  const lado = MEIA * 2 * escala;
  if (parado) {
    return (
      <View testID="simbolo-novo" style={caixa(x, y, lado)}>
        <Svg width={lado} height={lado} viewBox={`${-MEIA} ${-MEIA} ${MEIA * 2} ${MEIA * 2}`}><DesenhoComEnfeites patente={patente} tons={tons} /></Svg>
      </View>
    );
  }
  const { tem, penas: quantasPenas } = ENFEITES_DA_PATENTE[codigo];
  const com = (e: Enfeite) => tem.includes(e);
  const conjunto: Conjunto = { c: lado / 2, k: escala, palco, tons, inicio: abre[0], duracao: abre[1] - abre[0] };
  const pedra = 100 * escala;
  return (
    <Animated.View testID="simbolo-novo" style={[caixa(x, y, lado), estilo]}>
      {com('fogo') ? <Fogo {...conjunto} quantas={particulas.chamas} /> : null}
      {com('anel') ? <AnelDeLuz {...conjunto} /> : null}
      {([1, -1] as const).map((l) => (
        <View key={l} style={[cheio, l < 0 ? estilos.espelho : null]}>
          {com('asas') ? <Asa {...conjunto} quantas={quantasPenas} /> : null}
          {com('louros') ? LOURO.map((_, i) => <FolhasDoLouro key={i} {...conjunto} indice={i} />) : null}
        </View>
      ))}
      {com('cristais') ? CRISTAIS.map((_, i) => <Cristal key={i} {...conjunto} indice={i} />) : null}
      {com('estrelas') ? ESTRELAS_DO_OURO.map((_, i) => <EstrelaDoArco key={i} {...conjunto} indice={i} />) : null}
      <View style={caixa(conjunto.c, conjunto.c, pedra)}>
        <Svg width={pedra} height={pedra} viewBox="-50 -50 100 100"><DesenhoDaPatente patente={patente} /></Svg>
      </View>
      <BrilhoQuePassa centro={conjunto.c} raio={raioDeDentro(codigo) * escala} escala={escala} vida={vida} inicio={brilho - 0.05} repete />
      {com('coroa') ? <CoroaQueDesce {...conjunto} patente={patente} /> : null}
      {com('orbita') ? Array.from({ length: particulas.orbita }, (_, i) => <PontoEmOrbita key={i} {...conjunto} volta={(i / particulas.orbita) * 2 * Math.PI} />) : null}
    </Animated.View>
  );
}

/** Desenho pequeno, do tamanho da peça, centrado em (x, y) do conjunto. */
function Desenho({ meia, k, children }: { meia: number; k: number; children: ReactNode }) {
  return <Svg width={meia * 2 * k} height={meia * 2 * k} viewBox={`${-meia} ${-meia} ${meia * 2} ${meia * 2}`}>{children}</Svg>;
}

function Asa({ c, k, palco: { cena, vida }, tons, inicio, duracao, quantas }: Conjunto & { quantas: number }) {
  const [ox, oy] = [c + ORIGEM_DA_ASA[0] * k, c + ORIGEM_DA_ASA[1] * k];
  const bater = useAnimatedStyle(() => ({ transform: [{ rotate: `${Math.sin(vida.get() * 2) * 0.03}rad` }] }));
  const lista = penas(quantas);
  return (
    <Animated.View testID="asa" style={[cheio, { transformOrigin: `${ox}px ${oy}px` }, bater]}>
      {lista.map((p, i) => ({ p, i })).reverse().map(({ p, i }) => (
        <PenaQueAbre key={i} pena={p} atraso={(i * 0.5) / quantas} x={ox} y={oy} k={k} cena={cena} tons={tons} inicio={inicio} duracao={duracao} />
      ))}
    </Animated.View>
  );
}
function PenaQueAbre({ pena: { d, comprimento, angulo }, atraso, x, y, k, cena, tons, inicio, duracao }: {
  pena: Pena; atraso: number; x: number; y: number; k: number; cena: SharedValue<number>; tons: Tons; inicio: number; duracao: number;
}) {
  const id = useIdDaTinta();
  const estilo = useAnimatedStyle(() => {
    const q = Math.min(1, Math.max(0, aberto(cena, inicio, duracao) * 1.5 - atraso));
    return { opacity: q > 0 ? 1 : 0, transform: [{ rotate: `${angulo * q + PENA_FECHADA * (1 - q)}rad` }, { scaleX: Math.max(0.01, pulo(q)) }] };
  });
  const largura = comprimento + 2;
  return (
    <Animated.View style={[estilos.pena, { left: x, top: y - 14 * k, width: largura * k, height: 28 * k }, estilo]}>
      <Svg width={largura * k} height={28 * k} viewBox={`0 -14 ${largura} 28`}><Tinta id={id} paradas={paradasDaPena(tons)} deitado /><DesenhoDaPena d={d} tinta={id} /></Svg>
    </Animated.View>
  );
}

function FolhasDoLouro({ c, k, palco: { cena }, tons, inicio, duracao, indice }: Conjunto & { indice: number }) {
  const id = useIdDaTinta();
  const peca = LOURO[indice];
  const estilo = useAnimatedStyle(() => {
    const q = Math.min(1, Math.max(0, aberto(cena, inicio, duracao) * 9.5 - indice));
    return { opacity: q > 0 ? 1 : 0, transform: [{ scale: Math.max(0.01, pulo(q)) }] };
  });
  return (
    <Animated.View testID="louro" style={[caixa(c + peca.x * k, c + peca.y * k, 48 * k), estilo]}>
      <Desenho meia={24} k={k}><Tinta id={id} paradas={paradasDaFolha(tons)} /><ParDeFolhas peca={peca} tinta={id} cor={tons.luz} /></Desenho>
    </Animated.View>
  );
}

function Cristal({ c, k, palco: { cena, vida }, tons, inicio, duracao, indice }: Conjunto & { indice: number }) {
  const [x, y, raio] = CRISTAIS[indice];
  const estilo = useAnimatedStyle(() => {
    const e = pulo(parte(aberto(cena, inicio, duracao), indice * 0.08, 0.5));
    return {
      opacity: e > 0 ? 1 : 0,
      transform: [
        { translateX: x * (0.5 + 0.5 * e) * k }, { translateY: (y + Math.sin(vida.get() * 1.7 + indice) * 3) * k },
        { rotate: `${(x > 0 ? 0.3 : -0.3) + Math.sin(vida.get() + indice) * 0.08}rad` }, { scale: Math.max(0.01, e) },
      ],
    };
  });
  return <Animated.View testID="cristal" style={[caixa(c, c, raio * 3.6 * k), estilo]}><Desenho meia={raio * 1.8} k={k}><DesenhoDoCristal raio={raio} tons={tons} /></Desenho></Animated.View>;
}

function EstrelaDoArco({ c, k, palco: { cena }, tons, inicio, duracao, indice }: Conjunto & { indice: number }) {
  const [x, y, raio] = ESTRELAS_DO_OURO[indice];
  const estilo = useAnimatedStyle(() => {
    const q = parte(aberto(cena, inicio, duracao), 0.35 + Math.abs(indice - 2) * 0.13, 0.35);
    return { opacity: q > 0 ? 1 : 0, transform: [{ scale: Math.max(0.01, pulo(q)) }] };
  });
  return <Animated.View testID="estrela" style={[caixa(c + x * k, c + y * k, raio * 2 * k), estilo]}><Desenho meia={raio} k={k}><Path d={estrela(0, 0, raio)} fill={tons.luz} /></Desenho></Animated.View>;
}

/** O anel do Bronze se desenha em doze trechos, cada um com o seu ponto de luz. */
function AnelDeLuz(conjunto: Conjunto) {
  return PONTOS_DO_ANEL.map((_, i) => <TrechoDoAnel key={i} {...conjunto} indice={i} />);
}
function TrechoDoAnel({ c, k, palco: { cena }, tons, inicio, duracao, indice }: Conjunto & { indice: number }) {
  const [x, y] = PONTOS_DO_ANEL[indice];
  const [x2, y2] = PONTOS_DO_ANEL[(indice + 1) % PONTOS_DO_ANEL.length];
  const estilo = useAnimatedStyle(() => ({ opacity: parte(aberto(cena, inicio, duracao), indice / 12, 1 / 12) }));
  return (
    <Animated.View testID="anel" style={[caixa(c + x * k, c + y * k, 72 * k), estilo]}>
      <Desenho meia={36} k={k}>
        <Path d={`M0 0A${RAIO_DO_ANEL} ${RAIO_DO_ANEL} 0 0 1 ${(x2 - x).toFixed(2)} ${(y2 - y).toFixed(2)}`} fill="none" stroke={tons.luz} strokeWidth={2.5} />
        <Circle r={2.6} fill={tons.claro} />
      </Desenho>
    </Animated.View>
  );
}

function CoroaQueDesce({ c, k, palco: { cena }, tons, inicio, patente }: Conjunto & { patente: FaceDaPatente }) {
  const estilo = useAnimatedStyle(() => {
    const a = parte(cena.get(), inicio + 0.35, 0.4);
    return { opacity: Math.min(1, a * 3), transform: [{ translateY: -(1 - pulo(a)) * COROA.descida * k }] };
  });
  return <Animated.View testID="coroa" style={[caixa(c, c + COROA.y * k, 64 * k), estilo]}><Desenho meia={32} k={k}><DesenhoDaCoroa codigo={patente.codigo} tons={tons} /></Desenho></Animated.View>;
}

function PontoEmOrbita({ c, k, palco: { cena, vida }, tons, inicio, duracao, volta }: Conjunto & { volta: number }) {
  const estilo = useAnimatedStyle(() => {
    const g = vida.get() * 1.3 + volta;
    return {
      opacity: (Math.sin(g) > 0 ? 0.95 : 0.35) * aberto(cena, inicio, duracao),
      transform: [{ translateX: 80 * Math.cos(g) * k }, { translateY: (22 * Math.sin(g) + 8) * k }],
    };
  });
  return <Animated.View testID="particula" style={[caixa(c, c, 4.8 * k), { borderRadius: 2.4 * k, backgroundColor: tons.claro }, estilo]} />;
}

function Fogo({ c, k, palco: { cena, vida }, inicio, duracao, quantas }: Conjunto & { quantas: number }) {
  return chamas(quantas).map((chama, i) => <Chama key={i} c={c} k={k} cena={cena} vida={vida} inicio={inicio} duracao={duracao} chama={chama} />);
}
function Chama({ c, k, cena, vida, inicio, duracao, chama }: {
  c: number; k: number; cena: SharedValue<number>; vida: SharedValue<number>; inicio: number; duracao: number; chama: ReturnType<typeof chamas>[number];
}) {
  const { x, velocidade, fase, tamanho, brasa } = chama;
  const estilo = useAnimatedStyle(() => {
    const alto = (fase + vida.get() * velocidade) % 1;
    return {
      opacity: 0.75 * (1 - alto) * aberto(cena, inicio, duracao),
      transform: [{ translateX: x * (1 - 0.35 * alto) * k }, { translateY: (46 - alto * 140) * k }, { scale: Math.max(0.01, Math.sin(Math.min(1, alto * 4) * (Math.PI / 2)) * (1 - alto)) }],
    };
  });
  const lado = 3.2 * tamanho * k;
  return (
    <Animated.View testID="particula" style={[caixa(c, c, lado), estilo]}>
      <Svg width={lado} height={lado} viewBox="-1.6 -1.6 3.2 3.2"><Path d={CHAMA} fill={brasa ? FOGO_DA_LENDA.brasa : FOGO_DA_LENDA.ouro} /></Svg>
    </Animated.View>
  );
}

/** A faixa de luz que atravessa o símbolo; com `repete`, de novo a cada 2,6 s. */
export function BrilhoQuePassa({ centro, raio, escala, vida, inicio, repete = false }: {
  centro: number; raio: number; escala: number; vida: SharedValue<number>; inicio: number; repete?: boolean;
}) {
  const id = useIdDaTinta();
  const estilo = useAnimatedStyle(() => {
    const t = vida.get() - inicio;
    const b = t < 0.85 || !repete ? t / 0.55 : (((t - 0.85) % 2.6) - 0.9) / 0.7;
    return { opacity: b > 0 && b < 1 ? 1 : 0, transform: [{ rotate: '0.45rad' }, { translateX: (180 * b - 90) * escala }] };
  });
  return (
    <View style={[caixa(centro, centro, raio * 2), estilos.recorte, { borderRadius: raio }]}>
      <Animated.View style={[caixa(raio, raio, 32 * escala, 160 * escala), estilo]}>
        <Svg width={32 * escala} height={160 * escala}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
              <Stop offset={0} stopColor={BRANCO_DA_LUZ} stopOpacity={0} />
              <Stop offset={0.5} stopColor={BRANCO_DA_LUZ} stopOpacity={0.85} />
              <Stop offset={1} stopColor={BRANCO_DA_LUZ} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${id})`} />
        </Svg>
      </Animated.View>
    </View>
  );
}

const estilos = StyleSheet.create({
  espelho: { transform: [{ scaleX: -1 }] },
  pena: { position: 'absolute', transformOrigin: '0% 50%' },
  recorte: { overflow: 'hidden' },
});
