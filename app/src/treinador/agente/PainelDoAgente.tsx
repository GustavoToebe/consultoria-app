import { usePathname } from 'expo-router';
import { ArrowUp, CircleCheck, Ellipsis, History, Maximize2, MessageSquarePlus, Minimize2, Minus, Pencil, ShieldCheck, UserRound, X } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { hojeEmBrasilia } from '../../dominio/agendaPresencial';
import { comArtigo, contextoDaRota, creditosParaTela, modoDaConversa, passosForaDosCartoes, sugestoes, TEXTO_MAXIMO_DO_PEDIDO, type MensagemNaTela } from '../../dominio/agente';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, coresDoBotaoPrincipal, espaco, LARGURA_MENU_LATERAL, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { AnelProgresso } from '../../ui/AnelProgresso';
import { elementoDaWeb } from '../../ui/Balao';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Botao } from '../../ui/Botao';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { coresDoDesabilitado } from '../../ui/desabilitado';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Alerta } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { useFestaAgora } from '../../ui/EnfeitesDaFesta';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { RolagemComTopo, useRolagem } from '../../ui/RolagemComTopo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { chaveDoItem, useItensDaSessao } from '../plano/sessaoDaPasta';
import { salvarItemDaPasta } from '../plano/usePlanoEditor';
import { useAcoesDoBalao, useAgente, useIdentidadeDoAgente } from './agente';
import { CartaoAcaoSensivel } from './CartaoAcaoSensivel';
import { CartaoAlteracaoRascunho } from './CartaoAlteracaoRascunho';
import { CartaoPublicacao } from './CartaoPublicacao';
import { FolhaDeConversas } from './FolhaDeConversas';
import { usePreferenciasDoBalao } from './preferenciasDoBalao';
import { SimboloDoOver } from './SimboloDoOver';
import { TextoDaResposta } from './TextoDaResposta';

/** Largura da conversa expandida, ao lado do conteúdo (plano do assistente, passo 4). */
const LARGURA_DA_COLUNA = 400;
const ULTIMO_PEDIDO = 'ultimo-pedido';
const ID_DO_CAMPO = 'pedido-ao-assistente';
const ESPERE = 'Espere a resposta chegar.';
const PROMESSAS = [{ icone: Pencil, texto: 'Treino e dieta mudam só no rascunho' }, { icone: CircleCheck, texto: 'Quem publica é você' },
  { icone: ShieldCheck, texto: 'Cobrança, exclusão e acesso: só com duas confirmações suas' }];
const web = Platform.OS === 'web';

/** Web: o `CampoQueCresce` usa a própria `ref`; no celular o foco fica com quem tocou no campo. */
const focarCampo = () => { if (web) document.getElementById(ID_DO_CAMPO)?.focus(); };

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
  const { nome } = useIdentidadeDoAgente();
  const caixa = useRef<View>(null);
  const fechar = useRef(agente.fechar);
  useEffect(() => { fechar.current = agente.fechar; });
  useEffect(() => {
    if (!web) {
      const voltar = BackHandler.addEventListener('hardwareBackPress', () => { fechar.current(); return true; });
      return () => voltar.remove();
    }
    focarCampo();
    // Esc com o foco na conversa. No nó, e não no `document`: a dica e a janela abertas por cima tratam o Esc delas antes.
    const no = elementoDaWeb(caixa.current);
    const aoTeclar = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.isComposing) fechar.current(); };
    no?.addEventListener('keydown', aoTeclar);
    return () => no?.removeEventListener('keydown', aoTeclar);
  }, []);
  return (
    <View ref={caixa} role={papel} aria-label={`Assistente ${nome}`} tabIndex={web ? -1 : undefined} testID="conversa-do-assistente" style={estilo}>
      <View style={[estilos.topo, { borderBottomColor: cores.divisor }]}>
        <SimboloDoOver tamanho={28} />
        <Texto variante="bloco" nivel={2} numberOfLines={1} style={estilos.nome}>{nome}</Texto>
        <Creditos />
        <View style={estilos.flexivel} />
        <View style={estilos.acoes}>
          <AcoesDoTopo />
          <IconeBotao Icone={Minus} rotulo="Minimizar conversa" dica="Minimizar" aoTocar={agente.fechar} />
        </View>
      </View>
      <RolagemComTopo preencher contentContainerStyle={estilos.conteudo}><Conversa /></RolagemComTopo>
      <View style={[estilos.rodape, { borderTopColor: cores.divisor }]}><Rodape /></View>
    </View>
  );
}

