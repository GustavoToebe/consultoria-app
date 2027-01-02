import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { ArrowDown, ArrowUp, CalendarPlus, Eye, EyeOff, RefreshCw, ShieldCheck, Unplug } from 'lucide-react-native';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';

import {
  autorizarGoogleAgenda, conectarGoogleAgenda, desconectarGoogleAgenda, listarMudancasGoogleAgenda, obterGoogleAgenda, registrarRecusaGoogleAgenda, salvarPreferenciasGoogleAgenda,
  sincronizarGoogleAgenda,
} from '../../api/rotas';
import type { ConexaoGoogleAgenda, RecusaGoogleAgenda } from '../../api/tipos';
import { diaCurtoEmBrasilia, instanteRelativo } from '../../dominio/datasRelativas';
import { cartaoDaSituacao, estaLigada, outrasLigadas, retornoDoGoogle } from '../../dominio/googleAgenda';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { esquecerDaSessao, useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { Cartao } from '../../ui/Cartao';
import { ColunasLivres } from '../../ui/ColunasLivres';
import { EsperaDeConexao } from '../../ui/EsperaDeConexao';
import { codigoApi, errosPorCampo, textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { InterruptorComMotivo } from '../../ui/InterruptorComMotivo';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Tela, useFaixaMedidaDaTela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { CartaoDaMudanca } from './CartaoDaMudanca';
import { CartaoDasOutrasAgendas, type FalhaDaOpcao } from './CartaoDasOutrasAgendas';
import { esquecerQuePararam, marcarOutras, tirarIda } from './outrasAgendas';
import { AbrirNoGoogle, AvisoComCodigo } from './PecasDoGoogle';
import { CHAVE_DA_CONEXAO, guardarConexao } from './useGoogle';

const ICONE_DO_GOOGLE_AGENDA = require('../../../assets/google/google-agenda.svg') as number;
/** Quanto "Agenda conectada" fica antes de a tela abrir. */
const PRONTO_MS = 600;

/** O que não deu certo ao conectar, fica na tela até a próxima tentativa (com o código para o suporte, se a API deu um). */
type Problema = Omit<RecusaGoogleAgenda, 'codigo' | 'oQueFazer'> & { codigo: string | null; oQueFazer?: string };
const problemaDoErro = (e: unknown): Problema => ({ mensagem: textoDoErro(e), codigo: errosPorCampo(e).codigoDeSuporte ?? null });
/**
 * O retorno do Google não diz qual das duas permissões falhou. Com a conta em pé só pode ter sido a de "Ver meus outros
 * compromissos", e o `motivo` (código da API ou o do Google) escolhe o texto do cartão dela.
 */
type ProblemaDoRetorno = Problema & { motivo: string | null };

/**
 * A conta do Google do próprio membro (`docs/planos/google-agenda.md`, imagem 4 do pedido): a situação e a última
 * sincronização, o que vai, volta e nunca vai, a opção do título e o que mudou no Google. É também o retorno da autorização:
 * o Google volta para cá com `?code=&state=` (ou `?error=`), tratado uma vez, com a sessão. Conectar só na web (o retorno é um
 * endereço web); no celular a tela mostra a situação e desconecta. Chave desligada no servidor: a tela não existe. Sem o menu
 * lateral há a seta de voltar (a tela também abre pela linha da Agenda).
 */
export function TelaGoogleAgenda() {
  const { googleAgendaHabilitado } = useSessao();
  const { width } = useWindowDimensions();
  if (!googleAgendaHabilitado) return <Redirect href="/treinador" />;
  return (
    <Tela bordas={['top']}>
      <Cabecalho titulo="Google Agenda" descricao="A sua agenda daqui e a do Google, juntas."
        voltar={width < LARGURA_MENU_LATERAL ? '/treinador/agenda' : undefined} aoVoltar={voltarUmPasso} />
      <Conteudo />
    </Tela>
  );
}

/**
 * Na web, o voltar do navegador: o `router.back()` perde a visão e a data da Agenda, que moram na rota de dentro do layout dela
 * (desmontado enquanto esta tela está aberta). Sem histórico (retorno da autorização), vai à Agenda.
 */
function voltarUmPasso() {
  if (!router.canGoBack()) router.replace('/treinador/agenda');
  else if (Platform.OS === 'web') window.history.back();
  else router.back();
}

function Conteudo() {
  const { avisar } = useAviso();
  const { pode, offline, usuario } = useSessao();
  const faixa = useFaixaMedidaDaTela();
  const parametros = useLocalSearchParams<{ code?: string; state?: string; error?: string }>();
  const retorno = retornoDoGoogle(parametros);
  const tratado = useRef(false);
  // Enquanto conclui não consulta: a situação lida antes da resposta diria "Não conectada".
  const dados = useCarregarDaSessao(retorno ? null : CHAVE_DA_CONEXAO, obterGoogleAgenda, { validade: 0 });
  const conexao = retorno ? undefined : dados.dados;
  const ligada = estaLigada(conexao?.situacao);
  const mudancas = useCarregar(ligada ? 'google-mudancas' : null, listarMudancasGoogleAgenda);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [doRetorno, setDoRetorno] = useState<ProblemaDoRetorno | null>(null);
  const [ocupado, setOcupado] = useState<'conectar' | 'desconectar' | 'sincronizar' | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  /** A escolha do título enquanto grava; falhou, volta ao gravado. */
  const [titulo, setTitulo] = useState<boolean | null>(null);
  /** A espera da volta do Google. `outras` nulo: ainda lendo qual das duas permissões saiu daqui. */
  const [espera, setEspera] = useState<{ outras: boolean | null; fim: 'ok' | 'falha' | null; aviso?: string } | null>(() => (retorno ? { outras: null, fim: null } : null));
  const terminar = (fim: 'ok' | 'falha') => setEspera((e) => e && { ...e, fim });

  useEffect(() => {
    if (!retorno || tratado.current) return;
    tratado.current = true;
    // Houve resposta: não é o caso de quem voltou sem terminar.
    void (usuario ? tirarIda(usuario.id) : Promise.resolve(false)).then((outras) => setEspera((e) => e && { ...e, outras }));
    const pedido = 'recusa' in retorno
      ? registrarRecusaGoogleAgenda(retorno.recusa).then((r) => setDoRetorno({ ...r, motivo: retorno.recusa }), () => setDoRetorno({
        mensagem: 'O Google não concluiu a conexão.', oQueFazer: 'Toque em Conectar de novo.', codigo: null, motivo: retorno.recusa,
      })).then(() => terminar('falha'))
      : conectarGoogleAgenda(retorno.codigo, retorno.estado).then((c) => {
        guardarConexao(c);
        esquecerQuePararam();
        // O aviso sai junto com a espera: por cima dela ele tampava a linha verde.
        const aviso = outrasLigadas(c) ? 'Opção ligada. Escolha as agendas que quer ver.' : 'Google Agenda conectado.';
        setEspera((e) => e && { ...e, fim: 'ok', aviso });
      }, (e: unknown) => {
        setDoRetorno({ ...problemaDoErro(e), motivo: codigoApi(e) ?? null });
        terminar('falha');
      });
    // O endereço perde o código e o state: recarregar a página não repete o pedido. `setParams` não remonta a tela (o aviso fica).
    void pedido.finally(() => router.setParams(Object.fromEntries(Object.keys(parametros).map((p) => [p, undefined]))));
  }, [retorno, parametros, avisar, usuario]);

  // Deu certo: a linha verde fica um instante. Não deu: a espera só sai quando já há o que mostrar, sem o esqueleto no meio.
  const avisoPronto = espera?.fim === 'falha' && !!(conexao || dados.erro);
  useEffect(() => {
    if (espera?.fim !== 'ok' && !avisoPronto) return undefined;
    const t = setTimeout(() => {
      setEspera(null);
      if (espera?.aviso) avisar(espera.aviso, 'sucesso');
    }, avisoPronto ? 0 : PRONTO_MS);
    return () => clearTimeout(t);
  }, [espera?.fim, espera?.aviso, avisoPronto, avisar]);
  const sobreposta = espera ? (
    <EsperaDeConexao icone={ICONE_DO_GOOGLE_AGENDA} pronto={espera.fim === 'ok'} {...textosDaEspera(espera)} />
  ) : null;

  const rodar = async (qual: NonNullable<typeof ocupado>, acao: () => Promise<void>) => {
    setOcupado(qual);
    setProblema(null);
    setDoRetorno(null);
    try {
      await acao();
    } catch (e: unknown) {
      setProblema(problemaDoErro(e));
    } finally {
      setOcupado(null);
      setConfirmar(false);
    }
  };
  const conectar = () => rodar('conectar', async () => { window.location.assign((await autorizarGoogleAgenda()).url); });
  const desconectar = () => rodar('desconectar', async () => {
    await desconectarGoogleAgenda();
    marcarOutras(false);
    esquecerQuePararam();
    avisar('Google Agenda desconectado.', 'neutro');
    esquecerDaSessao(`${CHAVE_DA_CONEXAO}-itens`);
    dados.recarregar();
  });
  const sincronizar = () => rodar('sincronizar', async () => {
    const antes = conexao?.sincronizadoEm;
    const c = await sincronizarGoogleAgenda();
    guardarConexao(c);
    mudancas.recarregar();
    if (c.falha) avisar(c.falha.mensagem, 'atencao');
    else avisar(c.sincronizadoEm === antes ? 'A sua agenda já está em dia.' : 'Agenda sincronizada.', 'sucesso');
  });
  const mudarTitulo = (mostrar: boolean) => {
    if (titulo !== null) return;
    setTitulo(mostrar);
    salvarPreferenciasGoogleAgenda(mostrar).then(guardarConexao, (e: unknown) => avisar(`A opção não mudou. ${textoDoErro(e)}`, 'perigo')).finally(() => setTitulo(null));
  };
  const recarregarTudo = () => { dados.recarregar(); mudancas.recarregar(); };
  const resolver = (id: string) => {
    if (mudancas.dados) mudancas.definir(mudancas.dados.filter((m) => m.id !== id));
    recarregarTudo();
  };

  if (dados.erro && !conexao) return <>{sobreposta}<MensagemErro texto={textoDoErro(dados.erro)} erro={dados.erro} tentarDeNovo={dados.recarregar} /></>;
  if (!conexao || !faixa) return <>{sobreposta}{espera ? null : <Esqueleto texto="Carregando o Google Agenda" />}</>;

  const mostrarTitulo = titulo ?? conexao.mostrarTitulo;
  const falha = dados.erro ?? mudancas.erro;
  const outras = conexao.outrasAgendas;
  const falhaDaOpcao: FalhaDaOpcao | null = doRetorno && ligada && outras ? { motivo: doRetorno.motivo, codigo: doRetorno.codigo } : null;
  // A conta caiu enquanto o Google respondia (desconectada em outra aba): "a opção" do texto da API não diz isso.
  const contaCaiu = doRetorno?.motivo === 'GOOGLE_AGENDA_OUTRAS_DESLIGADAS' && !ligada
    ? { ...doRetorno, mensagem: 'A conta foi desconectada enquanto o Google respondia.', oQueFazer: 'Para usar de novo, conecte a conta.' } : null;
  const semConta = ['DESCONECTADA', 'DESCONECTANDO', 'NAO_TERMINOU'].includes(conexao.situacao);
  // `peso`: a altura estimada; no PC o próximo cartão vai para a coluna mais baixa. No celular, a ordem da imagem aprovada.
  const pecas: { chave: string; peso: number; conteudo: ReactNode }[] = [
    { chave: 'conta', peso: ligada ? 15 : 10, conteudo: <CartaoDaConta conexao={conexao} problema={problema ?? (falhaDaOpcao ? null : contaCaiu ?? doRetorno)} ocupado={ocupado} offline={offline}
      aoConectar={() => void conectar()} aoSincronizar={() => void sincronizar()} aoDesconectar={() => setConfirmar(true)} /> },
    // Sem o campo na resposta a consultoria não está liberada: nada da opção existe.
    ...(outras ? [{ chave: 'outras', peso: outrasLigadas(conexao) ? 14 : 6, conteudo: <CartaoDasOutrasAgendas ligadas={outrasLigadas(conexao)} comConta={ligada} offline={offline}
      falhaDoRetorno={falhaDaOpcao} aoTentar={() => setDoRetorno(null)} /> }] : []),
    { chave: 'regras', peso: 20, conteudo: <OQueVaiEVolta lendoOutras={outrasLigadas(conexao)} mostrarTitulo={mostrarTitulo} podeAlterar={pode('AGENDA_ALTERAR')} /> },
    { chave: 'titulo', peso: 5, conteudo: <Cartao>
      <InterruptorComMotivo rotulo="Mostrar o título dos meus eventos" ajuda="Desligado, vai só “Compromisso”." valor={mostrarTitulo} aoMudar={mudarTitulo}
        desabilitado={semConta || offline} motivo={semConta ? 'Dá para mudar depois de conectar.' : 'Sem internet.'} />
    </Cartao> },
    ...(falha ? [{ chave: 'erro', peso: 5, conteudo: <MensagemErro texto={`Não deu para atualizar esta tela. ${textoDoErro(falha)}`} erro={falha} tentarDeNovo={recarregarTudo} /> }] : []),
    ...(ligada ? mudancas.dados ?? [] : []).map((m) => ({ chave: m.id, peso: 12, conteudo: <CartaoDaMudanca mudanca={m} aoResolver={() => resolver(m.id)} aoRecarregar={recarregarTudo} /> })),
  ];

  return (
    <>
      {sobreposta}
      <ColunasLivres itens={pecas} chave={(p) => p.chave} peso={(p) => p.peso} colunas={faixa === 'compacta' ? 1 : 2} vao={espaco(2)}>{(p) => p.conteudo}</ColunasLivres>
      <PainelConfirmacao
        visivel={confirmar}
        titulo="Desconectar o Google Agenda?"
        mensagem="A agenda “Overtraining” é apagada da sua conta do Google. Se o Google não permitir, apague-a por lá. Sua agenda continua aqui."
        rotuloConfirmar="Desconectar"
        perigo
        carregando={ocupado === 'desconectar'}
        aoConfirmar={() => void desconectar()}
        aoCancelar={() => setConfirmar(false)}
      />
    </>
  );
}

function textosDaEspera({ outras, fim }: { outras: boolean | null; fim: 'ok' | 'falha' | null }): { titulo: string | null; texto: string } {
  if (fim === 'ok') return { titulo: 'Agenda conectada', texto: 'Abrindo o Google Agenda no app.' };
  if (outras === null) return { titulo: null, texto: '' };
  return outras
    ? { titulo: 'Lendo as suas agendas', texto: 'Depois você escolhe quais aparecem no app.' }
    : { titulo: 'Conectando a sua agenda', texto: 'Leva alguns segundos. Não feche esta página.' };
}

function CartaoDaConta({ conexao: c, problema, ocupado, offline, aoConectar, aoSincronizar, aoDesconectar }: {
  conexao: ConexaoGoogleAgenda; problema: Problema | null; ocupado: string | null; offline: boolean;
  aoConectar: () => void; aoSincronizar: () => void; aoDesconectar: () => void;
}) {
  const cartao = cartaoDaSituacao(c.situacao);
  const ligada = cartao.acao === 'desconectar';
  const aviso = problema ?? c.falha;
  const bloqueio = offline ? 'Sem internet.' : undefined;
  return (
    <Cartao titulo="Sua conta do Google" acoes={<Selo texto={cartao.selo} tipo={cartao.tipo} />}>
      {aviso ? <AvisoComCodigo mensagem={aviso.mensagem} oQueFazer={aviso.oQueFazer} codigo={aviso.codigo} /> : null}
      {/* A falha já diz o que houve e o que fazer: o texto da situação repetiria. */}
      {c.falha && !problema ? null : <Texto>{cartao.texto}</Texto>}
      {ligada ? <View>
        {c.conectadoEm ? <Texto variante="suave" numerico>{`Conectado desde ${diaCurtoEmBrasilia(c.conectadoEm)}`}</Texto> : null}
        {/* Sem a volta (perfil que não altera a agenda) não há leitura para datar. */}
        {c.sincronizadoEm || c.sincronizaDeVolta ? <Texto variante="suave" numerico accessibilityLiveRegion="polite">
          {`Última sincronização: ${c.sincronizadoEm ? instanteRelativo(c.sincronizadoEm).toLowerCase() : 'ainda não terminou'}`}
        </Texto> : null}
      </View> : null}
      {ligada ? <Texto variante="suave">Não apareceu no celular? No app Google Agenda, abra o menu e marque Overtraining.</Texto> : null}
      {ligada ? (
        <LinhaDeAcoes>
          <Botao rotulo="Sincronizar agora" tipo="secundario" Icone={RefreshCw} aoTocar={aoSincronizar} carregando={ocupado === 'sincronizar'} desabilitado={!!bloqueio} motivo={bloqueio} />
          <AbrirNoGoogle />
          <Botao rotulo="Desconectar" tipo="perigoTexto" Icone={Unplug} aoTocar={aoDesconectar} desabilitado={!!bloqueio} motivo={bloqueio} />
        </LinhaDeAcoes>
      ) : cartao.acao === null ? null : Platform.OS === 'web' ? <>
        {['DESCONECTADA', 'NAO_TERMINOU'].includes(c.situacao) ? <Texto variante="suave">Ao conectar, criamos no seu Google uma agenda separada, chamada “Overtraining”.</Texto> : null}
        <Texto variante="suave">O Google abre para você autorizar e depois traz você de volta para cá.</Texto>
        <LinhaDeAcoes>
          <Botao rotulo={cartao.rotulo} tipo="primario" Icone={CalendarPlus} carregando={ocupado === 'conectar'} aoTocar={aoConectar} desabilitado={!!bloqueio} motivo={bloqueio} />
        </LinhaDeAcoes>
      </> : (
        <Texto variante="suave">Para conectar, abra o app no navegador e vá em Configurações › Google Agenda.</Texto>
      )}
    </Cartao>
  );
}

function OQueVaiEVolta({ mostrarTitulo, podeAlterar, lendoOutras }: { mostrarTitulo: boolean; podeAlterar: boolean; lendoOutras: boolean }) {
  return (
    <Cartao titulo="O que vai e o que volta">
      <ListaComIcones itens={[
        { icone: ArrowUp, nome: 'Vai para o Google', texto: `Só o que é seu: compromissos em que você é o responsável (o tipo, o horário, o local e o link), seus eventos pessoais (${mostrarTitulo ? 'com o título' : 'como “Compromisso”'}) e retornos de interessados sob sua responsabilidade (só o dia).` },
        { icone: ArrowDown, nome: 'Volta para o app', texto: podeAlterar
          ? 'Só o que está na agenda “Overtraining” do Google. Ao criar lá, escolha essa agenda: vira evento pessoal aqui. Evento pessoal mudado ou apagado lá muda aqui também. Compromisso e retorno mudados lá esperam a sua decisão nesta tela. Reserva online não muda pelo Google.'
          : 'Nada. O seu perfil não altera a agenda, então o que mudar no Google não entra no app.' },
        { icone: ShieldCheck, nome: 'Nunca vai', texto: 'A plataforma não envia: nome de aluno, observação e dados de saúde. O que você escrever no título, no local ou no link vai como está. Evite nome de aluno e dado de saúde.' },
        lendoOutras ? { icone: Eye, nome: 'Só lemos', texto: 'As outras agendas do Google que você escolher: os compromissos delas aparecem na sua Agenda, só para você. Nada muda no Google.' }
          : { icone: EyeOff, nome: 'Não lemos', texto: 'As suas outras agendas do Google: os compromissos delas não aparecem no Overtraining.' },
      ]} />
    </Cartao>
  );
}
