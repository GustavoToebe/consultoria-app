import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { Pause, Play } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View, type AccessibilityActionEvent, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';

import {
  deslocar, JANELA_MAXIMA_MS, janelaInicial, PASSO_DO_AJUSTE_MS, textoDaJanela, textoDoTempo, type JanelaDeCorte,
} from '../../dominio/cortarVideo';
import {
  ajustarFim, ajustarInicio, mesmaJanela, msDoDeslocamento, parteDoToque, pixelDoMs, resumoFaladoDoTrecho, rotuloDoFim, rotuloDoInicio,
  textoDaDuracaoDoTrecho, type ParteDaRegua,
} from '../../dominio/reguaDeCorte';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, ESCURO, espaco, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';

interface Props {
  aberta: boolean;
  /** `file://` (ou `blob:` na web) do vídeo escolhido. */
  uri: string;
  duracaoMs: number;
  /** Trecho mais longo que se pode escolher; sem ele, os 30 s do treino. */
  maximoMs?: number;
  /** O corte está rodando: "Usar trecho" gira, "Cancelar", o fechar e a régua ficam parados. */
  cortando: boolean;
  /** De 0 a 1, quando quem corta sabe contar: "Preparando o vídeo… 42%" no rodapé. */
  progresso?: number | null;
  /** O corte pode ser interrompido: "Cancelar" e o fechar seguem valendo enquanto ele roda. */
  cancelavel?: boolean;
  /** Falha do corte (texto fixo, vem de quem corta): aparece no rodapé, sem mover as ações. */
  erro: string | null;
  aoUsar: (janela: JanelaDeCorte) => void;
  /** Também no X, no Esc e no fundo, quando não está cortando (ou com `cancelavel`). */
  aoCancelar: () => void;
}

type Ponta = Exclude<ParteDaRegua, 'trecho'>;
type Tecla = { key: string; shiftKey?: boolean; preventDefault?: () => void };

/** Meia alça de toque de cada lado: as alças nas pontas do vídeo não saem da régua. */
const MARGEM = ALVO_TOQUE / 2;
/** Largura desenhada da alça (por fora do trecho, como a moldura de corte dos celulares). */
const ALCA = 12;

/** Posiciona a prévia parada num tempo (fora do componente: o player é do `useVideoPlayer`). */
function posicionar(player: VideoPlayer, ms: number) {
  player.pause();
  player.currentTime = ms / 1000;
}

/**
 * "Cortar o vídeo" do Salvar treino, do campeonato e do vídeo do exercício: abre quando o vídeo escolhido passa do limite. Prévia (sem tocar sozinha), o trecho
 * em "0:12 – 0:42" com a duração, a régua (arrastar o início, o fim ou o trecho todo) e, sem arrastar, os botões ±1 s,
 * as setas do teclado (Shift = 5 s) e o aumentar/diminuir do leitor de tela nas alças. Folha P1 com a prévia P4; monta
 * só aberta (o player e o trecho nascem de novo a cada vídeo).
 */
export function FolhaDeCorte(props: Props) {
  return props.aberta ? <Conteudo key={`${props.uri}|${props.duracaoMs}`} {...props} /> : null;
}

