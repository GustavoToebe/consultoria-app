import { ArrowRight, ChevronDown, CircleHelp, History, X } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Href } from 'expo-router';
import { BackHandler, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { creditosDaResposta, creditosParaTela, distincaoDoAluno, FORCAS_DO_OVER, NOME_DO_AGENTE, podeAvaliar, rotuloDaForca, TEXTO_MAXIMO_DO_PEDIDO, type MensagemNaTela } from '../../dominio/agente';
import { botaoDoDestino } from '../../dominio/destinoDoOver';
import { podeAcessarTela } from '../../dominio/permissoes';
import { saudeDoAlunoNoAgente } from '../../api/rotas';
import type { CitacaoDoAgente, DestinoDoAgente } from '../../api/tipos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, coresDoBotaoPrincipal, espaco, LARGURA_MENU_LATERAL, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { AnelProgresso } from '../../ui/AnelProgresso';
import { DicaEscura, elementoDaWeb, useDicaDePassar } from '../../ui/Balao';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Botao } from '../../ui/Botao';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { coresDoDesabilitado } from '../../ui/desabilitado';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Alerta } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { RolagemComTopo, useRolagem } from '../../ui/RolagemComTopo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { chaveDoItem, useItensDaSessao } from '../plano/sessaoDaPasta';
import { salvarItemDaPasta } from '../plano/usePlanoEditor';
import { ID_DO_CAMPO, ID_DO_CORPO, useAcoesDoBalao, useAgente, useTamanhoDaConversa } from './agente';
import { AvaliacaoDaResposta } from './AvaliacaoDaResposta';
import { CartaoDaProposta } from './CartaoDaProposta';
import { CartaoDoCombinado } from './CartaoDoCombinado';
import { FolhaDaCitacao, FontesDaResposta } from './Citacoes';
import { ComecoDaConversa } from './ComecoDaConversa';
import { useFaixaDaConversa } from './FaixaDaConversa';
import { Fala, Pedido } from './Falas';
import { FolhaDeConversas } from './FolhaDeConversas';
import { GuiaDoOver } from './GuiaDoOver';
import { ICONES_DA_FORCA, ICONES_DOS_BOTOES } from './icones';
import { SimboloDoOver } from './SimboloDoOver';
import { TextoDaResposta } from './TextoDaResposta';
import { useIrPara } from './useIrPara';

/** Largura da conversa expandida, ao lado do conteúdo (plano do assistente, passo 4). */
const LARGURA_DA_COLUNA = 400;
const ULTIMO_PEDIDO = 'ultimo-pedido';
const ESPERE = 'Espere a resposta chegar.';
const EDITOR_SEM_SALVAR = 'Salve ou descarte o que você mudou no editor.';
const web = Platform.OS === 'web';

/** Junto do balão, por cima da página e sem escurecê-la. Não é modal: o foco circula e a página continua em uso. */
export function JanelaDoAgente({ lugar }: { lugar: { left: number; top: number; width: number; height: number } }) {
  const { cores, bordas } = useTema();
  return <AreaDaConversa papel="dialog" estilo={[estilos.janela, lugar, { backgroundColor: cores.superficie, borderColor: cores.bordaCampo, borderWidth: bordas.bloco, boxShadow: cores.sombra }]} />;
}

/** Expandida numa janela larga: uma coluna fixa à direita, sem tampar a ficha nem o editor. */
export function ColunaDoAgente() {
  const { cores, bordas } = useTema();
  return <AreaDaConversa papel="complementary" estilo={[estilos.coluna, { backgroundColor: cores.superficie, borderColor: cores.divisor, borderLeftWidth: bordas.bloco }]} />;
}

