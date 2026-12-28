import { Check } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { DocumentoDoPost, EstiloDoPost } from '../../api/posts';
import { ALTURAS, LARGURA_DA_ARTE } from '../../dominio/arte';
import { comEstilo, ESTILOS_DO_POST, paginaParaMostrar, type MarcaDoPost } from '../../dominio/post';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { GradeDeAmostras, OpcaoDeAmostra } from '../marca/GradeDeAmostras';
import { PreviaDaPagina } from './PreviaDaPagina';

const COLUNAS = 4;
/** O anel de seleção em volta da miniatura, dos dois lados. */
const ANEL = 8;
const MINIATURA = { minima: 48, maxima: 96, raio: 6 } as const;
const EM_CIMA = ESTILOS_DO_POST.slice(0, COLUNAS);
const POST_DE_TEXTO = ESTILOS_DO_POST[COLUNAS];

/** A página aberta desenhada em cada estilo; em branco, com um texto de exemplo. O "Post de texto" muda o que a página leva, e diz. */
export function EscolhaDoEstilo({ documento, indice, marca, baixar, aoMudar }: {
  documento: DocumentoDoPost;
  indice: number;
  marca: MarcaDoPost;
  baixar: (imagemId: string) => Promise<Blob>;
  aoMudar: (mudanca: Partial<DocumentoDoPost>) => void;
}) {
  const { cores } = useTema();
  const [medida, setMedida] = useState(0);
  const largura = Math.max(MINIATURA.minima, Math.min(MINIATURA.maxima, Math.floor((medida - (COLUNAS - 1) * espaco(0.5) - 1) / COLUNAS) - ANEL));
  const altura = Math.round((largura * ALTURAS.FEED) / LARGURA_DA_ARTE);
  const pagina = paginaParaMostrar(documento.paginas[indice]);
  const escolher = (estilo: EstiloDoPost) => { const { fonte } = comEstilo(documento, estilo, marca); aoMudar({ estilo, fonte }); };
  const amostra = (estilo: EstiloDoPost): ReactNode => medida === 0 ? null : (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.amostra, { borderColor: cores.divisor }]}>
      <PreviaDaPagina documento={{ ...comEstilo(documento, estilo, marca), formato: 'FEED' }} pagina={pagina} marca={marca} largura={largura - 2} nome="Exemplo" baixar={baixar} />
    </View>
  );
  const deTexto = documento.estilo === POST_DE_TEXTO.valor;
  return (
    <View onLayout={(e) => setMedida(e.nativeEvent.layout.width)}>
      <GradeDeAmostras rotulo="Estilo" rotuloVisivel minimo={MINIATURA.minima} maximo={COLUNAS}
        depois={(
          <Pressable accessibilityRole="radio" accessibilityState={{ checked: deTexto }} aria-checked={deTexto} accessibilityLabel={`${POST_DE_TEXTO.rotulo}. ${SOBRE_O_POST_DE_TEXTO}`}
            onPress={() => escolher(POST_DE_TEXTO.valor)}
            style={(estado) => [estilos.linha, { backgroundColor: deTexto ? cores.superficie3 : sobre(estado) ? cores.sobre : 'transparent', borderColor: deTexto ? cores.texto : cores.divisor }]}>
            <View style={{ width: largura, height: altura }}>{amostra(POST_DE_TEXTO.valor)}</View>
            <View aria-hidden style={estilos.textos}>
              <Texto style={{ fontFamily: deTexto ? fontes.semi : fontes.medio }}>{POST_DE_TEXTO.rotulo}</Texto>
              <Texto variante="suave">{SOBRE_O_POST_DE_TEXTO}</Texto>
            </View>
            {deTexto ? <Check aria-hidden size={20} color={cores.texto} strokeWidth={3} /> : null}
          </Pressable>
        )}>
        {EM_CIMA.map(({ valor, rotulo }) => (
          <OpcaoDeAmostra key={valor} nome={rotulo} selecionada={documento.estilo === valor} largura={largura} altura={altura} raio={MINIATURA.raio} aoEscolher={() => escolher(valor)}>
            {amostra(valor)}
          </OpcaoDeAmostra>
        ))}
      </GradeDeAmostras>
    </View>
  );
}

const SOBRE_O_POST_DE_TEXTO = 'Foto ou logo, nome e @ no alto, como uma nota. Sem a marca embaixo.';

const estilos = StyleSheet.create({
  amostra: { width: '100%', height: '100%', borderWidth: 1, borderRadius: MINIATURA.raio, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), padding: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
});