function Conteudo({ uri, duracaoMs, maximoMs = JANELA_MAXIMA_MS, cortando, progresso, cancelavel = false, erro, aoUsar, aoCancelar }: Props) {
  const { cores } = useTema();
  const [janela, setJanela] = useState(() => janelaInicial(duracaoMs, maximoMs));
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    // Sem isto o `timeUpdate` não dispara e o "Ver trecho" não pararia no fim.
    p.timeUpdateEventInterval = 0.1;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (player.playing && currentTime >= janela.fimMs / 1000) posicionar(player, janela.inicioMs);
  });

  const calcular = (ponta: Ponta, deltaMs: number) => (ponta === 'inicio'
    ? ajustarInicio(janela, janela.inicioMs + deltaMs, duracaoMs, maximoMs)
    : ajustarFim(janela, janela.fimMs + deltaMs, duracaoMs, maximoMs));
  const pode = (ponta: Ponta, deltaMs: number) => !mesmaJanela(calcular(ponta, deltaMs), janela);
  const passo = (ponta: Ponta, deltaMs: number) => {
    if (cortando) return;
    const nova = calcular(ponta, deltaMs);
    setJanela(nova);
    posicionar(player, nova.inicioMs);
  };
  const verTrecho = () => {
    if (isPlaying) {
      player.pause();
      return;
    }
    posicionar(player, janela.inicioMs);
    player.play();
  };
  const usar = () => {
    player.pause();
    aoUsar(janela);
  };

  const P = PASSO_DO_AJUSTE_MS;
  const motivos = cortando ? [] : [
    pode('inicio', -P) ? null : 'O trecho já começa no início do vídeo.',
    pode('fim', P) ? null : 'O trecho já termina no fim do vídeo.',
    pode('inicio', P) && pode('fim', -P) ? null : 'O trecho já tem o mínimo de 1 s.',
  ].filter((m): m is string => m !== null);
  const preparando = status === 'idle' || status === 'loading';

  const ajuste = (ponta: Ponta) => {
    const nome = ponta === 'inicio' ? 'Início' : 'Fim';
    return (
      <View style={[estilos.grupo, ponta === 'fim' && estilos.grupoFim]}>
        <Texto variante="rotulo" cor={cores.texto} aria-hidden importantForAccessibility="no">{nome}</Texto>
        <View style={estilos.botoes}>
          <Botao rotulo="−1 s" rotuloAcessivel={`${nome} −1 s`} tipo="secundario" desabilitado={cortando || !pode(ponta, -P)} aoTocar={() => passo(ponta, -P)} />
          <Botao rotulo="+1 s" rotuloAcessivel={`${nome} +1 s`} tipo="secundario" desabilitado={cortando || !pode(ponta, P)} aoTocar={() => passo(ponta, P)} />
        </View>
      </View>
    );
  };

  return (
    <Folha visivel titulo="Cortar o vídeo" aoFechar={() => { if (!cortando || cancelavel) aoCancelar(); }}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoCancelar} desabilitado={cortando && !cancelavel} motivo="Aguarde o corte terminar." />
        <Botao rotulo="Usar trecho" aoTocar={usar} carregando={cortando} />
      </>}
      statusDoRodape={erro ? <MensagemDeErro erro={erro} />
        : cortando && progresso != null ? <Texto variante="suave" numerico>{`Preparando o vídeo… ${Math.floor(progresso * 100)}%`}</Texto> : null}>
      <View aria-busy={cortando || undefined} accessibilityState={{ busy: cortando }} style={estilos.corpo}>
        <Texto variante="suave">
          {`O vídeo tem ${textoDoTempo(duracaoMs)}. Escolha um trecho de até ${maximoMs / 1000} s para enviar.`}
        </Texto>

        {status === 'error' ? (
          <View style={[estilos.semPrevia, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
            <Texto variante="suave" style={estilos.centralizado}>Não foi possível mostrar a prévia. Escolha o trecho pelo tempo.</Texto>
          </View>
        ) : (
          <View style={[estilos.previa, { backgroundColor: ESCURO.fundo, borderColor: cores.divisor }]}>
            <VideoView player={player} nativeControls={false} contentFit="contain" style={estilos.video} accessibilityLabel="Prévia do vídeo" />
            {preparando ? (
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.centro]} accessibilityRole="progressbar" accessibilityLabel="Carregando a prévia">
                <Texto cor={ESCURO.texto}>Carregando a prévia…</Texto>
              </View>
            ) : null}
          </View>
        )}

        <View style={estilos.leitura}>
          <View accessible accessibilityLabel={resumoFaladoDoTrecho(janela)} style={estilos.tempos}>
            <Texto variante="destaque" numerico>{textoDaJanela(janela)}</Texto>
            <Texto variante="suave" numerico>{`Trecho de ${textoDaDuracaoDoTrecho(janela)}`}</Texto>
          </View>
          {status === 'error' ? null : (
            <Botao rotulo={isPlaying ? 'Pausar' : 'Ver trecho'} Icone={isPlaying ? Pause : Play} tipo="secundario"
              carregando={preparando} desabilitado={cortando} aoTocar={verTrecho} />
          )}
        </View>

        <Regua janela={janela} duracaoMs={duracaoMs} maximoMs={maximoMs} desabilitada={cortando}
          aoMudar={setJanela} aoSoltar={(j) => posicionar(player, j.inicioMs)} aoPasso={passo} />

        <View style={estilos.ajustes}>
          {ajuste('inicio')}
          {ajuste('fim')}
        </View>
        {motivos.map((m) => <Texto key={m}>{m}</Texto>)}
      </View>
    </Folha>
  );
}

