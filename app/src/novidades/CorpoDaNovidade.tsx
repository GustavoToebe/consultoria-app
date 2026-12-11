import { router, type Href } from 'expo-router';
import { Fragment } from 'react';
import { StyleSheet, Text as Trecho, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { abrirLinkExterno } from '../ui/abrirLinkExterno';
import { useSaidaGuardada } from '../ui/GuardaDeSaida';
import { Texto } from '../ui/Texto';
import { blocosDoMarkdown, type Pedaco } from './markdown';

/**
 * Corpo da novidade: os blocos de `markdown.ts` em `Texto` (nunca HTML). Título vira h3, lista vira `list`/`listitem` com
 * o marcador decorativo, link de rota interna navega pela guarda de saída e link https abre fora do app, sem token.
 */
export function CorpoDaNovidade({ corpo }: { corpo: string }) {
  const blocos = blocosDoMarkdown(corpo);
  if (!blocos.length) return null;
  return (
    <View style={estilos.corpo}>
      {blocos.map((b, i) => {
        if (b.tipo === 'titulo') return <Texto key={i} variante="bloco" nivel={3}><Pedacos pedacos={b.pedacos} /></Texto>;
        if (b.tipo === 'lista') {
          return (
            <View key={i} role="list" style={estilos.lista}>
              {b.itens.map((item, j) => (
                <View key={j} role="listitem" style={estilos.item}>
                  <Texto aria-hidden style={estilos.marcador}>•</Texto>
                  <Texto style={estilos.textoDoItem}><Pedacos pedacos={item} /></Texto>
                </View>
              ))}
            </View>
          );
        }
        return (
          <Texto key={i}>
            {b.linhas.map((linha, l) => <Fragment key={l}>{l > 0 ? '\n' : null}<Pedacos pedacos={linha} /></Fragment>)}
          </Texto>
        );
      })}
    </View>
  );
}

function Pedacos({ pedacos }: { pedacos: Pedaco[] }) {
  const { cores } = useTema();
  const { confirmar } = useSaidaGuardada();
  return <>
    {pedacos.map((p, i) => {
      if (p.link !== undefined) {
        const destino = p.link;
        const abrir = () => (p.interno ? confirmar(() => router.navigate(destino as Href)) : void abrirLinkExterno(destino));
        return <Trecho key={i} accessibilityRole="link" onPress={abrir} style={[estilos.link, { color: cores.texto }]}>{p.texto}</Trecho>;
      }
      return p.negrito || p.sublinhado
        ? <Trecho key={i} style={[p.negrito && estilos.negrito, p.sublinhado && estilos.sublinhado]}>{p.texto}</Trecho>
        : <Fragment key={i}>{p.texto}</Fragment>;
    })}
  </>;
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1.5) },
  lista: { gap: espaco(0.75) },
  item: { flexDirection: 'row', gap: espaco(1) },
  marcador: { width: espaco(1.5) },
  textoDoItem: { flex: 1, minWidth: 0 },
  negrito: { fontFamily: fontes.negrito },
  sublinhado: { textDecorationLine: 'underline' },
  link: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
});
