import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type AccessibilityActionEvent, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import { novoUid } from '../../../dominio/uid';
import {
  escalarTarja, FATOR_DO_TAMANHO, moverPelaTela, moverTarjaPorTeclado, redimensionarPelaTela, rotuloDaTarja, tarjaDesenhada,
  type CantoDaTarja, type Tarja,
} from '../../../dominio/tarjasDaFoto';
import { useTema } from '../../../tema/TemaProvider';
import { ALVO_TOQUE } from '../../../tema/tokens';
import { COR_DA_TARJA } from './paginaDoPintor';

/** Desenho das alças (o alvo continua de 44). */
const ALCA = 10;
const XIS = 24;
/** Cantos arredondados só na tela: nos pixels o retângulo é inteiro (cobre um pouco mais, nunca menos). */
const RAIO_DA_TARJA = 4;
const web = Platform.OS === 'web';
const CANTOS_DE_ALCA: readonly CantoDaTarja[] = ['no', 'so', 'se'];

interface Props {
  tarjas: readonly Tarja[];
  /** Tamanho do quadro na tela (px): o arrasto vira fração dele. */
  caixa: { width: number; height: number };
  /** Modo "Cobrir área": arrastar no vazio desenha, a tarja se move e muda de tamanho. Fora dele, a tarja é só a cor. */
  editavel: boolean;
  selecionada: string | null;
  /** Id do texto com as instruções do teclado (web). */
  instrucoesId: string;
  /** `null` = tocou fora de uma tarja: tira a seleção. */
  aoSelecionar: (id: string | null) => void;
  /** Mudança terminada (soltou o arrasto, tecla, ação do leitor): vira um passo do desfazer. */
  aoMudar: (tarja: Tarja, anuncio?: string) => void;
  aoRemover: (id: string) => void;
  /** Tarja desenhada com o dedo (ao soltar). */
  aoCriar: (tarja: Tarja) => void;
}

/**
 * Tarjas por cima da prévia do "Ajustar foto", no lugar e no tamanho em que saem no arquivo, sempre na cor sólida que é
 * pintada. No modo "Cobrir área" arrastar no vazio desenha uma tarja nova; a selecionada ganha o contorno tracejado na cor
 * de ação, as alças de três cantos (mudam o tamanho) e o "×" no quarto (remove). Contorno, alças e "×" são só da tela:
 * o pintor recebe só os retângulos (`retangulosParaPintar`). Web: a tarja recebe foco (setas, Shift, `+`/`−`, Delete);
 * no leitor de tela do celular, as mesmas ações por nome.
 */
export function TarjasNaPrevia({ tarjas, editavel, caixa, aoSelecionar, aoCriar, ...resto }: Props) {
  // Tarja sendo desenhada agora (antes de soltar).
  const [desenho, setDesenho] = useState<Tarja | null>(null);
  const inicio = useSharedValue<{ x: number; y: number } | null>(null);
  const ultimo = useSharedValue<Tarja | null>(null);
  const fracao = (x: number, y: number) => ({ x: x / Math.max(1, caixa.width), y: y / Math.max(1, caixa.height) });
  const desenhar = Gesture.Pan().runOnJS(true).minDistance(6)
    .onBegin((ev) => {
      inicio.set(fracao(ev.x, ev.y));
      ultimo.set(null);
    })
    .onUpdate((ev) => {
      const a = inicio.get();
      if (!a) return;
      const nova = tarjaDesenhada(ultimo.get()?.id ?? novoUid(), a, fracao(ev.x, ev.y));
      ultimo.set(nova);
      setDesenho(nova);
    })
    .onEnd(() => {
      const final = ultimo.get();
      if (final) aoCriar(final);
    })
    .onFinalize(() => {
      setDesenho(null);
      inicio.set(null);
    });
  const tocarFora = Gesture.Tap().runOnJS(true).onEnd((_ev, sucesso) => { if (sucesso) aoSelecionar(null); });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={editavel ? 'box-none' : 'none'}>
      {editavel ? (
        <GestureDetector gesture={Gesture.Exclusive(desenhar, tocarFora)}>
          <View testID="camada-de-desenho" style={[StyleSheet.absoluteFill, web && estilos.paraDesenhar]} />
        </GestureDetector>
      ) : null}
      {tarjas.map((t) => (
        <TarjaArrastavel key={t.id} tarja={t} rotulo={rotuloDaTarja(tarjas, t)} editavel={editavel} caixa={caixa} aoSelecionar={aoSelecionar} {...resto} />
      ))}
      {desenho ? <View pointerEvents="none" style={[estilos.desenho, caixaNaTela(desenho, caixa)]} /> : null}
    </View>
  );
}

const caixaNaTela = (t: Tarja, caixa: { width: number; height: number }) => ({
  left: t.x * caixa.width, top: t.y * caixa.height, width: t.largura * caixa.width, height: t.altura * caixa.height,
});

type PropsDaTarja = Omit<Props, 'tarjas' | 'aoCriar'> & { tarja: Tarja; rotulo: string };

