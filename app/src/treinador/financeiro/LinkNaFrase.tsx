import type { Href } from 'expo-router';
import { StyleSheet } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { fontes } from '../../tema/tokens';
import { propsDeLink } from '../../ui/propsDeLink';
import { Texto } from '../../ui/Texto';

/**
 * Link dentro da frase (o motivo e o caminho na mesma linha) que sai do modal para outra tela: na web é `<a href>`
 * (Ctrl+clique abre outra guia); o clique simples passa pela guarda de saída, fecha o modal e navega (`aoAbrir`). O
 * `LinkTexto` não fecha a folha, por isso este. Link no meio do texto dispensa o alvo de 44 px (WCAG 2.5.8, exceção "inline").
 */
export function LinkNaFrase({ texto, rotulo, href, aoAbrir }: { texto: string; rotulo: string; href: Href; aoAbrir: () => void }) {
  const { cores } = useTema();
  return (
    <Texto variante="pequeno" accessibilityRole="link" accessibilityLabel={rotulo} cor={cores.texto} style={estilos.link} {...propsDeLink(href, aoAbrir)}>
      {texto}
    </Texto>
  );
}

const estilos = StyleSheet.create({ link: { fontFamily: fontes.semi, textDecorationLine: 'underline' } });