function AreaDaConversa({ papel, estilo }: { papel: 'dialog' | 'complementary'; estilo: object }) {
  const { cores } = useTema();
  const agente = useAgente()!;
  const caixa = useRef<View>(null);
  const guiaAoAbrir = useRef(agente.guia);
  const faixa = useFaixaDaConversa();
  const voltar = useRef(agente.voltar);
  useEffect(() => { voltar.current = agente.voltar; });
  useEffect(() => {
    if (!web) {
      const aparelho = BackHandler.addEventListener('hardwareBackPress', () => { voltar.current(); return true; });
      return () => aparelho.remove();
    }
    // Aberta já no guia, o foco é do Voltar dele. O campo já está montado: foco na hora, porque com a espera do
    // `focarNaConversa` o Esc apertado logo ao abrir caía fora da conversa.
    if (!guiaAoAbrir.current) document.getElementById(ID_DO_CAMPO)?.focus();
    // Esc com o foco na conversa. No nó, e não no `document`: a dica e a janela abertas por cima tratam o Esc delas antes.
    const no = elementoDaWeb(caixa.current);
    const aoTeclar = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.isComposing) voltar.current(); };
    no?.addEventListener('keydown', aoTeclar);
    return () => no?.removeEventListener('keydown', aoTeclar);
  }, []);
  return (
    <View ref={caixa} role={papel} aria-label={`Assistente ${NOME_DO_AGENTE}`} tabIndex={web ? -1 : undefined} testID="conversa-do-assistente" style={estilo}>
      <View style={[estilos.topo, { borderBottomColor: cores.divisor }]}>
        <SimboloDoOver tamanho={28} />
        <Texto variante="bloco" nivel={2} numberOfLines={1} style={estilos.nome}>{NOME_DO_AGENTE}</Texto>
        <View style={estilos.flexivel} />
        <ForcaDaConversa />
        <IconeBotao Icone={ICONES_DOS_BOTOES.minimizar} rotulo="Minimizar conversa" dica="Minimizar" aoTocar={agente.fechar} />
      </View>
      <View style={[estilos.faixa, { borderBottomColor: cores.divisor }]}><Ferramentas>{faixa}</Ferramentas></View>
      <RolagemComTopo preencher contentContainerStyle={estilos.conteudo}><Corpo /></RolagemComTopo>
      {agente.guia ? null : <View style={[estilos.rodape, { borderTopColor: cores.divisor }]}><Rodape /></View>}
    </View>
  );
}

/** Celular (tela cheia, com o campo acima do teclado) e tablet com a conversa expandida: a mesma conversa na folha. */
export function FolhaDoAgente() {
  const agente = useAgente()!;
  const faixa = useFaixaDaConversa();
  return (
    <Folha visivel lateral telaCheiaNoCelular corpoQuePreenche titulo={NOME_DO_AGENTE} iconeDoTitulo={<SimboloDoOver tamanho={28} />} aoFechar={agente.fechar}
      acaoNoTopo={<ForcaDaConversa />} faixa={<Ferramentas>{faixa}</Ferramentas>}
      rodape={agente.guia ? undefined : <View style={estilos.rodapeDaFolha}><Rodape /></View>}>
      <Corpo />
    </Folha>
  );
}

/** A segunda linha do topo: o anel e as ações da conversa; embaixo, o caminho de volta ou o convite, quando há. */
function Ferramentas({ children }: { children: ReactNode }) {
  return (
    <View>
      <View role="group" aria-label="Ferramentas da conversa" style={estilos.acoes}><Creditos /><View style={estilos.flexivel} /><AcoesDoTopo /></View>
      {children}
    </View>
  );
}

/** O guia ou a conversa, cada troca lida do começo (a conversa em andamento volta sozinha ao último pedido). */
function Corpo() {
  const { guia, passo } = useAgente()!;
  const { rolarAoInicio } = useRolagem();
  useEffect(() => { rolarAoInicio(); }, [guia, passo, rolarAoInicio]);
  return <View nativeID={ID_DO_CORPO} tabIndex={web ? -1 : undefined} className="outline-none!" style={estilos.corpo}>{guia ? <GuiaDoOver /> : <Conversa />}</View>;
}

