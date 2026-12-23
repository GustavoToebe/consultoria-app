import { Ellipsis, Megaphone, Pin } from 'lucide-react-native';
import type { ComponentProps } from 'react';

import { rotuloDoTipo } from '../dominio/comunidade';
import { Cartao } from '../ui/Cartao';
import { IconeBotao } from '../ui/IconeBotao';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { AutorDoPost } from './AutorDoPost';
import { BlocoDaEnquete } from './BlocoDaEnquete';
import { CapaDoVideo } from './CapaDoVideo';
import { type CartaoDaPublicacao, Interacoes } from './CartaoDaPublicacao';
import { FotosDaPublicacao } from './FotosDaPublicacao';

/**
 * Uma publicação no mural do aluno. O tipo vai num selo ao lado da data (só o Aviso se destaca), com "Fixado" junto
 * quando fixado (D5, 19/11), e "Respondida" na dúvida que a equipe respondeu. O vídeo é o texto como título e a
 * `CapaDoVideo` (player só depois do toque, "Abrir no YouTube" sempre); a enquete, a pergunta como título e o
 * `BlocoDaEnquete`. As fotos e o pé (reagir e comentar) são os mesmos do mural da equipe (22/12): `FotosDaPublicacao` e
 * `Interacoes`. O cartão em si não é tocável: o toque na foto não disputa com nada.
 */
export function CartaoDoPost({
  post, larguraDaColuna, baixarFoto, baixarCapa, aoAbrirPerfil, aoAbrirMenu, aoAbrirFora, aoVotar, aoMostrarVotos, baixarFotoDoVotante, ...interacoes
}: ComponentProps<typeof CartaoDaPublicacao> & { aoAbrirPerfil?: () => void }) {
  const video = post.tipo === 'VIDEO';
  const enquete = post.tipo === 'ENQUETE' ? post.enquete : null;
  return (
    <Cartao>
      <AutorDoPost post={post} aoAbrirPerfil={aoAbrirPerfil} acao={aoAbrirMenu ? (
        <IconeBotao Icone={Ellipsis} rotulo={`Ações da publicação de ${post.autorNome}`} aoTocar={aoAbrirMenu} />
      ) : undefined} selos={<>
        {post.tipo === 'AVISO'
          ? <Selo texto="Aviso" tipo="atencao" Icone={Megaphone} />
          : <Selo texto={rotuloDoTipo(post.tipo)} tipo="neutro" />}
        {post.tipo === 'DUVIDA' && post.respondida ? <Selo texto="Respondida" tipo="sucesso" /> : null}
        {post.fixado ? <Selo texto="Fixado" tipo="neutro" Icone={Pin} /> : null}
      </>} />

      {video || enquete ? <Texto variante="bloco" nivel={3}>{post.texto}</Texto> : <Texto>{post.texto}</Texto>}
      {video ? (
        <CapaDoVideo videoUrl={post.videoUrl} titulo={post.texto} capaId={post.capaId ?? null} baixarCapa={baixarCapa} aoAbrirFora={aoAbrirFora} />
      ) : null}
      {enquete ? (
        <BlocoDaEnquete postId={post.id} enquete={enquete} aoVotar={aoVotar} ocupado={interacoes.ocupado} aoMostrarVotos={aoMostrarVotos}
          baixarFotoDoVotante={baixarFotoDoVotante} />
      ) : null}
      <FotosDaPublicacao post={post} larguraDaColuna={larguraDaColuna} baixarFoto={baixarFoto} />
      <Interacoes post={post} {...interacoes} />
    </Cartao>
  );
}
