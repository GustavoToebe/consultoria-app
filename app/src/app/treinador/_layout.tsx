import { Navigator, Redirect, Slot, usePathname } from 'expo-router';
import { Platform, View } from 'react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { esquecerDestinoDoLink } from '../../dominio/destinoDoLink';
import { naOrdemDoMenu } from '../../dominio/gruposDoMenu';
import { primeiraTelaPermitida } from '../../dominio/primeiraTela';
import { telasDaOrigem, telasPermitidas } from '../../dominio/telas';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Alerta } from '../../ui/Estados';
import { ICONES_DAS_TELAS } from '../../treinador/iconesDasTelas';
import { LembretesDoTreinador } from '../../treinador/agenda/lembretes/LembretesDoTreinador';
import { SincronizarPushDoTreinador } from '../../treinador/push/SincronizarPushDoTreinador';
import { AvisosDoRelogio } from '../../treinador/foco/AvisosDoRelogio';
import { PublicadorDoPainel } from '../../treinador/painelFlutuante/PublicadorDoPainel';
import { AvisosDeTarefas } from '../../treinador/tarefas/AvisosDeTarefas';
import { revalidarContadoresDoMenu, useContadoresDoMenu } from '../../treinador/contadoresDoMenu';
import { BotaoDasMensagens } from '../../treinador/mensagens/BotaoDasMensagens';
import { useContadorDeConversas, useManterContadorDeConversas } from '../../treinador/mensagens/contador';
import { podeAcessarTela } from '../../dominio/permissoes';
import { GuardaDePermissao, useCaminhoDaTela } from '../../ui/Permitido';
import { useAviso } from '../../ui/Aviso';
import { TarjaDoTeste } from '../../treinador/conta/TarjaDoTeste';
import { JanelaDoFimDoTeste } from '../../treinador/conta/JanelaDoFimDoTeste';
import { TelaTesteEncerrado } from '../../treinador/conta/TelaTesteEncerrado';
import { ModalDadosCobrancaPendentes } from '../../treinador/conta/ModalDadosCobrancaPendentes';
import { GuardaDePapel } from '../../ui/GuardaDePapel';
import { BotaoDaBusca, ProvedorDaBuscaGlobal } from '../../ui/BuscaGlobal';
import { CartaoDoUsuario } from '../../ui/CartaoDoUsuario';
import { FaixaDoSuporte } from '../../ui/FaixaDoSuporte';
import { useLimparFavoritosAoSair } from '../../ui/useFavoritos';
import { useLimparCacheAoSair } from '../../ui/cacheDaSessao';
import { MolduraDosEditores } from '../../treinador/plano/MolduraDoEditor';
import { GuardaDeSaida } from '../../ui/GuardaDeSaida';
import { Navegacao, type ItemMenu } from '../../ui/Navegacao';
import { PainelDoTreinador } from '../../ui/painelDoTreinador';
import { ProvedorDoPasseio } from '../../ui/Passeio';
import { ProvedorDaUnidadeDeCarga } from '../../ui/ProvedorDaUnidadeDeCarga';
import { ProvedorDesktop } from '../../desktop/ProvedorDesktop';
import { ehDesktop } from '../../plataforma/ambiente';
import { GUIAS } from '../../ajuda/conteudo';
import { ProvedorDoTutorial } from '../../ajuda/ProvedorDoTutorial';
import { ProvedorDeNovidades, useNovidadesDoPainel } from '../../novidades/estadoDasNovidades';
import { JanelaDeNovidades } from '../../novidades/JanelaDeNovidades';
import { ItemInstalarNoMenu } from '../../pwa/CartaoInstalarPwa';
import { ProvedorDoSino } from '../../notificacoes/ProvedorDoSino';
import { useSinoDoPainel } from '../../notificacoes/sino';
import { SinoDoCabecalho } from '../../notificacoes/BotaoDoSino';
import { ContextoDoTopo } from '../../ui/Cabecalho';
import { BotaoDoAgente } from '../../treinador/agente/BotaoDoAgente';
import { AoLadoDoAgente, ProvedorDoAgente } from '../../treinador/agente/ProvedorDoAgente';

