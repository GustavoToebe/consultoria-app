import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { blocoCrescido } from '../../dominio/blocoQueCresce';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Texto } from '../../ui/Texto';

/**
 * Fim da lista de um editor (protótipo de 30/10): bloco tracejado, para ler como "lugar de mais um", com título, uma linha
 * do que dá para fazer e os botões de acrescentar. "Adicionar próximo exercício" no treino, "Adicionar próxima refeição" na dieta.
 * Desde 26/11 os botões ficam um embaixo do outro, na largura toda do cartão, com a mesma largura e altura (`BotaoDoBloco`).
 */
export function BlocoAdicionar({ titulo, descricao, children, acao, crescer }: {
  titulo: string; descricao: string; children: ReactNode;
  /** À direita do título (o botão de recolher do painel, 10/12). */
  acao?: ReactNode;
  /**
   * Cresce no vazio (11/12, editor vazio até a base; a mobilidade): o bloco fica com a sobra da coluna (`flexGrow`) e, com
   * sobra grande (`dominio/blocoQueCresce`), tudo vai ao centro e os `atalhos` aparecem abaixo do botão. Com atalhos,
   * `crescido` e `aoMudar` ficam com quem monta, que os tira do lugar de sempre enquanto ele vale (nunca dois botões com o
   * mesmo nome na tela); sem eles, o próprio bloco guarda. Sem `crescer`, o bloco de sempre.
   */
  crescer?: { crescido?: boolean; aoMudar?: (crescido: boolean) => void; atalhos?: ReactNode };
}) {
  const { cores } = useTema();
  const medida = useRef({ bloco: 0, miolo: 0 });
  const [proprio, setProprio] = useState(false);
  const crescido = crescer ? (crescer.crescido ?? proprio) : false;
  const textos = (
    <View style={[estilos.textos, acao ? estilos.textosAoLado : null, crescido ? estilos.aoCentro : null]}>
      <Texto variante="bloco" nivel={3} style={crescido ? estilos.textoAoCentro : null}>{titulo}</Texto>
      <Texto variante="suave" style={crescido ? estilos.textoAoCentro : null}>{descricao}</Texto>
    </View>
  );
  if (crescer) {
    // A sobra é a altura do bloco menos a do miolo, sem o recuo e a borda (medidas do layout, sincronizadas a cada mudança).
    const medir = (parte: 'bloco' | 'miolo', altura: number) => {
      medida.current[parte] = altura;
      const { bloco, miolo } = medida.current;
      if (!bloco || !miolo) return;
      const novo = blocoCrescido(bloco - miolo - 2 * (RECUO + BORDA), crescido);
      if (novo !== crescido) (crescer.aoMudar ?? setProprio)(novo);
    };
    return (
      <View style={[estilos.bloco, estilos.cresce, crescido ? estilos.centro : null, { borderColor: cores.bordaCampo }]}
        onLayout={(e) => medir('bloco', e.nativeEvent.layout.height)}>
        <View style={[estilos.miolo, crescido ? estilos.aoCentro : null]} onLayout={(e) => medir('miolo', e.nativeEvent.layout.height)}>
          {acao ? <View style={estilos.topo}>{textos}{acao}</View> : textos}
          <View style={[estilos.botoes, crescido ? estilos.aoCentro : null]}>{children}</View>
          {crescido && crescer.atalhos ? <View style={estilos.atalhos}>{crescer.atalhos}</View> : null}
        </View>
      </View>
    );
  }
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

const RECUO = espaco(2);
const BORDA = 1;

const estilos = StyleSheet.create({
  bloco: { borderWidth: BORDA, borderStyle: 'dashed', borderRadius: RAIO, padding: RECUO, gap: espaco(1.5) },
  // Crescer no vazio: o bloco fica com a sobra; crescido, o miolo vai ao centro, com os atalhos numa linha abaixo do botão.
  cresce: { flexGrow: 1 },
  centro: { justifyContent: 'center' },
  miolo: { gap: espaco(1.5) },
  aoCentro: { alignItems: 'center' },
  textoAoCentro: { textAlign: 'center' },
  atalhos: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: espaco(1) },
  textos: { gap: 2 },
  textosAoLado: { flex: 1, minWidth: 0 },
  topo: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  botoes: { gap: espaco(1), alignItems: 'stretch' },
  // O `Botao` é uma linha: o eixo principal é o horizontal, então é o `justifyContent` que leva ícone e rótulo à esquerda.
  alinhadoAEsquerda: { justifyContent: 'flex-start' },
});