interface PropsDaRegua {
  janela: JanelaDeCorte;
  duracaoMs: number;
  maximoMs: number;
  desabilitada: boolean;
  /** A cada passo de 100 ms do arraste. */
  aoMudar: (j: JanelaDeCorte) => void;
  /** Fim do arraste que mudou o trecho (aí a prévia vai ao início). */
  aoSoltar: (j: JanelaDeCorte) => void;
  /** Teclado e leitor de tela nas alças. */
  aoPasso: (ponta: Ponta, deltaMs: number) => void;
}

/**
 * Trilha com o trecho emoldurado (neutro: seleção não leva cor de ação) e as duas alças por fora dele. Um gesto só na
 * régua inteira decide no toque o que arrasta: fora do trecho ou a até 16 px da ponta, a alça daquele lado; no meio, o
 * trecho todo. Arraste vertical rola a folha. As alças são `slider` para o teclado e o leitor de tela.
 */
function Regua({ janela, duracaoMs, maximoMs, desabilitada, aoMudar, aoSoltar, aoPasso }: PropsDaRegua) {
  const { cores, bordas } = useTema();
  const [largura, setLargura] = useState(0);
  const util = Math.max(0, largura - 2 * MARGEM);
  const xInicio = pixelDoMs(janela.inicioMs, util, duracaoMs);
  const xFim = pixelDoMs(janela.fimMs, util, duracaoMs);
  // Base do arraste (o trecho no toque) e o último enviado: o arraste conta sempre a partir da base. Valor compartilhado,
  // como na `EscalaDeNota`: o gesto é montado no render e o lint recusa `ref` lida dali.
  const base = useSharedValue<{ modo: ParteDaRegua; janela: JanelaDeCorte } | null>(null);
  const ultima = useSharedValue(janela);

  const arrastar = Gesture.Pan().runOnJS(true).enabled(!desabilitada && util > 0)
    .activeOffsetX([-8, 8])
    .failOffsetY([-10, 10])
    .onBegin((e) => {
      base.set({ modo: parteDoToque(e.x - MARGEM, xInicio, xFim), janela });
      ultima.set(janela);
    })
    .onUpdate((e) => {
      const b = base.get();
      if (!b) return;
      const delta = msDoDeslocamento(e.translationX, util, duracaoMs);
      const nova = b.modo === 'inicio' ? ajustarInicio(b.janela, b.janela.inicioMs + delta, duracaoMs, maximoMs)
        : b.modo === 'fim' ? ajustarFim(b.janela, b.janela.fimMs + delta, duracaoMs, maximoMs)
          : deslocar(b.janela, delta, duracaoMs, maximoMs);
      if (mesmaJanela(nova, ultima.get())) return;
      ultima.set(nova);
      aoMudar(nova);
    })
    .onFinalize(() => {
      const b = base.get();
      base.set(null);
      if (b && !mesmaJanela(b.janela, ultima.get())) aoSoltar(ultima.get());
    });

  const alca = (ponta: Ponta) => {
    const ms = ponta === 'inicio' ? janela.inicioMs : janela.fimMs;
    const valor = `${ponta === 'inicio' ? 'início' : 'fim'} ${textoDoTempo(ms)}`;
    const rotulo = ponta === 'inicio' ? rotuloDoInicio(ms) : rotuloDoFim(ms);
    const maximo = Math.floor(duracaoMs / 1000);
    const agora = Math.floor(ms / 1000);
    const teclar = (e: Tecla) => {
      const direcao = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
      if (!direcao) return;
      e.preventDefault?.();
      aoPasso(ponta, direcao * (e.shiftKey ? 5 : 1) * PASSO_DO_AJUSTE_MS);
    };
    const acao = (e: AccessibilityActionEvent) => {
      if (e.nativeEvent.actionName === 'increment') aoPasso(ponta, PASSO_DO_AJUSTE_MS);
      if (e.nativeEvent.actionName === 'decrement') aoPasso(ponta, -PASSO_DO_AJUSTE_MS);
    };
    return (
      <View key={ponta} pointerEvents="none"
        role="slider" aria-label={rotulo} aria-valuemin={0} aria-valuemax={maximo} aria-valuenow={agora} aria-valuetext={valor}
        aria-disabled={desabilitada || undefined}
        accessible accessibilityRole="adjustable" accessibilityLabel={rotulo} accessibilityValue={{ min: 0, max: maximo, now: agora, text: valor }}
        accessibilityState={{ disabled: desabilitada }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={acao}
        {...(Platform.OS === 'web' ? { tabIndex: 0 as const, onKeyDown: teclar } : null)}
        style={[estilos.alca, ponta === 'inicio'
          ? [estilos.alcaInicio, { left: MARGEM + xInicio - ALCA }]
          : [estilos.alcaFim, { left: MARGEM + xFim }],
        { backgroundColor: cores.texto }]}>
        <View style={[estilos.pega, { backgroundColor: cores.superficie }]} />
      </View>
    );
  };

  return (
    <View style={estilos.regua}>
      <GestureDetector gesture={arrastar} touchAction="pan-y">
        <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)} style={estilos.area}>
          <View pointerEvents="none" style={[estilos.trilha, { left: MARGEM, right: MARGEM, backgroundColor: cores.superficie2, borderColor: cores.bordaCampo }]} />
          {/* Sempre montados (só invisíveis até medir): a `Folha` escolhe o primeiro controle no foco inicial, antes do `onLayout`. */}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: util > 0 ? 1 : 0 }]}>
            <View style={[estilos.trecho, {
              left: MARGEM + xInicio, width: Math.max(0, xFim - xInicio),
              backgroundColor: cores.superficie3, borderColor: cores.texto, borderTopWidth: bordas.bloco, borderBottomWidth: bordas.bloco,
            }]} />
            {alca('inicio')}
            {alca('fim')}
          </View>
        </View>
      </GestureDetector>
      {/* As pontas da duração, só para os olhos (o leitor de tela ouve o máximo nas alças). */}
      <View style={estilos.pontas} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Texto variante="pequeno" numerico>{textoDoTempo(0)}</Texto>
        <Texto variante="pequeno" numerico>{textoDoTempo(duracaoMs)}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  // 4:3 com teto: o vídeo do treino costuma ser em pé, e no PC a prévia não empurra a régua para fora da folha.
  previa: { width: '100%', aspectRatio: 4 / 3, maxHeight: 320, borderRadius: RAIO, borderWidth: 1, overflow: 'hidden' },
  semPrevia: { borderRadius: RAIO, borderWidth: 1, padding: espaco(2), alignItems: 'center' },
  video: { width: '100%', height: '100%' },
  centro: { alignItems: 'center', justifyContent: 'center', padding: espaco(2) },
  centralizado: { textAlign: 'center' },
  leitura: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  tempos: { gap: espaco(0.25) },
  regua: { gap: espaco(0.5) },
  // Web: mão de arrastar e nada de selecionar texto ao puxar (o `cursor` do RN só tipa `auto`/`pointer`; a web aceita o resto).
  area: { height: ALVO_TOQUE, cursor: 'grab', userSelect: 'none' } as unknown as ViewStyle,
  trilha: { position: 'absolute', top: espaco(0.75), bottom: espaco(0.75), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  trecho: { position: 'absolute', top: 0, bottom: 0 },
  alca: { position: 'absolute', top: 0, bottom: 0, width: ALCA, alignItems: 'center', justifyContent: 'center' },
  alcaInicio: { borderTopLeftRadius: ALCA / 2, borderBottomLeftRadius: ALCA / 2 },
  alcaFim: { borderTopRightRadius: ALCA / 2, borderBottomRightRadius: ALCA / 2 },
  pega: { width: 2, height: espaco(2), borderRadius: 1 },
  pontas: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: MARGEM - ALCA },
  ajustes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: espaco(2) },
  grupo: { gap: espaco(0.5) },
  grupoFim: { alignItems: 'flex-end' },
  botoes: { flexDirection: 'row', gap: espaco(1) },
});
