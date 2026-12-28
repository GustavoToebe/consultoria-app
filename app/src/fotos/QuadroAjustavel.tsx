import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import {
  ajustePadrao,
  centralizarEm,
  ehPadrao,
  fatorDaRoda,
  fotoGirada,
  girarAjuste,
  limitarAjuste,
  moverPorPixels,
  moverPorTeclado,
  textoDoZoom,
  zoomNoPonto,
  zoomPorPasso,
  type Enquadramento,
  type Geometria,
  type Tamanho,
} from '../dominio/enquadramento';
import { CAMADA_DA_FOTO } from '../tema/tokens';
import { useTema } from '../tema/TemaProvider';
import { useEnderecoDoBlob } from '../ui/ImagemProtegida';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { useMovimentoReduzido } from '../ui/useMovimentoReduzido';

/** Restaurar desliza (150 ms); o resto é manipulação direta, sem animação. */
const DURACAO_DO_RESTAURAR = 150;
/** A roda chega em rajadas: o estado recebe o valor quando ela para. */
const ESPERA_DA_RODA = 150;
/** Depois de uma tecla, de um botão ou do deslizante, as guias ficam este tempo e somem. */
const DURACAO_DO_PULSO = 700;

export type EstadoDaFoto = Tamanho | 'erro';

interface Props {
  chave: string;
  /** Nome da foto para o leitor ("Comparação, 01/01/2026"). */
  descricao: string;
  /** Data curta do nome do quadro ("Enquadrar foto de 01/01, zoom 150%"). */
  rotuloDaData: string;
  /** De onde vem a foto: baixada pela API com o token (`carregar`) ou já no aparelho (`endereco`, `file:`/`blob:`/`data:`). */
  carregar?: () => Promise<Blob>;
  endereco?: string;
  /** Retângulo do quadro na tela (px da tela); numa arte, também o canto e o preto de fundo do arquivo. */
  estilo: { left: number; top: number; width: number; height: number; borderRadius?: number; backgroundColor?: string };
  /** O mesmo quadro em px do arquivo, e os outros em que a foto sai (os três formatos). */
  quadro: Tamanho;
  outrosQuadros: readonly Tamanho[];
  ajuste: Enquadramento;
  escolhida: boolean;
  /** Borda na cor de ação na escolhida (mais de uma foto na prévia: diz qual os controles ajustam). Só na tela, nunca no arquivo. */
  marcarEscolhida: boolean;
  /** Id do texto com as instruções do teclado (um só por prévia). */
  instrucoesId: string;
  aoAjustar: (ajuste: Enquadramento, anuncio?: string) => void;
  aoCarregar: (estado: EstadoDaFoto) => void;
  aoEscolher: () => void;
  /** Gesto em andamento (arrastar, pinça, roda): liga as guias da prévia; parado, elas somem. */
  aoAtivar: (ativo: boolean) => void;
  /** Nome do quadro para o leitor, no lugar de "Enquadrar foto de <data>" (o zoom vem depois, igual). */
  nome?: string;
  /**
   * Celular: o arrasto anda nos dois eixos desde o começo (folha que não rola, como o "Ajustar foto"). Sem isto ele começa
   * só na horizontal, para o vertical continuar rolando a folha "Criar imagem".
   */
  arrastoLivre?: boolean;
}

/**
 * Quadro da prévia que se enquadra: arrastar move, pinça e roda aproximam no ponto, tocar no quadro escolhido centraliza
 * (no outro, só o escolhe), teclado com setas, `+`/`−`, `[`/`]` e `0`. A conta é a do servidor (`dominio/enquadramento`):
 * a prévia mostra o que o arquivo terá. Durante o gesto os valores vivem em shared values; o estado (do `CartaoFotos`)
 * só recebe o resultado no fim. Fundo preto da prévia = faixas pretas quando a foto inteira não cobre o quadro.
 */
