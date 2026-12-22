import { Dumbbell, Ellipsis, Pin, Trophy, Users } from 'lucide-react-native';
import { type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { PostDoMural } from '../api/comunidadeTipos';
import { rotuloDoPost, rotuloDoTipo, textoDasDenuncias } from '../dominio/comunidade';
import { EMOJI_DO_TIPO, reacoesComContagem } from '../dominio/publicacoesDoMural';
import { type ResumoDoTreino, resumoDoTreino } from '../dominio/publicarResultado';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, LARGURA_TEXTO_CORRIDO } from '../tema/tokens';
import { Cartao } from '../ui/Cartao';
import { IniciaisDePerfil } from '../ui/FotoDePerfil';
import { IconeBotao } from '../ui/IconeBotao';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { BlocoDaEnquete } from './BlocoDaEnquete';
import { CapaDoVideo } from './CapaDoVideo';
import { FotosDaPublicacao } from './FotosDaPublicacao';
import { InteracoesDaPublicacao } from './InteracoesDaPublicacao';
import { TempoDaPublicacao } from './TempoDaPublicacao';

/** O que a publicação e o aviso recebem igual de quem monta a tela. */
export interface PropsDaPublicacao extends Pick<ComponentProps<typeof InteracoesDaPublicacao>, 'aoReagir' | 'ocupado' | 'aoComentarios' | 'podeComentar'>,
  Pick<ComponentProps<typeof FotosDaPublicacao>, 'baixarFoto' | 'larguraDaColuna'> {
  post: PostDoMural;
  /** Sem isso, o ⋯ não aparece (nenhuma ação para quem vê). */
  aoAbrirMenu?: () => void;
}

/**
 * Uma publicação do mural (22/12): quem, o tipo e há quanto tempo; o conteúdo; e, colado nele, reagir e comentar. A altura é
 * a do conteúdo. O treino concluído (o texto pronto do "Bom trabalho!") vira chips com o comentário do aluno em destaque.
 */
export function CartaoDaPublicacao({ post, larguraDaColuna, baixarFoto, baixarCapa, aoAbrirMenu, aoAbrirFora, aoVotar, aoMostrarVotos, baixarFotoDoVotante, ...interacoes }: PropsDaPublicacao & {
  baixarCapa: (id: string) => Promise<Blob>;
  aoAbrirFora: (url: string) => void;
  /** Sem isso, a enquete mostra só o resultado. */
  aoVotar?: (opcaoIds: string[]) => void;
  aoMostrarVotos: () => void;
  baixarFotoDoVotante: (autorId: string) => Promise<Blob>;
}) {
  const enquete = post.tipo === 'ENQUETE' ? post.enquete : null;
  const video = post.tipo === 'VIDEO';
  const treino = post.tipo === 'RESULTADO' ? resumoDoTreino(post.texto) : null;
  return (
    <Cartao>
      <View style={estilos.cabecalho}>
        <IniciaisDePerfil nome={post.autorNome} tamanho={40} />
        <View style={estilos.quem}>
          <Texto variante="bloco" nivel={3}>
            {post.autorNome}
            {post.autorApelido ? <Texto variante="suave">{` · ${post.autorApelido}`}</Texto> : null}
          </Texto>
          <View style={estilos.meta}>
            <Texto variante="pequeno"><Texto variante="pequeno" aria-hidden>{`${EMOJI_DO_TIPO[post.tipo]} `}</Texto>{rotuloDoTipo(post.tipo)}</Texto>
            <Texto variante="pequeno" aria-hidden>·</Texto>
            <TempoDaPublicacao criadoEm={post.criadoEm} />
            {post.fixado ? <Alfinete /> : null}
          </View>
        </View>
        {aoAbrirMenu ? <BotaoDeAcoes post={post} aoTocar={aoAbrirMenu} /> : null}
      </View>

      <SelosDaPublicacao post={post} />
      {treino ? <TreinoConcluido treino={treino} />
        : <Texto variante={video || enquete ? 'bloco' : undefined} style={estilos.leitura}>{post.texto}</Texto>}
      {video ? <CapaDoVideo videoUrl={post.videoUrl} titulo={post.texto} capaId={post.capaId} baixarCapa={baixarCapa} aoAbrirFora={aoAbrirFora} /> : null}
      {enquete ? (
        <BlocoDaEnquete postId={post.id} enquete={enquete} aoVotar={aoVotar} ocupado={interacoes.ocupado} aoMostrarVotos={aoMostrarVotos}
          baixarFotoDoVotante={baixarFotoDoVotante} />
      ) : null}
      <FotosDaPublicacao post={post} larguraDaColuna={larguraDaColuna} baixarFoto={baixarFoto} />
      <Interacoes post={post} {...interacoes} />
    </Cartao>
  );
}

