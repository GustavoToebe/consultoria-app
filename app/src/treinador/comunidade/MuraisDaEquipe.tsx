import type { ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { type ArranjoDoMuralDaEquipe, pecasPorColuna, VAO_DO_MURAL } from '../../dominio/arranjoDoMuralDaEquipe';
import type { AbaDoMural } from '../../dominio/muralEmAbas';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

/** `position: sticky` existe no react-native-web (CSS), mas não no tipo do React Native (o mesmo do `MuralComLateral`). */
const GRUDADA = (Platform.OS === 'web' ? { position: 'sticky', top: espaco(2), overflowY: 'auto' } : {}) as unknown as ViewStyle;

export interface PecaDoMural {
  chave: string;
  /** Altura estimada (`pesoDaPublicacao`, `pesoDosDestaques`): decide a coluna sem medir nada. */
  peso: number;
  conteudo: ReactNode;
}

export interface MuralDaEquipe {
  aba: AbaDoMural;
  /** "Avisos" ou "Alunos" em cima do mural, quando os dois estão na tela (com um só, quem diz a aba é o seletor da barra). */
  titulo?: string;
  /** Os destaques (quando vão no topo), o estado (carregando, erro, vazio) e as publicações, na ordem. */
  pecas: readonly PecaDoMural[];
}

/**
 * Os murais da equipe na largura toda da área (sem faixa vazia, 08/12; a regra é `dominio/arranjoDoMuralDaEquipe`): um mural
 * (o da aba) no estreito, com a coluna de destaques à direita no notebook, ou os dois lado a lado (Avisos | Alunos) em tela
 * larga, metade da área cada um. Dentro de cada mural as publicações ficam em colunas empilhadas (`pecasPorColuna`): uma só
 * até a largura de leitura, mais quando o mural é mais largo que ela, para nenhuma publicação esticar. As colunas são caixas
 * comuns (nada é medido nem posicionado por cima): o mural aparece no primeiro desenho e não pisca quando a largura muda.
 * Com mais de uma coluna o Tab desce a primeira e depois a segunda. A coluna de destaques gruda ao rolar na web, como a do aluno.
 * Com os dois murais lado a lado cada um fica numa raia (sem faixa vazia, 09/12, decisão do Gustavo): caixa com fundo e
 * borda, como as raias do Kanban, que vai até a base da mais alta; os feeds têm tamanhos independentes.
 */
export function MuraisDaEquipe({ arranjo, murais, destaquesAoLado }: {
  arranjo: ArranjoDoMuralDaEquipe;
  murais: readonly MuralDaEquipe[];
  /** O conteúdo da coluna da direita; só é desenhado com `arranjo.destaques === 'lado'`. */
  destaquesAoLado: ReactNode;
}) {
  const janela = useWindowDimensions();
  const { cores } = useTema();
  const aoLado = arranjo.destaques === 'lado';
  const emLinha = murais.length > 1 || aoLado;
  const raias = murais.length > 1;
  return (
    <View style={emLinha ? [estilos.linha, raias && estilos.linhaDasRaias] : undefined}>
      {murais.map((m) => (
        <View key={m.aba} testID={murais.length > 1 ? `mural-de-${m.aba}` : 'coluna-das-publicacoes'}
          role={m.titulo ? 'region' : undefined} aria-label={m.titulo}
          style={[estilos.mural, emLinha ? estilos.naLinha : estilos.muralSozinho, !emLinha && arranjo.tetoDoMural !== null && { maxWidth: arranjo.tetoDoMural },
            raias && [estilos.raia, { borderColor: cores.borda, backgroundColor: cores.superficie2 }]]}>
          {m.titulo ? <Texto variante="subtitulo" nivel={2} style={raias ? estilos.tituloDaRaia : undefined}>{m.titulo}</Texto> : null}
          <View style={estilos.linha}>
            {pecasPorColuna(m.pecas.map((p) => p.peso), arranjo.colunas).map((pilha, coluna) => (
              <View key={coluna} style={[estilos.pilha, estilos.naLinha]}>
                {pilha.map((i) => <View key={m.pecas[i].chave}>{m.pecas[i].conteudo}</View>)}
              </View>
            ))}
          </View>
        </View>
      ))}
      {aoLado ? (
        <View testID="coluna-dos-destaques" role="complementary" aria-label="Destaques do mural"
          style={[estilos.lateral, { width: arranjo.lateral }, GRUDADA, Platform.OS === 'web' && { maxHeight: janela.height - espaco(4) }]}>
          {destaquesAoLado}
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // `flex-start`: sem ele a coluna de destaques estica até a altura do feed e o `sticky` não tem para onde andar.
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DO_MURAL },
  // Dois murais: as raias na altura da mais alta (sem coluna de destaques ao lado, que precisa do `flex-start` para grudar).
  linhaDasRaias: { alignItems: 'stretch' },
  raia: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1) },
  tituloDaRaia: { paddingHorizontal: espaco(1), paddingTop: espaco(0.5) },
  mural: { gap: espaco(2) },
  muralSozinho: { width: '100%' },
  // Na linha os murais (e, dentro de cada um, as colunas de publicações) dividem a largura por igual.
  naLinha: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  pilha: { gap: VAO_DO_MURAL },
  lateral: { flexShrink: 0, alignSelf: 'flex-start', gap: VAO_DO_MURAL },
});
