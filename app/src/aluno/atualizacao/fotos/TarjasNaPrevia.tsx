import { useState } from 'react';
import { Platform, StyleSheet, View, type AccessibilityActionEvent, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import {
  escalarTarja, FATOR_DO_TAMANHO, moverPelaTela, moverTarjaPorTeclado, redimensionarPelaTela, rotuloDaTarja, type Tarja,
} from '../../../dominio/tarjasDaFoto';
import { ALVO_TOQUE, CAMADA_DA_FOTO } from '../../../tema/tokens';
import { COR_DA_TARJA } from './paginaDoPintor';

const ALCA = 18;
const web = Platform.OS === 'web';

interface Props {
  tarjas: readonly Tarja[];
  /** Tamanho do quadro na tela (px): o arrasto vira fração dele. */
  caixa: { width: number; height: number };
  selecionada: string | null;
  /** Id do texto com as instruções do teclado (web). */
  instrucoesId: string;
  aoSelecionar: (id: string) => void;
  /** Mudança terminada (soltou o arrasto, tecla, ação do leitor): vira um passo do desfazer. */
  aoMudar: (tarja: Tarja, anuncio?: string) => void;
  aoRemover: (id: string) => void;
}

/**
 * Tarjas por cima da prévia do "Ajustar foto", no lugar e no tamanho em que saem no arquivo. Arrastar move; a alça do
 * canto de baixo à direita muda o tamanho. Web: cada tarja recebe foco (setas movem, Shift anda mais, `+`/`−` mudam o
 * tamanho, Delete remove); no leitor de tela do celular, as mesmas ações por nome. A cor é sólida, a mesma pintada.
 */
export function TarjasNaPrevia({ tarjas, ...resto }: Props) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {tarjas.map((t) => (
        <TarjaArrastavel key={t.id} tarja={t} rotulo={rotuloDaTarja(tarjas, t)} {...resto} />
      ))}
    </View>
  );
}

type PropsDaTarja = Omit<Props, 'tarjas'> & { tarja: Tarja; rotulo: string };

function TarjaArrastavel({ tarja, rotulo, caixa, selecionada, instrucoesId, aoSelecionar, aoMudar, aoRemover }: PropsDaTarja) {
  // Durante o arrasto a tarja anda aqui; o histórico só recebe o resultado ao soltar.
  const [vivo, setVivo] = useState<Tarja | null>(null);
  const [focoVisivel, setFocoVisivel] = useState(false);
  const t = vivo ?? tarja;
  const tela = { largura: caixa.width, altura: caixa.height };
  const escolhida = selecionada === tarja.id;

  const terminar = (final: Tarja | null) => {
    setVivo(null);
    if (final && (final.x !== tarja.x || final.y !== tarja.y || final.largura !== tarja.largura || final.altura !== tarja.altura)) aoMudar(final);
  };
  // `runOnJS(true)`: os callbacks veem o render atual (como o `QuadroAjustavel`). O gesto é refeito a cada render do
  // arrasto, então a última posição fica num shared value (lido só nos gestos), não numa variável do render.
  const ultimo = useSharedValue<Tarja | null>(null);
  const mover = Gesture.Pan().runOnJS(true).minDistance(2)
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
  const tocar = Gesture.Tap().runOnJS(true).onEnd((_ev, sucesso) => { if (sucesso) aoSelecionar(tarja.id); });
  const redimensionar = Gesture.Pan().runOnJS(true).minDistance(1)
    .onStart(() => {
      ultimo.set(null);
      aoSelecionar(tarja.id);
    })
    .onUpdate((ev) => {
      const nova = redimensionarPelaTela(tarja, ev.translationX, ev.translationY, tela);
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
    }
    else if (ev.key === '+' || ev.key === '=' || ev.code === 'NumpadAdd') {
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
  const doTeclado = web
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

  const caixaDaTarja = {
    left: t.x * caixa.width, top: t.y * caixa.height, width: t.largura * caixa.width, height: t.altura * caixa.height,
  };
  return (
    <View style={[estilos.tarja, caixaDaTarja]} pointerEvents="box-none">
      <GestureDetector gesture={Gesture.Exclusive(mover, tocar)}>
        <View
          testID={`tarja-${tarja.tipo}`}
          nativeID={`tarja-${tarja.id}`}
          role={web ? 'application' : undefined}
          accessible
          accessibilityLabel={rotulo}
          accessibilityHint={web ? undefined : 'Arraste para mover; a alça do canto muda o tamanho.'}
          accessibilityActions={web ? undefined : acoes}
          onAccessibilityAction={web ? undefined : aoAcessibilidade}
          {...(doTeclado as object)}
          style={[
            estilos.corpo,
            { backgroundColor: COR_DA_TARJA, borderWidth: escolhida ? 2 : 1 },
            web && estilos.semToqueDoNavegador,
            focoVisivel && estilos.anel,
          ]}
        />
      </GestureDetector>
      <GestureDetector gesture={redimensionar}>
        {/* Alvo de 44 px centrado no canto; o desenho é a bolinha de 18. */}
        <View style={[estilos.alvoDaAlca, web && estilos.cursorDaAlca]} aria-hidden importantForAccessibility="no-hide-descendants">
          <View style={estilos.alca} />
        </View>
      </GestureDetector>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarja: { position: 'absolute' },
  // Borda clara sobre a tarja escura: aparece em foto escura e em foto clara.
  corpo: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderColor: CAMADA_DA_FOTO.icone },
  semToqueDoNavegador: { touchAction: 'none', cursor: 'move', userSelect: 'none' } as unknown as ViewStyle,
  anel: { outlineColor: CAMADA_DA_FOTO.icone, outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2 } as unknown as ViewStyle,
  alvoDaAlca: {
    position: 'absolute', right: -ALVO_TOQUE / 2, bottom: -ALVO_TOQUE / 2, width: ALVO_TOQUE, height: ALVO_TOQUE,
    alignItems: 'center', justifyContent: 'center',
  },
  cursorDaAlca: { cursor: 'nwse-resize', touchAction: 'none' } as unknown as ViewStyle,
  alca: {
    width: ALCA, height: ALCA, borderRadius: ALCA / 2, backgroundColor: CAMADA_DA_FOTO.icone, borderWidth: 2, borderColor: COR_DA_TARJA,
  },
});
