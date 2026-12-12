import { useEffect, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Cartao } from '../ui/Cartao';
import { SecaoRecolhivel } from '../ui/SecaoRecolhivel';
import { Texto } from '../ui/Texto';
import type { Artigo } from './busca';
import { estilosDaColunaLateral, useColunaLateral } from './NavegacaoDaAjuda';
import { TextoDaAjuda } from './TextoDaAjuda';

const idDaPergunta = (id: string) => `ajuda-pergunta-${id}`;

/**
 * Perguntas frequentes na coluna à direita (área a partir de 1760 px, `comColunaDasPerguntas`): cada pergunta numa sanfona (`SecaoRecolhivel`, h3 com
 * `aria-expanded`), fechadas; a coluna fica parada ao rolar e rola por dentro. Com busca (`achadas`), só as que casam, já
 * abertas para mostrar a resposta; `pedida` (`?secao=perguntas&topico=`) abre e traz à vista aquela pergunta. Cartão na
 * altura disponível (`useColunaLateral`): o título fica à vista e só a lista rola. A seta de cada pergunta fica na borda
 * direita, na mesma coluna para todas (11/12).
 */
export function ColunaDasPerguntas({ artigo, largura, achadas, pedida, teto }: {
  artigo: Artigo; largura: number; achadas: ReadonlySet<string> | null; pedida: string | null;
  /** Altura da coluna principal (`useColunaLateral`). */
  teto?: number;
}) {
  const { cores } = useTema();
  const ref = useRef<View>(null);
  const lateral = useColunaLateral(ref, teto);
  const visiveis = achadas ? artigo.topicos.filter((t) => achadas.has(t.id)) : artigo.topicos;
  const total = artigo.topicos.length;

  // Só a rolagem da coluna (e da página, se preciso) é efeito; abrir vem do `abertaInicial`.
  useEffect(() => {
    if (pedida && Platform.OS === 'web') document.getElementById(idDaPergunta(pedida))?.scrollIntoView({ block: 'nearest' });
  }, [pedida]);

  return (
    <View ref={ref} role="complementary" aria-label="Perguntas frequentes" style={[estilos.fora, { width: largura }, lateral.coluna]}>
      <Cartao style={estilos.cartao}>
        <View style={estilos.cabeca}>
          <Texto variante="bloco" nivel={2} style={estilos.titulo}>Perguntas frequentes</Texto>
          <Texto variante="suave" numerico>{achadas ? `${visiveis.length} de ${total}` : `${total} ${total === 1 ? 'pergunta' : 'perguntas'}`}</Texto>
        </View>
        <View style={[estilos.lista, lateral.lista]} {...lateral.barra}>
          {visiveis.length ? visiveis.map((t, i) => (
            // A chave muda ao começar e ao parar a busca (e com o pedido): a sanfona nasce de novo aberta ou fechada.
            <View key={`${t.id}|${achadas ? 'busca' : ''}|${pedida === t.id ? 'pedida' : ''}`} nativeID={idDaPergunta(t.id)}
              style={[estilos.pergunta, i > 0 && { borderTopWidth: 1, borderTopColor: cores.divisor }]}>
              <SecaoRecolhivel titulo={t.titulo} abertaInicial={!!achadas || pedida === t.id} seta="na-borda">
                <TextoDaAjuda texto={t.texto} />
              </SecaoRecolhivel>
            </View>
          )) : (
            <Texto variante="suave">Nenhuma pergunta com essa busca.</Texto>
          )}
        </View>
      </Cartao>
    </View>
  );
}

const estilos = StyleSheet.create({
  ...estilosDaColunaLateral,
  cabeca: { gap: 2, paddingHorizontal: espaco(2.5), paddingTop: espaco(2), paddingBottom: espaco(1) },
  // A folga de 4 px deixa o anel de foco inteiro: a lista rola por dentro e cortaria a borda (como o índice).
  lista: { flexShrink: 1, minHeight: 0, gap: espaco(0.5), paddingHorizontal: espaco(2.5), paddingTop: 4, paddingBottom: espaco(1.5) },
  titulo: { fontSize: 20, lineHeight: 26 },
  pergunta: { paddingVertical: espaco(0.5) },
});