/**
 * Só aparecem no menu as telas que já existem (nada de recurso fingido). Menu = trabalho do dia a dia, cada coisa num lugar só
 * (10/12): os modelos moram no Planejamento e os ajustes (Equipe, Auditoria, Importação, Layouts...) em Configurações, que
 * fica com a Ajuda e as Novidades no menu da conta (web, 14/12; no tablet nativo, no rodapé do menu). No menu lateral os itens vêm em grupos com título (no trilho do tablet, separados por um
 * fio). A barra do celular leva Início, Alunos, Planejamento, Biblioteca e Perfil; o resto abre pelo Início (Atualizações) ou
 * pelo Perfil, que tem os atalhos, Configurações, Ajuda e Novidades.
 */
const SO_NO_COMPUTADOR: readonly string[] = ['/treinador/tarefas', '/treinador/foco'];
// Ordem, grupo, rodapé e `tambem` de cada item vêm de MENU_DO_TREINADOR (dominio/gruposDoMenu), a mesma fonte da legenda da busca (D24).
const ITENS: ItemMenu[] = naOrdemDoMenu<ItemMenu>([
  { rotulo: 'Início', href: '/treinador', caminho: '/treinador', Icone: ICONES_DAS_TELAS.inicio, exato: true, tambemNoCelular: telasDaOrigem('/treinador') },
  { rotulo: 'Alunos', href: '/treinador/alunos', caminho: '/treinador/alunos', Icone: ICONES_DAS_TELAS.alunos },
  { rotulo: 'Atualizações', href: '/treinador/atualizacoes', caminho: '/treinador/atualizacoes', Icone: ICONES_DAS_TELAS.atualizacoes, soLateral: true },
  { rotulo: 'Mensagens', href: '/treinador/mensagens', caminho: '/treinador/mensagens', Icone: ICONES_DAS_TELAS.mensagens, soLateral: true },
  { rotulo: 'Sem registro', href: '/treinador/sem-registro', caminho: '/treinador/sem-registro', Icone: ICONES_DAS_TELAS['sem-registro'], soLateral: true },
  { rotulo: 'Agenda', href: '/treinador/agenda', caminho: '/treinador/agenda', Icone: ICONES_DAS_TELAS.agenda, soLateral: true },
  { rotulo: 'Tarefas', href: '/treinador/tarefas', caminho: '/treinador/tarefas', Icone: ICONES_DAS_TELAS.tarefas, soLateral: true },
  { rotulo: 'Foco', href: '/treinador/foco', caminho: '/treinador/foco', Icone: ICONES_DAS_TELAS.foco, soLateral: true },
  { rotulo: 'Comunidade', href: '/treinador/comunidade', caminho: '/treinador/comunidade', Icone: ICONES_DAS_TELAS.comunidade, soLateral: true },
  { rotulo: 'Satisfação', href: '/treinador/satisfacao', caminho: '/treinador/satisfacao', Icone: ICONES_DAS_TELAS.satisfacao, soLateral: true },
  { rotulo: 'Automações', href: '/treinador/automacoes', caminho: '/treinador/automacoes', Icone: ICONES_DAS_TELAS.automacoes, soLateral: true },
  { rotulo: 'Planejamento', rotuloCurto: 'Planos', href: '/treinador/planejamento', caminho: '/treinador/planejamento', Icone: ICONES_DAS_TELAS.planejamento },
  { rotulo: 'Biblioteca', href: '/treinador/biblioteca', caminho: '/treinador/biblioteca', Icone: ICONES_DAS_TELAS.biblioteca },
  { rotulo: 'Interessados', href: '/treinador/interessados', caminho: '/treinador/interessados', Icone: ICONES_DAS_TELAS.interessados, soLateral: true },
  { rotulo: 'Vitrine', href: '/treinador/vitrine', caminho: '/treinador/vitrine', Icone: ICONES_DAS_TELAS.vitrine, soLateral: true },
  { rotulo: 'Posts', href: '/treinador/posts', caminho: '/treinador/posts', Icone: ICONES_DAS_TELAS.posts, soLateral: true },
  { rotulo: 'Financeiro', href: '/treinador/financeiro', caminho: '/treinador/financeiro', Icone: ICONES_DAS_TELAS.financeiro, soLateral: true },
  { rotulo: 'Contratos', href: '/treinador/contratos', caminho: '/treinador/contratos', Icone: ICONES_DAS_TELAS.contratos, soLateral: true },
  { rotulo: 'Números', href: '/treinador/numeros', caminho: '/treinador/numeros', Icone: ICONES_DAS_TELAS.numeros, soLateral: true },
  // Rodapé do menu lateral (acima da conta); no celular os três abrem pelo Perfil.
  { rotulo: 'Configurações', rotuloCurto: 'Ajustes', href: '/treinador/configuracoes', caminho: '/treinador/configuracoes', Icone: ICONES_DAS_TELAS.configuracoes, soLateral: true },
  { rotulo: 'Ajuda', href: '/treinador/ajuda', caminho: '/treinador/ajuda', Icone: ICONES_DAS_TELAS.ajuda, soLateral: true },
  { rotulo: 'Novidades', href: '/treinador/novidades', caminho: '/treinador/novidades', Icone: ICONES_DAS_TELAS.novidades, soLateral: true },
  // A conta no rodapé do menu lateral é só da web; num tablet nativo largo o Perfil fica no rodapé do menu lateral.
  { rotulo: 'Perfil', href: '/treinador/perfil', caminho: '/treinador/perfil', Icone: ICONES_DAS_TELAS.perfil, soCelular: Platform.OS === 'web',
    tambemNoCelular: [...telasDaOrigem('/treinador/perfil'), ...telasDaOrigem('/treinador/configuracoes')] },
]);

