import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, RotateCw, Undo2, ZoomIn, ZoomOut } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { textoDoZoom, type Sentido } from '../dominio/enquadramento';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Deslizante } from '../ui/Deslizante';
import { DicaDoBotao } from '../ui/DicaDoBotao';
import { IconeBotao } from '../ui/IconeBotao';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { Texto } from '../ui/Texto';
import { useTeclado } from '../ui/usoWeb';

export const MOTIVO_JA_ORIGINAL = 'Já está no enquadramento original.';

interface Props {
  zoom: number;
  minimo: number;
  maximo: number;
  /** Já no enquadramento original: "Restaurar" fica desabilitado, com o motivo na dica. */
  padrao: boolean;
  /** Foto carregando ou com erro: todos os controles desabilitados, com este motivo. */
  motivo?: string;
  aoZoom: (zoom: number) => void;
  aoPasso: (direcao: -1 | 1) => void;
  aoGirar: (sentido: Sentido) => void;
  aoRestaurar: () => void;
  /** Arraste do controle deslizante em andamento: liga as guias da prévia. */
  aoMexer?: (ativo: boolean) => void;
  /** Por que não afasta mais; sem isto, "Já mostra a foto inteira." (na comparação o mínimo cobre o quadro). */
  motivoDoMinimo?: string;
  /** Setas para mover a foto sem arrastar (WCAG 2.5.7), onde tocar na foto não a move. */
  aoMover?: (direcaoX: -1 | 0 | 1, direcaoY: -1 | 0 | 1) => void;
  /** Tudo numa linha só (cabe a partir de ~680 px). */
  emLinha?: boolean;
  /** À esquerda do "Restaurar", quando não é `emLinha` ("Ver a foto inteira" da comparação). */
  antesDoRestaurar?: ReactNode;
}

const SETAS = [
  { Icone: ArrowLeft, nome: 'Mover para a esquerda', x: -1, y: 0 },
  { Icone: ArrowUp, nome: 'Mover para cima', x: 0, y: -1 },
  { Icone: ArrowDown, nome: 'Mover para baixo', x: 0, y: 1 },
  { Icone: ArrowRight, nome: 'Mover para a direita', x: 1, y: 0 },
] as const;

/**
 * Controles do enquadramento de uma foto, os mesmos na folha "Criar imagem" (treinador) e no "Ajustar foto" (aluno): zoom
 * deslizante com − e + nas pontas e a porcentagem ao lado; girar ↺ ↻ (ícones com dica); "Restaurar" como botão-link
 * pequeno, desabilitado no original com o motivo na dica. Só mostram e avisam: a conta é do `dominio/enquadramento`.
 */
export function ControlesDoEnquadramento({ zoom, minimo, maximo, padrao, motivo, aoZoom, aoPasso, aoGirar, aoRestaurar, aoMexer, motivoDoMinimo, aoMover, emLinha, antesDoRestaurar }: Props) {
  const parado = !!motivo;
  const motivoDoRestaurar = parado ? motivo : padrao ? MOTIVO_JA_ORIGINAL : undefined;
  const linhaDoZoom = <LinhaDoZoom zoom={zoom} minimo={minimo} maximo={maximo} motivo={motivo} motivoDoMinimo={motivoDoMinimo} aoZoom={aoZoom} aoPasso={aoPasso} aoMexer={aoMexer} />;
  const setas = aoMover ? (
    <View style={estilos.linha}>
      {SETAS.map(({ Icone, nome, x, y }) => (
        <ComDica key={nome} texto={nome}><IconeBotao Icone={Icone} rotulo={nome} moldura desabilitado={parado} motivo={motivo} aoTocar={() => aoMover(x, y)} /></ComDica>
      ))}
    </View>
  ) : null;
  const girar = (
    <>
      <ComDica texto="Girar à esquerda">
        <IconeBotao Icone={RotateCcw} rotulo="Girar à esquerda" moldura desabilitado={parado} motivo={motivo} aoTocar={() => aoGirar('esquerda')} />
      </ComDica>
      <ComDica texto="Girar à direita">
        <IconeBotao Icone={RotateCw} rotulo="Girar à direita" moldura desabilitado={parado} motivo={motivo} aoTocar={() => aoGirar('direita')} />
      </ComDica>
    </>
  );
  const restaurar = (
    <DicaDoBotao rotulo="Restaurar enquadramento" motivo={motivoDoRestaurar}>
      {(noBotao) => (
        <Botao rotulo="Restaurar" rotuloAcessivel="Restaurar enquadramento" tipo="fantasma" tamanho="pequeno" Icone={Undo2}
          desabilitado={!!motivoDoRestaurar} motivo={noBotao} aoTocar={aoRestaurar} />
      )}
    </DicaDoBotao>
  );
  if (emLinha) {
    return (
      <View style={[estilos.linha, estilos.linhaUnica]}>
        <View style={estilos.empurra}>{linhaDoZoom}</View>
        {setas}
        <View style={estilos.linha}>{girar}</View>
        {restaurar}
      </View>
    );
  }
  return (
    <View style={estilos.controles}>
      {linhaDoZoom}
      {setas ? <View style={[estilos.linha, estilos.nasPontas]}>{setas}<View style={estilos.linha}>{girar}</View></View> : null}
      <View style={[estilos.linha, !!antesDoRestaurar && estilos.peloAlto]}>
        {setas ? null : girar}
        <View style={estilos.empurra}>{antesDoRestaurar}</View>
        {antesDoRestaurar ? <LinhaDeAcoes alinhar="fim" style={estilos.motivoEstreito}>{restaurar}</LinhaDeAcoes> : restaurar}
      </View>
    </View>
  );
}

