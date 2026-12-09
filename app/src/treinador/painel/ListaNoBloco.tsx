import { router, type Href } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { TEXTO_LISTA_NAO_CARREGOU, type ItemDaListaDoBloco, type ListaDoBloco } from '../../dominio/listasDoInicio';
import type { FolhaDoPainelId } from '../../dominio/painelDoInicio';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/**
 * A lista com os primeiros nomes dentro do bloco (só na tela alta e larga, `dominio/listasDoInicio`): o rótulo pequeno, uma
 * linha por pessoa (nome à esquerda, "9 dias" à direita; o toque abre a ficha ou a revisão) e o "Ver todos (N)", que abre a
 * Folha ou a lista que o cartão já abre. Linha de uma altura só (a da Folha tem as iniciais e a segunda linha): o bloco
 * continua baixo e os nomes cabem na coluna.
 */
export function ListaNoBloco({ lista, aoAbrirFolha }: { lista: ListaDoBloco; aoAbrirFolha: (folha: FolhaDoPainelId) => void }) {
  const { verTodos } = lista;
  const abrirTodos = () => {
    if (!verTodos) return;
    if (verTodos.destino.tipo === 'folha') aoAbrirFolha(verTodos.destino.folha);
    else router.push(verTodos.destino.href as Href);
  };
  return (
    <View style={estilos.raiz}>
      <Texto variante="rotulo" style={estilos.rotulo}>{lista.rotulo}</Texto>
      {lista.falhou ? <Texto variante="suave" style={estilos.rotulo}>{TEXTO_LISTA_NAO_CARREGOU}</Texto> : (
        <View role="list" aria-label={lista.rotulo}>
          {lista.itens.map((item) => <LinhaNoBloco key={item.chave} item={item} />)}
        </View>
      )}
      {verTodos ? (
        <Botao rotulo={verTodos.rotulo} rotuloAcessivel={`${verTodos.rotulo}: ${lista.rotulo}`} tipo="fantasma" aoTocar={abrirTodos} style={estilos.verTodos} />
      ) : null}
    </View>
  );
}

function LinhaNoBloco({ item }: { item: ItemDaListaDoBloco }) {
  const { cores } = useTema();
  const href = item.href as Href;
  return (
    <View role="listitem">
      <Pressable accessibilityRole="link" accessibilityLabel={item.falado} {...propsDeLink(href, () => router.push(href))}
        style={(e) => [estilos.linha, { borderColor: cores.divisor, backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
        <Texto variante="corpo" numberOfLines={1} style={estilos.nome}>{item.nome}</Texto>
        {item.direita ? <Texto variante="suave" numerico style={estilos.direita}>{item.direita}</Texto> : null}
        <ChevronRight size={16} color={cores.textoSuave} aria-hidden />
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espaco(0.5) },
  // O rótulo e o aviso alinhados com os nomes das linhas.
  rotulo: { paddingHorizontal: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(0.5), borderTopWidth: 1 },
  nome: { flex: 1, minWidth: 0 },
  direita: { flexShrink: 0 },
  // Como o "Ver agenda completa": o texto do botão fantasma alinhado com os nomes.
  verTodos: { alignSelf: 'flex-start', marginLeft: -espaco(1.5) },
});
