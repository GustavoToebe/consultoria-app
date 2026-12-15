import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../tema/tokens';
import { IconeBotao } from '../ui/IconeBotao';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { useTeclado } from '../ui/usoWeb';
import { indiceDaTecla } from './regrasDaJanela';

interface Props {
  indice: number;
  total: number;
  aoMudar: (indice: number) => void;
  /** PC (≥ 768): setas nas laterais do conteúdo; celular: setas dos lados das bolinhas, para o conteúdo ter a largura toda. */
  largo: boolean;
  /** A novidade aberta. */
  children: ReactNode;
}

const comoElemento = (no: unknown) => no as HTMLElement | null;

/**
 * A navegação da janela de entrada (só com 2 ou mais destaques): setas ‹ › com moldura, bolinhas de progresso clicáveis
 * (alvo de 44 com o desenho pequeno; a atual é uma pílula mais larga e em `texto`, as outras pontos em `textoSuave`) e
 * ← → no teclado da web enquanto a janela está aberta. A seta da ponta fica apagada; se ela tinha o foco, o foco passa
 * para a bolinha da novidade aberta (senão cairia no fundo da página). "Novidade 2 de 3" é anunciado ao leitor de tela.
 */
export function NavegacaoDaJanela({ indice, total, aoMudar, largo, children }: Props) {
  const { cores } = useTema();
  const raiz = useRef<View>(null);
  const setas = useRef<(View | null)[]>([null, null]);
  const pontos = useRef<(View | null)[]>([]);
  const miolo = useRef<View>(null);
  // O conteúdo só cresce enquanto se navega: ir de uma novidade com vídeo para uma sem não faz a janela pular de altura.
  // Medida por arranjo: cruzar os 768 px muda a largura do conteúdo, e a altura guardada do outro arranjo não vale.
  const [medida, setMedida] = useState({ largo, altura: 0 });
  const alturaMinima = medida.largo === largo ? medida.altura : 0;

  const ir = (novo: number) => {
    aoMudar(novo);
    const ativo = typeof document === 'undefined' ? null : document.activeElement;
    const naSeta = !!ativo && setas.current.some((s) => comoElemento(s)?.contains(ativo));
    // O conteúdo da novidade é montado de novo (o "Abrir no app" com foco some junto).
    const noConteudo = !!ativo && !!comoElemento(miolo.current)?.contains(ativo);
    if (noConteudo || (naSeta && (novo === 0 || novo === total - 1))) comoElemento(pontos.current[novo])?.focus?.();
  };

  useTeclado(true, ({ key, ctrl, alt, shift, alvo }) => {
    // Só com o foco nesta janela (ou solto na página): um diálogo aberto por cima fica com as setas dele.
    const dialogo = comoElemento(raiz.current)?.closest?.('[role="dialog"]');
    if (alvo && alvo !== document.body && !dialogo?.contains(alvo)) return false;
    const emCampo = !!alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.tagName === 'SELECT' || alvo.isContentEditable);
    const novo = indiceDaTecla({ key, ctrl, alt, shift, emCampo }, indice, total);
    if (novo === null) return false;
    ir(novo);
    return true;
  });

  const seta = (lado: 0 | 1) => (
    <View ref={(no) => { setas.current[lado] = no; }} collapsable={false}>
      {lado === 0
        ? <IconeBotao Icone={ChevronLeft} rotulo="Novidade anterior" moldura desabilitado={indice === 0} motivo="Já está na primeira novidade."
            aoTocar={() => ir(indice - 1)} />
        : <IconeBotao Icone={ChevronRight} rotulo="Próxima novidade" moldura desabilitado={indice >= total - 1} motivo="Já está na última novidade."
            aoTocar={() => ir(indice + 1)} />}
    </View>
  );

  const bolinhas = (
    <View style={estilos.bolinhas}>
      {Array.from({ length: total }, (_, i) => {
        const atual = i === indice;
        return (
          <Pressable key={i} ref={(no) => { pontos.current[i] = no; }} accessibilityRole="button" aria-label={`Novidade ${i + 1} de ${total}`}
            aria-current={atual ? 'step' : undefined} onPress={() => aoMudar(i)} style={estilos.alvo}>
            {(estado) => <View style={[estilos.ponto, atual && estilos.pontoAtual, { backgroundColor: atual || sobre(estado) ? cores.texto : cores.textoSuave }]} />}
          </Pressable>
        );
      })}
    </View>
  );

  const conteudo = (
    <View ref={miolo} style={[largo ? estilos.miolo : null, { minHeight: alturaMinima }]}
      onLayout={(e) => { const h = e.nativeEvent.layout.height; if (h > alturaMinima) setMedida({ largo, altura: h }); }}>
      {children}
    </View>
  );

  return (
    <View ref={raiz} style={estilos.caixa}>
      {largo ? <View style={estilos.palco}>{seta(0)}{conteudo}{seta(1)}</View> : conteudo}
      <View style={estilos.linhaDeBaixo}>
        {largo ? null : seta(0)}
        {bolinhas}
        {largo ? null : seta(1)}
      </View>
      <Texto numerico style={estilos.soParaLeitor} accessibilityLiveRegion="polite" aria-live="polite">{`Novidade ${indice + 1} de ${total}`}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { gap: espaco(1) },
  // As setas ficam no meio da altura do conteúdo, com o vão da grade entre elas e o texto.
  palco: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  miolo: { flex: 1, minWidth: 0 },
  linhaDeBaixo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(1) },
  bolinhas: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', flexShrink: 1 },
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  pontoAtual: { width: 24 },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