function TarjaArrastavel({ tarja, rotulo, caixa, editavel, selecionada, instrucoesId, aoSelecionar, aoMudar, aoRemover }: PropsDaTarja) {
  const { cores } = useTema();
  // Durante o arrasto a tarja anda aqui; o histórico só recebe o resultado ao soltar.
  const [vivo, setVivo] = useState<Tarja | null>(null);
  const [focoVisivel, setFocoVisivel] = useState(false);
  const t = vivo ?? tarja;
  const tela = { largura: caixa.width, altura: caixa.height };
  const escolhida = editavel && selecionada === tarja.id;

  const terminar = (final: Tarja | null) => {
    setVivo(null);
    if (final && (final.x !== tarja.x || final.y !== tarja.y || final.largura !== tarja.largura || final.altura !== tarja.altura)) aoMudar(final);
  };
  // `runOnJS(true)`: os callbacks veem o render atual (como o `QuadroAjustavel`). O gesto é refeito a cada render do
  // arrasto, então a última posição fica num shared value (lido só nos gestos), não numa variável do render.
  const ultimo = useSharedValue<Tarja | null>(null);
  const mover = Gesture.Pan().runOnJS(true).minDistance(2).enabled(editavel)
    .onStart(() => {
      ultimo.set(null);
      aoSelecionar(tarja.id);
    })
    .onUpdate((ev) => {
      const nova = moverPelaTela(tarja, ev.translationX, ev.translationY, tela);
      ultimo.set(nova);
      setVivo(nova);
    })
    .onEnd(() => terminar(ultimo.get()))
    .onFinalize(() => setVivo(null));
  const tocar = Gesture.Tap().runOnJS(true).enabled(editavel).onEnd((_ev, sucesso) => { if (sucesso) aoSelecionar(tarja.id); });
  const redimensionar = (canto: CantoDaTarja) => Gesture.Pan().runOnJS(true).minDistance(1)
    .onStart(() => {
      ultimo.set(null);
      aoSelecionar(tarja.id);
    })
    .onUpdate((ev) => {
      const nova = redimensionarPelaTela(tarja, canto, ev.translationX, ev.translationY, tela);
      ultimo.set(nova);
      setVivo(nova);
    })
    .onEnd(() => terminar(ultimo.get()))
    .onFinalize(() => setVivo(null));

  const teclar = (ev: { key: string; code?: string; shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; preventDefault: () => void; stopPropagation: () => void }) => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const setas: Record<string, [-1 | 0 | 1, -1 | 0 | 1]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    let nova: Tarja | null = null;
    let anuncio: string | undefined;
    if (setas[ev.key]) {
      nova = moverTarjaPorTeclado(tarja, setas[ev.key][0], setas[ev.key][1], !!ev.shiftKey);
      anuncio = `${rotulo} movida`;
    } else if (ev.key === '+' || ev.key === '=' || ev.code === 'NumpadAdd') {
      nova = escalarTarja(tarja, FATOR_DO_TAMANHO);
      anuncio = `${rotulo} maior`;
    } else if (ev.key === '-' || ev.key === '_' || ev.key === '−' || ev.code === 'NumpadSubtract') {
      nova = escalarTarja(tarja, 1 / FATOR_DO_TAMANHO);
      anuncio = `${rotulo} menor`;
    } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
      ev.preventDefault();
      ev.stopPropagation();
      aoRemover(tarja.id);
      return;
    }
    if (!nova) return;
    ev.preventDefault();
    ev.stopPropagation();
    aoMudar(nova, anuncio);
  };
  const doTeclado = web && editavel
    ? {
        tabIndex: 0 as const,
        'aria-roledescription': 'tarja',
        'aria-describedby': instrucoesId,
        onKeyDown: teclar,
        onFocus: (ev: { target?: unknown }) => {
          aoSelecionar(tarja.id);
          setFocoVisivel(!!(ev.target as HTMLElement | undefined)?.matches?.(':focus-visible'));
        },
        onBlur: () => setFocoVisivel(false),
      }
    : {};

  // Leitor de tela do celular: as ações por nome, sem precisar do gesto.
  const acoes = [
    { name: 'cima', label: 'Mover para cima' }, { name: 'baixo', label: 'Mover para baixo' },
    { name: 'esquerda', label: 'Mover para a esquerda' }, { name: 'direita', label: 'Mover para a direita' },
    { name: 'maior', label: 'Aumentar' }, { name: 'menor', label: 'Diminuir' }, { name: 'remover', label: 'Remover tarja' },
  ];
  const aoAcessibilidade = (ev: AccessibilityActionEvent) => {
    const nome = ev.nativeEvent.actionName;
    if (nome === 'remover') return aoRemover(tarja.id);
    const passos: Record<string, () => Tarja> = {
      cima: () => moverTarjaPorTeclado(tarja, 0, -1, true), baixo: () => moverTarjaPorTeclado(tarja, 0, 1, true),
      esquerda: () => moverTarjaPorTeclado(tarja, -1, 0, true), direita: () => moverTarjaPorTeclado(tarja, 1, 0, true),
      maior: () => escalarTarja(tarja, FATOR_DO_TAMANHO), menor: () => escalarTarja(tarja, 1 / FATOR_DO_TAMANHO),
    };
    if (passos[nome]) aoMudar(passos[nome]());
  };

  const naTela = caixaNaTela(t, caixa);
  return (
    <View style={[estilos.tarja, naTela]} pointerEvents={editavel ? 'box-none' : 'none'}>
      <GestureDetector gesture={Gesture.Exclusive(mover, tocar)}>
        <View
          testID={`tarja-${tarja.id}`}
          nativeID={`tarja-${tarja.id}`}
          role={web && editavel ? 'application' : undefined}
          accessible={editavel}
          accessibilityLabel={rotulo}
          accessibilityHint={web ? undefined : 'Arraste para mover; as alças dos cantos mudam o tamanho.'}
          accessibilityActions={web || !editavel ? undefined : acoes}
          onAccessibilityAction={web || !editavel ? undefined : aoAcessibilidade}
          {...(doTeclado as object)}
          style={[estilos.corpo, web && editavel && estilos.semToqueDoNavegador, focoVisivel && { ...estilos.anel, outlineColor: cores.acao }]}
        />
      </GestureDetector>
      {escolhida ? (
        <>
          {/* Contorno da seleção, por fora do preenchimento: só na tela, nunca nos pixels. */}
          <View pointerEvents="none" testID="contorno-da-tarja" style={[estilos.contorno, { borderColor: cores.acao }]} />
          {CANTOS_DE_ALCA.map((canto) => (
            <GestureDetector key={canto} gesture={redimensionar(canto)}>
              {/* Alvo de 44 px centrado no canto; o desenho é o quadradinho. */}
              <View style={[estilos.alvo, posicaoDoAlvo(canto, naTela, caixa), web && estilos.cursor[canto]]} aria-hidden importantForAccessibility="no-hide-descendants">
                <View style={[estilos.alca, { backgroundColor: cores.acao, borderColor: cores.superficie }]} />
              </View>
            </GestureDetector>
          ))}
          <Pressable accessibilityRole="button" accessibilityLabel={`Remover ${rotulo.toLowerCase()}`} onPress={() => aoRemover(tarja.id)}
            style={[estilos.alvo, posicaoDoAlvo('ne', naTela, caixa)]}>
            <View style={[estilos.xis, { backgroundColor: cores.superficie, borderColor: cores.bordaCampo }]}>
              <X size={14} color={cores.texto} strokeWidth={2.5} aria-hidden />
            </View>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

/**
 * Alvo de 44 px centrado no canto da tarja, empurrado para dentro do quadro quando o canto encosta na borda (a moldura
 * corta o que passa dela, e o "×" ficaria pela metade). Posição relativa à tarja.
 */
function posicaoDoAlvo(canto: CantoDaTarja, t: { left: number; top: number; width: number; height: number }, caixa: { width: number; height: number }): ViewStyle {
  const cx = canto === 'ne' || canto === 'se' ? t.left + t.width : t.left;
  const cy = canto === 'so' || canto === 'se' ? t.top + t.height : t.top;
  const entre = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(0, max));
  return { left: entre(cx - ALVO_TOQUE / 2, caixa.width - ALVO_TOQUE) - t.left, top: entre(cy - ALVO_TOQUE / 2, caixa.height - ALVO_TOQUE) - t.top };
}

const estilos = {
  ...StyleSheet.create({
    tarja: { position: 'absolute' },
    // Só o preenchimento, sem borda: é o que vai para os pixels.
    corpo: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: COR_DA_TARJA, borderRadius: RAIO_DA_TARJA },
    desenho: { position: 'absolute', backgroundColor: COR_DA_TARJA, borderRadius: RAIO_DA_TARJA },
    contorno: { position: 'absolute', left: -3, right: -3, top: -3, bottom: -3, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: RAIO_DA_TARJA + 3 },
    alvo: { position: 'absolute', width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
    alca: { width: ALCA, height: ALCA, borderRadius: 2, borderWidth: 1 },
    xis: { width: XIS, height: XIS, borderRadius: XIS / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    semToqueDoNavegador: { touchAction: 'none', cursor: 'move', userSelect: 'none' } as unknown as ViewStyle,
    paraDesenhar: { touchAction: 'none', cursor: 'crosshair', userSelect: 'none' } as unknown as ViewStyle,
    anel: { outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2 } as unknown as ViewStyle,
  }),
  cursor: {
    no: { cursor: 'nwse-resize', touchAction: 'none' }, se: { cursor: 'nwse-resize', touchAction: 'none' },
    so: { cursor: 'nesw-resize', touchAction: 'none' }, ne: {},
  } as unknown as Record<CantoDaTarja, ViewStyle>,
};
