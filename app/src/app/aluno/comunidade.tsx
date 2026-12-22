import { router, useLocalSearchParams } from 'expo-router';
import { Flag, Plus, WifiOff } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  baixarCapaDoAluno, baixarFotoDoColega, baixarFotoDoMuralDoAluno, listarAulasDoAluno, listarMinhasConquistas, listarMuralDoAluno,
  obterConfiguracaoDoAluno, obterMeuRanking, reagirComoAluno, votarComoAluno,
} from '../../api/comunidade';
import { ErroApi } from '../../api/cliente';
import type { AlvoDosComentarios, ConquistaDoAluno, FiltrosDoMural, PostDoMural, TipoDePost } from '../../api/comunidadeTipos';
import { AvisoDoPerfilNaComunidade } from '../../aluno/AvisoDoPerfil';
import { ColecoesDeAuloes } from '../../aluno/ColecoesDeAuloes';
import { DesafiosDoAluno } from '../../aluno/DesafiosDoAluno';
import { type AnexosDoTreino, retirarAnexosDoTreino } from '../../comunidade/anexosDoTreino';
import { BarraDoMural } from '../../comunidade/BarraDoMural';
import { CartaoDoPost } from '../../comunidade/CartaoDoPost';
import { FolhaComentarios } from '../../comunidade/FolhaComentarios';
import { type AlvoDosVotos, FolhaDosVotos } from '../../comunidade/FolhaDosVotos';
import { FolhaNovaPublicacao } from '../../comunidade/FolhaNovaPublicacao';
import { FolhaPerfilDoColega } from '../../comunidade/FolhaPerfilDoColega';
import { ListaDeColegas } from '../../comunidade/ListaDeColegas';
import { MuralComLateral } from '../../comunidade/MuralComLateral';
import { CartaoDaConquista, FaixaDosNumeros, LinhaDaPosicao, NumerosDoMural } from '../../comunidade/NumerosDoAluno';
import { estadoDosNumeros, LARGURA_DO_BLOCO_DO_MURAL, LARGURA_DO_FEED } from '../../dominio/arranjoDoMural';
import { PainelDeDenuncia } from '../../comunidade/PainelDeDenuncia';
import { useAcoesDoPost } from '../../comunidade/useAcoesDoPost';
import {
  type FiltroDoMural, filtrosParaApi, MURAL_SEM_FILTRO, podeAnexarFoto, ROTULO_DO_MURAL_GERAL, podePublicar, type RascunhoDoPost,
  TIPO_PADRAO_DO_POST, tipoPedido,
} from '../../dominio/comunidade';
import {
  type AbaDoMural, ABAS_DO_MURAL, abaDoParametro, abaDoTipo, carregarMuralDaAba, filtroNaAba, opcoesDoTipoNaAba, PARAMETRO_DO_MEU_GRUPO, textoDoVazioDaAba, tiposParaBuscar, visaoDoParametro,
} from '../../dominio/muralEmAbas';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { FolhaDeAcoes } from '../../treinador/FolhaDeAcoes';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { TelaDoAluno } from '../../aluno/TelaDoAluno';
import { PrincipalComApoio } from '../../ui/PrincipalComApoio';
import { Grade } from '../../ui/Grade';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { colunasPorCelula } from '../../dominio/colunasPorCelula';
import { vagasDosVideos } from '../../dominio/gradeDosVideos';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';

type AbaComunidade = 'mural' | 'auloes' | 'desafios' | 'ranking' | 'colegas';
type VisaoDoMural = 'geral' | 'grupo';

/** Estado de uma fonte da tela: carregando, erro (com tentar de novo) ou vazio; `null` = mostrar os dados. */
function EstadoDaFonte({ carregando, erro, vazio, textoVazio, recarregar, acaoVazio }: {
  carregando: boolean; erro: unknown; vazio: boolean; textoVazio: string; recarregar: () => void;
  acaoVazio?: { rotulo: string; aoTocar: () => void };
}) {
  if (erro) return <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} />;
  if (carregando && vazio) return <Esqueleto />;
  if (vazio) return <Vazio texto={textoVazio} acao={acaoVazio} />;
  return null;
}

