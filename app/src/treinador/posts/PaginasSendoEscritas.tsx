import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import type { DocumentoDoPost, GeracaoDoPost } from '../../api/posts';
import { ALTURAS, LARGURA_DA_ARTE } from '../../dominio/arte';
import { gradeDaEscrita, VAO_DA_ESCRITA } from '../../dominio/arranjoDosPosts';
import { textoDoAndamento } from '../../dominio/geracaoDoPost';
import type { MarcaDoPost } from '../../dominio/post';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_TEXTO_CORRIDO, RAIO } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Texto } from '../../ui/Texto';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { LugarDaPagina } from './LugarDaPagina';
import { PreviaDaPagina } from './PreviaDaPagina';

/** O topo da tela, o andamento e o recuo da mesa: o resto da janela é das páginas. */
const EM_VOLTA = 300;

/** O carrossel aparecendo: as páginas prontas, a que está sendo escrita e o lugar das que faltam. Nada se edita enquanto isso. */
export function PaginasSendoEscritas({ documento, geracao, marca, semContato, baixar }: {
  documento: DocumentoDoPost;
  geracao: GeracaoDoPost;
  marca: MarcaDoPost;
  /** Por que a tela parou de receber; a escrita continua no servidor. */
  semContato: string | null;
  baixar: (imagemId: string) => Promise<Blob>;
}) {
  const { cores } = useTema();
  const janela = useWindowDimensions();
  const reduzido = useMovimentoReduzido();
  const [largura, setLargura] = useState(0);
  const { paginas: total, prontas } = geracao;
  const { colunas, pagina } = gradeDaEscrita({ largura, altura: janela.height - EM_VOLTA, total, proporcao: LARGURA_DA_ARTE / ALTURAS[documento.formato] });
  const altura = Math.round((pagina * ALTURAS[documento.formato]) / LARGURA_DA_ARTE);
  return (
    <View style={[estilos.mesa, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <View style={estilos.andamento}>
        <Texto variante="subtitulo" nivel={2} accessibilityLiveRegion="polite">{textoDoAndamento(geracao)}</Texto>
        <BarraProgresso feitas={prontas} total={total} cor={cores.texto} trilho={cores.superficie3} rotulo="Páginas prontas" valorEmTexto={`${prontas} de ${total}`} />
        <Texto variante="suave">{semContato ?? 'Você pode sair desta tela: o post continua sendo escrito e fica em Seus posts.'}</Texto>
      </View>
      <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
        {largura > 0 ? (
          <View role="list" aria-label="Páginas do post" style={[estilos.paginas, { maxWidth: colunas * pagina + (colunas - 1) * VAO_DA_ESCRITA + 1 }]}>
            {Array.from({ length: total }, (_, i) => {
              const pronta = i < prontas ? documento.paginas[i] : undefined;
              const agora = i === prontas;
              return (
                <View key={i} role="listitem" aria-label={`Página ${i + 1} de ${total}, ${pronta ? 'pronta' : agora ? 'sendo escrita' : 'na fila'}`} style={estilos.pagina}>
                  {pronta ? (
                    <Animated.View entering={reduzido ? undefined : FadeIn.duration(200)} style={[estilos.moldura, { borderColor: cores.divisor }]}>
                      <PreviaDaPagina documento={documento} pagina={pronta} marca={marca} largura={pagina - 2} nome={`Página ${i + 1}`} baixar={baixar} />
                    </Animated.View>
                  ) : <LugarDaPagina largura={pagina} altura={altura} texto={agora ? 'Escrevendo' : undefined} />}
                  <Texto aria-hidden variante="pequeno" cor={cores.texto}>{String(i + 1).padStart(2, '0')}</Texto>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  mesa: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(3) },
  andamento: { alignSelf: 'center', width: '100%', maxWidth: LARGURA_TEXTO_CORRIDO, gap: espaco(1) },
  paginas: { alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: VAO_DA_ESCRITA },
  pagina: { alignItems: 'center', gap: espaco(0.5) },
  moldura: { borderWidth: 1 },
});