/**
 * N1: quem não tem o Início (sem PAINEL_VER) e abre só `/treinador` vai para a primeira tela que pode abrir, em vez de cair
 * em "Sem acesso". Só essa rota; as outras seguem na guarda. Sem tela nenhuma, fica o aviso (não há laço: o destino nunca é o Início).
 */
const web = Platform.OS === 'web';
/** O assistente (só com a chave e a permissão) e o sino no canto de cima à direita de todo `Cabecalho` do treinador (N4, 21/12; a ficha os põe no `CabecalhoDaFicha`). */
const TOPO = <View style={{ flexDirection: 'row' }}><BotaoDasMensagens /><BotaoDoAgente /><SinoDoCabecalho /></View>;

function SemInicio() {
  const {pode,funcionalidadesDoPlano,pagamentosHabilitados,vitrineHabilitada,perfilEquipe,soAlunosProprios}=useSessao();const caminho=useCaminhoDaTela();
  const administrador=!!perfilEquipe?.acessoTotal;
  if(caminho!=='/treinador'||podeAcessarTela(caminho,pode,pagamentosHabilitados,administrador,vitrineHabilitada,soAlunosProprios)) return null;
  const destino=primeiraTelaPermitida(telasPermitidas(pode,undefined,funcionalidadesDoPlano,pagamentosHabilitados,administrador,vitrineHabilitada,soAlunosProprios));
  return destino?<Redirect href={destino as never} />:null;
}

/**
 * Teste encerrado ou assinatura em atraso (Administrador; `GET /eu` com `bloqueio`): a API só abre o `/eu` e a Minha conta, então nada do menu monta
 * (painel, interessados, novidades, lembretes, push, busca). Toda tela do treinador vira a de bloqueio, menos a Minha conta,
 * que abre sem menu para assinar ou pagar. Quando o `/eu` volta sem o bloqueio, o app inteiro volta e avisa.
 */