const RASCUNHO_VAZIO: RascunhoDoPost = { tipo: TIPO_PADRAO_DO_POST, texto: '' };
const PREFIXO_DO_MURAL = 'mural-posts:';
// Fixados primeiro (a ordem da API se mantém dentro de cada grupo).
const fixadosPrimeiro = (posts: PostDoMural[]) => [...posts].sort((a, b) => Number(b.fixado) - Number(a.fixado));

/**
 * Comunidade do aluno: mural do time, aulões, conquistas, a própria posição no ranking e os colegas com perfil visível. Tudo vem da API e nada fica no aparelho:
 * sem conexão a tela só avisa. O nome do autor chega montado pela API (a escolha dele, V085); tocar num autor que é aluno abre o perfil dele.
 */
export default function ComunidadeAluno() {
  const { online } = useAluno();
  const noCelular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const { avisar } = useAviso();
  const { usuario } = useSessao();
  const params = useLocalSearchParams<{ aba?: string; mural?: string; grupo?: string; publicar?: string; texto?: string; treino?: string }>();
  // A aba mora no endereço (`?aba=`). `setParams` mantém a tela montada e preserva os outros parâmetros.
  const aba: AbaComunidade = params.aba === 'auloes' || params.aba === 'desafios' || params.aba === 'ranking' || params.aba === 'colegas' ? params.aba : 'mural';
  // Coleção aberta pelo toque ocupa uma entrada do histórico (o voltar a fecha): trocar de aba a fecha primeiro e só grava a
  // aba quando a entrada voltou, como o mural ao publicar (senão a volta chega depois e traz a aba Vídeos de novo).
  const fecharColecao = useRef<(() => void) | null>(null);
  const setAba = (valor: AbaComunidade) => {
    if (valor === aba) return;
    const fechar = fecharColecao.current;
    if (!fechar) { router.setParams({ aba: valor }); return; }
    fechar();
    depoisDeFecharAsFolhas(() => router.setParams({ aba: valor }));
  };

  // Avisos ou Alunos (C39) no endereço (`?mural=`; desconhecido = Avisos). As abas valem dentro do Geral e do Meu grupo.
  const abaDoMural = abaDoParametro(params.mural);
  const setAbaDoMural = (valor: AbaDoMural) => { if (valor !== abaDoMural) router.setParams({ mural: valor }); };
  const [filtroPedidoDoMural, setFiltro] = useState<FiltroDoMural>(MURAL_SEM_FILTRO);
  // O tipo de outra aba não vale aqui (o chip some e volta com a aba dele), sem estado a corrigir.
  const filtro = filtroNaAba(filtroPedidoDoMural, abaDoMural);
  const [busca, setBusca] = useState('');
  const buscaAtrasada = useAtrasado(busca);
  // Quem publica, se anexa foto e o grupo (pod) do aluno: a API decide e o app só segue (sem a configuração, o formulário não aparece).
  const config = useCarregar(online ? 'mural-configuracao' : null, () => obterConfiguracaoDoAluno());
  const publica = podePublicar(config.dados);
  // "Meu grupo" mora no endereço (`?grupo=meu`) e só vale com o pod que a API mandou; sem pod, fica o Geral e não há seletor.
  const pod = config.dados?.pod ?? null;
  const esperandoOGrupo = params.grupo === PARAMETRO_DO_MEU_GRUPO && config.dados === undefined && !config.erro;
  const visao: VisaoDoMural = visaoDoParametro(params.grupo, !!pod);
  const setVisao = (valor: VisaoDoMural) => { if (valor !== visao) router.setParams({ grupo: valor === 'grupo' ? PARAMETRO_DO_MEU_GRUPO : undefined }); };
  const podDoMural = visao === 'grupo' ? pod : null;
  // A chave leva os tipos que a aba pede: trocar de aba ou de chip busca de novo, e a resposta de outra aba não entra.
  const chaveDoMural = online && !esperandoOGrupo
    ? `${PREFIXO_DO_MURAL}${JSON.stringify({ tipos: tiposParaBuscar(filtro, abaDoMural), filtros: filtrosParaApi(filtro, buscaAtrasada, podDoMural?.id) })}` : null;
  const mural = useCarregar(chaveDoMural, async (c) => {
    const pedido: { tipos: TipoDePost[]; filtros: FiltrosDoMural } = JSON.parse(c.slice(PREFIXO_DO_MURAL.length));
    try {
      return await carregarMuralDaAba(listarMuralDoAluno, pedido.filtros, pedido.tipos);
    } catch (e) {
      // 404 no grupo: a equipe tirou o aluno do pod depois de a tela abrir. Volta ao Geral e pergunta de novo qual é o grupo.
      if (pedido.filtros.podId && e instanceof ErroApi && e.status === 404) {
        router.setParams({ grupo: undefined });
        config.recarregar();
        avisar('Você não está mais nesse grupo. Mostrando o mural Geral.', 'neutro');
      }
      throw e;
    }
  });
  const posts = mural.dadosDeOutraChave ? undefined : mural.dados?.content;
  const [rascunho, setRascunho] = useState<RascunhoDoPost>(RASCUNHO_VAZIO);
  // O rascunho com que a folha abriu (vazio, ou o texto pronto do "Bom trabalho!"): é o que conta como "sem alteração".
  const [inicial, setInicial] = useState<RascunhoDoPost>(RASCUNHO_VAZIO);
  const [compondo, setCompondo] = useState(false);
  // O cartão e as fotos do treino que o "Publicar na comunidade" do treino concluído trouxe (item 7, 01/12).
  const [doTreino, setDoTreino] = useState<AnexosDoTreino | null>(null);
  // Sair sem salvar no aluno (19/11), como na equipe: fechar (depois do "Sair sem salvar?", se havia alteração) ou publicar
  // apaga o rascunho, e a folha reabre vazia.
  const pararDeCompor = () => { setRascunho(RASCUNHO_VAZIO); setInicial(RASCUNHO_VAZIO); setCompondo(false); setDoTreino(null); };
  const [menuDe, setMenuDe] = useState<PostDoMural | null>(null);
  const [denunciar, setDenunciar] = useState<PostDoMural | null>(null);

  // C11: o "Bom trabalho!" manda `?publicar=RESULTADO&texto=` (e `treino=`, a chave do cartão e das fotos do treino, item 7).
  // Abre a publicação com o texto pronto e editável e o cartão já anexado, e tira os parâmetros do endereço na hora (voltar
  // não reabre); nunca publica sozinho. Com a chave desligada, fica a frase neutra.
  useEffect(() => {
    if (params.publicar === undefined && params.texto === undefined) return undefined;
    const tipo = tipoPedido(params.publicar, 'aluno');
    const texto = params.texto ?? '';
    const chave = params.treino;
    let vivo = true;
    void Promise.resolve().then(() => {
      if (!vivo) return;
      const anexos = retirarAnexosDoTreino(chave);
      if (tipo) {
        const aberto: RascunhoDoPost = { tipo, texto, ...(anexos?.cartaoId ? { fotoIds: [anexos.cartaoId] } : {}) };
        setRascunho(aberto); setInicial(aberto); setDoTreino(anexos); setCompondo(true);
      }
      // Atrás da folha, o mural na aba onde o post vai aparecer.
      router.setParams({ publicar: undefined, texto: undefined, treino: undefined, ...(tipo ? { aba: undefined, mural: abaDoTipo(tipo) } : {}) });
    });
    return () => { vivo = false; };
  }, [params.publicar, params.texto, params.treino]);
  // Autor (usuário) cujo perfil está aberto na folha; `null` = fechada.
  const [perfilAberto, setPerfilAberto] = useState<string | null>(null);
  // Post ou aula cujos comentários estão abertos; a folha fica aberta sem internet (o campo trava com o motivo).
  const [comentariosDe, setComentariosDe] = useState<AlvoDosComentarios | null>(null);
  const auloes = useCarregar(online ? 'auloes-lista' : null, () => listarAulasDoAluno());
  const ranking = useCarregar(online ? 'ranking-lista' : null, () => obterMeuRanking());
  const conquistas = useCarregar(online ? 'conquistas-lista' : null, () => listarMinhasConquistas());
  const numeros = estadoDosNumeros(ranking, conquistas, online);

  const publicado = (podId: string | null) => {
    // O post do aluno mora na aba Alunos: publicando de Avisos, a tela segue para lá, senão ele "some" logo depois do aviso.
    const abaDoPost = abaDoTipo(rascunho.tipo);
    pararDeCompor();
    avisar(podId && podDoMural ? `Publicado no grupo ${podDoMural.nome}.` : 'Publicado no mural.', 'sucesso');
    // Grava a aba só depois de a Folha devolver a entrada dela no histórico (na web): antes, o fechar voltaria à URL sem `?mural=`.
    if (abaDoPost !== abaDoMural) depoisDeFecharAsFolhas(() => setAbaDoMural(abaDoPost));
    else mural.recarregar();
  };

  const acoes = useAcoesDoPost({ mural, chave: chaveDoMural, reagir: reagirComoAluno, votar: votarComoAluno });
  const [votosDe, setVotosDe] = useState<AlvoDosVotos>(null);

  const abrir = async (url: string | null | undefined) => {
    if (!(await abrirLinkExterno(url))) avisar('Não foi possível abrir o link.', 'perigo');
  };

  const cartoesDoMural = (lista: PostDoMural[]) => fixadosPrimeiro(lista).map((p) => (
    <CartaoDoPost
      key={p.id}
      post={p}
      baixarFoto={baixarFotoDoMuralDoAluno}
      aoAbrirPerfil={p.autorEhAluno ? () => setPerfilAberto(p.autorId) : undefined}
      baixarCapa={baixarCapaDoAluno}
      aoReagir={(codigo, ligar) => acoes.aoReagir?.(p.id, codigo, ligar)}
      aoVotar={(ids) => acoes.aoVotar?.(p.id, ids)}
      ocupado={acoes.ocupados.has(p.id)}
      aoMostrarVotos={() => setVotosDe({ postId: p.id })}
      baixarFotoDoVotante={baixarFotoDoColega}
      aoComentarios={() => setComentariosDe({ tipo: 'post', id: p.id })}
      // O próprio post não tem ação para o aluno: denunciar é só de post de outra pessoa.
      aoAbrirMenu={p.autorId !== usuario?.id ? () => setMenuDe(p) : undefined}
      aoAbrirFora={(url) => void abrir(url)}
    />
  ));

  // O que vem logo abaixo do escopo: o grupo escolhido, quem pode publicar ou a falha da configuração.
  const textosDoMural = (<>
    {/* O nome (até 40) fica no texto, que quebra a linha; no segmento ele cortaria em 390 px. */}
    {podDoMural ? <Texto variante="suave">{`Grupo ${podDoMural.nome}: só quem está nele vê estas publicações.`}</Texto> : null}
    {config.erro ? (
      <MensagemErro texto={textoDoErro(config.erro)} erro={config.erro} tentarDeNovo={config.recarregar} />
    ) : config.dados && publica ? null : config.dados ? (
      <Texto variante="suave">No momento, só a equipe publica no mural. Você pode reagir, votar nas enquetes e comentar.</Texto>
    ) : null}
  </>);

  // Feed de ~720 px e os números do aluno, sempre presentes e com a mesma regra: com o bloco inteiro (1092) numa coluna ao
  // lado; abaixo, numa faixa de altura fixa no topo do feed (esqueleto dentro dela enquanto carrega).
  const feed = (
    <MuralComLateral idDaLateral="coluna-dos-numeros" rotulo="Seus números" temLateral areaParaALateral={LARGURA_DO_BLOCO_DO_MURAL}
      lateral={(noTopo, largura) => noTopo
        ? <FaixaDosNumeros estado={numeros} largura={largura} aoVerConquistas={() => setAba('ranking')} />
        : <NumerosDoMural estado={numeros} conquistas={conquistas.dados} aoVerConquistas={() => setAba('ranking')} />}>
      <EstadoDaFonte carregando={mural.carregando} erro={mural.erro} vazio={!posts?.length}
        textoVazio={textoDoVazioDaAba(abaDoMural, filtro, busca, podDoMural?.nome)}
        recarregar={mural.recarregar}
        acaoVazio={filtro.tipo ? { rotulo: 'Limpar filtros', aoTocar: () => setFiltro(MURAL_SEM_FILTRO) } : busca.trim() ? { rotulo: 'Limpar busca', aoTocar: () => setBusca('') }
          // Avisos vazio (a aba padrão) não é beco: o próximo passo é a outra aba.
          : abaDoMural === 'avisos' ? { rotulo: 'Ver publicações dos alunos', aoTocar: () => setAbaDoMural('alunos') } : undefined} />
      {posts ? cartoesDoMural(posts) : null}
    </MuralComLateral>
  );

  return (
    <TelaDoAluno bordas={['top']}>
      {(largo) => (<>
      {/* Título e abas na largura do contêiner (o do treinador, ao lado do menu); o mural em feed 720 + coluna 340 à esquerda. */}
      <View testID="bloco-da-comunidade" style={estilos.bloco}>
      <Cabecalho titulo="Comunidade" descricao="Mural do time, vídeos, conquistas e colegas da sua consultoria." />
      <AvisoDoPerfilNaComunidade online={online} />

      {!online ? (
        <Cartao>
          <Vazio Icone={WifiOff} texto="Sem conexão. O mural, os vídeos, os desafios, as conquistas e os colegas aparecem quando o aparelho voltar a ter internet." />
        </Cartao>
      ) : (
        <>
          <Abas<AbaComunidade>
            ativa={aba}
            aoMudar={setAba}
            abas={[
              { valor: 'mural', rotulo: 'Mural' },
              { valor: 'auloes', rotulo: 'Vídeos' },
              { valor: 'desafios', rotulo: 'Desafios' },
              { valor: 'ranking', rotulo: 'Conquistas' },
              { valor: 'colegas', rotulo: 'Colegas' },
            ]}
          />

          {aba === 'mural' && !noCelular ? (
            <View style={estilos.blocos}>
              {/* Web (26/11): o escopo ("Qual mural") em cima, os textos dele, e uma linha só de controles na largura do feed,
                  com "Nova publicação" à direita, depois dos Filtros (a ação perto do que ela cria). */}
              {pod ? (
                <Escolha<VisaoDoMural> descricao="Qual mural" valor={visao} aoMudar={setVisao}
                  opcoes={[{ valor: 'geral', rotulo: ROTULO_DO_MURAL_GERAL }, { valor: 'grupo', rotulo: 'Meu grupo' }]} />
              ) : null}
              {textosDoMural}
              <View style={estilos.linhaDoMural}>
                {/* Rótulo visível, como o da busca: os dois controles ficam na mesma altura (o mesmo da barra do treinador). */}
                <Escolha<AbaDoMural> rotulo="Publicações" valor={abaDoMural} aoMudar={setAbaDoMural} opcoes={[...ABAS_DO_MURAL]} />
                <View style={estilos.buscaDaLinha}>
                  <BarraDoMural opcoesDoTipo={opcoesDoTipoNaAba(abaDoMural)} filtro={filtro} aoFiltrar={setFiltro} busca={busca} aoBuscar={setBusca} comDenunciados={false}
                    depois={config.dados && publica ? (
                      <View style={estilos.acaoDaLinha}>
                        <Botao rotulo="Nova publicação" tipo="primario" Icone={Plus} aoTocar={() => setCompondo(true)} />
                      </View>
                    ) : undefined} />
                </View>
              </View>
              {feed}
            </View>
          ) : null}

          {aba === 'mural' && noCelular ? (
            <View style={estilos.blocos}>
              {/* O grupo escolhe qual mural se vê; a publicação nova vai para o mesmo (o aluno nunca vê quem está no grupo). */}
              {pod || (config.dados && publica) ? (
                <View style={[estilos.topoDoMural, estilos.topoDoMuralEmPilha]}>
                  {pod ? (
                    <Escolha<VisaoDoMural> descricao="Qual mural" valor={visao} aoMudar={setVisao}
                      opcoes={[{ valor: 'geral', rotulo: ROTULO_DO_MURAL_GERAL }, { valor: 'grupo', rotulo: 'Meu grupo' }]} />
                  ) : null}
                  {config.dados && publica ? (
                    // Celular: o seletor de mural em cima e o botão embaixo, na largura toda.
                    <Botao rotulo="Nova publicação" tipo="primario" Icone={Plus} cheio aoTocar={() => setCompondo(true)} />
                  ) : null}
                </View>
              ) : null}
              {textosDoMural}

              {/* Avisos | Alunos (C39) numa linha própria, depois do grupo (o escopo): o segmento na largura toda lê como a
                  divisão do conteúdo e não espreme a linha do grupo com o botão em 390 px. */}
              <Escolha<AbaDoMural> descricao="Publicações" distribuida={!largo} valor={abaDoMural} aoMudar={setAbaDoMural} opcoes={[...ABAS_DO_MURAL]} />
              <BarraDoMural opcoesDoTipo={opcoesDoTipoNaAba(abaDoMural)} filtro={filtro} aoFiltrar={setFiltro} busca={busca} aoBuscar={setBusca} comDenunciados={false} />
              {feed}
            </View>
          ) : null}

          {aba === 'auloes' ? (
            <View style={estilos.blocos}>
              <EstadoDaFonte carregando={auloes.carregando} erro={auloes.erro} vazio={!auloes.dados?.length}
                textoVazio="Nenhum vídeo por enquanto." recarregar={auloes.recarregar} />
              {auloes.dados?.length ? (
                <ColecoesDeAuloes aulas={auloes.dados} fecharRef={fecharColecao} baixarCapa={baixarCapaDoAluno} aoAbrirFora={(url) => void abrir(url)}
                  aoComentarios={(a) => setComentariosDe({ tipo: 'aula', id: a.id })} />
              ) : null}
            </View>
          ) : null}

          {aba === 'desafios' ? <DesafiosDoAluno /> : null}

          {aba === 'ranking' ? (
            // Conquistas na principal e a posição no apoio (380/420/440 pela faixa, fixo ao rolar), como as outras telas do
            // aluno: o cartão curto não fica ao lado de uma grade alta com um buraco embaixo. Empilhado, a posição vem depois.
            <PrincipalComApoio rotuloDoApoio="Sua posição" idDoApoio="apoio-da-posicao"
              principal={(
                <Cartao titulo="Suas conquistas" descricao="Liberadas conforme você conclui treinos.">
                  <EstadoDaFonte carregando={conquistas.carregando} erro={conquistas.erro} vazio={!conquistas.dados?.length}
                    textoVazio="Nenhuma conquista por enquanto." recarregar={conquistas.recarregar} />
                  {conquistas.dados?.length ? <GradeDasConquistas conquistas={conquistas.dados} /> : null}
                </Cartao>
              )}
              apoio={(
                <Cartao titulo="Sua posição" descricao="Pelo número de treinos concluídos. Só você vê a sua posição; nomes de outros alunos não aparecem.">
                  <EstadoDaFonte carregando={ranking.carregando} erro={ranking.erro} vazio={!ranking.dados}
                    textoVazio="A sua posição ainda não está disponível." recarregar={ranking.recarregar} />
                  {ranking.dados ? <LinhaDaPosicao ranking={ranking.dados} /> : null}
                </Cartao>
              )} />
          ) : null}

          {aba === 'colegas' ? <ListaDeColegas aoAbrir={setPerfilAberto} /> : null}
        </>
      )}
      </View>
      <FolhaPerfilDoColega autorId={perfilAberto} online={online} aoFechar={() => setPerfilAberto(null)} />
      <FolhaComentarios alvo={comentariosDe} modo={{ tipo: 'aluno', online }} aoFechar={() => setComentariosDe(null)}
        aoAlterar={comentariosDe?.tipo === 'aula' ? auloes.recarregar : mural.recarregar} />
      <FolhaDosVotos alvo={votosDe} papel="aluno" aoFechar={() => setVotosDe(null)} />
      {/* Só existe aberta: cada abertura nasce do zero (o estado interno da folha some ao fechar). */}
      {compondo && publica ? (
        <FolhaNovaPublicacao visivel papel="aluno" rascunho={rascunho} aoMudar={setRascunho} inicial={inicial}
          comFotos={podeAnexarFoto(config.dados)} online={online} aoFechar={pararDeCompor} aoPublicar={publicado} doTreino={doTreino ?? undefined}
          destino={pod ? { podId: podDoMural?.id ?? null, rotulo: podDoMural?.nome ?? ROTULO_DO_MURAL_GERAL } : undefined} />
      ) : null}
      {menuDe ? (
        <FolhaDeAcoes titulo="Ações da publicação" aoFechar={() => setMenuDe(null)}
          acoes={[{ rotulo: 'Denunciar', detalhe: 'A equipe da consultoria vai olhar.', Icone: Flag, perigo: true, aoTocar: () => setDenunciar(menuDe) }]} />
      ) : null}
      <PainelDeDenuncia post={denunciar} aoFechar={() => setDenunciar(null)} aoSumir={mural.recarregar} />
      </>)}
    </TelaDoAluno>
  );
}

