import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ClipboardPaste, Ellipsis, FilePlus2, GraduationCap, Link2, Plus, Sparkles, Trash2 } from 'lucide-react-native';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { baixarImagemDoPost, emAlta, excluirPost, listarMateriais, temasDeHoje, type DocumentoDoPost, type ResumoDoPost } from '../../api/posts';
import { assistenteVisivel, NOME_DO_AGENTE, podeAlterarPreferencias, quandoDaConversa } from '../../dominio/agente';
import { alturaDaCapa, capasPorLinha, sugestoesNaTela, VAO_DAS_CAPAS } from '../../dominio/arranjoDosPosts';
import { ALTURAS, LARGURA_DA_ARTE } from '../../dominio/arte';
import { contagemDePaginas, NOMES_DO_FORMATO, novoPost, type MarcaDoPost } from '../../dominio/post';
import { sugestoesDoDia, type SugestaoDePost } from '../../dominio/sugestoesDePost';
import { cabecalhoDosTemas } from '../../dominio/temasDeHoje';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_LISTA, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { IconeBotao } from '../../ui/IconeBotao';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { ehConflito } from '../financeiro/comum';
import { AbaMateriais } from './AbaMateriais';
import { listarDepoisDoDescarte } from './descarte';
import { FolhaEnsinarPosts } from './FolhaEnsinarPosts';
import { FolhaTrazerReferencia } from './FolhaTrazerReferencia';
import { PreviaDaPagina } from './PreviaDaPagina';
import { SecaoEmAlta } from './SecaoEmAlta';
import { TemasDeHoje } from './TemasDeHoje';
import { useMarcaDoPost } from './useMarcaDoPost';
import { useVideosDaMarca } from './useVideosDaMarca';

/** Cada capa pode baixar uma imagem: a lista cresce aos poucos. */
const POR_VEZ = 24;
const EM_BRANCO = '/treinador/posts/novo';
const COM_O_OVER = '/treinador/posts/novo?over=1';
const COM_O_TEXTO = '/treinador/posts/novo?texto=1';
/** A escolha fecha antes: navegar por cima dela deixava a entrada da folha no histórico, e o voltar saía do editor sem perguntar. */
const comecar = (href: typeof EM_BRANCO | typeof COM_O_OVER | typeof COM_O_TEXTO) => depoisDeFecharAsFolhas(() => router.push(href));
/** Abaixo disto o seletor ocupa a linha inteira. */
const SELETOR_INTEIRO = 480;
const SEM_IMAGEM = () => Promise.reject(new Error('Sugestão não tem imagem.'));

/** Iguais para todas as consultorias, por isso podem ficar no módulo: a leitura que falha não os troca pelas sugestões. */
let temasLidos: Awaited<ReturnType<typeof temasDeHoje>> | undefined;
const temasOuOsJaLidos = () => temasDeHoje().then((r) => (temasLidos = r), () => temasLidos ?? { data: null, atualizadoEm: null, temas: [] });