export default function LayoutTreinador() {
  const {relerAoTrocarDeTela,testeEncerrado,pagamentoAtrasado,usuario,prazoTeste,recarregarPerfil}=useSessao();const caminho=usePathname();
  const bloqueado=testeEncerrado||pagamentoAtrasado;
  const {avisar}=useAviso();
  // O teste que acaba com o app aberto não troca a tela na hora: o que está escrito fica até a próxima navegação (ou o
  // "Continuar"). Decidido no próprio render, porque num efeito a árvore já teria sido desmontada. Quem abre o app já
  // bloqueado vai direto à tela do fim.
  const dentro=!!usuario;
  // O link "Escolher plano" do e-mail já cumpriu o papel quando a área abre com sessão (mesmo que a tela recuse o perfil).
  useEffect(()=>{if(dentro) esquecerDestinoDoLink();},[dentro]);
  const [visto,setVisto]=useState({dentro,testeEncerrado});
  const [seguraEm,setSeguraEm]=useState<string|null>(null);
  if(visto.dentro!==dentro||visto.testeEncerrado!==testeEncerrado){
    setVisto({dentro,testeEncerrado});
    setSeguraEm(testeEncerrado&&visto.dentro&&!visto.testeEncerrado?caminho:null);
  } else if(seguraEm!==null&&seguraEm!==caminho) setSeguraEm(null);
  const segurando=testeEncerrado&&seguraEm===caminho;
  // O prazo zerou com o app aberto: pergunta ao servidor na hora, sem esperar a próxima troca de tela.
  useEffect(()=>{
    if(!prazoTeste||bloqueado) return;
    const resta=prazoTeste.fim-prazoTeste.servidor-(performance.now()-prazoTeste.ancora);
    if(resta<=0) return;
    const relogio=setTimeout(()=>void recarregarPerfil().catch(()=>undefined),Math.min(resta+1000,2_147_000_000));
    return ()=>clearTimeout(relogio);
  },[prazoTeste,bloqueado,recarregarPerfil]);
  // Permissão nova do perfil vale na próxima tela, sem F5 (R1130-C27/C28): relê o `/eu` a cada troca de caminho, com piso de
  // 10 s e nunca offline. No teste encerrado o menu não monta, então esta é a releitura que tira o bloqueio depois de pagar,
  // sem recarregar; com o menu montado, a do `LayoutComMenu` basta.
  useEffect(()=>{if(bloqueado&&caminho.startsWith('/treinador')) relerAoTrocarDeTela();},[relerAoTrocarDeTela,caminho,bloqueado]);
  const estavaBloqueado=useRef(bloqueado);
  useEffect(()=>{
    if(estavaBloqueado.current&&!bloqueado&&usuario) avisar('O acesso da consultoria está liberado.','sucesso');
    estavaBloqueado.current=bloqueado;
  },[bloqueado,usuario,avisar]);
  if(bloqueado&&!segurando) return <Navigator><GuardaDePapel papel="TREINADOR"><View style={{ flex: 1 }}><View style={{ flex: 1 }}><AreaDoTesteEncerrado /></View><TarjaDoTeste lateral={web} /></View></GuardaDePapel></Navigator>;
  return <LayoutComMenu faixa={segurando?<FaixaDoFimDoTeste aoSeguir={()=>setSeguraEm(null)} />:null} />;
}

function FaixaDoFimDoTeste({aoSeguir}:{aoSeguir:()=>void}) {
  const {top}=useSafeAreaInsets();
  return <View role="alert" style={{ paddingTop: top + espaco(1), paddingHorizontal: espaco(1) }}>
    <Alerta tom="atencao" texto="Seu teste acabou. Se você escreveu algo aqui e não salvou, copie antes de continuar.">
      <View style={{ alignItems: 'flex-start' }}><Botao rotulo="Continuar" tipo="secundario" aoTocar={aoSeguir} /></View>
    </Alerta>
  </View>;
}

/** Decide pela rota do navegador, não pelo endereço: no voltar o endereço muda um quadro depois e a tela de trás montaria (e chamaria a API). */
function AreaDoTesteEncerrado() {
  const {state}=Navigator.useContext();
  return state.routes[state.index]?.name==='minha-conta' ? <GuardaDePermissao><Slot /></GuardaDePermissao> : <TelaTesteEncerrado />;
}