/** O pé do cartão. Sem reação na frente, o recuo do "Reagir" sai da margem: o desenho dele alinha com o conteúdo, como a pílula. */
export const Interacoes = (props: ComponentProps<typeof InteracoesDaPublicacao>) => (
  <View style={[estilos.interacoes, !reacoesComContagem(props.post).length && estilos.semRecuo]}><InteracoesDaPublicacao {...props} /></View>
);

export const BotaoDeAcoes = ({ post, aoTocar }: { post: Pick<PostDoMural, 'autorNome'>; aoTocar: () => void }) => (
  <View style={estilos.acoes}><IconeBotao Icone={Ellipsis} rotulo={`Ações da publicação de ${post.autorNome}`} aoTocar={aoTocar} /></View>
);

export function Alfinete() {
  const { cores } = useTema();
  return <View accessible role="img" aria-label="Fixado"><Pin size={14} color={cores.textoSuave} strokeWidth={2.25} /></View>;
}

/** O que muda o que a equipe faz com ela: de que grupo é, a dúvida já respondida e as denúncias. Sem nada disso, nada. */
export function SelosDaPublicacao({ post }: { post: PostDoMural }): ReactNode {
  const denuncias = post.denuncias ?? 0;
  const respondida = post.tipo === 'DUVIDA' && post.respondida;
  if (!post.podId && !respondida && denuncias <= 0) return null;
  return (
    <View style={estilos.chips}>
      {post.podId ? <Selo texto={`Grupo: ${rotuloDoPost(post)}`} tipo="neutro" Icone={Users} /> : null}
      {respondida ? <Selo texto="Respondida" tipo="sucesso" /> : null}
      {denuncias > 0 ? <Selo texto={textoDasDenuncias(denuncias)} tipo="perigo" /> : null}
    </View>
  );
}

function TreinoConcluido({ treino }: { treino: ResumoDoTreino }) {
  return (
    <>
      <View style={estilos.chips}>
        <Selo pilula texto={treino.treino} Icone={Dumbbell} />
        {treino.parcial ? <Selo pilula texto="Fiz em parte" /> : null}
        {treino.recordes > 0 ? <Selo pilula texto={treino.recordes === 1 ? '1 recorde' : `${treino.recordes} recordes`} Icone={Trophy} /> : null}
      </View>
      {treino.comentario ? <Texto style={estilos.comentario}>{treino.comentario}</Texto> : null}
    </>
  );
}

const estilos = StyleSheet.create({
  cabecalho: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.25) },
  quem: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(0.5) },
  // O alvo de 44 do ⋯ entra na margem do cartão: o desenho alinha com a borda do conteúdo e com a linha do nome.
  acoes: { marginVertical: -espaco(1), marginRight: -espaco(1.25) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.75) },
  comentario: { fontFamily: fontes.medio, fontSize: 16, lineHeight: 24, maxWidth: LARGURA_TEXTO_CORRIDO },
  leitura: { maxWidth: LARGURA_TEXTO_CORRIDO },
  interacoes: { marginRight: -espaco(1), marginBottom: -espaco(0.5) },
  semRecuo: { marginLeft: -espaco(1) },
});