/** Celular (tela cheia, com o campo acima do teclado) e tablet com a conversa expandida: a mesma conversa na folha. */
export function FolhaDoAgente() {
  const agente = useAgente()!;
  const { nome } = useIdentidadeDoAgente();
  return (
    <Folha visivel lateral telaCheiaNoCelular titulo={nome} iconeDoTitulo={<SimboloDoOver tamanho={28} />} aoFechar={agente.fechar}
      acaoNoTopo={<View style={estilos.acoes}><Creditos /><AcoesDoTopo /></View>} rodape={<View style={estilos.rodapeDaFolha}><Rodape /></View>}>
      <Conversa />
    </Folha>
  );
}

/** O anel do que resta, sempre à vista e sem número (o nome do botão diz); o clique abre de quanto e quando renova. */
function Creditos() {
  const { cores } = useTema();
  const { saldo, erroDoSaldo, relerSaldo } = useAgente()!;
  const t = saldo ? creditosParaTela(saldo, hojeEmBrasilia()) : null;
  const texto = t ? `${t.resumo}. ${t.detalhe}` : erroDoSaldo ? `Não deu para ver os créditos. ${textoDoErro(erroDoSaldo)}` : 'Conferindo os créditos…';
  const zerado = t?.fracao === 0;
  const trilho = zerado ? cores.perigo : t ? cores.borda : cores.bordaCampo;
  return (
    <DicaDeTexto rotulo={t ? `Créditos: ${t.numero}` : 'Créditos'} titulo="Créditos" texto={texto} testID="detalhe-dos-creditos" estiloDoAlvo={estilos.creditos}
      aoMudar={(abriu) => { if (abriu && !saldo && erroDoSaldo) relerSaldo(); }}
      desenhoDoMeio={t ? <BarraProgresso feitas={t.fracao} total={1} cor={cores[t.tom]} trilho={cores.borda} rotulo="Créditos" valorEmTexto={t.resumo} /> : undefined}
      desenho={(estado) => (
        <View aria-hidden style={[estilos.creditos, { backgroundColor: estado.sobre || estado.aberto ? cores.sobreNaFaixa : 'transparent' }]}>
          <AnelProgresso proporcao={t?.fracao ?? 0} rotulo="Créditos" tamanho={22} espessura={zerado ? 1.5 : 3} cor={t ? cores[t.tom] : trilho} trilho={trilho} />
        </View>
      )} />
  );
}

