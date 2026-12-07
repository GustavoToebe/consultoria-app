import { codigoApi } from '@plataforma/web';
import { router, useLocalSearchParams } from 'expo-router';
import { Send } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { configuracaoDaSatisfacao, painelDaSatisfacao, pedirAvaliacao } from '../../api/satisfacao';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import {
  AVISO_POUCAS_RESPOSTAS, lerEnderecoDaSatisfacao, linhaDaTaxa, PERIODO_PADRAO, PERIODOS, periodoDaChave, textoDoPedido, type ChaveDoPeriodo,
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
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { PrincipalComApoio } from '../../ui/PrincipalComApoio';
import { Tela } from '../../ui/Tela';
import { useCarregar } from '../../ui/useCarregar';
import { ConfiguracaoDaSatisfacao, MOTIVO_SEM_PERMISSAO } from './ConfiguracaoDaSatisfacao';
import { ListaDeRespostas } from './ListaDeRespostas';
import { ResultadoDaSatisfacao } from './ResultadoDaSatisfacao';

const DESCRICAO = 'Como os alunos avaliam a consultoria: NPS do período, média por área e quem precisa de atenção.';
const TEXTO_DO_PEDIDO = 'Cada aluno ativo com acesso ao app recebe um cartão no Início e, se ligou as notificações, um aviso no celular. '
  + 'O convite vale 14 dias. Quem foi convidado nos últimos 30 dias não recebe outro.';
/** Teto da tela, o mesmo dos Números: em telas muito largas os números não se perdem no meio do vazio. */
const LARGURA_DA_TELA = 1440;

/**
 * Satisfação (NPS, `docs/planos/pesquisa-de-satisfacao-nps.md`): à esquerda o que se lê (período, números do período e as
 * respostas), à direita a configuração da pesquisa (`PrincipalComApoio`; empilhada no celular, depois da lista, ou antes dela
 * enquanto a pesquisa está desligada, que é o que pede ação). "Pedir avaliação" no cabeçalho, com confirmação e o resultado
 * na própria tela. Período, filtro e página no endereço, para o voltar da ficha do aluno trazer a lista onde estava.
 * Ler pede `SATISFACAO_LER` (guarda da rota); configurar e pedir, `SATISFACAO_ALTERAR`.
 */
export function TelaSatisfacao() {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const podeAlterar = pode('SATISFACAO_ALTERAR');
  const parametros = useLocalSearchParams<{ periodo?: string; filtro?: string; pagina?: string }>();
  const { periodo: chaveDoPeriodo, filtro, pagina } = lerEnderecoDaSatisfacao(parametros);
  const periodo = periodoDaChave(chaveDoPeriodo, hojeEmBrasilia());

  const config = useCarregar('satisfacao-configuracao', () => configuracaoDaSatisfacao());
  const painel = useCarregar(`satisfacao-painel:${JSON.stringify(periodo)}`, () => painelDaSatisfacao(periodo));
  const [alterado, setAlterado] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);

  const ligada = config.dados?.ligada ?? false;
  const motivoDoPedido = !podeAlterar ? MOTIVO_SEM_PERMISSAO
    : !config.dados ? 'Carregando a pesquisa…'
      : !ligada ? 'Ligue a pesquisa e salve para pedir avaliações.'
        : alterado ? 'Salve ou descarte as alterações da pesquisa antes de pedir.'
          : undefined;

  const pedir = () => {
    if (enviando) return;
    setEnviando(true);
    pedirAvaliacao().then(
      (r) => {
        setEnviando(false);
        setConfirmar(false);
        setResultado(textoDoPedido(r));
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

  // Trocar período ou filtro volta à primeira página; o endereço muda sem empilhar histórico.
  const mudarPeriodo = (p: ChaveDoPeriodo) => router.setParams({ periodo: p === PERIODO_PADRAO ? undefined : p, pagina: undefined });
  const mudarFiltro = (f: string) => router.setParams({ filtro: f === 'TODAS' ? undefined : f, pagina: undefined });
  const mudarPagina = (n: number) => router.setParams({ pagina: n > 1 ? String(n) : undefined });

  const vazio = !painel.dados ? null : painel.dados.convidados > 0
    ? { texto: `${linhaDaTaxa(painel.dados)}. O convite vale 14 dias: as respostas aparecem aqui assim que chegam.` }
    : !motivoDoPedido
      // O "Pedir avaliação" do cabeçalho fica logo acima: o vazio aponta para ele em vez de repetir o botão.
      ? { texto: 'Nenhum convite neste período. Use “Pedir avaliação” para convidar os alunos ativos.' }
      : chaveDoPeriodo !== 'TUDO'
        ? { texto: 'Nenhum convite neste período.', acao: { rotulo: 'Ver todo o período', aoTocar: () => mudarPeriodo('TUDO') } }
        : { texto: ligada ? 'A consultoria ainda não pediu avaliações.' : 'A pesquisa ainda não foi ligada. Ligue-a na configuração para pedir avaliações.' };

  const semRespostas = painel.dados?.totalRespostas === 0 && !painel.dadosDeOutraChave && !painel.erro;

  const principal = (
    <>
      {/* `status`: o leitor de tela anuncia o resultado sem tirar o foco do lugar (só montada com o resultado: vazia, somaria um vão). */}
      {resultado ? <View role="status" accessibilityLiveRegion="polite"><Alerta tom="sucesso" titulo="Avaliação pedida" texto={resultado} /></View> : null}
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

  const apoio = config.erro && !config.dados
    ? <MensagemErro texto={`Não foi possível carregar a configuração da pesquisa. ${textoDoErro(config.erro)}`} erro={config.erro} tentarDeNovo={config.recarregar} />
    : !config.dados ? <Esqueleto texto="Carregando a configuração da pesquisa" cartoes={1} />
      // A chave é a versão: salvar (ou recarregar depois de um conflito) traz outra e o formulário nasce de novo, sem resto.
      : <ConfiguracaoDaSatisfacao key={config.dados.versao ?? 'nova'} dados={config.dados} podeAlterar={podeAlterar}
          aoSalvar={(nova) => { config.definir(nova); if (!nova.ligada) setResultado(null); }} aoRecarregar={config.recarregar} aoAlterar={setAlterado} />;

  return (
    <Tela largura={LARGURA_DA_TELA} bordas={['top']}>
      <Cabecalho titulo="Satisfação" descricao={DESCRICAO} mostrarMarca="celular"
        acoes={<Botao rotulo="Pedir avaliação" Icone={Send} desabilitado={!!motivoDoPedido} motivo={motivoDoPedido} aoTocar={() => setConfirmar(true)} />} />
      <PrincipalComApoio principal={principal} apoio={apoio} rotuloDoApoio="Configuração da pesquisa" idDoApoio="apoio-da-satisfacao"
        apoioNoTopo={!!config.dados && !ligada} />
      <PainelConfirmacao visivel={confirmar} titulo="Pedir avaliação aos alunos?" mensagem={TEXTO_DO_PEDIDO} rotuloConfirmar="Pedir avaliação"
        carregando={enviando} aoConfirmar={pedir} aoCancelar={() => { if (!enviando) setConfirmar(false); }} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(3) },
  esmaecido: { opacity: 0.6 },
});