/** O anel do que resta, sempre à vista e sem número (o nome do botão diz): o mouse diz o que é, e o clique abre de quanto e quando renova. */
function Creditos() {
  const { cores } = useTema();
  const { saldo, erroDoSaldo, relerSaldo } = useAgente()!;
  const t = saldo ? creditosParaTela(saldo) : null;
  const texto = t ? [t.resumo, t.restam, t.renovam].filter(Boolean).join('. ') : erroDoSaldo ? `Não deu para ver os créditos. ${textoDoErro(erroDoSaldo)}` : 'Conferindo os créditos…';
  const zerado = t?.fracao === 0;
  const caixa = useRef<View>(null);
  const [aberto, setAberto] = useState(false);
  const dica = useDicaDePassar(web && !aberto);
  const trilho = zerado ? cores.perigo : t ? cores.borda : cores.bordaCampo;
  return (
    <View ref={caixa} collapsable={false} {...(web ? { onPointerEnter: (e: { nativeEvent: { pointerType?: string } }) => { if (e.nativeEvent.pointerType === 'mouse') dica.entrar(); }, onPointerLeave: dica.sair } : null)}>
      <DicaDeTexto rotulo={t ? `Créditos: ${t.numero}` : 'Créditos'} titulo="Créditos" texto={texto} testID="detalhe-dos-creditos" estiloDoAlvo={estilos.creditos}
        aoMudar={(abriu) => { setAberto(abriu); if (abriu && !saldo && erroDoSaldo) relerSaldo(); }}
        desenhoDoMeio={t ? <BarraProgresso feitas={t.fracao} total={1} cor={cores[t.tom]} trilho={cores.borda} rotulo="Créditos" valorEmTexto={t.resumo} /> : undefined}
        desenho={(estado) => (
          <View aria-hidden style={[estilos.creditos, { backgroundColor: estado.sobre || estado.aberto ? cores.sobreNaFaixa : 'transparent' }]}>
            <AnelProgresso proporcao={t?.fracao ?? 0} rotulo="Créditos" tamanho={22} espessura={zerado ? 1.5 : 3} cor={t ? cores[t.tom] : trilho} trilho={trilho} />
          </View>
        )} />
      {dica.aberta ? <DicaEscura ancora={caixa} texto="Créditos" alinhar="centro" aoEntrar={dica.ficar} aoSair={dica.sair} /> : null}
    </View>
  );
}

/** O guia, conversa nova, o menu (conversas anteriores e o balão) e o tamanho. */
function AcoesDoTopo() {
  const agente = useAgente()!;
  const { temTamanho, expandida, trocar } = useTamanhoDaConversa();
  const acoes = useAcoesDoBalao();
  const [perguntar, setPerguntar] = useState(false);
  const [menu, setMenu] = useState(false);
  const [conversas, setConversas] = useState(false);
  const respondendo = agente.enviando !== null;
  return (
    <>
      <IconeBotao Icone={CircleHelp} rotulo="Como usar" dica="Como usar" expandido={agente.guia} aoTocar={agente.guia ? agente.voltar : agente.abrirGuia} />
      {agente.mensagens.length ? (
        <IconeBotao Icone={ICONES_DOS_BOTOES.novaConversa} rotulo="Nova conversa" dica="Nova conversa" desabilitado={agente.enviando !== null} motivo={ESPERE} aoTocar={() => setPerguntar(true)} />
      ) : null}
      <IconeBotao Icone={ICONES_DOS_BOTOES.mais} rotulo="Mais opções do assistente" dica="Mais opções" aoTocar={() => setMenu(true)} />
      {temTamanho ? (
        <IconeBotao Icone={ICONES_DOS_BOTOES[expandida ? 'recolher' : 'expandir']} rotulo={expandida ? 'Recolher conversa' : 'Expandir conversa'} dica={expandida ? 'Recolher' : 'Expandir'} aoTocar={trocar} />
      ) : null}
      <PerguntaDaConversaNova visivel={perguntar} aoCancelar={() => setPerguntar(false)} aoConfirmar={() => { setPerguntar(false); agente.novaConversa(); }} />
      {menu ? (
        <FolhaDeAcoes titulo={NOME_DO_AGENTE} aoFechar={() => setMenu(false)} acoes={[
          { rotulo: 'Conversas', detalhe: respondendo ? ESPERE : 'Reabra uma conversa anterior e continue nela.', Icone: History, desabilitado: respondendo, aoTocar: () => setConversas(true) },
          ...acoes.menu,
        ]} />
      ) : null}
      {conversas ? <FolhaDeConversas aoFechar={() => setConversas(false)} /> : null}
    </>
  );
}

/** Recomeçar tira a conversa da tela: pergunta antes, e diz onde ela fica. */
function PerguntaDaConversaNova({ visivel, semAluno, aoCancelar, aoConfirmar }: { visivel: boolean; semAluno?: string; aoCancelar: () => void; aoConfirmar: () => void }) {
  return (
    <PainelConfirmacao visivel={visivel} titulo="Começar outra conversa?" rotuloConfirmar="Começar outra"
      mensagem={`${semAluno ? `Para tirar ${semAluno} do contexto, a conversa recomeça. ` : ''}Esta fica guardada em Conversas, no menu “…”. O que já mudou nos rascunhos continua valendo.`}
      aoCancelar={aoCancelar} aoConfirmar={aoConfirmar} />
  );
}

