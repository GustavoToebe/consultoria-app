import { Ellipsis, Megaphone, MessageSquare, Pin, Users } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

import type { CodigoDeReacao, PostDoMural } from '../api/comunidadeTipos';
import { rotuloDoTipo, textoDasDenuncias, textoDeComentarios } from '../dominio/comunidade';
import { gradeDaPublicacao, rotuloDaFotoDoPost } from '../dominio/formatoDaFotoDoFeed';
import { VisualizadorDeImagens } from '../fotos/VisualizadorDeImagens';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO } from '../tema/tokens';
import { Cartao } from '../ui/Cartao';
import { IconeBotao } from '../ui/IconeBotao';
import { ImagemProtegida } from '../ui/ImagemProtegida';
import { Selo } from '../ui/Selo';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { AutorDoPost } from './AutorDoPost';
import { BlocoDaEnquete } from './BlocoDaEnquete';
import { BotoesDeReacao } from './BotoesDeReacao';
import { CapaDoVideo } from './CapaDoVideo';

/**
 * Um post do mural (aluno e equipe). O tipo vai num selo ao lado da data (só o Aviso se destaca), com "Fixado" junto
 * quando fixado (D5, 19/11); os comentários em frase ("Nenhum comentário", "2 comentários"). "Respondida" na dúvida que a
 * equipe respondeu; o número de denúncias só para a equipe (`post.denuncias`). O vídeo é o texto como título e a
 * `CapaDoVideo` (player só depois do toque, "Abrir no YouTube" sempre); a enquete, a pergunta como título e o
 * `BlocoDaEnquete`. Fotos e capa só pela rota com token. `grupo` (só a equipe) = nome do pod do post, num selo neutro.
 * Fotos (01/12): grade 4:5 no formato do feed (`dominio/formatoDaFotoDoFeed`: uma na largura do cartão, duas e três numa linha,
 * quatro em 2×2, até 70% da altura da janela), recorte `cover`; cada uma é um botão que abre o `VisualizadorDeImagens` (foto
 * inteira, "2 de 3", setas). O cartão em si não é tocável: o toque na foto não disputa com nada.
 */
