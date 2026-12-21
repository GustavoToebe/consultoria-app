import { useEffect, useRef, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';

type ComFoco = { focus?: (opcoes?: { preventScroll?: boolean }) => void };

/**
 * Sanfona da tela do exercício: ao abrir uma série (toque na linha fechada, ✓ que passa a vez, desmarcar), a linha que o
 * aluno tocou deixa de existir e o foco do teclado e do leitor de tela iria para o começo da página. O cartão aberto leva um
 * `AlvoDoFoco` e este hook (`aberta` vira verdadeiro depois da primeira montagem) devolve o foco a ele, que lê "Série N aberta".
 * Na primeira montagem não rouba o foco; fora da web (sem `focus` no `View`) não faz nada.
 */
export function useFocoAoAbrir(aberta: boolean) {
  const ref = useRef<View>(null);
  const antes = useRef(aberta);
  useEffect(() => {
    if (aberta && !antes.current) (ref.current as unknown as ComFoco | null)?.focus?.({ preventScroll: true });
    antes.current = aberta;
  }, [aberta]);
  return ref;
}

/** O ponto de foco do cartão aberto: sem tamanho, fora do fluxo (não entra no espaço entre as partes do cartão). */
export function AlvoDoFoco({ ref, rotulo }: { ref: Ref<View>; rotulo: string }) {
  return <View ref={ref} accessible accessibilityLabel={rotulo} tabIndex={-1} style={estilos.alvo} />;
}

const estilos = StyleSheet.create({
  alvo: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