function Conversa() {
  const { mensagens, enviando } = useAgente()!;
  const { rolarAte } = useRolagem();
  const ultimaId = mensagens.at(-1)?.id;
  // Cada pedido novo, e a resposta dele, aparece a partir do pedido: a resposta longa se lê do começo.
  useEffect(() => {
    if (ultimaId || enviando) rolarAte([ULTIMO_PEDIDO]);
  }, [ultimaId, enviando, rolarAte]);
  if (!mensagens.length && !enviando) return <ComecoDaConversa />;
  const ultimo = enviando ? null : mensagens.filter((m) => m.papel === 'USUARIO').at(-1)?.id;
  return (
    <View role="log" aria-live="polite" aria-label="Conversa com o assistente" style={estilos.mensagens}>
      {mensagens.map((m) => {
        const corpo = m.papel === 'USUARIO' ? <Pedido texto={m.texto} /> : <Resposta mensagem={m} />;
        return m.id === ultimo ? <AlvoDeRolagem key={m.id} chave={ULTIMO_PEDIDO}>{corpo}</AlvoDeRolagem> : <View key={m.id}>{corpo}</View>;
      })}
      {enviando ? (
        <>
          <AlvoDeRolagem chave={ULTIMO_PEDIDO}><Pedido texto={enviando} /></AlvoDeRolagem>
          <Pensando />
        </>
      ) : null}
    </View>
  );
}

function Pensando() {
  const { parar, parando } = useAgente()!;
  return (
    <View style={estilos.pensando}>
      <Fala>
        <View role="status" aria-label="Respondendo" style={estilos.pontos}>{[0, 1, 2].map((i) => <Ponto key={i} ordem={i} />)}</View>
      </Fala>
      <Botao rotulo="Parar" rotuloAcessivel="Parar a resposta" tipo="secundario" tamanho="pequeno" cheio={false} carregando={parando} aoTocar={parar} />
    </View>
  );
}

function Ponto({ ordem }: { ordem: number }) {
  const { cores } = useTema();
  const reduzido = useMovimentoReduzido();
  const brilho = useSharedValue(1);
  useEffect(() => {
    if (reduzido) return undefined;
    brilho.set(withDelay(ordem * 160, withRepeat(withSequence(withTiming(0.3, { duration: 400 }), withTiming(1, { duration: 400 })), -1)));
    return () => {
      cancelAnimation(brilho);
      brilho.set(1);
    };
  }, [reduzido, brilho, ordem]);
  const estilo = useAnimatedStyle(() => ({ opacity: brilho.get() }));
  return <Animated.View style={[estilos.ponto, { backgroundColor: cores.textoSuave }, estilo]} />;
}

function Resposta({ mensagem: m }: { mensagem: MensagemNaTela }) {
  const agente = useAgente()!;
  const [citacao, setCitacao] = useState<CitacaoDoAgente | null>(null);
  const naoSalvos = useItensDaSessao().filter((i) => i.pendente).map((i) => i.id);
  const bloqueio = (planoId: string | null | undefined) => (agente.enviando !== null ? ESPERE : planoId && naoSalvos.includes(planoId) ? EDITOR_SEM_SALVAR : null);
  return (
    <View role="group" aria-label="Resposta do assistente" style={estilos.resposta}>
      <Fala>
        <TextoDaResposta texto={m.texto} aluno={m.aluno ?? null} citacoes={m.citacoes ?? []} aoAbrirCitacao={setCitacao} />
        {m.citacoes?.length ? <FontesDaResposta citacoes={m.citacoes} aoAbrir={setCitacao} /> : null}
        {m.creditos ? <Texto variante="pequeno" style={estilos.gasto}>{creditosDaResposta(m.creditos)}</Texto> : null}
      </Fala>
      {m.proposta ? <CartaoDaProposta proposta={m.proposta} bloqueio={bloqueio(m.proposta.planoId)} /> : null}
      {m.combinado ? <CartaoDoCombinado mensagemId={m.id} combinado={m.combinado} /> : null}
      {m.oferta ? <OfertaDaConversa oferta={m.oferta} motivo={agente.enviando !== null ? ESPERE : naoSalvos.length ? EDITOR_SEM_SALVAR : null} /> : null}
      {m.destino ? <BotaoDoDestino destino={m.destino} /> : null}
      {podeAvaliar(m) ? <AvaliacaoDaResposta mensagemId={m.id} ajudou={m.ajudou} /> : null}
      {citacao ? <FolhaDaCitacao citacao={citacao} aoFechar={() => setCitacao(null)} /> : null}
    </View>
  );
}