/** Só a linha do zoom: − deslizante + e a porcentagem (o "Ajustar foto" do aluno monta a linha das ferramentas à parte). */
export function LinhaDoZoom({ zoom, minimo, maximo, motivo, motivoDoMinimo = 'Já mostra a foto inteira.', aoZoom, aoPasso, aoMexer }: Pick<Props, 'zoom' | 'minimo' | 'maximo' | 'motivo' | 'motivoDoMinimo' | 'aoZoom' | 'aoPasso' | 'aoMexer'>) {
  const parado = !!motivo;
  const noMinimo = zoom <= minimo + 1e-6;
  const noMaximo = zoom >= maximo - 1e-6;
  return (
    <View style={estilos.linha}>
      <IconeBotao Icone={ZoomOut} rotulo="Afastar" moldura desabilitado={parado || noMinimo} motivo={motivo ?? motivoDoMinimo} aoTocar={() => aoPasso(-1)} />
      <Deslizante rotulo="Zoom" valor={zoom} minimo={minimo} maximo={maximo} texto={textoDoZoom(zoom)} desabilitado={parado} aoMudar={aoZoom} aoMexer={aoMexer} />
      <IconeBotao Icone={ZoomIn} rotulo="Aproximar" moldura desabilitado={parado || noMaximo} motivo={motivo ?? 'Já está no zoom máximo.'} aoTocar={() => aoPasso(1)} />
      <Texto cor="suave" style={estilos.porcentagem} aria-hidden>{textoDoZoom(zoom)}</Texto>
    </View>
  );
}

/**
 * Dica de um botão de ícone (web): aparece com o mouse em cima e com o foco do teclado, some ao sair, no blur e no Esc
 * (WCAG 1.4.13); fica fora da árvore de leitura, porque o nome do botão já diz o mesmo. No celular não há dica.
 */
function ComDica({ texto, children }: { texto: string; children: ReactNode }) {
  const { cores } = useTema();
  const [mouse, setMouse] = useState(false);
  const [foco, setFoco] = useState(false);
  const [dispensada, setDispensada] = useState(false);
  const aberta = Platform.OS === 'web' && (mouse || foco) && !dispensada;
  useTeclado(aberta, ({ key }) => {
    if (key === 'Escape') setDispensada(true);
  });
  if (Platform.OS !== 'web') return <>{children}</>;
  const eventos = {
    onPointerEnter: (e: { nativeEvent: { pointerType?: string } }) => {
      if (e.nativeEvent.pointerType !== 'mouse') return;
      setDispensada(false);
      setMouse(true);
    },
    onPointerLeave: () => setMouse(false),
    onFocus: (e: { target?: unknown }) => {
      setDispensada(false);
      setFoco(!!(e.target as HTMLElement | undefined)?.matches?.(':focus-visible'));
    },
    onBlur: () => setFoco(false),
  };
  return (
    <View style={[estilos.comDica, aberta && estilos.porCima]} {...(eventos as object)}>
      {children}
      {aberta ? (
        <View aria-hidden pointerEvents="none" style={estilos.lugarDaDica}>
          <View style={[estilos.dica, { backgroundColor: cores.texto }]}>
            <Texto style={[estilos.textoDaDica, { color: cores.fundo }]} numberOfLines={1}>{texto}</Texto>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  controles: { gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  linhaUnica: { gap: espaco(1.5) },
  nasPontas: { justifyContent: 'space-between' },
  empurra: { flex: 1 },
  // O motivo do "Restaurar" quebra em duas linhas em vez de espremer o que está à esquerda.
  peloAlto: { alignItems: 'flex-start' },
  motivoEstreito: { width: 148 },
  // Largura de "300%": o número não empurra a faixa quando muda de dois para três dígitos.
  porcentagem: { width: 44, textAlign: 'right' },
  comDica: { position: 'relative' },
  porCima: { zIndex: 10 },
  lugarDaDica: { position: 'absolute', bottom: '100%', left: -60, right: -60, alignItems: 'center', paddingBottom: espaco(0.5) },
  dica: { paddingHorizontal: espaco(1), paddingVertical: espaco(0.5), borderRadius: RAIO_CONTROLE },
  textoDaDica: { fontFamily: fontes.medio, fontSize: 13, lineHeight: 18 },
});
