import NetInfo from '@react-native-community/netinfo';
import { useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ABERTURAS, amostrar, curvar, CURVA, duracaoRestante, type Fase, faseVisivel, fracaoNaPrevia, proximaFase, SAIDA } from './animacoes';
import { sortearSemRepetirGuardado } from './armazenamento';
import { CenaDaAbertura } from './CenaDaAbertura';
import { Fundo } from './Fundo';
import { useMovimentoReduzidoDaAbertura, useRelogio } from './ganchos';
import { Simbolo } from './Marca';
import {
  CHAVE_ULTIMA_ABERTURA,
  CHAVE_ULTIMO_CARREGAMENTO,
  COR,
  TEMPO,
  VARIACOES_DE_ABERTURA,
  VARIACOES_DE_CARREGAMENTO,
  type VariacaoDeAbertura,
  type VariacaoDeCarregamento,
} from './medidas';
import { EnfeitesDaFesta } from '../ui/EnfeitesDaFesta';
import { TelaDeCarregamento } from './TelaDeCarregamento';
import { escolherVisual, ProvedorDoVisual, type VisualDaAbertura } from './visual';

type Variacoes = { abertura: VariacaoDeAbertura; carregamento: VariacaoDeCarregamento; visual: VisualDaAbertura };

/** As 8 s da mensagem de demora contam do primeiro render deste módulo (a abertura monta uma vez por abertura a frio). */
let inicioDoModulo: number | null = null;
const inicioDoRelogio = () => (inicioDoModulo ??= Date.now());

async function escolherVariacoes(): Promise<Variacoes> {
  const [abertura, carregamento, visual] = await Promise.all([
    sortearSemRepetirGuardado(CHAVE_ULTIMA_ABERTURA, VARIACOES_DE_ABERTURA.length),
    sortearSemRepetirGuardado(CHAVE_ULTIMO_CARREGAMENTO, VARIACOES_DE_CARREGAMENTO.length),
    escolherVisual(),
  ]);
  // Natal e Ano Novo têm uma abertura só, a do Empilhar com o gorro ou o chapéu; o sorteio segue contando para depois.
  return { visual, abertura: visual.festa ? 'empilhar' : VARIACOES_DE_ABERTURA[abertura], carregamento: VARIACOES_DE_CARREGAMENTO[carregamento] };
}

/** Fração da abertura em que o fundo termina de clarear (o nome só aparece na metade). */
const CLAREIA_ATE = 0.3;
/** A abertura roda antes do `SafeAreaProvider` e ocupa a janela inteira: folga fixa para a barra do relógio. */
const TOPO_SEGURO = 32;

type Props = {
  /** O app está pronto para aparecer (fontes, sessão). Chegou durante a animação: ela acelera. */
  pronto: boolean;
  /** Chamado quando a saída terminou: quem monta tira a abertura da tela. */
  aoTerminar: () => void;
  /** Chamado quando as barras já estão desenhadas (hora de esconder a abertura nativa, sem salto). */
  aoPrimeiroQuadro?: () => void;
};

/**
 * Abertura do celular (Android e iOS; a web é o HTML do `public/index.html`). Começa idêntica à abertura nativa (as três
 * barras no centro), anima a variação sorteada em `TEMPO.aberturaMs` e, se o app ainda não está pronto, mostra o
 * carregamento sobre o mesmo fim. Pronto, sai com fade e zoom leve.
 */