export function QuadroAjustavel(props: Props) {
  const { chave, descricao, rotuloDaData, carregar, estilo, quadro, outrosQuadros, ajuste, escolhida, instrucoesId } = props;
  const { cores } = useTema();
  const reduzido = useMovimentoReduzido();
  const baixada = useCarregar(carregar ? chave : null, () => (carregar ? carregar() : Promise.reject(new Error('sem foto'))));
  const lida = useEnderecoDoBlob(baixada.dados);
  const endereco = props.endereco ?? lida.endereco;
  const [falhouNoAparelho, setFalhouNoAparelho] = useState(false);
  const erro = carregar ? baixada.erro ?? (lida.erro || undefined) : falhouNoAparelho ? 'erro' : undefined;
  const [tamanho, setTamanho] = useState<Tamanho | null>(null);

  const g: Geometria | null = tamanho ? { foto: tamanho, quadro, outrosQuadros } : null;
  const efetivo = g ? limitarAjuste(ajuste, g) : ajustePadrao();
  const escala = estilo.width / quadro.largura;

  const zoom = useSharedValue(efetivo.zoom);
  const centroX = useSharedValue(efetivo.centroX);
  const centroY = useSharedValue(efetivo.centroY);
  // Valor vivo do gesto, se há gesto em andamento e a última leitura do gesto: shared values, lidos pelos gestos (no JS,
  // `runOnJS(true)`) sem passar pelo estado a cada quadro.
  const vivo = useSharedValue(efetivo);
  const emGesto = useSharedValue(false);
  const ultimo = useSharedValue({ x: 0, y: 0, escala: 1, focalX: 0, focalY: 0 });

  // Fora do gesto, o estado manda: botões, teclado e restaurar chegam por aqui.
  useEffect(() => {
    if (emGesto.get()) return;
    vivo.set(efetivo);
    const deslizar = !reduzido && ehPadrao(efetivo);
    const para = (v: number) => (deslizar ? withTiming(v, { duration: DURACAO_DO_RESTAURAR }) : v);
    zoom.set(para(efetivo.zoom));
    centroX.set(para(efetivo.centroX));
    centroY.set(para(efetivo.centroY));
  }, [efetivo.zoom, efetivo.centroX, efetivo.centroY, efetivo.rotacao, reduzido]); // eslint-disable-line react-hooks/exhaustive-deps

  const aplicar = (e: Enquadramento) => {
    vivo.set(e);
    zoom.set(e.zoom);
    centroX.set(e.centroX);
    centroY.set(e.centroY);
  };
  const comecar = () => {
    emGesto.set(true);
    vivo.set(efetivo);
    props.aoEscolher();
    props.aoAtivar(true);
  };
  const terminar = () => {
    if (!emGesto.get()) return;
    emGesto.set(false);
    props.aoAtivar(false);
    props.aoAjustar(vivo.get());
  };

  // Caixa da foto girada (w'·s × h'·s) posta para o centro da janela cair no centro do quadro; a imagem sem giro fica
  // centrada nela e gira em volta do próprio centro.
  const r = efetivo.rotacao;
  const girada = tamanho ? fotoGirada(tamanho, r) : null;
  const cobrir = tamanho && girada ? Math.max(quadro.largura / girada.largura, quadro.altura / girada.altura) : 0;
  const larguraFoto = tamanho?.largura ?? 0;
  const alturaFoto = tamanho?.altura ?? 0;
  const larguraGirada = girada?.largura ?? 0;
  const alturaGirada = girada?.altura ?? 0;
  const caixa = useAnimatedStyle(() => {
    const s = cobrir * zoom.get() * escala;
    const cx = estilo.width / 2 + (0.5 - centroX.get()) * larguraGirada * s;
    const cy = estilo.height / 2 + (0.5 - centroY.get()) * alturaGirada * s;
    return {
      position: 'absolute',
      left: cx - (larguraFoto * s) / 2,
      top: cy - (alturaFoto * s) / 2,
      width: larguraFoto * s,
      height: alturaFoto * s,
      transform: [{ rotate: `${r}deg` }],
    };
  }, [cobrir, escala, estilo.width, estilo.height, larguraGirada, alturaGirada, larguraFoto, alturaFoto, r]);

  // Os gestos são refeitos a cada render (os callbacks veem `g`, `efetivo` e `escolhida` atuais); durante o gesto o
  // estado não muda, então o que vale é o shared value.
  // Celular: o arrasto começa na horizontal (o vertical continua rolando a folha); depois de ativo, anda nos dois eixos.
  const web = Platform.OS === 'web';
  const arrastar = Gesture.Pan().runOnJS(true).enabled(!!g).maxPointers(1)
    .onStart(() => {
      ultimo.set({ ...ultimo.get(), x: 0, y: 0 });
      comecar();
    })
    .onUpdate((ev) => {
      if (!g) return;
      const antes = ultimo.get();
      ultimo.set({ ...antes, x: ev.translationX, y: ev.translationY });
      aplicar(moverPorPixels(vivo.get(), g, (ev.translationX - antes.x) / escala, (ev.translationY - antes.y) / escala));
    })
    .onFinalize(terminar);
  const arrastarNoCelular = web || props.arrastoLivre ? arrastar : arrastar.activeOffsetX([-10, 10]).failOffsetY([-12, 12]);
  // Pinça: aproxima no ponto entre os dedos e acompanha o ponto se ele anda.
  const pinca = Gesture.Pinch().runOnJS(true).enabled(!!g)
    .onStart((ev) => {
      ultimo.set({ ...ultimo.get(), escala: 1, focalX: ev.focalX, focalY: ev.focalY });
      comecar();
    })
    .onUpdate((ev) => {
      if (!g) return;
      const antes = ultimo.get();
      ultimo.set({ ...antes, escala: ev.scale, focalX: ev.focalX, focalY: ev.focalY });
      const ponto = { x: ev.focalX / estilo.width, y: ev.focalY / estilo.height };
      const aproximado = zoomNoPonto(vivo.get(), g, ponto, ev.scale / antes.escala);
      aplicar(moverPorPixels(aproximado, g, (ev.focalX - antes.focalX) / escala, (ev.focalY - antes.focalY) / escala));
    })
    .onFinalize(terminar);
  // Tocar no quadro escolhido centraliza no ponto; no outro, só o escolhe (tocar para escolher não mexe na foto).
  const tocar = Gesture.Tap().runOnJS(true).enabled(!!g)
    .onEnd((ev, sucesso) => {
      if (!sucesso || !g) return;
      if (!escolhida) props.aoEscolher();
      else props.aoAjustar(centralizarEm(efetivo, g, { x: ev.x / estilo.width, y: ev.y / estilo.height }));
    });
  const gesto = Gesture.Race(Gesture.Simultaneous(arrastarNoCelular, pinca), tocar);

  // Roda do mouse e pinça do trackpad (roda com Ctrl): aproxima no ponteiro. O `onWheel` do React é passivo e não
  // impede a rolagem da folha, por isso o ouvinte vai direto no elemento e lê o render atual por ref.
  const elemento = useRef<View>(null);
  const atual = useRef({ g, efetivo, props });
  useEffect(() => {
    atual.current = { g, efetivo, props };
  });
  useEffect(() => {
    if (!web) return;
    const no = elemento.current as unknown as HTMLElement | null;
    if (!no?.addEventListener) return;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const soltar = () => {
      if (!emGesto.get()) return;
      emGesto.set(false);
      atual.current.props.aoAtivar(false);
      atual.current.props.aoAjustar(vivo.get());
    };
    const roda = (ev: WheelEvent) => {
      const { g: geo, efetivo: base, props: p } = atual.current;
      if (!geo) return;
      ev.preventDefault();
      if (!emGesto.get()) {
        emGesto.set(true);
        vivo.set(base);
        p.aoEscolher();
        p.aoAtivar(true);
      }
      const caixaDoNo = no.getBoundingClientRect();
      const ponto = { x: (ev.clientX - caixaDoNo.left) / caixaDoNo.width, y: (ev.clientY - caixaDoNo.top) / caixaDoNo.height };
      const e = zoomNoPonto(vivo.get(), geo, ponto, fatorDaRoda(ev.deltaY * (ev.deltaMode === 1 ? 16 : 1)));
      vivo.set(e);
      zoom.set(e.zoom);
      centroX.set(e.centroX);
      centroY.set(e.centroY);
      clearTimeout(espera);
      espera = setTimeout(soltar, ESPERA_DA_RODA);
    };
    no.addEventListener('wheel', roda, { passive: false });
    return () => {
      clearTimeout(espera);
      no.removeEventListener('wheel', roda);
      // Saiu no meio da rajada: o que já mudou não se perde.
      soltar();
    };
  }, [web, vivo, emGesto, zoom, centroX, centroY]);

  // O anel aparece com o foco do teclado (o clique também foca o quadro, sem anel). As guias não: elas são do gesto.
  const [focoVisivel, setFocoVisivel] = useState(false);
  const teclar = (ev: { key: string; code?: string; shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; preventDefault: () => void }) => {
    if (!g || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const setas: Record<string, [-1 | 0 | 1, -1 | 0 | 1]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    let novo: Enquadramento | null = null;
    let anuncio: string | undefined;
    if (setas[ev.key]) novo = moverPorTeclado(efetivo, g, setas[ev.key][0], setas[ev.key][1], !!ev.shiftKey);
    else if (ev.key === '+' || ev.key === '=' || ev.code === 'NumpadAdd') {
      novo = zoomPorPasso(efetivo, g, 1);
      anuncio = `Zoom ${textoDoZoom(novo.zoom)}`;
    } else if (ev.key === '-' || ev.key === '_' || ev.key === '−' || ev.code === 'NumpadSubtract') {
      novo = zoomPorPasso(efetivo, g, -1);
      anuncio = `Zoom ${textoDoZoom(novo.zoom)}`;
    } else if (ev.key === '[' || ev.key === ']') {
      novo = girarAjuste(efetivo, g, ev.key === '[' ? 'esquerda' : 'direita');
      anuncio = 'Foto girada';
    } else if (ev.key === '0' || ev.code === 'Numpad0') {
      novo = ajustePadrao();
      anuncio = 'Enquadramento restaurado';
    }
    if (!novo) return;
    ev.preventDefault();
    props.aoAjustar(novo, anuncio);
  };
  const doTeclado = web
    ? {
        tabIndex: 0 as const,
        'aria-roledescription': 'enquadramento',
        onKeyDown: teclar,
        onFocus: (ev: { target?: unknown }) => {
          const alvo = ev.target as HTMLElement | undefined;
          setFocoVisivel(!!alvo?.matches?.(':focus-visible'));
        },
        onBlur: () => setFocoVisivel(false),
        'aria-describedby': instrucoesId,
      }
    : {};

  const nome = `${props.nome ?? `Enquadrar foto de ${rotuloDaData}`}, zoom ${textoDoZoom(efetivo.zoom)}`;
  const recarregar = carregar ? baixada.recarregar : () => setFalhouNoAparelho(false);
  useEffect(() => {
    if (erro) props.aoCarregar('erro');
  }, [erro]); // eslint-disable-line react-hooks/exhaustive-deps

  if (erro) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`${descricao}: não foi possível carregar. Tocar para tentar de novo`}
        onPress={recarregar} style={[estilos.absoluto, estilos.centro, estilo, { backgroundColor: cores.superficie2 }]}>
        <Texto variante="pequeno" style={estilos.textoCentro}>Tentar de novo</Texto>
      </Pressable>
    );
  }
  return (
    <GestureDetector gesture={gesto}>
      <View ref={elemento} role="application" accessible={!web} accessibilityLabel={nome}
        accessibilityHint={web ? undefined : props.arrastoLivre ? 'Arraste para enquadrar ou use os botões de ajuste.' : 'Arraste para os lados para enquadrar ou use os botões de ajuste.'}
        {...(doTeclado as object)}
        style={[estilos.absoluto, estilo, estilos.recorte, web && estilos.semToqueDoNavegador, focoVisivel && estilos.anelBranco]}>
        {endereco ? (
          // Um `img` por quadro, do tamanho dele (a foto dentro passa do quadro com zoom): é o que o leitor e os testes veem.
          <View role="img" accessibilityLabel={descricao} style={StyleSheet.absoluteFill}>
            {/* A `<img>` de dentro fica fora da árvore de acessibilidade: o `img` com nome é o quadro, um por foto. */}
            <Animated.View style={tamanho ? caixa : StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
              <Image source={{ uri: endereco }} cachePolicy="none" contentFit={tamanho ? 'fill' : 'cover'}
                onError={carregar ? undefined : () => setFalhouNoAparelho(true)}
                onLoad={(e) => {
                  const { width, height } = e.source;
                  if (width > 0 && height > 0 && (width !== tamanho?.largura || height !== tamanho?.altura)) {
                    setTamanho({ largura: width, altura: height });
                    props.aoCarregar({ largura: width, altura: height });
                  }
                }}
                style={StyleSheet.absoluteFill} />
            </Animated.View>
          </View>
        ) : (
          <View accessibilityRole="progressbar" accessibilityLabel={`Carregando: ${descricao}`} style={[StyleSheet.absoluteFill, { backgroundColor: cores.superficie2 }]} />
        )}
        {escolhida && props.marcarEscolhida ? (
          // Borda de ação por dentro do quadro (as medidas do quadro não mudam) com um fio escuro por dentro dela: sobre
          // foto clara a cor de ação sozinha pode não dar 3:1.
          <View pointerEvents="none" aria-hidden style={[estilos.escolhida, { borderColor: cores.acao }]}>
            <View style={estilos.fioDaEscolhida} />
          </View>
        ) : null}
      </View>
    </GestureDetector>
  );
}