/** Posts da consultoria. Em Materiais (`?aba=materiais`), o que a equipe publicou pronto. Em Criar, o "Em alta" (sem item, a seção some), os últimos temas buscados (sem nenhum, as sugestões fixas) e os rascunhos guardados no servidor. Abrir um post novo não grava nada. */
export function TelaPosts() {
  const hoje = useHojeEmBrasilia();
  const marca = useMarcaDoPost();
  const { agenteHabilitado, pode, suporte } = useSessao();
  const { avisar } = useAviso();
  const { largura, aoMedir } = useFaixaDeLargura();
  const materiaisAbertos = useLocalSearchParams<{ aba?: string }>().aba === 'materiais';
  // Só busca com a aba aberta; ao voltar a ela, a lista anterior fica na tela enquanto a nova chega.
  const materiais = useCarregar(materiaisAbertos ? 'materiais' : null, listarMateriais);
  const videos = useVideosDaMarca(materiaisAbertos);
  const lista = useCarregar('posts', listarDepoisDoDescarte);
  const { recarregar } = lista;
  const temas = useCarregar(`temas-${hoje}`, temasOuOsJaLidos);
  const { recarregar: recarregarTemas } = temas;
  // Sem item ou com a leitura falhando, a seção simplesmente não aparece.
  const alta = useCarregar(`em-alta-${hoje}`, emAlta);
  const { recarregar: recarregarAlta } = alta;
  // Ao voltar também os temas: os do dia podem ter chegado.
  useFocusEffect(useCallback(() => { recarregar(); recarregarTemas(); recarregarAlta(); }, [recarregar, recarregarTemas, recarregarAlta]));
  const [trazendo, setTrazendo] = useState(false);
  const [ensinando, setEnsinando] = useState(false);
  const [escolhendo, setEscolhendo] = useState(false);
  const [menu, setMenu] = useState<ResumoDoPost | null>(null);
  const [excluindo, setExcluindo] = useState<ResumoDoPost | null>(null);
  const [apagando, setApagando] = useState(false);
  const [erroAoExcluir, setErroAoExcluir] = useState<string | null>(null);
  const [aVista, setAVista] = useState(POR_VEZ);
  const posts = lista.dados;
  // Sem tema nenhum ou com a primeira leitura falhando, valem as sugestões fixas: a faixa nunca vira erro nem pisca ao voltar.
  const comTemas = !!temas.dados?.temas.length;
  const cabecalho = comTemas ? cabecalhoDosTemas(temas.dados!.data!, temas.dados!.atualizadoEm!, hoje) : null;
  const tituloDosTemas = cabecalho?.titulo ?? 'Temas';
  const semTemas = !!temas.dados && !comTemas;
  const comOver = assistenteVisivel(agenteHabilitado, pode) && !suporte;
  // Guardar o que ele aprendeu muda os combinados da consultoria.
  const ensina = comOver && podeAlterarPreferencias(pode);
  const { colunas, capa } = capasPorLinha(largura);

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
        descricao="Monte posts e carrosséis com a marca da consultoria e baixe as imagens prontas, ou pegue em Materiais o que a equipe do Overtraining já fez. O app não publica nada nas suas redes: quem publica é você." />

      <View onLayout={aoMedir}>
        <Escolha descricao="O que ver em Posts" valor={materiaisAbertos ? 'materiais' : 'criar'} segmentosIguais={largura > 0 && largura < SELETOR_INTEIRO}
          opcoes={[{ valor: 'criar', rotulo: 'Criar' }, { valor: 'materiais', rotulo: 'Materiais' }]}
          aoMudar={(aba) => router.setParams({ aba: aba === 'materiais' ? aba : undefined })} />
      </View>

      {materiaisAbertos ? <AbaMateriais lista={materiais} videos={videos} estilo={marca.estiloDosPosts} largura={largura} /> : (
        <>
          {largura > 0 && alta.dados?.itens.length ? <SecaoEmAlta emAlta={alta.dados} hoje={hoje} largura={largura} comOver={comOver} aoTrazer={comOver ? () => setTrazendo(true) : null} /> : null}

          <View style={estilos.secao}>
            <View style={estilos.topo}>
              <Texto variante="subtitulo" nivel={2}>{semTemas ? 'Sugestões' : tituloDosTemas}</Texto>
              <Texto variante="suave">{semTemas ? 'Ideias prontas para editar. Mudam todo dia.' : cabecalho?.atualizado ?? 'Assuntos para o seu próximo post, com a fonte.'}</Texto>
            </View>
            {!temas.dados ? <Esqueleto texto="Carregando os temas de hoje" cartoes={1} /> : null}
            {largura > 0 && temas.dados && comTemas ? <TemasDeHoje titulo={tituloDosTemas} temas={temas.dados.temas} largura={largura} comOver={comOver} /> : null}
            {largura > 0 && semTemas ? (
              <View role="list" aria-label="Sugestões" style={estilos.capas}>
                {sugestoesDoDia(hoje, sugestoesNaTela(colunas)).map((s) => <CartaoDaSugestao key={s.id} sugestao={s} marca={marca} capa={capa} />)}
              </View>
            ) : null}
          </View>

          <View style={estilos.secao}>
            <View style={estilos.topo}>
              <Texto variante="subtitulo" nivel={2}>Seus posts</Texto>
              {posts ? (
                <Texto variante="suave">
                  {posts.length === 0 ? `Nenhum post ainda. Comece do zero ou por ${semTemas ? 'uma das sugestões' : `um dos ${tituloDosTemas.toLowerCase()}`}.`
                    : posts.length === 1 ? '1 rascunho guardado na consultoria.' : `${posts.length} rascunhos guardados na consultoria.`}
                </Texto>
              ) : null}
            </View>
            {ensina ? <ItemDeLista titulo="Ensinar com os seus posts" detalhe={`O ${NOME_DO_AGENTE} lê posts que você já fez e passa a escrever do seu jeito.`} Icone={GraduationCap} aoTocar={() => setEnsinando(true)} /> : null}
            {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={recarregar} /> : null}
            {!posts && lista.carregando ? <Esqueleto texto="Carregando os posts" /> : null}
            {largura > 0 && (posts || lista.erro) ? (
              <View role="list" aria-label="Seus posts" style={estilos.capas}>
                <CartaoNovo capa={capa} aoTocar={() => setEscolhendo(true)} />
                {posts?.slice(0, aVista).map((p) => <CartaoDoPost key={p.id} post={p} marca={marca} capa={capa} hoje={hoje} aoAbrirMenu={() => setMenu(p)} />)}
              </View>
            ) : null}
            {posts && posts.length > aVista ? <Botao rotulo="Mostrar mais posts" tipo="secundario" aoTocar={() => setAVista(aVista + POR_VEZ)} /> : null}
          </View>
        </>
      )}

      {escolhendo ? (
        <FolhaDeAcoes titulo="Novo post" aoFechar={() => setEscolhendo(false)} acoes={[
          ...(comOver ? [{ rotulo: `Criar com o ${NOME_DO_AGENTE}`, detalhe: 'Você conta o tema, ele escreve as páginas e a legenda. Gasta créditos.', Icone: Sparkles, aoTocar: () => comecar(COM_O_OVER) }] : []),
          { rotulo: 'Já tenho o texto', detalhe: 'Cole o texto e as imagens, e o app divide em páginas.', Icone: ClipboardPaste, aoTocar: () => comecar(COM_O_TEXTO) },
          ...(comOver ? [{ rotulo: 'Trazer um link ou print', detalhe: `O ${NOME_DO_AGENTE} faz a sua versão do que você viu.`, Icone: Link2, aoTocar: () => depoisDeFecharAsFolhas(() => setTrazendo(true)) }] : []),
          { rotulo: 'Em branco', detalhe: 'Você escreve e escolhe a aparência.', Icone: FilePlus2, aoTocar: () => comecar(EM_BRANCO) },
        ]} />
      ) : null}
      {trazendo && comOver ? <FolhaTrazerReferencia aoFechar={() => setTrazendo(false)} /> : null}
      {ensinando && ensina ? <FolhaEnsinarPosts aoFechar={() => setEnsinando(false)} /> : null}
      {menu ? (
        <FolhaDeAcoes titulo={menu.titulo} aoFechar={() => setMenu(null)} acoes={[
          { rotulo: 'Excluir post', Icone: Trash2, perigo: true, aoTocar: () => { setErroAoExcluir(null); setExcluindo(menu); } },
        ]} />
      ) : null}
      <PainelConfirmacao visivel={excluindo !== null} titulo="Excluir este post?" perigo carregando={apagando} erro={erroAoExcluir}
        mensagem={`“${excluindo?.titulo ?? ''}” e as imagens enviadas para ele saem da consultoria. Não dá para desfazer.`}
        rotuloConfirmar="Excluir post" aoConfirmar={excluir} aoCancelar={() => setExcluindo(null)} />
    </Tela>
  );
}

