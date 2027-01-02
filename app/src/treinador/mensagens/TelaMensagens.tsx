import { useFocusEffect } from 'expo-router';
import { MessagesSquare } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { arquivarConversa, conversaDoCadastro, conversaDoWhatsApp, marcarConversaLida, situacaoDasConversas, trazerConversaDeVolta } from '../../api/rotas';
import type { ConversaResumo, FiltroDasConversas } from '../../api/tipos';
import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { conexaoNaTela } from '../../dominio/mensagens';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FAIXA_NORMAL, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Cabecalho } from '../../ui/Cabecalho';
import { textoDoErro } from '../../ui/erros';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Alerta, Vazio } from '../../ui/Estados';
import { Permitido } from '../../ui/Permitido';
import { Selo } from '../../ui/Selo';
import { Tela } from '../../ui/Tela';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { type PedidoDeConversa, tomarPedido, usePedidoDeConversa } from './abrirPeloCadastro';
import { useConfigurarWhatsApp } from './configurar';
import { useContadorDeConversas } from './contador';
import { ConversaAberta } from './ConversaAberta';
import { ListaDeConversas } from './ListaDeConversas';
import { useBotaoDasRespostas } from './respostasProntas';
import { TrazendoAsAntigas } from './TrazendoAsAntigas';
import { useListaDeConversas } from './useListaDeConversas';
import { usePeriodico } from './usePeriodico';
import { useSemInternet } from './useSemInternet';

/** A lista (320) e uma conversa em que o balão ainda respira: abaixo disso é uma de cada vez. */
const LARGURA_DAS_DUAS = 720;
/** Com a lista, a conversa e "Sobre o aluno" (T-005) lado a lado; abaixo disso a terceira não aparece ao lado. */
const LARGURA_DAS_TRES = 1280;

/**
 * Mensagens (`/treinador/mensagens`): as conversas do WhatsApp da consultoria e a conversa aberta. Com espaço, lado a lado; no
 * celular, a conversa cobre a lista. Qual conversa está aberta e o que se busca ficam só na memória da tela: nem o id vai para
 * o endereço, o título da aba ou o aparelho.
 */
export function TelaMensagens() {
  // Além da guarda da rota: ela decide pelo caminho, e num instante da carga a tela montava e pedia as conversas sem permissão.
  return <Tela rolar={false} bordas={['top']}><Permitido codigo="WHATSAPP_CONVERSAS_VER"><Conteudo /></Permitido></Tela>;
}