/** Um aluno: o botão que leva o pedido à conversa dele. Mais de um (o mesmo nome): a lista, com o que separa um do outro. */
function OfertaDaConversa({ oferta: { alunos, pedido }, motivo }: { oferta: NonNullable<MensagemNaTela['oferta']>; motivo: string | null }) {
  const agente = useAgente()!;
  const hoje = useHojeEmBrasilia();
  // Só o id e o nome seguem: o que distingue é dado pessoal e fica na lista.
  const continuar = ({ id, nome }: { id: string; nome: string }) => agente.enviar(pedido, { id, nome });
  if (alunos.length === 1) {
    return <Botao rotulo={`Continuar na conversa de ${alunos[0].nome}`} tipo="secundario" tamanho="pequeno" cheio={false} desabilitado={!!motivo} motivo={motivo ?? undefined} aoTocar={() => continuar(alunos[0])} />;
  }
  return (
    <View style={estilos.escolhaDoAluno}>
      <Texto variante="bloco" nivel={3}>De qual aluno?</Texto>
      {motivo ? <Texto variante="suave">{motivo}</Texto> : null}
      <View role="list" aria-label="Alunos para escolher" style={estilos.escolhaDoAluno}>
        {alunos.map((a) => <View key={a.id} role="listitem"><ItemDeLista titulo={a.nome} detalhe={distincaoDoAluno(a, hoje)} desabilitado={!!motivo} aoTocar={() => continuar(a)} /></View>)}
      </View>
    </View>
  );
}

/** O Over não faz, a tela faz. A API já conferiu a permissão; aqui some também o que o app não abre (módulo desligado). */
function BotaoDoDestino({ destino }: { destino: DestinoDoAgente }) {
  const { pode, pagamentosHabilitados, vitrineHabilitada, perfilEquipe, soAlunosProprios } = useSessao();
  const irPara = useIrPara();
  const botao = botaoDoDestino(destino, (c) => podeAcessarTela(c, pode, pagamentosHabilitados, !!perfilEquipe?.acessoTotal, vitrineHabilitada, soAlunosProprios));
  return botao ? <Botao rotulo={botao.rotulo} tipo="secundario" tamanho="pequeno" cheio={false} IconeDepois={ArrowRight} aoTocar={() => irPara(botao.href as Href)} /> : null;
}

function Rodape() {
  return <><Contexto /><Avisos /><CampoDoPedido /></>;
}

/** De qual aluno se fala, junto do campo: é o que vai com o próximo pedido. */
function Contexto() {
  const agente = useAgente()!;
  const { cores } = useTema();
  const [perguntar, setPerguntar] = useState(false);
  const { contexto } = agente;
  // Relê a cada resposta. shortcut: mudar a ficha com a conversa aberta só aparece na próxima resposta ou ao reabrir.
  // Releitura que falha não apaga o lembrete: vale o último valor lido do mesmo aluno.
  const ultimaSaude = useRef<{ alunoId: string; bloqueada: boolean } | null>(null);
  const saude = useCarregar(contexto ? `${contexto.id}/${agente.mensagens.length}` : null, async (chave) => {
    const alunoId = chave.split('/')[0];
    try {
      const lida = { alunoId, ...(await saudeDoAlunoNoAgente(alunoId)) };
      ultimaSaude.current = lida;
      return lida;
    } catch (e) {
      if (ultimaSaude.current?.alunoId === alunoId) return ultimaSaude.current;
      throw e;
    }
  });
  const Pessoa = ICONES_DOS_BOTOES.contexto;
  if (!contexto) return null;
  return (
    <>
    <View testID="contexto-do-agente" style={[estilos.contexto, { backgroundColor: cores.superficie2 }]}>
      <Pessoa size={16} color={cores.textoSuave} aria-hidden />
      <Texto variante="suave" cor={cores.texto} numberOfLines={1} style={estilos.flexivel}>Contexto: {contexto.nome}</Texto>
      <IconeBotao Icone={X} compacto rotulo={`Tirar ${contexto.nome} do contexto`} desabilitado={agente.enviando !== null} motivo={ESPERE}
        aoTocar={() => (agente.tirarApagaConversa ? setPerguntar(true) : agente.tirarContexto())} />
      <PerguntaDaConversaNova visivel={perguntar} semAluno={contexto.nome} aoCancelar={() => setPerguntar(false)} aoConfirmar={() => { setPerguntar(false); agente.tirarContexto(); }} />
    </View>
    {saude.dados?.alunoId === contexto.id && saude.dados.bloqueada ? <Alerta tom="atencao" texto="Não escreva dados de saúde deste aluno." /> : null}
    </>
  );
}

