import { MessageSquarePlus, SendHorizontal, UserRound, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { sugestoes, TEXTO_MAXIMO_DO_PEDIDO, type MensagemNaTela } from '../../dominio/agente';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_MENU_LATERAL, LINHA_DA_FAIXA, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { Botao } from '../../ui/Botao';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { RolagemComTopo, useRolagem } from '../../ui/RolagemComTopo';
import { Texto } from '../../ui/Texto';
import { TextoFormatado } from '../../ui/TextoFormatado';
import { chaveDoItem, useItensDaSessao } from '../plano/sessaoDaPasta';
import { salvarItemDaPasta } from '../plano/usePlanoEditor';
import { useAgente, useIdentidadeDoAgente } from './agente';
import { AnelDeCreditosIa } from './AnelDeCreditosIa';
import { AvatarDoAgente } from './AvatarDoAgente';
import { CartaoAlteracaoRascunho } from './CartaoAlteracaoRascunho';

/** Largura da coluna ao lado do conteúdo (plano do assistente, passo 4). */
const LARGURA_DA_COLUNA = 400;
const ULTIMO_PEDIDO = 'ultimo-pedido';
const ID_DO_CAMPO = 'pedido-ao-assistente';
const ESPERE = 'Espere a resposta chegar.';
const web = Platform.OS === 'web';

/** Web: o `CampoQueCresce` usa a própria `ref`; no celular o foco fica com quem tocou no campo. */
const focarCampo = () => { if (web) document.getElementById(ID_DO_CAMPO)?.focus(); };

/** Janela larga: a conversa numa coluna fixa à direita, sem tampar a ficha nem o editor. Não é diálogo: o foco circula pela página. */
export function ColunaDoAgente() {
  const { cores, bordas } = useTema();
  const agente = useAgente()!;
  const identidade = useIdentidadeDoAgente();
  // O foco vai ao campo ao abrir e volta a quem abriu ao fechar.
  useEffect(() => {
    if (!web) return undefined;
    const quemAbriu = document.activeElement as HTMLElement | null;
    focarCampo();
    return () => { if (quemAbriu?.isConnected) quemAbriu.focus(); };
  }, []);
  return (
    <View role="complementary" aria-label={`Assistente ${identidade.nome}`} style={[estilos.coluna, { backgroundColor: cores.superficie, borderColor: cores.divisor, borderLeftWidth: bordas.bloco }]}>
      <View style={[estilos.topo, { backgroundColor: cores.superficie3, borderBottomColor: cores.bordaCampo }]}>
        <AvatarDoAgente identidade={identidade} tamanho={32} trabalhando={agente.enviando !== null} />
        <Texto variante="bloco" nivel={2} numberOfLines={1} style={estilos.flexivel}>{identidade.nome}</Texto>
        <NovaConversa />
        <IconeBotao Icone={X} rotulo="Fechar assistente" moldura aoTocar={agente.fechar} />
      </View>
      <View style={[estilos.faixa, { borderBottomColor: cores.divisor }]}><TopoDaConversa /></View>
      <RolagemComTopo preencher contentContainerStyle={estilos.conteudo}><Conversa /></RolagemComTopo>
      <View style={[estilos.rodape, { borderTopColor: cores.divisor }]}><Avisos /><CampoDoPedido /></View>
    </View>
  );
}

/** Janela menor e celular: a mesma conversa na folha (lateral no tablet, tela cheia no celular). */
export function FolhaDoAgente() {
  const agente = useAgente()!;
  const identidade = useIdentidadeDoAgente();
  return (
    <Folha visivel lateral telaCheiaNoCelular titulo={identidade.nome} iconeDoTitulo={<AvatarDoAgente identidade={identidade} tamanho={32} trabalhando={agente.enviando !== null} />}
      aoFechar={agente.fechar} acaoNoTopo={<NovaConversa />} faixa={<TopoDaConversa />}
      rodape={<View style={estilos.rodapeDaFolha}><Avisos /><CampoDoPedido /></View>}>
      <Conversa />
    </Folha>
  );
}

/** Recomeçar tira a conversa da tela para sempre: pergunta antes. Sem mensagens não há o que recomeçar. */
function NovaConversa() {
  const agente = useAgente()!;
  const [perguntar, setPerguntar] = useState(false);
  if (!agente.mensagens.length) return null;
  return (
    <>
      <IconeBotao Icone={MessageSquarePlus} rotulo="Nova conversa" moldura desabilitado={agente.enviando !== null} motivo={ESPERE} aoTocar={() => setPerguntar(true)} />
      <PerguntaDaConversaNova visivel={perguntar} aoCancelar={() => setPerguntar(false)} aoConfirmar={() => { setPerguntar(false); agente.novaConversa(); }} />
    </>
  );
}

function PerguntaDaConversaNova({ visivel, semAluno, aoCancelar, aoConfirmar }: { visivel: boolean; semAluno?: string; aoCancelar: () => void; aoConfirmar: () => void }) {
  return (
    <PainelConfirmacao visivel={visivel} titulo="Começar outra conversa?" rotuloConfirmar="Começar outra"
      mensagem={`${semAluno ? `Para tirar ${semAluno} do contexto, a conversa recomeça. ` : ''}As mensagens e os botões Desfazer daqui somem. O que já mudou nos rascunhos continua valendo.`}
      aoCancelar={aoCancelar} aoConfirmar={aoConfirmar} />
  );
}

function TopoDaConversa() {
  const agente = useAgente()!;
  const { cores } = useTema();
  const [perguntar, setPerguntar] = useState(false);
  const { saldo, contexto } = agente;
  return (
    <View style={estilos.topoDaConversa}>
      {saldo ? <AnelDeCreditosIa saldo={saldo} />
        : agente.erroDoSaldo ? <MensagemErro texto={`Não deu para ver os créditos. ${textoDoErro(agente.erroDoSaldo)}`} erro={agente.erroDoSaldo} tentarDeNovo={agente.relerSaldo} />
          : <View style={estilos.esperaDosCreditos}><Texto variante="pequeno">Conferindo os créditos…</Texto></View>}
      {contexto ? (
        <View testID="contexto-do-agente" style={[estilos.contexto, { backgroundColor: cores.superficie2 }]}>
          <UserRound size={16} color={cores.textoSuave} aria-hidden />
          <Texto variante="suave" cor={cores.texto} numberOfLines={1} style={estilos.flexivel}>Contexto: {contexto.nome}</Texto>
          <IconeBotao Icone={X} compacto rotulo={`Tirar ${contexto.nome} do contexto`} desabilitado={agente.enviando !== null} motivo={ESPERE}
            aoTocar={() => (agente.tirarApagaConversa ? setPerguntar(true) : agente.tirarContexto())} />
        </View>
      ) : null}
      <PerguntaDaConversaNova visivel={perguntar} semAluno={contexto?.nome} aoCancelar={() => setPerguntar(false)} aoConfirmar={() => { setPerguntar(false); agente.tirarContexto(); }} />
    </View>
  );
}

function Conversa() {
  const { mensagens, enviando } = useAgente()!;
  const { rolarAte } = useRolagem();
  // Cada pedido novo, e a resposta dele, aparece a partir do pedido: a resposta longa se lê do começo.
  useEffect(() => {
    if (mensagens.length || enviando) rolarAte([ULTIMO_PEDIDO]);
  }, [mensagens.length, enviando, rolarAte]);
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
          <Trabalhando />
        </>
      ) : null}
    </View>
  );
}

