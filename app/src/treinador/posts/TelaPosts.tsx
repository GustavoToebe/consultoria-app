import { router, useFocusEffect } from 'expo-router';
import { GalleryHorizontalEnd, Plus, Trash2 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { baixarImagemDoPost, criarPost, excluirPost, listarPosts, type DadosDoPost, type ResumoDoPost } from '../../api/posts';
import { quandoDaConversa } from '../../dominio/agente';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { contagemDePaginas, NOMES_DO_FORMATO, novoPost, type MarcaDoPost } from '../../dominio/post';
import { sugestoesDoDia, type SugestaoDePost } from '../../dominio/sugestoesDePost';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_LISTA, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Grade } from '../../ui/Grade';
import { IconeBotao } from '../../ui/IconeBotao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { ehConflito } from '../financeiro/comum';
import { PreviaDaPagina } from './PreviaDaPagina';
import { useMarcaDoPost } from './useMarcaDoPost';

const VAO = espaco(2);
const LARGURA_DA_CAPA = 88;
/** Cada capa pode baixar uma imagem: a lista cresce aos poucos. */
const POR_VEZ = 24;
const colunas = (minimo: number, maximo: number) => (largura: number) => Math.max(1, Math.min(maximo, Math.floor((largura + VAO) / (minimo + VAO))));
const SEM_IMAGEM = () => Promise.reject(new Error('Sugestão não tem imagem.'));

/** Posts da consultoria (E7 de `docs/planos/videos-plano-unico-23-12.md`): sugestões do dia e os rascunhos guardados no servidor. */
export function TelaPosts() {
  const marca = useMarcaDoPost();
  const { avisar } = useAviso();
  const lista = useCarregar('posts', () => listarPosts());
  const { recarregar } = lista;
  useFocusEffect(useCallback(() => recarregar(), [recarregar]));
  const [criando, setCriando] = useState<string | null>(null);
  const [erroAoCriar, setErroAoCriar] = useState<unknown>(null);
  const [excluindo, setExcluindo] = useState<ResumoDoPost | null>(null);
  const [apagando, setApagando] = useState(false);
  const [erroAoExcluir, setErroAoExcluir] = useState<string | null>(null);
  const [aVista, setAVista] = useState(POR_VEZ);
  const hoje = hojeEmBrasilia();
  const posts = lista.dados;

  const criar = (qual: string, dados: DadosDoPost) => {
    setCriando(qual);
    setErroAoCriar(null);
    criarPost(dados).then(
      (post) => { setCriando(null); router.push(`/treinador/posts/${post.id}`); },
      (e: unknown) => { setCriando(null); setErroAoCriar(e); },
    );
  };
  const excluir = () => {
    if (!excluindo) return;
    setApagando(true);
    setErroAoExcluir(null);
    excluirPost(excluindo.id, excluindo.versao).then(
      () => { setApagando(false); setExcluindo(null); avisar('Post excluído.', 'sucesso'); recarregar(); },
      (e: unknown) => {
        setApagando(false);
        setErroAoExcluir(ehConflito(e) ? 'Este post mudou em outro aparelho. Feche e confira antes de excluir.' : textoDoErro(e));
        if (ehConflito(e)) recarregar();
      },
    );
  };

  return (
    <Tela largura={LARGURA_LISTA}>
      <Cabecalho titulo="Posts"
        descricao="Monte posts e carrosséis com a marca da consultoria e baixe as imagens prontas. O app não publica nada nas suas redes: quem publica é você."
        acoes={<Botao rotulo="Novo post" Icone={Plus} carregando={criando === 'novo'} desabilitado={criando !== null && criando !== 'novo'}
          aoTocar={() => criar('novo', novoPost(marca, { titulo: 'Novo post' }))} />} />
      {erroAoCriar ? <MensagemErro texto={textoDoErro(erroAoCriar)} erro={erroAoCriar} /> : null}

      <View style={estilos.secao}>
        <View style={estilos.topo}>
          <Texto variante="subtitulo" nivel={2}>Sugestões de hoje</Texto>
          <Texto variante="suave">Ideias prontas para editar. Mudam todo dia.</Texto>
        </View>
        <View role="list" aria-label="Sugestões de hoje">
          <Grade gap={VAO} colunas={colunas(300, 3)}>
            {sugestoesDoDia(hoje).map((s) => (
              <CartaoDaSugestao key={s.id} sugestao={s} marca={marca} criando={criando === s.id} parado={criando !== null && criando !== s.id}
                aoUsar={() => criar(s.id, novoPost(marca, s))} />
            ))}
          </Grade>
        </View>
      </View>

      <View style={estilos.secao}>
        <View style={estilos.topo}>
          <Texto variante="subtitulo" nivel={2}>Seus posts</Texto>
          {posts?.length ? <Texto variante="suave">{posts.length === 1 ? '1 rascunho guardado na consultoria.' : `${posts.length} rascunhos guardados na consultoria.`}</Texto> : null}
        </View>
        {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={recarregar} /> : null}
        {!posts && lista.carregando ? <Esqueleto texto="Carregando os posts" /> : null}
        {posts?.length === 0 ? (
          <Vazio Icone={GalleryHorizontalEnd} titulo="Nenhum post ainda" texto="Use uma das sugestões de hoje ou toque em “Novo post” para começar do zero." />
        ) : null}
        {posts?.length ? (
          <View role="list" aria-label="Seus posts">
            <Grade gap={VAO} colunas={colunas(300, 4)}>
              {posts.slice(0, aVista).map((p) => (
                <CartaoDoPost key={p.id} post={p} marca={marca} hoje={hoje} aoExcluir={() => { setErroAoExcluir(null); setExcluindo(p); }} />
              ))}
            </Grade>
          </View>
        ) : null}
        {posts && posts.length > aVista ? <Botao rotulo="Mostrar mais posts" tipo="secundario" aoTocar={() => setAVista(aVista + POR_VEZ)} /> : null}
      </View>

      <PainelConfirmacao visivel={excluindo !== null} titulo="Excluir este post?" perigo carregando={apagando} erro={erroAoExcluir}
        mensagem={`“${excluindo?.titulo ?? ''}” e as imagens enviadas para ele saem da consultoria. Não dá para desfazer.`}
        rotuloConfirmar="Excluir post" aoConfirmar={excluir} aoCancelar={() => setExcluindo(null)} />
    </Tela>
  );
}

