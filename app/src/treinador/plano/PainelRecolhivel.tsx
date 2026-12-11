import { ChevronDown, ChevronsLeft, ChevronsRight, ChevronUp, type LucideIcon } from 'lucide-react-native';
import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { alternarPainel } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';

/** Estado de um painel recolhível: `recolhido` já considera o `ativo` (fora dele, sempre expandido). */
export interface EstadoDoPainel {
  chave: string;
  ativo: boolean;
  recolhido: boolean;
  alternar: () => void;
}

/**
 * Recolhido ou expandido, lembrado NESTE aparelho (a preferência `paineisRecolhidos`, a mesma chave `preferencias` local
 * por usuário de `previaNoEditor`; não vai à API). Padrão: expandido. `ativo` falso (tela estreita, empilhada, celular)
 * ignora o guardado e mantém o painel como sempre foi, sem botão. `chave`: uma por painel, `editor:lista-de-exercicios`.
 */
export function usePainelRecolhivel(chave: string, ativo: boolean): EstadoDoPainel {
  const { preferencias, escolherPreferencia } = useTema();
  const guardados = preferencias.paineisRecolhidos ?? [];
  const recolhido = ativo && guardados.includes(chave);
  return { chave, ativo, recolhido, alternar: () => escolherPreferencia({ paineisRecolhidos: alternarPainel(guardados, chave, !recolhido) }) };
}

/**
 * Painel alternado cujo botão do outro estado monta em outro lugar (o resumo da visualização do treino recolhe para o
 * cabeçalho da sessão): quem monta com esta chave pega o foco, como o botão que fica no mesmo lugar.
 */
let focoPendente: string | null = null;

/** De que lado o painel some: a lista à esquerda (‹‹ recolhe), o resumo à direita (›› recolhe), um bloco no fim da coluna (⌃ recolhe). */
export type LadoDoPainel = 'esquerda' | 'direita' | 'vertical';

const ICONES: Record<LadoDoPainel, { recolher: LucideIcon; expandir: LucideIcon }> = {
  esquerda: { recolher: ChevronsLeft, expandir: ChevronsRight },
  direita: { recolher: ChevronsRight, expandir: ChevronsLeft },
  vertical: { recolher: ChevronUp, expandir: ChevronDown },
};

interface Props {
  painel: EstadoDoPainel;
  /** O nome do painel nos botões e na dica: "Recolher lista de exercícios", "Expandir resumo da sessão". */
  nome: string;
  lado: LadoDoPainel;
  /** À esquerda do botão de recolher, quando expandido (o título, as contagens). */
  cabecalho?: ReactNode;
  /**
   * O conteúdo expandido (é ele que o `aria-controls` aponta). Como função, recebe o botão de recolher para pô-lo onde
   * quiser (nas `acoes` de um `Cartao`, no topo do `BlocoAdicionar`), e aí não há a linha do `cabecalho`.
   */
  children: ReactNode | ((botaoRecolher: ReactNode) => ReactNode);
  /**
   * O trilho do painel recolhido: quem usa desenha (os números dos exercícios, o ícone do resumo, a linha "+ Adicionar") e
   * põe o botão de expandir que recebe onde quiser.
   */
  trilho: (botaoExpandir: ReactNode) => ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Painel que recolhe (10/12, editor de treino; para os editores de modelo, dieta e mobilidade): expandido, cabeçalho com o
 * botão de recolher e o conteúdo; recolhido, o trilho de quem usa com o botão de expandir. O botão tem `aria-expanded`,
 * `aria-controls` (só com o conteúdo à vista) e a dica com o nome; ao alternar, o foco passa ao botão do outro estado
 * (o que foi tocado sai da tela). Sem `painel.ativo`, só cabeçalho e conteúdo, como antes.
 */
export function PainelRecolhivel({ painel, nome, lado, cabecalho, children, trilho, style }: Props) {
  const idDoCorpo = `painel-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const botao = useRef<View>(null);
  const focarDepois = useRef(false);
  useEffect(() => {
    if (!focarDepois.current && focoPendente !== painel.chave) return;
    focarDepois.current = false;
    focoPendente = null;
    botao.current?.focus?.();
  }, [painel.recolhido, painel.chave]);

  if (!painel.ativo) {
    return <View style={[estilos.painel, style]}>{cabecalho}{typeof children === 'function' ? children(null) : children}</View>;
  }
  const alternar = () => { focarDepois.current = true; focoPendente = painel.chave; painel.alternar(); };
  const Icone = painel.recolhido ? ICONES[lado].expandir : ICONES[lado].recolher;
  const rotulo = `${painel.recolhido ? 'Expandir' : 'Recolher'} ${nome}`;
  const botaoDoPainel = (
    <BotaoQuadrado focoRef={botao} Icone={Icone} rotulo={rotulo} expandido={!painel.recolhido} controla={painel.recolhido ? undefined : idDoCorpo} aoTocar={alternar} />
  );
  if (painel.recolhido) return <>{trilho(botaoDoPainel)}</>;
  if (typeof children === 'function') return <View nativeID={idDoCorpo} style={[estilos.painel, style]}>{children(botaoDoPainel)}</View>;
  return (
    <View style={[estilos.painel, style]}>
      <View style={estilos.cabecalho}>
        <View style={estilos.titulo}>{cabecalho}</View>
        {botaoDoPainel}
      </View>
      <View nativeID={idDoCorpo} style={estilos.painel}>{children}</View>
    </View>
  );
}

/**
 * Botão de ícone dos painéis e trilhos (10/12): 44 × 44 com o desenho do `Botao secundario` (superfície 2, borda,
 * `bordaCampo` ao passar), o nome na dica do navegador. `expandido` só no botão que abre e fecha um painel.
 */
export function BotaoQuadrado({ focoRef, Icone, rotulo, expandido, controla, aoTocar }: {
  focoRef?: RefObject<View | null>; Icone: LucideIcon; rotulo: string; expandido?: boolean; controla?: string; aoTocar: () => void;
}) {
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} accessibilityState={expandido === undefined ? undefined : { expanded: expandido }}
      aria-expanded={expandido} aria-controls={controla} onPress={aoTocar}
      ref={(no) => { if (focoRef) focoRef.current = no; dicaNaWeb(no, rotulo); }}
      style={(estado) => [estilos.botao, { backgroundColor: cores.superficie2, borderColor: sobre(estado) ? cores.bordaCampo : cores.borda }]}>
      <Icone size={20} color={cores.texto} strokeWidth={2} aria-hidden />
    </Pressable>
  );
}

function dicaNaWeb(no: unknown, texto: string) {
  if (Platform.OS === 'web' && no && typeof (no as HTMLElement).setAttribute === 'function') (no as HTMLElement).setAttribute('title', texto);
}

const estilos = StyleSheet.create({
  painel: { gap: espaco(1.5) },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), justifyContent: 'space-between' },
  titulo: { flexShrink: 1, flexGrow: 1, minWidth: 0 },
  botao: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE, borderWidth: 1, flexShrink: 0 },
});