export function CartaoDoPost({
  post, baixarFoto, baixarCapa, aoAbrirPerfil, aoReagir, ocupado, aoComentarios, aoAbrirMenu, aoAbrirFora,
  aoVotar, motivoDoVoto, aoMostrarVotos, baixarFotoDoVotante, grupo, style,
}: {
  post: PostDoMural;
  baixarFoto: (id: string) => Promise<Blob>;
  baixarCapa: (id: string) => Promise<Blob>;
  aoAbrirPerfil?: () => void;
  /** Sem isso, as reações ficam só para leitura (quem não pode reagir). */
  aoReagir?: (codigo: CodigoDeReacao, ligar: boolean) => void;
  /** Um pedido deste post (reação ou voto) em curso: trava os dois até a resposta. */
  ocupado?: boolean;
  aoComentarios: () => void;
  /** Sem isso, o ⋯ não aparece (nenhuma ação para quem vê). */
  aoAbrirMenu?: () => void;
  aoAbrirFora: (url: string) => void;
  /** Sem isso, a enquete mostra só o resultado. */
  aoVotar?: (opcaoIds: string[]) => void;
  /** Por que não dá para votar agora (sem internet); a enquete encerrada já diz o dela. */
  motivoDoVoto?: string;
  aoMostrarVotos: () => void;
  baixarFotoDoVotante: (autorId: string) => Promise<Blob>;
  grupo?: string;
  /** Do cartão (o mural da equipe em fileiras estica os dois posts da fileira até a mesma altura). */
  style?: StyleProp<ViewStyle>;
}) {
  const { cores } = useTema();
  const video = post.tipo === 'VIDEO';
  const enquete = post.tipo === 'ENQUETE' ? post.enquete ?? null : null;
  const denuncias = post.denuncias ?? 0;
  const { height } = useWindowDimensions();
  const [larguraDasFotos, setLarguraDasFotos] = useState(0);
  const [fotoAberta, setFotoAberta] = useState<number | null>(null);
  const total = post.fotos.length;
  const grade = gradeDaPublicacao(total, larguraDasFotos, height, VAO_DAS_FOTOS);
  const descricao = (i: number) => (total > 1 ? `Foto ${i + 1} de ${total} da publicação de ${post.autorNome}` : `Foto da publicação de ${post.autorNome}`);
  // shortcut: o visualizador baixa a foto de novo (a da lista está no `useCarregar` do cartão); até 4 fotos de 300 KB por
  // publicação aberta. Trocar por um cache de blobs por id se o mural crescer ou o limite da API apertar.
  const imagens = post.fotos.map((id, i) => ({ chave: `mural-foto:${id}`, descricao: descricao(i), carregar: () => baixarFoto(id) }));
  return (
    <Cartao style={style}>
      <AutorDoPost post={post} aoAbrirPerfil={aoAbrirPerfil} acao={aoAbrirMenu ? (
        <IconeBotao Icone={Ellipsis} rotulo={`Ações da publicação de ${post.autorNome}`} aoTocar={aoAbrirMenu} />
      ) : undefined} selos={<>
        {post.tipo === 'AVISO'
          ? <Selo texto="Aviso" tipo="atencao" Icone={Megaphone} />
          : <Selo texto={rotuloDoTipo(post.tipo)} tipo="neutro" />}
        {post.fixado ? <Selo texto="Fixado" tipo="neutro" Icone={Pin} /> : null}
      </>} />

      {grupo || (post.tipo === 'DUVIDA' && post.respondida) || denuncias > 0 ? (
        <View style={estilos.linha}>
          {grupo ? <Selo texto={`Grupo: ${grupo}`} tipo="neutro" Icone={Users} /> : null}
          {post.tipo === 'DUVIDA' && post.respondida ? <Selo texto="Respondida" tipo="sucesso" /> : null}
          {denuncias > 0 ? <Selo texto={textoDasDenuncias(denuncias)} tipo="perigo" /> : null}
        </View>
      ) : null}

      {video || enquete ? <Texto variante="bloco" nivel={3}>{post.texto}</Texto> : <Texto>{post.texto}</Texto>}
      {video ? (
        <CapaDoVideo videoUrl={post.videoUrl} titulo={post.texto} capaId={post.capaId ?? null} baixarCapa={baixarCapa} aoAbrirFora={aoAbrirFora} />
      ) : null}
      {enquete ? (
        <BlocoDaEnquete postId={post.id} enquete={enquete} aoVotar={aoVotar} motivo={motivoDoVoto} ocupado={ocupado}
          aoMostrarVotos={aoMostrarVotos} baixarFotoDoVotante={baixarFotoDoVotante} />
      ) : null}

      {total ? (
        <View style={estilos.fotos} onLayout={(e) => setLarguraDasFotos(Math.floor(e.nativeEvent.layout.width))}>
          {grade ? post.fotos.map((id, i) => (
            // Botão próprio: o `imagebutton` da `ImagemProtegida` não vira papel nenhum na web (como em `MidiasDoTreino`).
            <Pressable key={id} accessibilityRole="button" accessibilityLabel={rotuloDaFotoDoPost(i, total, post.autorNome)}
              onPress={() => setFotoAberta(i)} style={estilos.foto}>
              <ImagemProtegida chave={`mural-foto:${id}`} carregar={() => baixarFoto(id)} tamanho={grade.largura} altura={grade.altura}
                descricao={descricao(i)} dentroDeBotao />
            </Pressable>
          )) : null}
        </View>
      ) : null}
      {fotoAberta !== null ? (
        <VisualizadorDeImagens imagens={imagens} inicial={fotoAberta} aoFechar={() => setFotoAberta(null)}
          titulo={total > 1 ? `Fotos da publicação de ${post.autorNome}` : `Foto da publicação de ${post.autorNome}`} />
      ) : null}

      <View style={[estilos.linha, estilos.rodape, { borderTopColor: cores.divisor }]}>
        <BotoesDeReacao post={post} aoReagir={aoReagir} ocupado={ocupado} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ver comentários: ${textoDeComentarios(post.totalComentarios)}`}
          onPress={aoComentarios}
          style={(estado) => [estilos.interacao, sobre(estado) && { backgroundColor: cores.sobre }]}>
          <MessageSquare size={18} color={cores.texto} aria-hidden />
          <Texto variante="suave" cor={cores.texto}>{textoDeComentarios(post.totalComentarios)}</Texto>
        </Pressable>
      </View>
    </Cartao>
  );
}

const VAO_DAS_FOTOS = espaco(1);

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), flexWrap: 'wrap' },
  fotos: { flexDirection: 'row', flexWrap: 'wrap', gap: VAO_DAS_FOTOS },
  foto: { borderRadius: RAIO },
  // `marginTop: 'auto'`: no cartão esticado as reações ficam na base, alinhadas com as do post ao lado.
  rodape: { marginTop: 'auto', borderTopWidth: 1, paddingTop: espaco(1), columnGap: espaco(2), rowGap: espaco(0.5) },
  // Hover e pressionado pintam `sobre` (`ui/sobre`); o respiro e o raio dão forma ao fundo.
  interacao: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: ALVO_TOQUE, minWidth: ALVO_TOQUE, borderRadius: RAIO, paddingHorizontal: espaco(1), marginHorizontal: -espaco(1) },
});