function CartaoDaSugestao({ sugestao, marca, criando, parado, aoUsar }: { sugestao: SugestaoDePost; marca: MarcaDoPost; criando: boolean; parado: boolean; aoUsar: () => void }) {
  const { cores } = useTema();
  const { documento } = novoPost(marca, sugestao);
  return (
    <View role="listitem" style={[estilos.cartao, { backgroundColor: cores.superficie, borderColor: cores.divisor, boxShadow: cores.sombra }]}>
      <View style={estilos.linha}>
        <View aria-hidden importantForAccessibility="no-hide-descendants" style={estilos.capa}>
          <PreviaDaPagina documento={documento} pagina={documento.paginas[0]} marca={marca} largura={LARGURA_DA_CAPA} nome="Capa" baixar={SEM_IMAGEM} />
        </View>
        <View style={estilos.textos}>
          <Texto variante="bloco" nivel={3}>{sugestao.titulo}</Texto>
          <Texto variante="pequeno">{`${sugestao.objetivo} · ${contagemDePaginas(sugestao.paginas.length).replace(' ', '\u00A0')}`}</Texto>
          <Texto variante="pequeno">{sugestao.publico}</Texto>
        </View>
      </View>
      <Botao rotulo="Usar sugestão" rotuloAcessivel={`Usar a sugestão ${sugestao.titulo}`} tipo="secundario" carregando={criando} desabilitado={parado} aoTocar={aoUsar} />
    </View>
  );
}

function CartaoDoPost({ post, marca, hoje, aoExcluir }: { post: ResumoDoPost; marca: MarcaDoPost; hoje: string; aoExcluir: () => void }) {
  const { cores } = useTema();
  const href = `/treinador/posts/${post.id}` as const;
  const paginas = `${contagemDePaginas(post.paginas)} · ${NOMES_DO_FORMATO[post.capa.formato]}`;
  const quando = `Salvo: ${quandoDaConversa(post.atualizadoEm, hoje)}`;
  return (
    <View role="listitem" style={[estilos.cartao, estilos.doPost, { backgroundColor: cores.superficie, borderColor: cores.divisor, boxShadow: cores.sombra }]}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Abrir ${post.titulo}. ${paginas}. ${quando}`} {...propsDeLink(href, () => router.push(href))}
        style={(estado) => [estilos.abrir, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
        <View aria-hidden importantForAccessibility="no-hide-descendants" style={estilos.capa}>
          <PreviaDaPagina documento={post.capa} pagina={post.capa.paginas[0]} marca={marca} largura={LARGURA_DA_CAPA} nome="Capa" baixar={(imagemId) => baixarImagemDoPost(post.id, imagemId)} />
        </View>
        <View style={estilos.textos}>
          <Texto variante="bloco" numberOfLines={3}>{post.titulo}</Texto>
          <Texto variante="pequeno">{paginas}</Texto>
          <Texto variante="pequeno">{quando}</Texto>
        </View>
      </Pressable>
      <View style={estilos.lixeira}><IconeBotao Icone={Trash2} rotulo={`Excluir ${post.titulo}`} cor={cores.perigo} aoTocar={aoExcluir} /></View>
    </View>
  );
}

const estilos = StyleSheet.create({
  secao: { gap: espaco(2) },
  topo: { gap: espaco(0.5) },
  cartao: { flexGrow: 1, borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(2), justifyContent: 'space-between' },
  doPost: { padding: 0, gap: 0, flexDirection: 'row', overflow: 'hidden' },
  linha: { flexDirection: 'row', gap: espaco(2) },
  abrir: { flex: 1, minWidth: 0, flexDirection: 'row', gap: espaco(2), padding: espaco(2) },
  capa: { width: LARGURA_DA_CAPA, borderRadius: 8, overflow: 'hidden', alignSelf: 'flex-start' },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  lixeira: { padding: espaco(1) },
});