/**
 * Guias do enquadramento, só na tela e só durante o gesto (nunca no arquivo). `linhas`: três horizontais atravessando
 * todos os quadros (olhos, peito, cintura), para alinhar o corpo entre as datas da comparação. `tercos`: a grade de terços
 * do ajuste de uma foto só. Claras com contorno escuro, para aparecer sobre qualquer foto.
 */
export function GuiasDoEnquadramento({ tipo = 'linhas' }: { tipo?: 'linhas' | 'tercos' }) {
  const horizontais = tipo === 'linhas' ? [0.25, 0.5, 0.75] : [1 / 3, 2 / 3];
  return (
    <View pointerEvents="none" aria-hidden testID="guias-do-enquadramento" style={StyleSheet.absoluteFill}>
      {horizontais.map((y) => (
        <View key={`h${y}`} style={[estilos.guia, { top: `${y * 100}%` }]} />
      ))}
      {tipo === 'tercos' ? [1 / 3, 2 / 3].map((x) => (
        <View key={`v${x}`} style={[estilos.guiaVertical, { left: `${x * 100}%` }]} />
      )) : null}
    </View>
  );
}

/**
 * Guias que aparecem só enquanto a pessoa mexe: `aoAtivar` liga durante o gesto; `pulsar` (tecla, botão, deslizante)
 * liga por um instante. Parado, somem.
 */