function CartaoDaSugestao({ sugestao, marca, capa }: { sugestao: SugestaoDePost; marca: MarcaDoPost; capa: number }) {
  const href = `/treinador/posts/novo?sugestao=${sugestao.id}` as const;
  const paginas = contagemDePaginas(sugestao.paginas.length);
  return (
    <View role="listitem" style={{ width: capa }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Usar a sugestão ${sugestao.titulo}. ${sugestao.objetivo}. ${paginas}`} {...propsDeLink(href, () => router.push(href))}>
        {(estado) => (
          <>
            <Capa documento={novoPost(marca, sugestao).documento} marca={marca} largura={capa} realce={sobre(estado)} baixar={SEM_IMAGEM} />
            <View style={estilos.textos}>
              <Texto variante="bloco" numberOfLines={2}>{sugestao.titulo}</Texto>
              <Texto variante="pequeno">{paginas}</Texto>
            </View>
          </>
        )}
      </Pressable>
    </View>
  );
}

/** O primeiro cartão: abre a escolha de por onde começar. */
function CartaoNovo({ capa, aoTocar }: { capa: number; aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <View role="listitem" style={{ width: capa }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Novo post" aria-haspopup="dialog" onPress={aoTocar}
        style={(estado) => [estilos.novo, { width: capa, height: alturaDaCapa(capa), borderColor: cores.bordaCampo, backgroundColor: sobre(estado) ? cores.sobre : cores.superficie }]}>
        <Plus size={32} color={cores.acao} strokeWidth={2} />
        <Texto variante="bloco">Novo post</Texto>
      </Pressable>
    </View>
  );
}

function CartaoDoPost({ post, marca, capa, hoje, aoAbrirMenu }: { post: ResumoDoPost; marca: MarcaDoPost; capa: number; hoje: string; aoAbrirMenu: () => void }) {
  const href = `/treinador/posts/${post.id}` as const;
  const paginas = `${contagemDePaginas(post.paginas)} · ${NOMES_DO_FORMATO[post.capa.formato]}`;
  const quando = `Salvo: ${quandoDaConversa(post.atualizadoEm, hoje)}`;
  return (
    <View role="listitem" style={{ width: capa }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Abrir ${post.titulo}. ${paginas}. ${quando}`} {...propsDeLink(href, () => router.push(href))}>
        {(estado) => (
          <>
            <Capa documento={post.capa} marca={marca} largura={capa} realce={sobre(estado)} baixar={(imagemId) => baixarImagemDoPost(post.id, imagemId)} />
            <View style={[estilos.textos, estilos.aoLadoDoMenu]}>
              <Texto variante="bloco" numberOfLines={2}>{post.titulo}</Texto>
              <Texto variante="pequeno">{paginas}</Texto>
              <Texto variante="pequeno">{quando}</Texto>
            </View>
          </>
        )}
      </Pressable>
      <View style={[estilos.menu, { top: alturaDaCapa(capa) + espaco(0.5) }]}><IconeBotao Icone={Ellipsis} rotulo={`Mais ações de ${post.titulo}`} aoTocar={aoAbrirMenu} /></View>
    </View>
  );
}

