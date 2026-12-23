import { router, type Href } from 'expo-router';
import { Check, Info } from 'lucide-react-native';
import { Fragment } from 'react';
import { StyleSheet, Text as Trecho, View, type TextStyle } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, LARGURA_TEXTO_CORRIDO } from '../tema/tokens';
import { abrirLinkExterno } from '../ui/abrirLinkExterno';
import { useSaidaGuardada } from '../ui/GuardaDeSaida';
import { Texto } from '../ui/Texto';
import { blocosDoMarkdown, type Pedaco } from './markdown';

/** Tipografia de leitura (a dos Termos): corpo de 16 com entrelinha de 26. Também o resumo do cartão aberto. */
export const LEITURA_DA_NOVIDADE: TextStyle = { fontSize: 16, lineHeight: 26 };

/**
 * Corpo da novidade: os blocos de `markdown.ts` em `Texto` (nunca HTML), numa coluna de leitura (~72 caracteres). Título
 * vira h4 (o título do cartão é o h3), lista vira `list`/`listitem` com um ✓ decorativo numa coluna própria (a linha que
 * quebra começa embaixo do texto, não do ícone). No comunicado (`semIcones`) a lista tem o ponto de sempre: ela pode falar do
 * que parou, e o ✓ diria o contrário. Link de rota interna navega pela guarda de saída e link https abre fora do app, sem
 * token. O caractere ⓘ, que a fonte não tem, vira o ícone do app.
 */
export function CorpoDaNovidade({ corpo, semIcones = false }: { corpo: string; semIcones?: boolean }) {
  const { cores } = useTema();
  const blocos = blocosDoMarkdown(corpo);
  if (!blocos.length) return null;
  return (
    <View style={estilos.corpo}>
      {blocos.map((b, i) => {
        if (b.tipo === 'titulo') {
          return <Texto key={i} variante="bloco" role="heading" aria-level={4} style={estilos.titulo}><Pedacos pedacos={b.pedacos} /></Texto>;
        }
        if (b.tipo === 'lista') {
          return (
            <View key={i} role="list" style={estilos.lista}>
              {b.itens.map((item, j) => (
                <View key={j} role="listitem" style={estilos.item}>
                  {semIcones
                    ? <Texto aria-hidden style={[LEITURA_DA_NOVIDADE, estilos.marcador]}>•</Texto>
                    : <View aria-hidden style={[estilos.marcador, estilos.icone]}><Check size={16} color={cores.textoSuave} strokeWidth={2.5} /></View>}
                  <Texto style={[LEITURA_DA_NOVIDADE, estilos.textoDoItem]}><Pedacos pedacos={item} /></Texto>
                </View>
              ))}
            </View>
          );
        }
        return (
          <Texto key={i} style={LEITURA_DA_NOVIDADE}>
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
        ? <Trecho key={i} style={[p.negrito && estilos.negrito, p.sublinhado && estilos.sublinhado]}><ComIconeDeInfo texto={p.texto} /></Trecho>
        : <ComIconeDeInfo key={i} texto={p.texto} />;
    })}
  </>;
}

function ComIconeDeInfo({ texto }: { texto: string }) {
  const { cores } = useTema();
  return <>{texto.split('ⓘ').map((parte, i) => (
    <Fragment key={i}>{i > 0 ? <Info size={16} color={cores.texto} strokeWidth={2} role="img" aria-label="ícone de informação" /> : null}{parte}</Fragment>
  ))}</>;
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1.5), maxWidth: LARGURA_TEXTO_CORRIDO },
  // 8 a mais acima do título do corpo: ele fica com o texto dele, não com o de cima.
  titulo: { fontSize: 17, lineHeight: 24, marginTop: espaco(1) },
  lista: { gap: espaco(0.75) },
  item: { flexDirection: 'row', paddingLeft: espaco(0.5) },
  marcador: { width: espaco(2.5), flexShrink: 0 },
  // Centro do ícone na primeira linha (26 de altura).
  icone: { height: 26, justifyContent: 'center' },
  textoDoItem: { flex: 1, minWidth: 0 },
  negrito: { fontFamily: fontes.negrito },
  sublinhado: { textDecorationLine: 'underline' },
  link: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
});