/** `faixa`: o aviso do fim do teste, ao lado da do suporte; entra e sai sem remontar a tela aberta. */
function LayoutComMenu({faixa}:{faixa:ReactNode}) {
  const {pode,usuario,pagamentosHabilitados,vitrineHabilitada,contratosHabilitados,soAlunosProprios,suporte,aoSair,relerAoTrocarDeTela,perfilEquipe,dadosCobrancaPendentes,offline}=useSessao();const {preferencias}=useTema();const caminho=usePathname();
  useLimparFavoritosAoSair();
  // O cache dos editores (só em memória: aluno, listas da pasta, bibliotecas, planos) some ao sair da conta.
  useLimparCacheAoSair(usuario?.id, aoSair);
  // Ponto em Atualizações quando há alguma para revisar (no celular, no Início, que leva a elas) e em Interessados quando
  // há inscrição nova (no celular, no Perfil, que tem o atalho). Só para quem pode ver; falha silenciosa, sem travar o menu.
  // Um pedido só (`GET /painel/contadores-menu`) no cache da sessão, com a chave da conta: antes a chave levava o caminho e
  // cada navegação refazia o `/painel` inteiro e as inscrições. Voltar ao app ou à aba revalida com piso de 15 s; as telas
  // que mudam os números buscam na hora.
  const verAtualizacoes=pode('PAINEL_VER')&&pode('ATUALIZACAO_LER')&&pode('ALUNO_SENSIVEL_LER');
  const verInscricoes=pode('INSCRICAO_LER');
  const verSemRegistro=pode('PAINEL_VER')&&pode('REGISTRO_LER')&&pode('ALUNO_LER');
  const verContadores=verAtualizacoes||verInscricoes||verSemRegistro;
  // O selo do "Sem registro" usa o escopo padrão do perfil e os dias da preferência: o mesmo número que a tela abre.
  const contadores=useContadoresDoMenu(verContadores,usuario?.id,!perfilEquipe?.acessoTotal,preferencias.diasSemRegistro);
  // Permissão nova do perfil vale na próxima tela, sem F5 (R1130-C27/C28): relê o `/eu` a cada troca de caminho, com piso de
  // 10 s e nunca offline. A guarda e o menu leem o perfil em memória, então redesenham sozinhos se ele mudou. Os contadores
  // revalidam junto, com piso de 15 s.
  useEffect(()=>{if(!caminho.startsWith('/treinador')) return; relerAoTrocarDeTela(); if(verContadores) revalidarContadoresDoMenu();},[relerAoTrocarDeTela,caminho,verContadores]);
  // No menu aberto do PC o número toma o lugar do ponto (prévia de 11/11), com os mesmos dados; sem dado (nulo), nada aparece.
  // Mensagens: contador próprio (`GET /whatsapp/conversas/contadores`), que só pergunta com a chave e a permissão.
  useManterContadorDeConversas(caminho);
  const {naoLidas}=useContadorDeConversas();
  const paraRevisar=verAtualizacoes?contadores?.atualizacoesParaRevisar??0:0;
  const inscricoesNovas=verInscricoes?contadores?.inscricoesNovas??0:0;
  const semRegistro=verSemRegistro?contadores?.semRegistro??0:0;
  const pontoAtualizacoes=paraRevisar>0;
  const pontoInteressados=inscricoesNovas>0;
  // Novidades: o estado único da página, da janela e do sino. O número do sino é só dos avisos e comunicados (22/12); novidade não
  // vista vira um ponto nele (com o estado ainda desconhecido, nada), e nenhum item do menu as conta.
  const novidades=useNovidadesDoPainel();
  const sino=useSinoDoPainel(novidades.naoVistas.length>0,!offline);
  const comPontos=(i:ItemMenu):ItemMenu=>{
    // O sino está no topo de toda tela (N4, 21/12): o item Início não repete o número dele.
    if(i.caminho==='/treinador') return {...i,ponto:pontoAtualizacoes?'inferior':false};
    if(i.caminho==='/treinador/atualizacoes') return {...i,ponto:pontoAtualizacoes,contagem:{numero:paraRevisar,descricao:'para revisar'}};
    if(i.caminho==='/treinador/mensagens') return {...i,ponto:naoLidas>0,contagem:{numero:naoLidas,descricao:naoLidas===1?'conversa não lida':'conversas não lidas'}};
    if(i.caminho==='/treinador/sem-registro') return {...i,ponto:semRegistro>0,contagem:{numero:semRegistro,descricao:semRegistro===1?'aluno sem registro':'alunos sem registro'}};
    if(i.caminho==='/treinador/interessados') return {...i,ponto:pontoInteressados,contagem:{numero:inscricoesNovas,descricao:inscricoesNovas===1?'inscrição nova':'inscrições novas'}};
    // No celular o Perfil leva o atalho de Interessados: o ponto avisa que há inscrição nova.
    if(i.caminho==='/treinador/perfil') return {...i,ponto:pontoInteressados?'inferior':false};
    return i;
  };
  const itensDoMenu=ITENS.filter(i=>(i.caminho!=='/treinador/contratos'||contratosHabilitados)&&(!SO_NO_COMPUTADOR.includes(i.caminho)||(ehDesktop()&&!suporte))&&podeAcessarTela(i.caminho,pode,pagamentosHabilitados,false,vitrineHabilitada,soAlunosProprios)).map(comPontos);
  // Na web, Configurações, Ajuda e Novidades moram no menu da conta (14/12). O tablet nativo, sem o cartão, os mantém no
  // rodapé do menu lateral; a busca e o celular não mudam.
  const atalhosDaConta=web?itensDoMenu.filter(i=>i.rodape&&!i.soCelular):[];
  return (
    <Navigator><GuardaDePapel papel="TREINADOR"><GuardaDeSaida>
      {/* Passeio pelo menu no primeiro acesso (depois dos termos, que a GuardaDePapel cobra); revisto pela Ajuda. */}
      <SemInicio />
      <LembretesDoTreinador />
      <AvisosDeTarefas />
      <AvisosDoRelogio />
      <PublicadorDoPainel paraRevisar={verAtualizacoes ? contadores?.atualizacoesParaRevisar ?? null : null}
        naoLidas={pode('WHATSAPP_CONVERSAS_VER') ? naoLidas : null} interessados={verInscricoes ? contadores?.inscricoesNovas ?? null : null} />
      <SincronizarPushDoTreinador />
      <ProvedorDoPasseio key={usuario?.id ?? ''} usuarioId={usuario?.id ?? ''} passos={usuario && !suporte && !dadosCobrancaPendentes ? GUIAS.treinador.passeio : []}>
        <ProvedorDeNovidades valor={novidades}>
        <ProvedorDoSino valor={sino}><ProvedorDoAgente><ContextoDoTopo.Provider value={TOPO}>
        {dadosCobrancaPendentes ? <ModalDadosCobrancaPendentes /> : <><JanelaDeNovidades key={usuario?.id ?? ''} /><JanelaDoFimDoTeste key={`teste:${usuario?.id ?? ''}`} /></>}
        <ProvedorDaUnidadeDeCarga>
        {/* Busca global (Ctrl/Cmd+K em qualquer tela) e conta no menu lateral só na web; no celular a busca abre pela lupa do Início e pelo Perfil. */}
        <ProvedorDaBuscaGlobal>
        <ProvedorDesktop papel="treinador">
        {/* Sessão de suporte da Central: a faixa fica acima de tudo, em toda tela, enquanto ela durar. */}
        <View style={{ flex: 1 }}>
        <FaixaDoSuporte />
        {faixa}
        <View style={{ flex: 1 }}>
        {/* "Instalar o app" fixo no rodapé, acima da conta (só aparece com como instalar neste navegador). */}
        <Navegacao rodape={<TarjaDoTeste />} rodapeLateral={<TarjaDoTeste lateral />} busca={web ? <BotaoDaBusca /> : undefined} conta={web ? <><ItemInstalarNoMenu /><CartaoDoUsuario atalhos={atalhosDaConta} /></> : undefined}
          itens={itensDoMenu.filter(i=>!atalhosDaConta.includes(i))} conteudo={<ProvedorDoTutorial publico="treinador"><GuardaDePermissao><AoLadoDoAgente><PainelDoTreinador><MolduraDosEditores><Slot /></MolduraDosEditores></PainelDoTreinador></AoLadoDoAgente></GuardaDePermissao></ProvedorDoTutorial>} />
        </View>
        </View>
        </ProvedorDesktop>
        </ProvedorDaBuscaGlobal>
        </ProvedorDaUnidadeDeCarga>
        </ContextoDoTopo.Provider></ProvedorDoAgente></ProvedorDoSino>
        </ProvedorDeNovidades>
      </ProvedorDoPasseio>
    </GuardaDeSaida></GuardaDePapel></Navigator>
  );
}
