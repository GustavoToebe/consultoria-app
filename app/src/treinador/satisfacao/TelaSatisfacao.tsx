import { codigoApi } from '@plataforma/web';
import { router, useLocalSearchParams } from 'expo-router';
import { Send, Settings2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { configuracaoDaSatisfacao, painelDaSatisfacao, pedirAvaliacao, salvarSatisfacao, type ConfiguracaoDaSatisfacao as Configuracao } from '../../api/satisfacao';
import {
  AVISO_DESLIGADA, AVISO_POUCAS_RESPOSTAS, estadoDaTelaDeSatisfacao, lerEnderecoDaSatisfacao, linhaDaTaxa, motivoDeAlterarConfiguracao, motivoDeQuemPede,
  PERIODO_PADRAO, PERIODOS, periodoDaChave, textoDoPedido, type ChaveDoPeriodo,
} from '../../dominio/satisfacao';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { PrincipalComApoio } from '../../ui/PrincipalComApoio';
import { Tela } from '../../ui/Tela';
import { useCarregar } from '../../ui/useCarregar';
import { ehConflito } from '../financeiro/comum';
import { AVISO_DE_CONFLITO, ConfiguracaoDaSatisfacao, SeloDaPesquisa } from './ConfiguracaoDaSatisfacao';
import { DialogoDoPedido } from './DialogoDoPedido';
import { ListaDeRespostas } from './ListaDeRespostas';
import { PassoAPassoDaSatisfacao } from './PassoAPassoDaSatisfacao';
import { ResultadoDaSatisfacao } from './ResultadoDaSatisfacao';

const DESCRICAO = 'Como os alunos avaliam a consultoria: NPS do período, média por área e quem precisa de atenção.';
const MOTIVO_COM_RASCUNHO = 'Salve ou descarte as alterações da pesquisa antes.';

/** `nao`: a tela ainda não abriu no passo a passo; `aberto`: abriu e o primeiro pedido não saiu; `concluido`: já pediu. */
type PassoAPasso = 'nao' | 'aberto' | 'concluido';

/**
 * Satisfação (NPS, `docs/planos/pesquisa-de-satisfacao-nps.md`; passo a passo de 14/12, `satisfacao-passo-a-passo-14-12.md`).
 * Desligada e sem resposta nenhuma (`estadoDaTelaDeSatisfacao`; com a trava, só se a pesquisa nunca foi salva): o passo a passo no meio, sem cabeçalho de ações nem painel
 * lateral, que fica aberto até o primeiro pedido dar certo. Configurada: período, números e respostas, com "Pedir avaliação"
 * e "Configurar pesquisa" (painel de apoio, fechado por padrão) no topo; desligada com respostas antigas, a faixa âmbar com
 * "Ligar pesquisa". Período, filtro e página no endereço. Ler pede `SATISFACAO_LER` (guarda da rota); configurar e pedir,
 * `SATISFACAO_ALTERAR` e não ter a trava "Só os próprios alunos" (a API nega o PUT da configuração, a prévia e o envio).
 */
export function TelaSatisfacao() {
  const hoje = useHojeEmBrasilia();
  const { pode, soAlunosProprios } = useSessao();
  const { avisar } = useAviso();
  const podeAlterar = pode('SATISFACAO_ALTERAR');
  const parametros = useLocalSearchParams<{ periodo?: string; filtro?: string; pagina?: string }>();
  const { periodo: chaveDoPeriodo, filtro, pagina } = lerEnderecoDaSatisfacao(parametros);
  const periodo = periodoDaChave(chaveDoPeriodo, hoje);

  const config = useCarregar('satisfacao-configuracao', () => configuracaoDaSatisfacao());
  const painel = useCarregar(`satisfacao-painel:${JSON.stringify(periodo)}`, () => painelDaSatisfacao(periodo));
  const ligada = config.dados?.ligada ?? false;
  // Desligada: "tem resposta?" é de todo o período (o painel sem datas), para o período curto não esconder respostas antigas.
  const precisaDoHistorico = !!config.dados && !ligada && chaveDoPeriodo !== 'TUDO';
  const historico = useCarregar(precisaDoHistorico ? 'satisfacao-historico' : null, () => painelDaSatisfacao({}));
  const doHistorico = chaveDoPeriodo === 'TUDO' ? painel : historico;

  const [alterado, setAlterado] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  /** Cada abertura do diálogo conta de novo quem recebe (entra na chave da prévia). */
  const [abertura, setAbertura] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [ligando, setLigando] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);
  const [configAberta, setConfigAberta] = useState(false);
  const [passoAPasso, setPassoAPasso] = useState<PassoAPasso>('nao');

  const pronto = !!config.dados && (ligada || !!doHistorico.dados);
  const estado = pronto ? estadoDaTelaDeSatisfacao({
    ligada, respostasNoHistorico: doHistorico.dados?.totalRespostas ?? 0, respostasNoPeriodo: painel.dados?.totalRespostas ?? 0,
    noPassoAPasso: passoAPasso === 'aberto', soAlunosProprios, jaSalva: config.dados?.versao != null,
  }) : null;
  // Abriu no passo a passo: fica nele depois de salvar ligada, até o primeiro pedido (senão o passo 3 some ao salvar o 2).
  if (estado === 'nao-configurada' && passoAPasso === 'nao') setPassoAPasso('aberto');

  // Permissão e trava antes do estado: travado, o botão nem abre o diálogo (a prévia e o envio dariam 403).
  // A configuração também: travado, nada grava (o PUT daria 403), e cada controle fica desabilitado com o motivo.
  const motivoDaConfiguracao = motivoDeAlterarConfiguracao({ podeAlterar, soAlunosProprios });
  const motivoDoPedido = motivoDeQuemPede({ podeAlterar, soAlunosProprios }) ?? (!config.dados ? 'Carregando a pesquisa…'
      : alterado ? 'Salve ou descarte as alterações da pesquisa antes de pedir.'
        : !ligada ? 'Ligue a pesquisa e salve para pedir avaliações.'
          : undefined);

  const pedir = () => {
    if (enviando) return;
    setEnviando(true);
    pedirAvaliacao().then(
      (r) => {
        setEnviando(false);
        setConfirmar(false);
        setResultado(textoDoPedido(r));
        if (passoAPasso === 'aberto') setPassoAPasso('concluido');
        painel.recarregar();
      },
      (e: unknown) => {
        setEnviando(false);
        setConfirmar(false);
        avisar(textoDoErro(e), 'perigo');
        if (codigoApi(e) === 'SATISFACAO_DESLIGADA') config.recarregar();
      },
    );
  };

  const aoSalvar = (nova: Configuracao) => { config.definir(nova); if (!nova.ligada) setResultado(null); };

  // "Ligar pesquisa" da faixa âmbar: salva a configuração que está gravada, só com `ligada`; 409 avisa e recarrega.
  const ligar = () => {
    const atual = config.dados;
    if (!atual || ligando) return;
    setLigando(true);
    salvarSatisfacao({ ligada: true, areas: atual.areas.map((a) => ({ codigo: a.codigo, ativa: a.ativa })), versao: atual.versao }).then(
      (nova) => { setLigando(false); avisar('Pesquisa salva e ligada.', 'sucesso'); config.definir(nova); },
      (e: unknown) => {
        setLigando(false);
        if (ehConflito(e)) { avisar(AVISO_DE_CONFLITO, 'neutro'); config.recarregar(); return; }
        avisar(`Não foi possível ligar a pesquisa. ${textoDoErro(e)}`, 'perigo');
      },
    );
  };

  // Trocar período ou filtro volta à primeira página; o endereço muda sem empilhar histórico.
  const mudarPeriodo = (p: ChaveDoPeriodo) => router.setParams({ periodo: p === PERIODO_PADRAO ? undefined : p, pagina: undefined });
  const mudarFiltro = (f: string) => router.setParams({ filtro: f === 'TODAS' ? undefined : f, pagina: undefined });
  const mudarPagina = (n: number) => router.setParams({ pagina: n > 1 ? String(n) : undefined });

  const abrirPedido = () => { setAbertura((n) => n + 1); setConfirmar(true); };
  const dialogo = (
    <DialogoDoPedido visivel={confirmar} abertura={abertura} enviando={enviando} aoEnviar={pedir}
      aoCancelar={() => { if (!enviando) setConfirmar(false); }} aoDesligada={() => { setConfirmar(false); config.recarregar(); }} />
  );

  // ---- carregando, erro e passo a passo ----
  let corpoSemPainel = null;
  if (config.erro && !config.dados) {
    corpoSemPainel = <MensagemErro texto={`Não foi possível carregar a pesquisa. ${textoDoErro(config.erro)}`} erro={config.erro} tentarDeNovo={config.recarregar} />;
  } else if (config.dados && !pronto && doHistorico.erro) {
    corpoSemPainel = <MensagemErro texto={`Não foi possível carregar as respostas. ${textoDoErro(doHistorico.erro)}`} erro={doHistorico.erro} tentarDeNovo={doHistorico.recarregar} />;
  } else if (!pronto) {
    corpoSemPainel = <Esqueleto texto="Carregando a pesquisa" cartoes={2} />;
  } else if (estado === 'nao-configurada' && config.dados) {
    // A chave é a versão: salvar (ou recarregar depois de um conflito) traz outra e o rascunho nasce de novo, sem resto.
    corpoSemPainel = (
      <PassoAPassoDaSatisfacao key={config.dados.versao ?? 'nova'} dados={config.dados} podeAlterar={podeAlterar} soAlunosProprios={soAlunosProprios}
        aoSalvar={aoSalvar} aoRecarregar={config.recarregar} aoAlterar={setAlterado} aoPedir={abrirPedido} />
    );
  }
  if (corpoSemPainel) {
    return (
      <Tela bordas={['top']}>
        <Cabecalho titulo="Satisfação" descricao={DESCRICAO} mostrarMarca="celular" />
        {corpoSemPainel}
        {dialogo}
      </Tela>
    );
  }

  // ---- painel de resultados ----
  const vazio = !painel.dados ? null : painel.dados.convidados > 0
    ? { texto: `${linhaDaTaxa(painel.dados)}. O convite vale 14 dias: as respostas aparecem aqui assim que chegam.` }
    : !motivoDoPedido
      // O "Pedir avaliação" do cabeçalho fica logo acima: o vazio aponta para ele em vez de repetir o botão.
      ? { texto: 'Nenhum convite neste período. Use “Pedir avaliação” para convidar os alunos ativos.' }
      : chaveDoPeriodo !== 'TUDO'
        ? { texto: 'Nenhum convite neste período.', acao: { rotulo: 'Ver todo o período', aoTocar: () => mudarPeriodo('TUDO') } }
        // Com a trava o painel é só dos alunos dele: o vazio fala deles, não da consultoria toda.
        : { texto: soAlunosProprios ? 'Nenhum aluno seu foi convidado ainda.' : ligada ? 'A consultoria ainda não pediu avaliações.' : 'Ligue a pesquisa para pedir avaliações.' };

  const semRespostas = painel.dados?.totalRespostas === 0 && !painel.dadosDeOutraChave && !painel.erro;
  const motivoDeLigar = motivoDaConfiguracao ?? (alterado ? MOTIVO_COM_RASCUNHO : undefined);

  const principal = (
    <>
      {/* `status`: o leitor de tela anuncia o resultado sem tirar o foco do lugar (só montada com o resultado: vazia, somaria um vão). */}
      {resultado ? <View role="status" accessibilityLiveRegion="polite"><Alerta tom="sucesso" titulo="Avaliação pedida" texto={resultado} /></View> : null}
      {estado === 'desligada-com-respostas' ? (
        <Alerta tom="atencao" texto={AVISO_DESLIGADA}>
          <View style={estilos.acaoDoAlerta}>
            <Botao rotulo="Ligar pesquisa" tipo="secundario" carregando={ligando} desabilitado={!!motivoDeLigar} motivo={motivoDeLigar} aoTocar={ligar} />
          </View>
        </Alerta>
      ) : null}
      <ChipsDeUmaOpcao<ChaveDoPeriodo> rotulo="Período" opcoes={PERIODOS.map((p) => ({ valor: p.chave, rotulo: p.rotulo }))} valor={chaveDoPeriodo} aoMudar={mudarPeriodo} />
      {painel.erro ? <MensagemErro texto={`Não foi possível carregar os números. ${textoDoErro(painel.erro)}`} erro={painel.erro} tentarDeNovo={painel.recarregar} /> : null}
      {!painel.dados && !painel.erro ? <Esqueleto texto="Carregando os números" cartoes={1} /> : null}
      {painel.dados && vazio ? (
        <View style={[estilos.bloco, painel.dadosDeOutraChave ? estilos.esmaecido : null]}>
          {painel.dados.poucasRespostas && painel.dados.totalRespostas > 0 ? <Alerta tom="atencao" texto={AVISO_POUCAS_RESPOSTAS} /> : null}
          <ResultadoDaSatisfacao painel={painel.dados} vazio={vazio} />
        </View>
      ) : null}
      {/* Sem resposta no período a lista também estaria vazia: o vazio dos números já diz isso, uma vez só. */}
      {semRespostas ? null : <ListaDeRespostas periodo={periodo} filtro={filtro} pagina={pagina} aoMudarFiltro={mudarFiltro} aoMudarPagina={mudarPagina} />}
    </>
  );

  // "Configurar pesquisa": painel de apoio (ao lado na tela larga, em cima no celular). Não fecha com alteração não salva.
  const apoio = configAberta && config.dados ? (
    <ConfiguracaoDaSatisfacao key={config.dados.versao ?? 'nova'} dados={config.dados} motivo={motivoDaConfiguracao}
      aoSalvar={aoSalvar} aoRecarregar={config.recarregar} aoAlterar={setAlterado} />
  ) : null;
  const motivoDeFechar = configAberta && alterado ? 'Salve ou descarte as alterações antes de fechar.' : undefined;

  return (
    <Tela bordas={['top']}>
      <Cabecalho titulo="Satisfação" descricao={DESCRICAO} mostrarMarca="celular" aoLadoDoTitulo={<SeloDaPesquisa ligada={ligada} corpo />}
        acoes={(
          <>
            <Botao rotulo={configAberta ? 'Fechar configuração' : 'Configurar pesquisa'} tipo="secundario" Icone={Settings2}
              desabilitado={!!motivoDeFechar} motivo={motivoDeFechar} aoTocar={() => setConfigAberta((a) => !a)} />
            <Botao rotulo="Pedir avaliação" Icone={Send} desabilitado={!!motivoDoPedido} motivo={motivoDoPedido} aoTocar={abrirPedido} />
          </>
        )} />
      <PrincipalComApoio principal={principal} apoio={apoio} rotuloDoApoio="Configuração da pesquisa" idDoApoio="apoio-da-satisfacao" apoioNoTopo />
      {dialogo}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(3) },
  esmaecido: { opacity: 0.6 },
  acaoDoAlerta: { alignItems: 'flex-start', marginTop: espaco(1) },
});