/** O que impede ou atrapalha o próximo envio, logo acima do campo. */
function Avisos() {
  const agente = useAgente()!;
  const { falha } = agente;
  const naoSalvos = useItensDaSessao().filter((i) => i.pendente);
  const [salvando, setSalvando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const salvar = async () => {
    setSalvando(true);
    let ok = true;
    for (const i of naoSalvos) ok = (await salvarItemDaPasta(chaveDoItem(i.tipo, i.id))) && ok;
    setFalhou(!ok);
    setSalvando(false);
  };
  return (
    <>
      {falha ? (
        <Alerta tom={falha.incerto ? 'atencao' : 'perigo'} titulo={falha.incerto ? undefined : 'Não consegui responder'} texto={falha.mensagem}>
          {falha.incerto ? <Botao rotulo="Atualizar conversa" tipo="secundario" tamanho="pequeno" cheio={false} carregando={agente.relendo} aoTocar={agente.relerConversa} />
            : falha.repetir && !naoSalvos.length ? <Botao rotulo="Tentar de novo" tipo="secundario" tamanho="pequeno" cheio={false} aoTocar={() => agente.enviar(falha.pedido, falha.para)} /> : null}
        </Alerta>
      ) : null}
      {naoSalvos.length && !agente.enviando ? (
        <Alerta tom="atencao" texto={falhou ? 'Não deu para salvar. Confira o aviso no editor.' : 'O editor tem alterações não salvas, e o assistente só mexe no que está salvo.'}>
          <Botao rotulo="Salvar rascunho" rotuloAcessivel="Salvar rascunho do editor" tipo="secundario" tamanho="pequeno" carregando={salvando} aoTocar={() => void salvar()} />
        </Alerta>
      ) : null}
    </>
  );
}

function CampoDoPedido() {
  const agente = useAgente()!;
  const { cores } = useTema();
  const { offline } = useSessao();
  const { width } = useWindowDimensions();
  const naoSalvos = useItensDaSessao().some((i) => i.pendente);
  const { rascunho } = agente;
  const tamanho = rascunho.trim().length;
  const motivo = offline ? 'Sem internet: o assistente precisa de conexão.'
    : agente.saldo && agente.saldo.disponivelTotal <= 0 ? 'Sem créditos do assistente.'
      : agente.falha?.incerto ? 'Atualize a conversa antes de enviar.'
        : naoSalvos ? 'Salve o rascunho do editor antes de enviar.'
          : tamanho > TEXTO_MAXIMO_DO_PEDIDO ? `Use até ${TEXTO_MAXIMO_DO_PEDIDO} caracteres (o pedido tem ${tamanho}).`
            : null;
  // Ocupado ou vazio também não envia, mas o botão apagado já diz: o motivo vai só ao leitor de tela.
  const parado = motivo ?? (agente.enviando !== null ? ESPERE : tamanho ? null : 'Escreva o pedido.');
  const enviar = () => {
    if (parado) return;
    agente.enviar(rascunho);
    // Na hora, sem a espera do `focarNaConversa`: o botão apagado solta o foco, e um Esc nesse intervalo caía fora da conversa.
    // No celular o foco vai ao corpo, para o teclado não cobrir a resposta.
    if (web) document.getElementById(width >= LARGURA_MENU_LATERAL ? ID_DO_CAMPO : ID_DO_CORPO)?.focus();
  };
  // Enter envia onde há teclado de mesa; Shift+Enter quebra a linha. No celular o Enter do teclado virtual quebra a linha.
  const aoTeclar = web && width >= LARGURA_MENU_LATERAL ? (e: { nativeEvent: { key: string }; preventDefault: () => void }) => {
    const tecla = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean };
    if (tecla.key !== 'Enter' || tecla.shiftKey || tecla.isComposing) return;
    e.preventDefault();
    enviar();
  } : undefined;
  const cinza = coresDoDesabilitado(cores);
  const cheio = coresDoBotaoPrincipal(cores);
  const Seta = ICONES_DOS_BOTOES.enviar;
  return (
    <View style={estilos.envio}>
      <CampoQueCresce nativeID={ID_DO_CAMPO} rotulo="Pedido ao assistente" rotuloOculto className={web ? 'outline-none!' : undefined} valor={rascunho} aoMudar={agente.escrever} linhas={1} maximoDeLinhas={5}
        autoComplete="off" placeholder="Escreva seu pedido…" onKeyPress={aoTeclar}
        acao={(
          <Pressable accessibilityRole="button" accessibilityLabel="Enviar" accessibilityHint={parado ?? undefined} accessibilityState={{ disabled: parado !== null }}
            disabled={parado !== null} onPress={enviar} style={estilos.enviar}>
            {(estado) => (
              <View style={[estilos.discoDeEnviar, { backgroundColor: parado ? cinza.fundo : sobre(estado) ? cheio.fundoAoPassar : cheio.fundo, borderColor: parado ? cinza.borda : cheio.fundo }]}>
                <Seta size={18} color={parado ? cinza.texto : cheio.texto} strokeWidth={2.5} />
              </View>
            )}
          </Pressable>
        )} />
      <Texto variante="pequeno" aria-live="polite">{motivo ?? `O ${NOME_DO_AGENTE} pode errar. Confira antes de publicar.`}</Texto>
    </View>
  );
}