export function useGuiasDoGesto() {
  const [gesto, setGesto] = useState(false);
  const [pulso, setPulso] = useState(0);
  useEffect(() => {
    if (!pulso) return undefined;
    const fim = setTimeout(() => setPulso(0), DURACAO_DO_PULSO);
    return () => clearTimeout(fim);
  }, [pulso]);
  return { visiveis: gesto || pulso > 0, aoAtivar: setGesto, pulsar: () => setPulso((p) => p + 1) };
}

const estilos = StyleSheet.create({
  absoluto: { position: 'absolute' },
  recorte: { overflow: 'hidden' },
  centro: { alignItems: 'center', justifyContent: 'center', padding: 4 },
  textoCentro: { textAlign: 'center' },
  // Na web o navegador não rola nem amplia a página com o dedo sobre o quadro: o gesto é do enquadramento.
  semToqueDoNavegador: { touchAction: 'none', cursor: 'grab', userSelect: 'none' } as unknown as ViewStyle,
  // Sobre a foto o anel do tema some: branco com contorno escuro, como as setas do visualizador.
  anelBranco: { outlineColor: CAMADA_DA_FOTO.icone, outlineStyle: 'solid', outlineWidth: 2, outlineOffset: -2 } as unknown as ViewStyle,
  escolhida: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderWidth: 3 },
  fioDaEscolhida: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderWidth: 1, borderColor: CAMADA_DA_FOTO.fundo },
  guia: {
    position: 'absolute', left: 0, right: 0, height: 3, marginTop: -1,
    backgroundColor: CAMADA_DA_FOTO.icone, borderTopWidth: 1, borderBottomWidth: 1, borderColor: CAMADA_DA_FOTO.fundo,
  },
  guiaVertical: {
    position: 'absolute', top: 0, bottom: 0, width: 3, marginLeft: -1,
    backgroundColor: CAMADA_DA_FOTO.icone, borderLeftWidth: 1, borderRightWidth: 1, borderColor: CAMADA_DA_FOTO.fundo,
  },
});
