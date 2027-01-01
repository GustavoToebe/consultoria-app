import { router, useLocalSearchParams } from 'expo-router';
import { Flag, Plus, WifiOff } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  baixarCapaDoAluno, baixarFotoDoColega, baixarFotoDoMuralDoAluno, listarAulasDoAluno, listarMuralDoAluno,
  obterConfiguracaoDoAluno, reagirComoAluno, votarComoAluno,
} from '../../api/comunidade';
import { ErroApi } from '../../api/cliente';
import type { AlvoDosComentarios, PostDoMural } from '../../api/comunidadeTipos';
import { AvisoDoPerfilNaComunidade } from '../../aluno/AvisoDoPerfil';
import { ColecoesDeAuloes } from '../../aluno/ColecoesDeAuloes';
import { DesafiosDoAluno } from '../../aluno/DesafiosDoAluno';
import { type AnexosDoTreino, retirarAnexosDoTreino } from '../../comunidade/anexosDoTreino';
import { BarraDoMural } from '../../comunidade/BarraDoMural';
import { CartaoDoPost } from '../../comunidade/CartaoDoPost';
import { FimDaLista } from '../../comunidade/FimDaLista';
import { FolhaComentarios } from '../../comunidade/FolhaComentarios';
import { type AlvoDosVotos, FolhaDosVotos } from '../../comunidade/FolhaDosVotos';
import { FolhaNovaPublicacao } from '../../comunidade/FolhaNovaPublicacao';
import { FolhaPerfilDoColega } from '../../comunidade/FolhaPerfilDoColega';
import { ListaDeColegas } from '../../comunidade/ListaDeColegas';
import { MuralComLateral } from '../../comunidade/MuralComLateral';
import { FaixaDosNumeros } from '../../comunidade/NumerosDoAluno';
import { CartaoDaPatente } from '../../aluno/conquistas/CartaoDaPatente';
import { RankingDeXp } from '../../aluno/conquistas/RankingDeXp';
import { obterResumoDaGamificacao } from '../../api/gamificacao';
import { estadoDosNumeros, LARGURA_DO_BLOCO_DO_MURAL, LARGURA_DO_FEED } from '../../dominio/arranjoDoMural';
import { PainelDeDenuncia } from '../../comunidade/PainelDeDenuncia';
import { useAcoesDoPost } from '../../comunidade/useAcoesDoPost';
import { chaveDoMural as chaveDasFontes, usePaginasDoMural } from '../../comunidade/usePaginasDoMural';
import {
  type FiltroDoMural, filtrosParaApi, MURAL_SEM_FILTRO, podeAnexarFoto, ROTULO_DO_MURAL_GERAL, podePublicar, type RascunhoDoPost,
  TIPO_PADRAO_DO_POST, tipoPedido,
} from '../../dominio/comunidade';
import {
  type AbaDoMural, ABAS_DO_MURAL, abaDoParametro, abaDoTipo, filtroNaAba, opcoesDoTipoNaAba, PARAMETRO_DO_MEU_GRUPO, textoDoVazioDaAba, tiposParaBuscar, visaoDoParametro,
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

/**
 * Comunidade do aluno: mural do time, aulões, campeonatos, o elo, o ranking e os colegas com perfil visível. Tudo vem da API e, fora o rascunho do envio
 * de campeonato (`offline/rascunhosDeTentativa`), nada fica no aparelho: sem conexão a tela avisa, e os campeonatos já lidos ou com rascunho ficam à vista. O nome do autor chega montado pela API (a escolha dele, V085); tocar num autor que é aluno abre o perfil dele.
 */
export default function ComunidadeAluno() {
  const { online } = useAluno();
  const { width: larguraDaJanela } = useWindowDimensions();
  const noCelular = larguraDaJanela < LARGURA_MENU_LATERAL;
  const { avisar } = useAviso();
  const { usuario, retornoHabilitado } = useSessao();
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
    ? chaveDasFontes(...tiposParaBuscar(filtro, abaDoMural).map((tipo) => ({
      ...filtrosParaApi({ ...filtro, tipo: null }, buscaAtrasada, podDoMural?.id), tipos: [tipo],
    }))) : null;
  const mural = usePaginasDoMural(chaveDoMural, listarMuralDoAluno, (e) => {
    // 404 no grupo: a equipe tirou o aluno do pod depois de a tela abrir. Volta ao Geral e pergunta de novo qual é o grupo.
    if (!podDoMural || !(e instanceof ErroApi) || e.status !== 404) return;
    router.setParams({ grupo: undefined });
    config.recarregar();
    avisar('Você não está mais nesse grupo. Mostrando o mural Geral.', 'neutro');
  });
  const { posts } = mural;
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
  // Gamificação (desligada pela consultoria ou com o retorno desligado): sem o elo no mural e sem a aba do ranking.
  const resumo = useCarregar(online && retornoHabilitado ? 'patente-na-comunidade' : null, () => obterResumoDaGamificacao());
  const numeros = estadoDosNumeros(resumo, online);
  const temPatente = retornoHabilitado && resumo.dados?.ativa !== false;
  // Enquanto o resumo não chega, a aba só existe para quem abriu direto nela (`?aba=ranking`).
  const temRanking = retornoHabilitado && (resumo.dados ? resumo.dados.ativa && resumo.dados.rankingAtivo : aba === 'ranking');
  const verConquistas = () => router.push('/aluno/conquistas');

  const publicado = (podId: string | null) => {
    // O post do aluno mora na aba Alunos: publicando de Avisos, a tela segue para lá, senão ele "some" logo depois do aviso.
    const abaDoPost = abaDoTipo(rascunho.tipo);
    pararDeCompor();
    avisar(podId && podDoMural ? `Publicado no grupo ${podDoMural.nome}.` : 'Publicado no mural.', 'sucesso');
    // Grava a aba só depois de a Folha devolver a entrada dela no histórico (na web): antes, o fechar voltaria à URL sem `?mural=`.
    if (abaDoPost !== abaDoMural) depoisDeFecharAsFolhas(() => setAbaDoMural(abaDoPost));
    else mural.recarregar();
  };

  const acoes = useAcoesDoPost({ mural: mural.mural, reagir: reagirComoAluno, votar: votarComoAluno });
  const [votosDe, setVotosDe] = useState<AlvoDosVotos>(null);

  const abrir = async (url: string | null | undefined) => {
    if (!(await abrirLinkExterno(url))) avisar('Não foi possível abrir o link.', 'perigo');
  };

  const cartoesDoMural = (lista: PostDoMural[]) => lista.map((p) => (
    <CartaoDoPost
      key={p.id}
      post={p}
      larguraDaColuna={Math.min(larguraDaJanela, LARGURA_DO_FEED)}
      baixarFoto={baixarFotoDoMuralDoAluno}
      aoAbrirPerfil={p.autorEhAluno ? () => setPerfilAberto(p.autorId) : undefined}
      baixarCapa={baixarCapaDoAluno}
      podeComentar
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

  // Feed de ~720 px e o elo do aluno: com o bloco inteiro (1092) o cartão numa coluna ao lado; abaixo, numa faixa de
  // altura fixa no topo do feed (esqueleto dentro dela enquanto carrega).
  const feed = (
    <MuralComLateral idDaLateral="coluna-dos-numeros" rotulo="Seu elo" temLateral={temPatente} areaParaALateral={LARGURA_DO_BLOCO_DO_MURAL}
      lateral={(noTopo, largura) => noTopo
        ? <FaixaDosNumeros estado={numeros} largura={largura} aoVerConquistas={verConquistas} />
        : <CartaoDaPatente />}>
      <EstadoDaFonte carregando={mural.carregando} erro={mural.erro} vazio={!posts?.length}
        textoVazio={textoDoVazioDaAba(abaDoMural, filtro, busca, podDoMural?.nome)}
        recarregar={mural.recarregar}
        acaoVazio={filtro.tipo ? { rotulo: 'Limpar filtros', aoTocar: () => setFiltro(MURAL_SEM_FILTRO) } : busca.trim() ? { rotulo: 'Limpar busca', aoTocar: () => setBusca('') }
          // Avisos vazio (a aba padrão) não é beco: o próximo passo é a outra aba.
          : abaDoMural === 'avisos' ? { rotulo: 'Ver publicações dos alunos', aoTocar: () => setAbaDoMural('alunos') } : undefined} />
      {posts ? cartoesDoMural(posts) : null}
      <FimDaLista lista={mural} />
    </MuralComLateral>
  );

  return (
    <TelaDoAluno bordas={['top']}>
      {(largo) => (<>
      {/* Título e abas na largura do contêiner (o do treinador, ao lado do menu); o mural em feed 720 + coluna 340 à esquerda. */}
      <View testID="bloco-da-comunidade" style={estilos.bloco}>
      <Cabecalho titulo="Comunidade" descricao="Mural do time, vídeos, ranking e colegas da sua consultoria." />
      <AvisoDoPerfilNaComunidade online={online} />

      <Abas<AbaComunidade>
        ativa={aba}
        aoMudar={setAba}
        abas={[
          { valor: 'mural', rotulo: 'Mural' },
          { valor: 'auloes', rotulo: 'Vídeos' },
          { valor: 'desafios', rotulo: 'Campeonatos' },
          ...(temRanking ? [{ valor: 'ranking', rotulo: 'Ranking' } as const] : []),
          { valor: 'colegas', rotulo: 'Colegas' },
        ]}
      />
      {/* Fora da condição da conexão: a queda no meio do preenchimento da marca não desmonta a folha. */}
      {aba === 'desafios' ? <DesafiosDoAluno /> : null}

      {!online ? (aba === 'desafios' ? null : (
        <Cartao>
          <Vazio Icone={WifiOff} texto="Sem conexão. O mural, os vídeos, o ranking e os colegas aparecem quando o aparelho voltar a ter internet." />
        </Cartao>
      )) : (
        <>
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

          {aba === 'ranking' && temRanking ? (
            // O ranking na principal e o elo no apoio (fixo ao rolar), como as outras telas do aluno.
            <PrincipalComApoio rotuloDoApoio="Seu elo" idDoApoio="apoio-da-posicao" principal={<RankingDeXp aoAbrirPerfil={setPerfilAberto} />} apoio={<CartaoDaPatente />} />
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

const estilos = StyleSheet.create({
  // 24 px entre blocos; 16 px dentro do cartão e do item.
  blocos: { gap: espaco(3) },
  // Na largura do contêiner das telas do aluno (27/11, o do treinador); o mural mede a própria área (`MuralComLateral`).
  bloco: { width: '100%', gap: espaco(3) },
  // Seletor do mural à esquerda e a ação principal à direita; no celular estreito, o botão desce para a linha de baixo.
  topoDoMural: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(2) },
  topoDoMuralEmPilha: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch', justifyContent: 'flex-start' },
  // Web: Avisos/Alunos, a busca, os Filtros e "Nova publicação" numa linha na largura do feed; quebra só se não couber.
  linhaDoMural: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: espaco(1.5), rowGap: espaco(1.5), width: '100%', maxWidth: LARGURA_DO_FEED },
  buscaDaLinha: { flexGrow: 1, flexShrink: 1, flexBasis: 360, minWidth: 0 },
  // Empurra a ação para a borda direita da linha (ou da linha de baixo, quando quebra).
  acaoDaLinha: { marginLeft: 'auto' },
});