function Pedido({ texto }: { texto: string }) {
  const { cores } = useTema();
  return (
    <View role="group" aria-label="Seu pedido" style={[estilos.pedido, { backgroundColor: cores.superficie3 }]}><Texto>{texto}</Texto></View>
  );
}

function Trabalhando() {
  const identidade = useIdentidadeDoAgente();
  return (
    <View style={estilos.trabalhando}>
      <AvatarDoAgente identidade={identidade} tamanho={24} trabalhando />
      <Texto variante="suave">Trabalhando no pedido…</Texto>
    </View>
  );
}

function Resposta({ mensagem: m }: { mensagem: MensagemNaTela }) {
  const agente = useAgente()!;
  const { cores } = useTema();
  const naoSalvos = useItensDaSessao().filter((i) => i.pendente).map((i) => i.id);
  // Com mais de uma alteração não dá para saber de qual plano é cada passo: os nomes ficam numa lista só.
  const passos = m.alteracoes.length === 1 ? [] : m.etapas;
  const preferencia = m.preferencia;
  return (
    <View role="group" aria-label="Resposta do assistente" style={estilos.resposta}>
      <TextoFormatado texto={m.texto} />
      {passos.length ? <View role="list" style={estilos.passos}>{passos.map((e, i) => <Texto key={i} role="listitem" variante="suave">• {e}</Texto>)}</View> : null}
      {m.alteracoes.map((a) => (
        <CartaoAlteracaoRascunho key={a.id} mensagem={m} alteracao={a}
          bloqueio={agente.enviando !== null ? ESPERE : naoSalvos.includes(a.planoId) ? 'Salve ou descarte o que você mudou no editor.' : null} />
      ))}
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

/** Conversa vazia: o que ele faz e pedidos prontos (só enchem o campo; quem envia é a pessoa). */
function Comeco() {
  const { contexto, escrever } = useAgente()!;
  const { pode } = useSessao();
  return (
    <View style={estilos.comeco}>
      <Texto variante="bloco" nivel={3}>{contexto ? `O que fazer com ${contexto.nome}?` : 'O que você precisa?'}</Texto>
      <Texto variante="suave">
        {contexto ? 'O assistente consulta o treino e a dieta e muda só o rascunho. O aluno só vê o que você publicar.'
          : 'Diga o nome do aluno ou abra a ficha, o treino ou a dieta dele. O assistente muda só o rascunho: o aluno só vê o que você publicar.'}
      </Texto>
      <View style={estilos.sugestoes}>
        {sugestoes(contexto, pode).map((s) => <Botao key={s} rotulo={s} tipo="secundario" aoTocar={() => { escrever(s); focarCampo(); }} />)}
      </View>
    </View>
  );
}

/** O que impede ou atrapalha o próximo envio, logo acima do campo. */
function Avisos() {
  const agente = useAgente()!;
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
      {agente.falha ? (
        <Alerta tom={agente.falha.incerto ? 'atencao' : 'perigo'} texto={agente.falha.mensagem}>
          {agente.falha.incerto ? <Botao rotulo="Atualizar conversa" tipo="secundario" tamanho="pequeno" carregando={agente.relendo} aoTocar={agente.relerConversa} /> : null}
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
  const enviar = () => {
    if (motivo || agente.enviando) return;
    if (tamanho) agente.enviar(rascunho);
    focarCampo();
  };
  // Enter envia onde há teclado de mesa; Shift+Enter quebra a linha. No celular o Enter do teclado virtual quebra a linha.
  const aoTeclar = web && width >= LARGURA_MENU_LATERAL ? (e: { nativeEvent: { key: string }; preventDefault: () => void }) => {
    const tecla = e.nativeEvent as { key: string; shiftKey?: boolean; isComposing?: boolean };
    if (tecla.key !== 'Enter' || tecla.shiftKey || tecla.isComposing) return;
    e.preventDefault();
    enviar();
  } : undefined;
  return (
    <View style={estilos.envio}>
      <View style={estilos.linhaDoEnvio}>
        <View style={estilos.flexivel}>
          <CampoQueCresce nativeID={ID_DO_CAMPO} rotulo="Pedido ao assistente" rotuloAcessivel="Pedido ao assistente" rotuloOculto valor={rascunho} aoMudar={agente.escrever} linhas={1} maximoDeLinhas={6}
            placeholder="Escreva seu pedido…" onKeyPress={aoTeclar} />
        </View>
        <Botao rotulo="Enviar" Icone={SendHorizontal} cheio={false} carregando={agente.enviando !== null} desabilitado={motivo !== null} aoTocar={enviar} />
      </View>
      <Texto variante="pequeno" aria-live="polite">{motivo ?? 'O assistente pode errar: confira o rascunho antes de publicar.'}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { width: LARGURA_DA_COLUNA, flexShrink: 0 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingLeft: espaco(2), paddingRight: espaco(1), paddingVertical: espaco(1), borderBottomWidth: LINHA_DA_FAIXA, minHeight: ALVO_TOQUE + espaco(2) },
  flexivel: { flex: 1, minWidth: 0 },
  faixa: { paddingHorizontal: espaco(2), paddingVertical: espaco(1.5), borderBottomWidth: 1 },
  conteudo: { padding: espaco(2) },
  rodape: { borderTopWidth: 1, padding: espaco(2), gap: espaco(1.5) },
  rodapeDaFolha: { flexGrow: 1, flexShrink: 1, flexBasis: '100%', gap: espaco(1.5) },
  topoDaConversa: { gap: espaco(1), flexGrow: 1 },
  // A altura do anel com os dois textos, para nada pular quando ele chega.
  esperaDosCreditos: { minHeight: 39, justifyContent: 'center' },
  contexto: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderRadius: RAIO_CONTROLE, paddingLeft: espaco(1.5) },
  mensagens: { gap: espaco(3) },
  pedido: { alignSelf: 'flex-end', maxWidth: '88%', borderRadius: RAIO, paddingHorizontal: espaco(2), paddingVertical: espaco(1.25) },
  trabalhando: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.25) },
  resposta: { gap: espaco(1.5) },
  passos: { gap: espaco(0.5) },
  preferencia: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderWidth: 1, borderRadius: RAIO, paddingVertical: espaco(1), paddingHorizontal: espaco(2) },
  comeco: { gap: espaco(1) },
  sugestoes: { gap: espaco(1), marginTop: espaco(1), alignItems: 'flex-start' },
  envio: { gap: espaco(1) },
  linhaDoEnvio: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1) },
});