/** A força só desta conversa, no topo: vale do próximo pedido em diante. */
function ForcaDaConversa() {
  const { forca, escolherForca, enviando } = useAgente()!;
  const [menu, setMenu] = useState(false);
  if (!forca) return null;
  const rotulo = rotuloDaForca(forca);
  return (
    <View style={estilos.forca}>
      <Botao rotulo={rotulo} rotuloAcessivel={`Força desta conversa: ${rotulo}. Trocar`} tipo="secundario" tamanho="pequeno" cheio={false} Icone={ICONES_DA_FORCA[forca]} IconeDepois={ChevronDown}
        desabilitado={enviando !== null} aoTocar={() => setMenu(true)} />
      {menu ? (
        <FolhaDeAcoes titulo="Força desta conversa" aoFechar={() => setMenu(false)} acoes={FORCAS_DO_OVER.map((f) => ({
          rotulo: f.valor === forca ? `${f.rotulo} (em uso)` : f.rotulo, detalhe: `${f.descricao}. ${f.gasto}.`, Icone: ICONES_DA_FORCA[f.valor], aoTocar: () => escolherForca(f.valor),
        }))} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  forca: { flexShrink: 0 },
  gasto: { alignSelf: 'flex-end' },
  escolhaDoAluno: { gap: espaco(1) },
  janela: { position: 'absolute', borderRadius: RAIO, overflow: 'hidden' },
  coluna: { width: LARGURA_DA_COLUNA, flexShrink: 0 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingLeft: espaco(2), paddingRight: espaco(0.5), borderBottomWidth: 1, minHeight: ALVO_TOQUE + espaco(1) },
  nome: { flexShrink: 1, minWidth: 0 },
  flexivel: { flex: 1, minWidth: 0 },
  acoes: { flexDirection: 'row', alignItems: 'center' },
  creditos: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  faixa: { paddingLeft: espaco(1), paddingRight: espaco(0.5), borderBottomWidth: 1 },
  conteudo: { flexGrow: 1, padding: espaco(2) },
  corpo: { flexGrow: 1 },
  rodape: { borderTopWidth: 1, padding: espaco(2), gap: espaco(1.5) },
  rodapeDaFolha: { flexGrow: 1, flexShrink: 1, flexBasis: '100%', gap: espaco(1.5) },
  contexto: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderRadius: RAIO_CONTROLE, paddingLeft: espaco(1.5) },
  mensagens: { gap: espaco(3) },
  pensando: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  pontos: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), minHeight: 22 },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  resposta: { gap: espaco(1.5) },
  envio: { gap: espaco(1) },
  // Embaixo quando o campo cresce, junto da última linha.
  enviar: { width: ALVO_TOQUE, height: ALVO_TOQUE, marginTop: 'auto', alignItems: 'center', justifyContent: 'center' },
  discoDeEnviar: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
