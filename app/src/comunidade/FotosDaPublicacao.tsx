import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { PixelRatio, Pressable, StyleSheet, View } from 'react-native';

import type { PostDoMural } from '../api/comunidadeTipos';
import { rotuloDaFotoDoPost } from '../dominio/formatoDaFotoDoFeed';
import {
  alturaMaximaDaFoto, colunasDasFotos, type LarguraDaFoto, larguraDaFoto, proporcaoDaFoto, VAO_DAS_FOTOS,
} from '../dominio/publicacoesDoMural';
import { VisualizadorDeImagens } from '../fotos/VisualizadorDeImagens';
import { useTema } from '../tema/TemaProvider';
import { RAIO_CONTROLE } from '../tema/tokens';
import { useEnderecoDoBlob } from '../ui/ImagemProtegida';
import { observaChegada, observarChegada } from '../ui/observarChegada';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';

/** Distância da parte à vista em que a foto começa a baixar: chega pronta numa rolagem normal. */
const PERTO = 600;

/**
 * As fotos de uma publicação na lista (22/12): a caixa nasce do tamanho certo pela proporção que a API manda (até 4:5 e
 * 480 px de altura, cortada pelo centro), então nada pula quando a foto chega. Só baixa perto da tela, na largura da coluna;
 * tocar abre a original inteira no `VisualizadorDeImagens`.
 */
export function FotosDaPublicacao({ post, larguraDaColuna, baixarFoto }: {
  post: Pick<PostDoMural, 'fotos' | 'medidasDasFotos' | 'autorNome'>;
  larguraDaColuna: number;
  baixarFoto: (id: string, largura?: LarguraDaFoto) => Promise<Blob>;
}) {
  const [aberta, setAberta] = useState<number | null>(null);
  const total = post.fotos.length;
  if (!total) return null;
  const colunas = colunasDasFotos(total);
  const largura = larguraDaFoto(larguraDaColuna / colunas, PixelRatio.get());
  const descricao = (i: number) => (total > 1 ? `Foto ${i + 1} de ${total} da publicação de ${post.autorNome}` : `Foto da publicação de ${post.autorNome}`);
  const linhas = Array.from({ length: Math.ceil(total / colunas) }, (_, l) => post.fotos.slice(l * colunas, (l + 1) * colunas));
  return (
    <View style={estilos.fotos}>
      {linhas.map((linha, l) => (
        <View key={linha[0]} style={estilos.linha}>
          {linha.map((id, c) => {
            const i = l * colunas + c;
            return (
              <Foto key={id} chave={`mural-foto:${id}:${largura}`} carregar={() => baixarFoto(id, largura)} rotulo={rotuloDaFotoDoPost(i, total, post.autorNome)}
                proporcao={total === 1 ? proporcaoDaFoto(post, id) : 4 / 5} alturaMaxima={alturaMaximaDaFoto(total)} aoTocar={() => setAberta(i)} />
            );
          })}
        </View>
      ))}
      {aberta !== null ? (
        <VisualizadorDeImagens inicial={aberta} aoFechar={() => setAberta(null)}
          imagens={post.fotos.map((id, i) => ({ chave: `mural-foto:${id}`, descricao: descricao(i), carregar: () => baixarFoto(id) }))}
          titulo={total > 1 ? `Fotos da publicação de ${post.autorNome}` : `Foto da publicação de ${post.autorNome}`} />
      ) : null}
    </View>
  );
}

function Foto({ chave, carregar, rotulo, proporcao, alturaMaxima, aoTocar }: {
  chave: string; carregar: () => Promise<Blob>; rotulo: string; proporcao: number; alturaMaxima: number; aoTocar: () => void;
}) {
  const { cores } = useTema();
  const caixa = useRef<View>(null);
  // Sem observador (celular), baixa logo: a lista só monta uma página por vez.
  const [perto, setPerto] = useState(() => !observaChegada());
  useEffect(() => (perto ? undefined : observarChegada(caixa.current, PERTO, () => setPerto(true))), [perto]);
  const baixada = useCarregar(perto ? chave : null, carregar);
  const lida = useEnderecoDoBlob(baixada.dados);
  return (
    <Pressable ref={caixa} accessibilityRole="button" accessibilityLabel={rotulo} onPress={aoTocar}
      style={[estilos.foto, { aspectRatio: proporcao, maxHeight: alturaMaxima, borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
      {baixada.erro || lida.erro ? <Texto variante="pequeno">Não carregou</Texto>
        : lida.endereco ? <Image source={{ uri: lida.endereco }} cachePolicy="none" contentFit="cover" accessible={false} style={estilos.imagem} /> : null}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  fotos: { gap: VAO_DAS_FOTOS },
  // `flex-start`: esticada pela linha, a caixa perderia a própria proporção.
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DAS_FOTOS },
  foto: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, borderWidth: 1, borderRadius: RAIO_CONTROLE, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  imagem: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
});