export function AberturaDoApp({ pronto, aoTerminar, aoPrimeiroQuadro }: Props) {
  const reduzido = useMovimentoReduzidoDaAbertura();
  const [inicio] = useState(inicioDoRelogio);
  const [faseGuardada, setFase] = useState<Fase>('barras');
  const [variacoes, setVariacoes] = useState<Variacoes | null>(null);
  const janela = useWindowDimensions();
  const [medida, setMedida] = useState<{ largura: number; altura: number } | null>(null);
  const desenhou = useRef(false);
  const progresso = useSharedValue(0);
  const entrada = useSharedValue(0);
  const saida = useSharedValue(0);
  const relogio = useRelogio(!reduzido);
  // A abertura roda fora da sessão: escuta a rede sozinha, só para trocar o título da demora por "Sem conexão.".
  const [semConexao, setSemConexao] = useState(false);
  useEffect(() => NetInfo.addEventListener((estado) => setSemConexao(estado.isConnected === false)), []);

  const fase = faseVisivel(faseGuardada, { pronto, reduzido });
  const semPronto = faseVisivel(faseGuardada, { pronto: false, reduzido });

  useEffect(() => {
    let vivo = true;
    void escolherVariacoes().then((escolhidas) => {
      if (!vivo) return;
      setVariacoes(escolhidas);
      setFase((f) => proximaFase(f, 'variacaoEscolhida'));
    });
    return () => {
      vivo = false;
    };
  }, []);

  // Animação: recomeça do ponto em que está quando `pronto` muda, para acelerar o resto.
  useEffect(() => {
    if (semPronto !== 'animando') return;
    const acabou = () => setFase((f) => proximaFase(f, 'animacaoAcabou'));
    progresso.set(
      withTiming(1, { duration: duracaoRestante(progresso.get(), pronto), easing: Easing.linear }, (terminou) => {
        if (terminou) scheduleOnRN(acabou);
      }),
    );
    return () => cancelAnimation(progresso);
  }, [semPronto, pronto, progresso]);

  // O carregamento só entra se a animação acabou antes do `pronto` (pronto no fim, sai direto do fim da abertura). Com
  // movimento reduzido ele é o próprio logo final, então aparece na hora.
  useEffect(() => {
    if (semPronto !== 'carregando') return;
    if (reduzido) entrada.set(1);
    else if (fase === 'carregando') entrada.set(withTiming(1, { duration: TEMPO.saidaMs, easing: Easing.linear }));
  }, [semPronto, fase, reduzido, entrada]);

  useEffect(() => {
    if (fase !== 'saindo') return;
    saida.set(
      withTiming(1, { duration: TEMPO.saidaMs, easing: Easing.linear }, (terminou) => {
        if (terminou) scheduleOnRN(aoTerminar);
      }),
    );
  }, [fase, aoTerminar, saida]);

  const receita = variacoes ? ABERTURAS[variacoes.abertura] : null;
  const ladoALado = variacoes?.abertura === 'brilho';

  const estiloDaSaida = useAnimatedStyle(() => {
    const s = saida.get();
    // Movimento reduzido: só o fade.
    return { opacity: amostrar(SAIDA.opacidade, s), transform: [{ scale: reduzido ? 1 : amostrar(SAIDA.escala, s) }] };
  });
  // A abertura nativa é sempre escura: no modo claro o fundo clareia no começo da animação, antes do nome.
  const claro = variacoes?.visual.modo === 'CLARO';
  const estiloDoClaro = useAnimatedStyle(() => ({ opacity: reduzido ? 1 : Math.min(1, progresso.get() / CLAREIA_ATE) }));
  const estiloDoFundo = useAnimatedStyle(() => ({
    opacity: reduzido || !receita ? 1 : amostrar(receita.grade, fracaoNaPrevia(receita, progresso.get())),
  }));
  // O carregamento entra por cima do fim da abertura. Empilhadas, as peças coincidem e a cena some só no fim da entrada;
  // o Brilho termina lado a lado, então as duas se cruzam.
  const estiloDaCena = useAnimatedStyle(() => {
    const e = entrada.get();
    return { opacity: ladoALado ? 1 - curvar(CURVA.easeOut, e) : e >= 1 ? 0 : 1 };
  });
  const estiloDoCarregamento = useAnimatedStyle(() => ({ opacity: curvar(CURVA.easeOut, entrada.get()) }));

  function aoMedir(evento: LayoutChangeEvent) {
    const { width, height } = evento.nativeEvent.layout;
    setMedida({ largura: width, altura: height });
    if (desenhou.current) return;
    desenhou.current = true;
    // Dois quadros depois do layout as barras já estão na tela: aí a abertura nativa pode sumir sem salto.
    requestAnimationFrame(() => requestAnimationFrame(() => aoPrimeiroQuadro?.()));
  }

  const { largura, altura } = medida ?? { largura: janela.width, altura: janela.height };
  return (
    <Animated.View
      testID="abertura-do-app"
      style={[StyleSheet.absoluteFill, estilos.raiz, estiloDaSaida]}
      onLayout={aoMedir}
      pointerEvents={fase === 'saindo' ? 'none' : 'auto'}
    >
      {fase === 'barras' || !variacoes ? (
        <View style={estilos.centro} accessible accessibilityRole="image" accessibilityLabel="Overtraining">
          <Simbolo />
        </View>
      ) : (
        <ProvedorDoVisual value={variacoes.visual}>
          {claro && <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: variacoes.visual.cores.fundo }, estiloDoClaro]} pointerEvents="none" />}
          <Animated.View style={[StyleSheet.absoluteFill, estiloDoFundo]} pointerEvents="none">
            <Fundo largura={largura} altura={altura} relogio={reduzido ? null : relogio} />
            {variacoes.visual.festa && (
              <EnfeitesDaFesta festa={variacoes.visual.festa} modo={variacoes.visual.modo} largura={largura} altura={altura} animar={!reduzido}
                topoSeguro={TOPO_SEGURO} miolo={{ cx: largura / 2, cy: altura / 2, rx: 190, ry: 130, cor: variacoes.visual.cores.fundo }} />
            )}
          </Animated.View>
          {!reduzido && (
            <Animated.View style={[StyleSheet.absoluteFill, estiloDaCena]} pointerEvents="none">
              <CenaDaAbertura variacao={variacoes.abertura} progresso={progresso} cx={largura / 2} cy={altura / 2} />
            </Animated.View>
          )}
          {semPronto === 'carregando' && (
            <Animated.View style={[StyleSheet.absoluteFill, estiloDoCarregamento]} pointerEvents="box-none">
              <TelaDeCarregamento
                largura={largura}
                altura={altura}
                variacao={reduzido ? 'base' : variacoes.carregamento}
                relogio={reduzido ? null : relogio}
                inicio={inicio}
                semConexao={semConexao}
              />
            </Animated.View>
          )}
        </ProvedorDoVisual>
      )}
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  raiz: { backgroundColor: COR.fundo, zIndex: 1000 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