function Conteudo() {
  const { cores, bordas } = useTema();
  const { pode } = useSessao();
  const offline = useSemInternet();
  const { avisar } = useAviso();
  const { largura } = useAreaDaTela();
  const { naoLidas, atualizar: atualizarContador } = useContadorDeConversas();
  const hoje = useHojeEmBrasilia();
  const [filtro, setFiltro] = useState<FiltroDasConversas>('TODAS');
  const [busca, setBusca] = useState('');
  const termo = useAtrasado(busca.trim());
  const [aberta, setAberta] = useState<ConversaResumo | null>(null);
  const lista = useListaDeConversas(filtro, busca.trim() ? termo : '', aberta?.id ?? null);
  const conexao = useCarregar('situacao-das-conversas', situacaoDasConversas);
  usePeriodico(60_000, conexao.recarregar);

  // O "Abrir WhatsApp" de um cadastro: abre a conversa dele; sem ela (ou sem conseguir procurar), oferece o de fora do app.
  const pedido = usePedidoDeConversa();
  const [semConversa, setSemConversa] = useState<(PedidoDeConversa & { falhou?: boolean }) | null>(null);
  useFocusEffect(useCallback(() => {
    const p = pedido ? tomarPedido() : null;
    if (!p) return;
    setAberta(null);
    conversaDoCadastro(p.cadastro).then(async ({ conversaId }) => {
      if (!conversaId) { setSemConversa(p); return; }
      setAberta(await conversaDoWhatsApp(conversaId));
      p.aoAbrirAqui?.();
    }).catch(() => setSemConversa({ ...p, falhou: true }));
  }, [pedido]));

  const situacao = conexao.dados?.situacao;
  const { selo, aviso } = conexaoNaTela(situacao);
  // Sem conexão e sem conversa nenhuma, o vazio da lista já explica.
  const semNada = situacao === 'NAO_CONECTADA' && !lista.conversas?.length;
  const duas = largura >= LARGURA_DAS_DUAS;
  // Sem conversa nenhuma (ou com a lista em erro) não há o que escolher: a lista ocupa o quadro inteiro.
  const nadaParaEscolher = !aberta && filtro === 'TODAS' && !busca.trim() && (lista.conversas?.length === 0 || !!lista.erro);
  const aoLado = duas && !nadaParaEscolher;

  const respostas = useBotaoDasRespostas();
  const configurar = useConfigurarWhatsApp(conexao.recarregar);
  const pilula = selo ? <Selo texto={selo.texto} tipo={selo.tipo} ponto /> : undefined;

  const marcarNaoLida = (c: ConversaResumo) => {
    setAberta(null);
    marcarConversaLida(c.id, false).then(() => {
      lista.trocar({ ...c, naoLidas: Math.max(1, c.naoLidas) });
      atualizarContador();
    }, (e: unknown) => avisar(textoDoErro(e), 'perigo'));
  };
  const arquivar = (c: ConversaResumo, sim: boolean, desfazendo = false) => {
    if (sim) setAberta(null);
    arquivarConversa(c.id, sim).then(() => {
      if (sim) lista.tirar(c.id);
      else {
        lista.trocar({ ...c, arquivada: false });
        setAberta((a) => (a?.id === c.id ? { ...a, arquivada: false } : a));
      }
      lista.recarregar();
      atualizarContador();
      if (sim) avisar('Conversa arquivada. Ela continua na busca.', 'sucesso', { rotulo: 'Desfazer', aoTocar: () => arquivar(c, false, true) });
      else avisar(desfazendo ? 'A conversa voltou para a lista.' : 'Conversa desarquivada.', 'sucesso');
    }, (e: unknown) => avisar(textoDoErro(e), 'perigo'));
  };

  /** A conversa saiu da lista (escondida, apagada ou trazida de volta das escondidas). */
  const saiu = (c: ConversaResumo, texto: string) => {
    // Trazer de volta uma escondida não fecha a conversa aberta ao lado.
    setAberta((a) => (a?.id === c.id ? null : a));
    lista.tirar(c.id);
    lista.recarregar();
    atualizarContador();
    avisar(texto, 'sucesso');
  };
  const [trazendo, setTrazendo] = useState<string | null>(null);
  const trazer = (c: ConversaResumo) => {
    setTrazendo(c.id);
    trazerConversaDeVolta(c.id)
      .then(() => saiu(c, 'A conversa voltou para a lista.'), (e: unknown) => { avisar(textoDoErro(e), 'perigo'); lista.recarregar(); })
      .finally(() => setTrazendo(null));
  };

  const conversa = aberta ? (
    <ConversaAberta key={`${aberta.id}:${aberta.arquivada}`} inicial={aberta} emFolha={!duas} comEspaco={largura >= LARGURA_FAIXA_NORMAL} comColuna={aoLado && largura >= LARGURA_DAS_TRES}
      situacao={situacao} aoMudar={lista.trocar} aoFechar={() => setAberta(null)} aoArquivar={arquivar} aoMarcarNaoLida={marcarNaoLida}
      aoEsconder={(c) => saiu(c, 'Conversa escondida.')} aoApagar={(c) => saiu(c, 'Conversa apagada.')} />
  ) : null;

  return (
    <View style={estilos.tela}>
      <Cabecalho titulo="Mensagens" acoes={respostas.botao || configurar.botao ? <>{respostas.botao}{configurar.botao}</> : undefined} depoisDaAjuda={duas && !offline ? pilula : undefined}
        descricao="As conversas do WhatsApp da consultoria com alunos e interessados. Dá para responder por aqui até 24 horas depois da última mensagem da pessoa; depois disso, pelo celular." />
      {offline ? <Alerta tom="atencao" titulo="Sem internet." texto="As mensagens voltam a chegar quando a conexão voltar." />
        : aviso && !semNada ? <Alerta {...aviso} />
          : lista.semAtualizar ? <Alerta tom="atencao" texto="Não deu para atualizar as conversas. Tentando de novo." /> : null}
      {/* No celular ela não cabe ao lado do título: ganha a própria linha, e só quando diz algo além do normal. */}
      {!duas && !offline && largura > 0 && situacao !== 'CONECTADA' ? pilula : null}
      <TrazendoAsAntigas situacao={situacao} />
      {/* Antes da medida nada é montado: a conversa trocaria de lugar no primeiro quadro. */}
      {largura > 0 ? (
        <View style={[estilos.quadro, { backgroundColor: cores.superficie, borderColor: cores.divisor, borderWidth: bordas.bloco }]}>
          <View style={[estilos.lista, aoLado && [estilos.listaAoLado, { borderRightColor: cores.divisor }]]}>
            <ListaDeConversas lista={lista} filtro={filtro} aoFiltrar={setFiltro} busca={busca} aoBuscar={setBusca} termo={busca.trim() ? termo : ''} veInteressados={pode('INSCRICAO_LER')} responde={pode('WHATSAPP_CONVERSAS_RESPONDER')} trazendo={trazendo} aoTrazer={trazer} naoLidas={naoLidas}
              situacao={situacao} aberta={aberta?.id ?? null} hoje={hoje} aoAbrir={setAberta} aoConectar={configurar.abrir} />
          </View>
          {aoLado ? <View style={estilos.conversa}>{conversa ?? <View style={estilos.escolha}><Vazio Icone={MessagesSquare} titulo="Escolha uma conversa" texto="As mensagens aparecem aqui, ao lado da lista." /></View>}</View> : conversa}
        </View>
      ) : null}
      {respostas.folha}
      {configurar.folha}
      <PainelConfirmacao visivel={!!semConversa} titulo={semConversa?.falhou ? 'Não deu para procurar a conversa' : 'Ainda não há conversa nas Mensagens'}
        mensagem={semConversa?.falhou ? 'Não foi possível consultar as Mensagens agora. Dá para chamar pelo WhatsApp, fora do app.' : 'Não há conversa com este número aqui no app. Dá para chamar pelo WhatsApp, fora do app.'}
        rotuloConfirmar="Abrir no WhatsApp" rotuloCancelar="Ficar aqui" aoConfirmar={() => { semConversa?.fora(); setSemConversa(null); }} aoCancelar={() => setSemConversa(null)} />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, minHeight: 0, gap: espaco(2) },
  quadro: { flex: 1, minHeight: 0, flexDirection: 'row', borderRadius: RAIO, overflow: 'hidden' },
  lista: { flex: 1, minWidth: 0, minHeight: 0 },
  // Um terço, com teto: no monitor largo a sobra é da conversa, não de uma lista esticada.
  listaAoLado: { flexGrow: 0, flexShrink: 0, flexBasis: '32%', minWidth: 320, maxWidth: 440, borderRightWidth: 1 },
  conversa: { flex: 1, minWidth: 0, minHeight: 0 },
  escolha: { flex: 1, justifyContent: 'center' },
});