function Capa({ documento, marca, largura, realce, baixar }: { documento: DocumentoDoPost; marca: MarcaDoPost; largura: number; realce: boolean; baixar: (imagemId: string) => Promise<Blob> }): ReactNode {
  const { cores } = useTema();
  const altura = alturaDaCapa(largura);
  const cabe = Math.floor(Math.min(largura, (altura * LARGURA_DA_ARTE) / ALTURAS[documento.formato])) - 2;
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants"
      style={[estilos.capa, { width: largura, height: altura, backgroundColor: cores.superficie2, borderColor: realce ? cores.bordaCampo : cores.divisor }]}>
      <PreviaDaPagina documento={documento} pagina={documento.paginas[0]} marca={marca} largura={cabe} nome="Capa" baixar={baixar} />
    </View>
  );
}

const estilos = StyleSheet.create({
  secao: { gap: espaco(2) },
  topo: { gap: espaco(0.5) },
  capas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: VAO_DAS_CAPAS, rowGap: espaco(3) },
  capa: { borderWidth: 1, borderRadius: RAIO, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  novo: { borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO, alignItems: 'center', justifyContent: 'center', gap: espaco(1), padding: espaco(1) },
  textos: { paddingTop: espaco(1), gap: espaco(0.25) },
  aoLadoDoMenu: { paddingRight: espaco(5) },
  menu: { position: 'absolute', right: -espaco(0.75) },
});
