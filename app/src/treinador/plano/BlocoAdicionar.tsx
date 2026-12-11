import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Texto } from '../../ui/Texto';

/**
 * Fim da lista de um editor (protótipo de 30/10): bloco tracejado, para ler como "lugar de mais um", com título, uma linha
 * do que dá para fazer e os botões de acrescentar. "Adicionar próximo exercício" no treino, "Adicionar próxima refeição" na dieta.
 * Desde 26/11 os botões ficam um embaixo do outro, na largura toda do cartão, com a mesma largura e altura (`BotaoDoBloco`).
 */
export function BlocoAdicionar({ titulo, descricao, children, acao }: {
  titulo: string; descricao: string; children: ReactNode;
  /** À direita do título (o botão de recolher do painel, 10/12). */
  acao?: ReactNode;
}) {
  const { cores } = useTema();
  const textos = (
    <View style={[estilos.textos, acao ? estilos.textosAoLado : null]}>
      <Texto variante="bloco" nivel={3}>{titulo}</Texto>
      <Texto variante="suave">{descricao}</Texto>
    </View>
  );
  return (
    <View style={[estilos.bloco, { borderColor: cores.bordaCampo }]}>
      {acao ? <View style={estilos.topo}>{textos}{acao}</View> : textos}
      <View style={estilos.botoes}>{children}</View>
    </View>
  );
}

/** Botão do `BlocoAdicionar`: largura toda e ícone com rótulo alinhados à esquerda (um `acao` por bloco, o resto `secundario`). */
export function BotaoDoBloco(p: Omit<ComponentProps<typeof Botao>, 'cheio'>) {
  return <Botao {...p} cheio style={[estilos.alinhadoAEsquerda, p.style]} />;
}

const estilos = StyleSheet.create({
  bloco: { borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO, padding: espaco(2), gap: espaco(1.5) },
  textos: { gap: 2 },
  textosAoLado: { flex: 1, minWidth: 0 },
  topo: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  botoes: { gap: espaco(1), alignItems: 'stretch' },
  // O `Botao` é uma linha: o eixo principal é o horizontal, então é o `justifyContent` que leva ícone e rótulo à esquerda.
  alinhadoAEsquerda: { justifyContent: 'flex-start' },
});
