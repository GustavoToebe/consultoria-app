import { Platform, StyleSheet, View, type TextStyle } from 'react-native';

import type { DocumentoDeTermos, TermosVigentes } from '../api/tipos';
import { TEXTO_MAXIMO } from '../dominio/colunasDosTermos';
import { blocosDoDocumento, textoDosTrechos, type Trecho } from '../dominio/termos';
import { espaco, fontes } from '../tema/tokens';
import { AlvoDeRolagem } from './AlvoDeRolagem';
import { Texto } from './Texto';

/**
 * Tipografia de leitura do texto jurídico (pedido de 11/12): corpo de 16 px com entrelinha de 1,6. Vai em cada trecho, não
 * só na linha: cada `Texto` de dentro aplica a variante `corpo` (15/21) por conta própria.
 */
const LEITURA: TextStyle = { fontSize: 16, lineHeight: 26 };

function Linha({ trechos, estilo }: { trechos: Trecho[]; estilo?: TextStyle }) {
  return (
    <Texto style={[LEITURA, estilo]}>
      {trechos.map((t, i) => (
        <Texto key={i} style={[LEITURA, t.negrito ? estilos.negrito : null]}>{t.texto}</Texto>
      ))}
    </Texto>
  );
}

/**
 * Termo de uso e aviso de privacidade um depois do outro (tela de aceite), na mesma coluna de leitura da releitura. Sem selo
 * de rascunho nem notas: o aviso "Rascunho em revisão" e as notas são só da equipe, na página de releitura (`TelaDosTermos`).
 */
export function TextosDosTermos({ termos }: { termos: TermosVigentes }) {
  return (
    <View style={estilos.documentos}>
      {termos.documentos.map((d) => <DocumentoDosTermos key={d.id} documento={d} />)}
    </View>
  );
}

/**
 * Um documento direto na página (sem cartão): título em h2 e as seções em h3, numa coluna de leitura de até 720 px (~70
 * caracteres no corpo de 16), com os títulos de seção maiores e com respiro e os marcadores da lista numa coluna própria
 * (a linha que quebra começa embaixo do texto, não do marcador). Cada seção é destino do índice (`AlvoDeRolagem`) e leva o
 * `nativeID` (o `id` na web) que o índice observa para marcar a seção visível. O título e todos os blocos ficam no mesmo
 * contêiner, na ordem do texto (a comparação palavra por palavra do e2e lê esse contêiner). Releitura, aceite e páginas públicas.
 */
export function DocumentoDosTermos({ documento: d }: { documento: DocumentoDeTermos }) {
  return (
    <View style={estilos.documento}>
      <Texto variante="subtitulo" nivel={2} style={estilos.titulo}>{d.titulo}</Texto>
      {blocosDoDocumento(d.id, d.texto).map((b, i) => {
        if (b.tipo === 'secao') {
          return (
            <AlvoDeRolagem key={i} chave={b.id ?? String(i)} style={estilos.secao}>
              <Texto variante="bloco" nivel={3} nativeID={b.id} style={estilos.tituloDaSecao}>{textoDosTrechos(b.trechos)}</Texto>
            </AlvoDeRolagem>
          );
        }
        return b.tipo === 'item' ? (
          <View key={i} style={estilos.item}>
            <Texto aria-hidden style={[LEITURA, estilos.marcador]}>•</Texto>
            <Linha trechos={b.trechos} estilo={estilos.textoDoItem} />
          </View>
        ) : (
          <Linha key={i} trechos={b.trechos} />
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  documentos: { gap: espaco(6) },
  documento: { gap: espaco(1.5), width: '100%', maxWidth: TEXTO_MAXIMO },
  titulo: { fontSize: 22, lineHeight: 28 },
  // 32 acima do título da seção (12 do vão + 20) e 12 abaixo: o título fica com o texto dele, não com o de cima.
  secao: { marginTop: espaco(2.5) },
  tituloDaSecao: { fontSize: 18, lineHeight: 26 },
  item: { flexDirection: 'row', paddingLeft: espaco(0.5) },
  marcador: { width: espaco(2.5) },
  // O e-mail do contato (escrito pela equipe) é uma palavra só: na web quebra em qualquer ponto para não vazar em 390 px.
  textoDoItem: { flex: 1, minWidth: 0, ...(Platform.OS === 'web' ? ({ overflowWrap: 'anywhere' } as TextStyle) : null) },
  negrito: { fontFamily: fontes.semi },
});
