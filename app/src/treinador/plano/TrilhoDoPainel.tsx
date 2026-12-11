import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { NumeroInvertido } from '../../ui/NumeroInvertido';
import { coresDaEdicao } from '../../ui/selecao';
import { sobre } from '../../ui/sobre';

/** Largura do trilho de um painel recolhido: o alvo de 44 px e a folga do anel de foco dos dois lados. */
export const LARGURA_DO_TRILHO = ALVO_TOQUE + espaco(1);

/**
 * Trilho de um painel recolhido (10/12): coluna estreita com os botões empilhados (expandir, atalhos, números). Quem monta
 * escolhe o que entra; o `rotulo` nomeia o grupo para o leitor de tela ("Lista de exercícios recolhida").
 */
export function TrilhoDoPainel({ rotulo, children, style }: { rotulo: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[estilos.trilho, style]} role="group" aria-label={rotulo}>{children}</View>;
}

export interface ItemDoTrilho {
  chave: string;
  numero: number;
  /** Nome do botão e dica: "Exercício 2 de 5: Supino reto". */
  rotulo: string;
  /** É o que está aberto no editor: o mesmo realce do item da lista (`coresDaEdicao`) e `aria-current`. */
  escolhido: boolean;
  /** Erro da validação casado com o item: a borda vermelha, como no item da lista. */
  comProblema: boolean;
  aoEscolher: () => void;
}

/** Os números do trilho da lista: um botão de 44 px por item, que abre o item no editor, como o item da lista expandida. */
export function NumerosDoTrilho({ itens }: { itens: readonly ItemDoTrilho[] }) {
  return <>{itens.map((i) => <NumeroDoTrilho key={i.chave} item={i} />)}</>;
}

function NumeroDoTrilho({ item }: { item: ItemDoTrilho }) {
  const { cores, bordas } = useTema();
  const edicao = coresDaEdicao(cores);
  const borda = item.escolhido ? edicao.borda : item.comProblema ? cores.perigo : 'transparent';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={item.rotulo} accessibilityState={{ selected: item.escolhido }}
      aria-current={item.escolhido ? 'true' : undefined} onPress={item.aoEscolher} ref={(no) => dicaNaWeb(no, item.rotulo)}
      style={(s) => [estilos.numero, {
        borderWidth: bordas.bloco, borderColor: borda,
        backgroundColor: item.escolhido ? edicao.fundo : sobre(s) ? cores.sobre : 'transparent',
        boxShadow: item.escolhido ? edicao.halo : undefined,
      }]}>
      <NumeroInvertido numero={item.numero} invertido={item.escolhido} emEdicao={item.escolhido} />
    </Pressable>
  );
}

function dicaNaWeb(no: unknown, texto: string) {
  if (Platform.OS === 'web' && no && typeof (no as HTMLElement).setAttribute === 'function') (no as HTMLElement).setAttribute('title', texto);
}

const estilos = StyleSheet.create({
  trilho: { width: LARGURA_DO_TRILHO, alignItems: 'center', gap: espaco(1), flexShrink: 0, alignSelf: 'flex-start' },
  numero: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
});
