import { Plus, X } from 'lucide-react-native';
import { useRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';

/** Os itens de uma lista ou de uma coluna, um campo por item. Enter vai ao próximo, ou cria um; em branco não sai na imagem. */
export function ItensDaPagina({ rotulo, itens, maximo, tamanho, linhasPorItem, aoMudar }: {
  /** O que é a lista ("Itens da lista", "Itens de Mito"): à vista em cima e no nome de cada campo. */
  rotulo: string;
  itens: readonly string[];
  maximo: number;
  /** Letras por item. */
  tamanho: number;
  /** Campo de várias linhas (o balão de Feedbacks): o Enter quebra a linha em vez de ir ao próximo. */
  linhasPorItem?: number;
  /** `removido`: o índice do item que saiu. */
  aoMudar: (itens: string[], removido?: number) => void;
}) {
  const { cores } = useTema();
  const campos = useRef<(TextInput | null)[]>([]);
  // Sempre há onde escrever.
  const linhas = itens.length ? [...itens] : [''];
  const cheia = linhas.length >= maximo;
  /** Depois da tela mudar: o campo pode ainda não existir. */
  const focar = (i: number) => setTimeout(() => campos.current[i]?.focus(), 0);
  const adicionar = () => { aoMudar([...linhas, '']); focar(linhas.length); };
  return (
    <View role="group" aria-label={rotulo} style={estilos.grupo}>
      <Texto variante="rotulo" cor={cores.texto}>{rotulo}</Texto>
      {linhas.map((item, i) => (
        <View key={i} style={estilos.linha}>
          <Texto aria-hidden numerico variante="suave" style={estilos.numero}>{i + 1}</Texto>
          <View style={estilos.campo}>
            <Campo ref={(no) => { campos.current[i] = no; }} rotulo={`${rotulo}, ${i + 1}`} rotuloOculto valor={item} maxLength={tamanho} linhas={linhasPorItem}
              {...(linhasPorItem ? null : { submitBehavior: 'submit', returnKeyType: 'next' } as const)}
              aoMudar={(texto) => aoMudar(linhas.map((x, j) => (j === i ? texto : x)))}
              onSubmitEditing={linhasPorItem ? undefined : () => { if (i < linhas.length - 1) focar(i + 1); else if (!cheia && item.trim()) adicionar(); }} />
          </View>
          {linhas.length > 1 ? (
            <IconeBotao Icone={X} rotulo={`Remover item ${i + 1}`} dica="Remover" aoTocar={() => { aoMudar(linhas.filter((_, j) => j !== i), i); focar(Math.max(0, i - 1)); }} />
          ) : null}
        </View>
      ))}
      {cheia ? <Texto variante="pequeno">{`Até ${maximo} itens.`}</Texto> : <Botao rotulo="Adicionar item" rotuloAcessivel={`Adicionar item em ${rotulo}`} Icone={Plus} tipo="secundario" aoTocar={adicionar} />}
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  numero: { width: 20, minHeight: ALVO_TOQUE, lineHeight: ALVO_TOQUE },
  campo: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
});