/** Conversa nova, o menu (conversas anteriores e o balão) e o tamanho. */
function AcoesDoTopo() {
  const agente = useAgente()!;
  const { nome } = useIdentidadeDoAgente();
  const { width, height } = useWindowDimensions();
  const { preferencias, mudar } = usePreferenciasDoBalao();
  const acoes = useAcoesDoBalao();
  const [perguntar, setPerguntar] = useState(false);
  const [menu, setMenu] = useState(false);
  const [conversas, setConversas] = useState(false);
  const respondendo = agente.enviando !== null;
  const expandida = !!preferencias?.expandida;
  // Só onde muda alguma coisa: no celular a conversa já ocupa a tela.
  const temTamanho = modoDaConversa({ largura: width, altura: height }, !expandida) !== agente.modo;
  return (
    <>
      {agente.mensagens.length ? (
        <IconeBotao Icone={MessageSquarePlus} rotulo="Nova conversa" dica="Nova conversa" desabilitado={agente.enviando !== null} motivo={ESPERE} aoTocar={() => setPerguntar(true)} />
      ) : null}
      <IconeBotao Icone={Ellipsis} rotulo="Mais opções do assistente" aoTocar={() => setMenu(true)} />
      {temTamanho ? (
        <IconeBotao Icone={expandida ? Minimize2 : Maximize2} rotulo={expandida ? 'Recolher conversa' : 'Expandir conversa'} dica={expandida ? 'Recolher' : 'Expandir'}
          aoTocar={() => mudar({ expandida: !expandida })} />
      ) : null}
      <PerguntaDaConversaNova visivel={perguntar} aoCancelar={() => setPerguntar(false)} aoConfirmar={() => { setPerguntar(false); agente.novaConversa(); }} />
      {menu ? (
        <FolhaDeAcoes titulo={nome} aoFechar={() => setMenu(false)} acoes={[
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
  if (!mensagens.length && !enviando) return <Comeco />;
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

function Pedido({ texto }: { texto: string }) {
  const { cores } = useTema();
  return (
    <View role="group" aria-label="Seu pedido" style={[estilos.balao, estilos.pedido, { backgroundColor: cores.superficie3 }]}><Texto>{texto}</Texto></View>
  );
}

/** Uma fala dele: o símbolo ao lado e o texto num balão. */
function Fala({ children }: { children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={estilos.fala}>
      <View style={estilos.simboloDaFala}><SimboloDoOver tamanho={20} /></View>
      <View style={[estilos.balao, { backgroundColor: cores.superficie2 }]}>{children}</View>
    </View>
  );
}

function Pensando() {
  const { parar } = useAgente()!;
  return (
    <View style={estilos.pensando}>
      <Fala>
        <View role="status" aria-label="Respondendo" style={estilos.pontos}>{[0, 1, 2].map((i) => <Ponto key={i} ordem={i} />)}</View>
      </Fala>
      <Botao rotulo="Parar" rotuloAcessivel="Parar de esperar a resposta" tipo="secundario" tamanho="pequeno" cheio={false} aoTocar={parar} />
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
  const { cores } = useTema();
  const naoSalvos = useItensDaSessao().filter((i) => i.pendente).map((i) => i.id);
  const bloqueio = (planoId: string) => (agente.enviando !== null ? ESPERE : naoSalvos.includes(planoId) ? 'Salve ou descarte o que você mudou no editor.' : null);
  // Com mais de uma alteração não dá para saber de qual plano é cada passo: os nomes ficam numa lista só.
  const passos = passosForaDosCartoes(m);
  const preferencia = m.preferencia;
  return (
    <View role="group" aria-label="Resposta do assistente" style={estilos.resposta}>
      <Fala>
        <TextoDaResposta texto={m.texto} aluno={m.aluno ?? null} />
        {passos.length ? <View role="list" style={estilos.passos}>{passos.map((e, i) => <Texto key={i} role="listitem" variante="suave">• {e}</Texto>)}</View> : null}
      </Fala>
      {m.alteracoes.map((a) => (
        <CartaoAlteracaoRascunho key={a.id} mensagem={m} alteracao={a} bloqueio={bloqueio(a.planoId)} />
      ))}
      {m.publicacoes.map((p) => <CartaoPublicacao key={p.planoId} mensagem={m} publicacao={p} bloqueio={bloqueio(p.planoId)} />)}
      {m.acoes.map((a) => <CartaoAcaoSensivel key={a.id} acao={a} />)}
      {preferencia ? (
        <View style={[estilos.preferencia, { borderColor: cores.divisor }]}>
          <View style={estilos.flexivel}>
            <Texto variante="pequeno">{preferencia.desfeita ? 'Preferência apagada' : 'Preferência guardada para a consultoria'}</Texto>
            <Texto cor={preferencia.desfeita ? 'suave' : undefined}>{preferencia.texto}</Texto>
          </View>
          {preferencia.desfeita ? null : (
            <Botao rotulo="Desfazer" rotuloAcessivel="Desfazer preferência guardada" tipo="secundario" tamanho="pequeno" aoTocar={() => agente.esquecerPreferencia(m.id, preferencia.id)} />
          )}
        </View>
      ) : null}
    </View>
  );
}

/** Conversa vazia: pedidos prontos pela tela aberta (só enchem o campo; quem envia é a pessoa) e o que ele não faz sozinho. */
function Comeco() {
  const { contexto, escrever } = useAgente()!;
  const { pode } = useSessao();
  const rota = contextoDaRota(usePathname());
  const festa = useFestaAgora();
  return (
    <View style={[estilos.comeco, festa && estilos.lugarDoChapeu]}>
      <SimboloDoOver tamanho={56} />
      <Texto variante="bloco" nivel={3}>{contexto ? `O que fazer com ${contexto.nome}?` : 'Oi! O que você precisa?'}</Texto>
      <View style={estilos.sugestoes}>
        {sugestoes(contexto, rota && 'tipo' in rota ? rota.tipo : null, pode).map((s) => (
          <Botao key={s.rotulo} rotulo={s.rotulo} tipo="secundario" cheio={false} aoTocar={() => { escrever(s.pedido); focarCampo(); }} />
        ))}
      </View>
      <ListaComIcones itens={PROMESSAS} />
    </View>
  );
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
  if (!contexto) return null;
  return (
    <View testID="contexto-do-agente" style={[estilos.contexto, { backgroundColor: cores.superficie2 }]}>
      <UserRound size={16} color={cores.textoSuave} aria-hidden />
      <Texto variante="suave" cor={cores.texto} numberOfLines={1} style={estilos.flexivel}>Contexto: {contexto.nome}</Texto>
      <IconeBotao Icone={X} compacto rotulo={`Tirar ${contexto.nome} do contexto`} desabilitado={agente.enviando !== null} motivo={ESPERE}
        aoTocar={() => (agente.tirarApagaConversa ? setPerguntar(true) : agente.tirarContexto())} />
      <PerguntaDaConversaNova visivel={perguntar} semAluno={contexto.nome} aoCancelar={() => setPerguntar(false)} aoConfirmar={() => { setPerguntar(false); agente.tirarContexto(); }} />
    </View>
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
            : falha.repetir && !naoSalvos.length ? <Botao rotulo="Tentar de novo" tipo="secundario" tamanho="pequeno" cheio={false} aoTocar={() => agente.enviar(falha.pedido)} /> : null}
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
  const { nome } = useIdentidadeDoAgente();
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
    focarCampo();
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
  const quem = comArtigo(nome);
  return (
    <View style={estilos.envio}>
      <CampoQueCresce nativeID={ID_DO_CAMPO} rotulo="Pedido ao assistente" rotuloOculto className={web ? 'outline-none!' : undefined} valor={rascunho} aoMudar={agente.escrever} linhas={1} maximoDeLinhas={5}
        autoComplete="off" placeholder="Escreva seu pedido…" onKeyPress={aoTeclar}
        acao={(
          <Pressable accessibilityRole="button" accessibilityLabel="Enviar" accessibilityHint={parado ?? undefined} accessibilityState={{ disabled: parado !== null }}
            disabled={parado !== null} onPress={enviar} style={estilos.enviar}>
            {(estado) => (
              <View style={[estilos.discoDeEnviar, { backgroundColor: parado ? cinza.fundo : sobre(estado) ? cheio.fundoAoPassar : cheio.fundo, borderColor: parado ? cinza.borda : cheio.fundo }]}>
                <ArrowUp size={18} color={parado ? cinza.texto : cheio.texto} strokeWidth={2.5} />
              </View>
            )}
          </Pressable>
        )} />
      <Texto variante="pequeno" aria-live="polite">{motivo ?? `${quem[0].toUpperCase()}${quem.slice(1)} pode errar. Confira antes de publicar.`}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  janela: { position: 'absolute', borderRadius: RAIO, overflow: 'hidden' },
  coluna: { width: LARGURA_DA_COLUNA, flexShrink: 0 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingLeft: espaco(2), paddingRight: espaco(0.5), borderBottomWidth: 1, minHeight: ALVO_TOQUE + espaco(1) },
  nome: { flexShrink: 1, minWidth: 0 },
  flexivel: { flex: 1, minWidth: 0 },
  acoes: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  creditos: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  conteudo: { padding: espaco(2) },
  rodape: { borderTopWidth: 1, padding: espaco(2), gap: espaco(1.5) },
  rodapeDaFolha: { flexGrow: 1, flexShrink: 1, flexBasis: '100%', gap: espaco(1.5) },
  contexto: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderRadius: RAIO_CONTROLE, paddingLeft: espaco(1.5) },
  mensagens: { gap: espaco(3) },
  balao: { flexShrink: 1, minWidth: 0, borderRadius: RAIO, paddingHorizontal: espaco(2), paddingVertical: espaco(1.25), gap: espaco(1.5) },
  pedido: { alignSelf: 'flex-end', maxWidth: '85%' },
  fala: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1), maxWidth: '85%' },
  // O centro do símbolo na primeira linha do texto.
  simboloDaFala: { paddingTop: espaco(1.25) },
  pensando: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  pontos: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), minHeight: 22 },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  resposta: { gap: espaco(1.5) },
  passos: { gap: espaco(0.5) },
  preferencia: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderWidth: 1, borderRadius: RAIO, paddingVertical: espaco(1), paddingHorizontal: espaco(2) },
  comeco: { gap: espaco(2), alignItems: 'flex-start' },
  // O gorro e o chapéu do símbolo sobem além dele: sem encostar na linha do topo.
  lugarDoChapeu: { paddingTop: espaco(1) },
  sugestoes: { gap: espaco(1), alignItems: 'flex-start' },
  envio: { gap: espaco(1) },
  // Embaixo quando o campo cresce, junto da última linha.
  enviar: { width: ALVO_TOQUE, height: ALVO_TOQUE, marginTop: 'auto', alignItems: 'center', justifyContent: 'center' },
  discoDeEnviar: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