/** Conquista não fica mais estreita que isto (título de duas palavras numa linha). */
const CELULA_DA_CONQUISTA = 180;

/**
 * As conquistas em colunas iguais pela largura da própria grade, em linhas equilibradas com a vaga vazia à direita (a regra
 * dos vídeos, `vagasDosVideos`): 4 em 3 colunas = 2 + 2, nunca 3 + 1 com a última esticada na largura toda.
 */
function GradeDasConquistas({ conquistas }: { conquistas: readonly ConquistaDoAluno[] }) {
  const { largura, aoMedir } = useFaixaDeLargura();
  const colunas = largura > 0 ? colunasPorCelula(largura, CELULA_DA_CONQUISTA, espaco(2), 6) : 1;
  return (
    <View onLayout={aoMedir}>
      <Grade gap={espaco(2)} colunas={() => colunas}>
        {vagasDosVideos(conquistas.length, colunas).map((i, n) => {
          const c = i === null ? undefined : conquistas[i];
          // Em linha: o `flexBasis` do cartão vale na largura (numa coluna ele achataria a altura e o ícone).
          return c ? <View key={c.id} style={estilos.celulaDaConquista}><CartaoDaConquista conquista={c} /></View> : <View key={`vaga-${n}`} aria-hidden />;
        })}
      </Grade>
    </View>
  );
}

const estilos = StyleSheet.create({
  // 24 px entre blocos; 16 px dentro do cartão e do item.
  blocos: { gap: espaco(3) },
  // Na largura do contêiner das telas do aluno (27/11, o do treinador); o mural mede a própria área (`MuralComLateral`).
  bloco: { width: '100%', gap: espaco(3) },
  celulaDaConquista: { flex: 1, flexDirection: 'row' },
  // Seletor do mural à esquerda e a ação principal à direita; no celular estreito, o botão desce para a linha de baixo.
  topoDoMural: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(2) },
  topoDoMuralEmPilha: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch', justifyContent: 'flex-start' },
  // Web: Avisos/Alunos, a busca, os Filtros e "Nova publicação" numa linha na largura do feed; quebra só se não couber.
  linhaDoMural: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: espaco(1.5), rowGap: espaco(1.5), width: '100%', maxWidth: LARGURA_DO_FEED },
  buscaDaLinha: { flexGrow: 1, flexShrink: 1, flexBasis: 360, minWidth: 0 },
  // Empurra a ação para a borda direita da linha (ou da linha de baixo, quando quebra).
  acaoDaLinha: { marginLeft: 'auto' },
});
