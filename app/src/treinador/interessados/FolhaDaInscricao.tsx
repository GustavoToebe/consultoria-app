import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { ResponsavelEquipe } from '../../api/equipeTipos';
import type {
  Encerramento,
  InscricaoDetalhe,
  MotivoEncerramento,
  Origem,
  PagamentoInscricao,
  SituacaoInscricao,
} from '../../api/inscricoesTipos';
import {
  alterarInscricao,
  encerrarInscricao,
  inscricao,
  notaNaInscricao,
  origemDaInscricao,
  reabrirInscricao,
} from '../../api/rotas';
import { chamarDeNovoDaTela, motivoDeChamarDeNovo, textoDeTentativas } from '../../dominio/atendimentoDoDia';
import { planoDoInteressado, podeGerarCobranca } from '../../dominio/cobrancaDoInteressado';
import { centavosParaTela, dataHoraParaTela, dataParaTela, SEM_DADO } from '../../dominio/formatos';
import {
  alunoDoConflito,
  ENCERRAMENTOS,
  estaAberta,
  estaEncerradaSemAluno,
  LIMITES_INSCRICAO,
  OPCOES_MOTIVO,
  OPCOES_ORIGEM,
  OPCOES_PAGAMENTO,
  podeAceitar,
  podeAprovar,
  podeEncerrar,
  podeReabrir,
  rotuloDaOrigem,
  rotuloDoMotivo,
  seloDaSituacao,
  seloDoPagamento,
  seloDoPagamentoNoCabecalho,
  seloDoRetorno,
  situacoesDoAndamento,
  temProposta,
} from '../../dominio/inscricoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoData } from '../../ui/Campos';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { Escolha } from '../../ui/Escolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Esqueleto } from '../../ui/Esqueleto';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useAvisoDoPlano } from '../../ui/useAvisoDoPlano';
import { useCarregar } from '../../ui/useCarregar';
import { BarraDeEtapas } from './BarraDeEtapas';
import { ComoFoi, pedidoDeContato, type PedidoDeContato } from './ComoFoi';
import { ContatoDaInscricao } from './ContatoDaInscricao';
import type { Executar } from './executar';
import { FolhaAprovarAluno } from './FolhaAprovarAluno';
import { GerarCobrancaDoInteressado } from './GerarCobrancaDoInteressado';
import { HistoricoDaInscricao, NotasDaInscricao } from './HistoricoDaInscricao';
import { PropostaDaInscricao } from './PropostaDaInscricao';
import { RespostaComModelo } from './RespostaComModelo';
import { RespostasDaInscricao, temRespostas } from './RespostasDaInscricao';
import { RetornosDaInscricao } from './RetornosDaInscricao';
import { SemelhantesDaInscricao } from './SemelhantesDaInscricao';
import { useAbrirWhatsApp } from './useAbrirWhatsApp';

/** Largura do detalhe do interessado no PC (pedido de 14/12): cabem duas colunas de cartões por aba. */
export const LARGURA_DO_MODAL_DO_INTERESSADO = 1100;
/** Corpo a partir do qual os cartões da aba ficam em duas colunas; abaixo, uma só. */
const DUAS_COLUNAS = 1000;

/** Largura do corpo pela janela (sem medir: nada salta ao abrir), como a do modal da cobrança. */
export function larguraDoCorpoDoInteressado(larguraDaJanela: number): number {
  const margem = 2 * espaco(2);
  const painel = larguraDaJanela >= LARGURA_MENU_LATERAL ? Math.min(LARGURA_DO_MODAL_DO_INTERESSADO, larguraDaJanela - margem) : larguraDaJanela;
  return Math.max(0, painel - margem);
}

const SEM_RESPONSAVEL = '';
const SEM_ORIGEM = '';

/**
 * O que abrir junto com a folha (fila, Lista e Kanban): a aprovação do aluno, a confirmação do encerramento ou da reabertura
 * (`chamar`: reaberta, oferece o WhatsApp), a resposta com modelo ou o resultado de um contato ("Como foi?").
 */
export type PedidoDaFolha =
  | { tipo: 'aprovar' }
  | { tipo: 'encerrar'; situacao: Encerramento }
  | { tipo: 'reabrir'; chamar?: boolean }
  | { tipo: 'responder_modelo' }
  | PedidoDeContato;

type AbaDaInscricao = 'atendimento' | 'inscricao' | 'historico';

/**
 * Uma inscrição aberta na fila, num modal largo (14/12; tela inteira no celular): no cabeçalho o nome como veio, a data
 * da inscrição, os selos de etapa e pagamento e as decisões (Encerrar, Reabrir, Aprovar aluno); embaixo o aviso de
 * possível duplicidade e três abas (22/12): Atendimento (o do dia a dia: contato, andamento, retornos e notas), Inscrição (o
 * que a pessoa escreveu) e Proposta e histórico. No celular a faixa do topo não quebra linha, então os selos descem para a
 * primeira linha do corpo e as decisões ficam no rodapé. A API confere permissão e versão em tudo; aqui só se escolhe o que mostrar.
 */
export function FolhaDaInscricao({ id, pedidoInicial, responsaveis, aoFechar, aoMudar, aoAbrirOutra }: {
  id: string | null;
  /** Confirmação que já abre com a folha (vem do Kanban). */
  pedidoInicial?: PedidoDaFolha | null;
  responsaveis: readonly ResponsavelEquipe[];
  aoFechar: () => void;
  /** A lista recarrega depois de qualquer alteração. */
  aoMudar: () => void;
  /** Abrir outra inscrição (semelhante ou relacionada) no lugar desta. */
  aoAbrirOutra: (id: string) => void;
}) {
  const { pode } = useSessao();
  const { width } = useWindowDimensions();
  const detalhe = useCarregar(id ? `inscricao:${id}` : null, () => inscricao(id ?? ''));
  const dados = detalhe.dados && detalhe.dados.id === id ? detalhe.dados : null;
  // A decisão (Aprovar/Encerrar/Reabrir) fica no cabeçalho (PC) ou no rodapé (celular), sempre ao alcance; a confirmação, no conteúdo.
  const [pedido, setPedido] = useState<PedidoDaFolha | null>(pedidoInicial ?? null);
  const [decidindo, setDecidindo] = useState<PedidoDaFolha['tipo'] | null>(null);
  const [aceitaId, setAceitaId] = useState<string | null>(null);
  // Outra inscrição aberta: a decisão em andamento era da anterior e não vale para esta (o Kanban pode mandar outra).
  const [idVisto, setIdVisto] = useState(id);
  if (idVisto !== id) {
    setIdVisto(id);
    setPedido(id ? pedidoInicial ?? null : null);
    setDecidindo(null);
  }
  // Nota digitada e ainda não acrescentada, por inscrição: fechar e abrir de novo (ou salvar o andamento) não a perde.
  // Só em memória, enquanto a tela está aberta.
  const [rascunhos] = useState(() => new Map<string, string>());
  const fechar = () => { setPedido(null); aoFechar(); };
  const decide = !!dados && aceitaId !== dados.id && pode('INSCRICAO_ALTERAR');
  const podeAprovarAqui = decide && !!dados && pode('ALUNO_ALTERAR') && podeAprovar(dados.situacao);
  const podeEncerrarAqui = decide && !!dados && podeEncerrar(dados.situacao);
  const podeReabrirAqui = decide && !!dados && podeReabrir(dados.situacao);
  const decisoes = podeAprovarAqui || podeEncerrarAqui || podeReabrirAqui ? (
    <>
      {podeEncerrarAqui ? <Botao rotulo="Encerrar" tipo="perigo" aoTocar={() => setPedido({ tipo: 'encerrar', situacao: 'RECUSADA' })} carregando={decidindo === 'encerrar'} desabilitado={!!decidindo} /> : null}
      {podeReabrirAqui ? <Botao rotulo="Reabrir atendimento" tipo="secundario" aoTocar={() => setPedido({ tipo: 'reabrir' })} carregando={decidindo === 'reabrir'} desabilitado={!!decidindo} /> : null}
      {podeAprovarAqui ? <Botao rotulo="Aprovar aluno" aoTocar={() => setPedido({ tipo: 'aprovar' })} desabilitado={!!decidindo} /> : null}
    </>
  ) : null;
  const selos = dados ? <SelosDaInscricao dados={dados} /> : null;
  // PC: selos e decisões no cabeçalho, ao lado do ✕. Celular: selos na primeira linha do corpo e decisões no rodapé fixo.
  const noCabecalho = width >= LARGURA_MENU_LATERAL;
  return (
    <Folha visivel={!!id} titulo={dados?.nome ?? 'Inscrição'} subtitulo={dados ? `Inscrição em ${dataHoraParaTela(dados.criadaEm)}` : undefined}
      aoFechar={fechar} largura={LARGURA_DO_MODAL_DO_INTERESSADO} telaCheiaNoCelular
      acaoNoTopo={noCabecalho && dados ? <View style={estilos.topo}>{selos}{decisoes}</View> : undefined}
      rodape={noCabecalho ? undefined : decisoes ?? undefined}>
      {detalhe.erro ? <MensagemErro texto={textoDoErro(detalhe.erro)} tentarDeNovo={detalhe.recarregar} erro={detalhe.erro} /> : null}
      {!dados && !detalhe.erro ? <Esqueleto /> : null}
      {dados ? (
        <Conteudo key={dados.id} dados={dados} responsaveis={responsaveis} aoFechar={fechar} rascunhos={rascunhos}
          topo={noCabecalho ? null : selos} larguraDoCorpo={larguraDoCorpoDoInteressado(width)}
          pedido={pedido} aoPedir={setPedido} aoFecharPedido={() => setPedido(null)} aprovadaAqui={aceitaId === dados.id}
          aoDecidindo={setDecidindo} aoAceitar={() => setAceitaId(dados.id)}
          aoMudarLista={aoMudar} aoAtualizar={(d) => { detalhe.definir(d, `inscricao:${d.id}`); aoMudar(); }}
          aoRecarregar={() => { detalhe.recarregar(); aoMudar(); }} aoAbrirOutra={aoAbrirOutra} />
      ) : null}
    </Folha>
  );
}

/** Etapa (ou situação final), cortesia, ciclo e pagamento acompanhado; "Não controlado" (o padrão) não tem selo. */
function SelosDaInscricao({ dados }: { dados: InscricaoDetalhe }) {
  const situacao = seloDaSituacao(dados.situacao);
  const tentativas = estaAberta(dados.situacao) ? textoDeTentativas(dados.tentativasSemResposta) : null;
  const pagamento = seloDoPagamentoNoCabecalho(dados.pagamento, dados.cobrancaOnline?.situacao === 'ABERTA');
  return (
    <View style={estilos.selos}>
      <Selo texto={situacao.texto} tipo={situacao.tipo} />
      {dados.situacao === 'ACEITA' && dados.aceitaSemCobranca ? <Selo texto="Aceita sem cobrança (cortesia)" tipo="neutro" /> : null}
      {dados.ciclo > 1 ? <Selo texto={`${dados.ciclo}º atendimento`} tipo="neutro" /> : null}
      {pagamento ? <Selo texto={pagamento.texto} tipo={pagamento.tipo} /> : null}
      {tentativas ? <Selo texto={tentativas} tipo="neutro" /> : null}
    </View>
  );
}

function Conteudo({ dados, responsaveis, rascunhos, topo, larguraDoCorpo, aoFechar, aoMudarLista, aoAtualizar, aoRecarregar, pedido, aoPedir, aoFecharPedido, aprovadaAqui, aoDecidindo, aoAceitar, aoAbrirOutra }: {
  dados: InscricaoDetalhe;
  /** Notas não enviadas, por inscrição (da folha, em memória). */
  rascunhos: Map<string, string>;
  /** Selos no topo do corpo (celular); no PC ficam no cabeçalho e isto é `null`. */
  topo: ReactNode;
  /** Largura do corpo (pela janela): decide uma ou duas colunas. */
  larguraDoCorpo: number;
  /** Botão do cabeçalho tocado (ou pedido do Kanban): abre a confirmação correspondente. */
  pedido: PedidoDaFolha | null;
  aoPedir: (p: PedidoDaFolha) => void;
  aoFecharPedido: () => void;
  /** Aprovada nesta folha: o resultado (com o link da anamnese, que não volta) fica aberto mesmo que o detalhe já diga ACEITA. */
  aprovadaAqui: boolean;
  /** Mantém o botão do cabeçalho em "carregando" enquanto a decisão vai à API. */
  aoDecidindo: (d: PedidoDaFolha['tipo'] | null) => void;
  /** A inscrição virou aluno: as decisões saem do cabeçalho. */
  aoAceitar: () => void;
  responsaveis: readonly ResponsavelEquipe[];
  aoFechar: () => void;
  aoMudarLista: () => void;
  aoAtualizar: (d: InscricaoDetalhe) => void;
  aoRecarregar: () => void;
  aoAbrirOutra: (id: string) => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { pode, marca } = useSessao();
  const { avisar } = useAviso();
  const avisoDoPlano = useAvisoDoPlano(aoFechar);
  const podeAlterar = pode('INSCRICAO_ALTERAR');
  const podeVerAluno = pode('ALUNO_LER');
  const abrirWhatsApp = useAbrirWhatsApp();
  const duasColunas = larguraDoCorpo >= DUAS_COLUNAS;

  const [situacao, setSituacao] = useState<SituacaoInscricao>(dados.situacao);
  const [pagamento, setPagamento] = useState<PagamentoInscricao>(dados.pagamento);
  const [responsavelId, setResponsavelId] = useState(dados.responsavelId ?? SEM_RESPONSAVEL);
  const [origem, setOrigem] = useState<Origem | ''>(dados.origem ?? SEM_ORIGEM);
  // Versão nova (andamento salvo aqui ou recarregado): o andamento volta ao gravado, sem remontar a folha. Antes a
  // folha era remontada pela versão e a nota ainda não acrescentada sumia (achado F2).
  const [versaoVista, setVersaoVista] = useState(dados.versao);
  if (versaoVista !== dados.versao) {
    setVersaoVista(dados.versao);
    setSituacao(dados.situacao);
    setPagamento(dados.pagamento);
    setResponsavelId(dados.responsavelId ?? SEM_RESPONSAVEL);
    setOrigem(dados.origem ?? SEM_ORIGEM);
  }
  const [nota, setNotaNaTela] = useState(() => rascunhos.get(dados.id) ?? '');
  const setNota = (texto: string) => {
    setNotaNaTela(texto);
    if (texto) rascunhos.set(dados.id, texto);
    else rascunhos.delete(dados.id);
  };
  // Resposta que chega depois de a folha trocar de inscrição (ou fechar) não mexe na tela atual (achado F3): só a
  // lista é atualizada.
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; };
  }, []);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const [alunoExistente, setAlunoExistente] = useState<string | null>(null);
  const [respondendo, setRespondendo] = useState(false);
  const [aba, setAba] = useState<AbaDaInscricao>('atendimento');
  const historico = useRef<View>(null);
  // "Ver histórico completo" some junto com a aba dele: na web o foco (e a rolagem) vão para o histórico.
  const verHistorico = () => {
    setAba('historico');
    if (Platform.OS === 'web') requestAnimationFrame(() => historico.current?.focus());
  };
  // Encerrar: a situação vem do pedido (Kanban) e pode ser trocada no painel; o motivo é obrigatório.
  const [encerramento, setEncerramento] = useState<Encerramento>(pedido?.tipo === 'encerrar' ? pedido.situacao : 'RECUSADA');
  // Quem combinou uma data já chega com o porquê escrito (dá para trocar).
  const [motivoReabertura, setMotivoReabertura] = useState(() => motivoDeChamarDeNovo(dados.chamarDeNovoEm));
  const [pedidoVisto, setPedidoVisto] = useState(pedido);
  if (pedidoVisto !== pedido) {
    setPedidoVisto(pedido);
    if (pedido?.tipo === 'encerrar') setEncerramento(pedido.situacao);
    if (pedido?.tipo === 'reabrir') setMotivoReabertura(motivoDeChamarDeNovo(dados.chamarDeNovoEm));
  }
  const [motivo, setMotivo] = useState<MotivoEncerramento | null>(null);
  const [motivoDetalhe, setMotivoDetalhe] = useState('');
  // "Chamar de novo em" é só da desistência: em "Recusada" o campo some e a data não vai.
  const [chamarEm, setChamarEm] = useState('');
  const chamar = chamarDeNovoDaTela(encerramento === 'DESISTIU' ? chamarEm : '', hoje);
  // O dinheiro do link já entrou e não volta sozinho: a API só encerra com esta ciência.
  const pagouOnline = dados.pagamento === 'PAGO_ONLINE';
  const [ciente, setCiente] = useState(false);

  const mudouOrigem = origem !== (dados.origem ?? SEM_ORIGEM);
  const mudouAndamento = situacao !== dados.situacao || pagamento !== dados.pagamento
    || responsavelId !== (dados.responsavelId ?? SEM_RESPONSAVEL) || mudouOrigem;
  const encerrada = estaEncerradaSemAluno(dados.situacao);

  /** Erro comum: conflito de versão recarrega; limite do plano vai para o aviso do plano; o resto fica na folha. */
  const falhou = (e: unknown) => {
    if (!montado.current) return;
    setOcupado(null);
    aoDecidindo(null);
    const aluno = alunoDoConflito(e);
    if (aluno) {
      setAlunoExistente(aluno);
      setErro(e);
      return;
    }
    if (codigoApi(e) === 'CONFLITO_EDICAO') {
      avisar('A inscrição foi alterada em outro lugar. Recarregamos para você conferir.', 'neutro');
      aoRecarregar();
      return;
    }
    if (avisoDoPlano(e)) return;
    setErro(e);
  };

  const executar: Executar = (tipo, acao, sucesso, depois) => {
    setOcupado(tipo);
    setErro(null);
    setAlunoExistente(null);
    acao().then((d) => {
      if (!montado.current) {
        aoMudarLista();
        return;
      }
      setOcupado(null);
      aoDecidindo(null);
      if (tipo === 'nota') setNota('');
      if (sucesso) avisar(sucesso, 'sucesso');
      depois?.();
      aoAtualizar(d);
    }, falhou);
  };

  const salvarAndamento = () => {
    const mudouLinha = situacao !== dados.situacao || pagamento !== dados.pagamento
      || responsavelId !== (dados.responsavelId ?? SEM_RESPONSAVEL);
    const novaOrigem = origem || null;
    executar('andamento', async () => {
      let atual = dados;
      if (mudouLinha) {
        atual = await alterarInscricao(dados.id, { situacao, pagamento, responsavelId: responsavelId || null, versao: dados.versao });
      }
      // A origem tem rota própria; vai com a versão que o andamento acabou de gravar.
      if (mudouOrigem) atual = await origemDaInscricao(dados.id, novaOrigem, atual.versao);
      return atual;
    }, 'Andamento salvo.');
  };

  const acrescentarNota = () => {
    if (!nota.trim()) return;
    executar('nota', () => notaNaInscricao(dados.id, nota.trim()), 'Nota acrescentada.');
  };

  const encerrar = () => {
    if (!motivo || chamar.erro || (pagouOnline && !ciente)) return;
    aoFecharPedido();
    aoDecidindo('encerrar');
    executar('encerrar', () => encerrarInscricao(dados.id, {
      situacao: encerramento, motivo, detalhe: motivoDetalhe.trim() || null, versao: dados.versao,
      ...(pagouOnline ? { cienteDoPagamento: true } : {}), ...(chamar.data ? { chamarDeNovoEm: chamar.data } : {}),
    }), encerramento === 'RECUSADA' ? 'Inscrição recusada.' : 'Desistência registrada.', () => { setMotivo(null); setMotivoDetalhe(''); setChamarEm(''); setCiente(false); });
  };

  const reabrir = () => {
    if (!motivoReabertura.trim()) return;
    const vaiChamar = pedido?.tipo === 'reabrir' && pedido.chamar;
    aoFecharPedido();
    aoDecidindo('reabrir');
    executar('reabrir', () => reabrirInscricao(dados.id, motivoReabertura.trim(), dados.versao), 'Atendimento reaberto.',
      () => { if (vaiChamar) aoPedir(pedidoDeContato('chamar')); });
  };

  const abrirFicha = (alunoId: string) => {
    aoFechar();
    router.push(`/treinador/alunos/${alunoId}`);
  };

  const proposta = dados.proposta;
  const planoDaPessoa = planoDoInteressado(dados);

  // O retorno mais urgente (atrasado ou de hoje) aparece no rótulo da aba, para quem está nas outras duas.
  const retornoMaisAntigo = dados.retornos.filter((r) => !r.concluidoEm).map((r) => r.data).sort()[0];
  const abas = [
    { valor: 'atendimento' as const, rotulo: 'Atendimento',
      detalhe: estaAberta(dados.situacao) && retornoMaisAntigo ? seloDoRetorno(retornoMaisAntigo, hoje)?.texto : undefined },
    ...(temRespostas(dados) ? [{ valor: 'inscricao' as const, rotulo: 'Inscrição' }] : []),
    { valor: 'historico' as const, rotulo: 'Proposta e histórico', detalhe: temProposta(proposta) ? 'Com proposta' : undefined },
  ];
  const colunas = duasColunas ? estilos.duasColunas : estilos.umaColuna;
  const coluna = duasColunas ? estilos.coluna : estilos.umaColuna;

  // A inscrição que já se resolveu: o desfecho vem antes de tudo na aba Atendimento.
  const desfecho = (
    <>
      {dados.situacao === 'ACEITA' ? (
        <Cartao titulo="Aluno cadastrado" nivel={3}
          descricao={`Esta inscrição já virou aluno${dados.aceitaEm ? ` em ${dataHoraParaTela(dados.aceitaEm)}` : ''}.${dados.aceitaSemCobranca ? ' Aceita sem cobrança (cortesia).' : ''}`}>
          {dados.alunoId && podeGerarCobranca(dados) ? (
            <GerarCobrancaDoInteressado alunoId={dados.alunoId} nomeDoAluno={dados.nome} plano={planoDaPessoa}
              valorDaProposta={proposta.valorCentavos} pagamentoConfirmado={dados.pagamento === 'CONFIRMADO_MANUAL'} />
          ) : null}
          {dados.pagamento === 'PAGO_ONLINE' ? (
            <Texto variante="pequeno">O pagamento online entrou como a primeira cobrança do aluno. As próximas ficam no Financeiro, na ficha dele.</Texto>
          ) : null}
          {dados.alunoId && podeVerAluno ? (
            <LinhaDeAcoes><Botao rotulo="Abrir ficha" aoTocar={() => abrirFicha(dados.alunoId ?? '')} /></LinhaDeAcoes>
          ) : null}
        </Cartao>
      ) : null}
      {encerrada ? (
        <Cartao titulo={dados.situacao === 'RECUSADA' ? 'Inscrição recusada' : 'A pessoa desistiu'} nivel={3}
          aoLadoDoTitulo={<DicaDeTexto rotulo="Sobre o encerramento" texto={pagouOnline ? 'Quem pagou pelo link não é apagado: 180 dias depois da última atividade saem as respostas, o objetivo, as notas e o histórico do atendimento, e ficam só a identificação e o pagamento.' : 'Recusadas e desistentes sem atividade são apagadas sozinhas depois de 180 dias.'} />}>
          <CampoLeitura rotulo="Motivo" valor={rotuloDoMotivo(dados.motivoEncerramento)} />
          <CampoLeitura rotulo="Detalhe" valor={dados.motivoDetalhe} />
          {dados.chamarDeNovoEm ? <CampoLeitura rotulo="Chamar de novo em" valor={dataParaTela(dados.chamarDeNovoEm)} /> : null}
          <Texto variante="pequeno">
            {dados.encerradaEm ? `Encerrada por ${dados.encerradaPorNome ?? SEM_DADO} em ${dataHoraParaTela(dados.encerradaEm)}.` : 'Encerramento sem registro de quem e quando.'}
          </Texto>
        </Cartao>
      ) : null}
    </>
  );

  const contato = podeAlterar && estaAberta(dados.situacao) && pedido && 'pedidoId' in pedido ? pedido : null;
  const perguntarComoFoi = () => aoPedir(pedidoDeContato('como_foi'));
  const abrirConversa = () => abrirWhatsApp(dados, () => { perguntarComoFoi(); aoRecarregar(); }, aoFechar);

  return (
    <View style={estilos.corpo}>
      {topo}
      <SemelhantesDaInscricao dados={dados} podeAlterar={podeAlterar} podeVerAluno={podeVerAluno} executar={executar} ocupado={ocupado}
        aoAbrirOutra={aoAbrirOutra} aoAbrirFicha={abrirFicha} />

      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      {alunoExistente && podeVerAluno ? (
        <LinhaDeAcoes>
          <Botao rotulo="Abrir ficha do aluno" tipo="secundario" aoTocar={() => abrirFicha(alunoExistente)} />
        </LinhaDeAcoes>
      ) : null}
      {contato ? (
        <ComoFoi key={contato.pedidoId} pedido={contato} dados={dados} responsaveis={responsaveis} executar={executar} ocupado={ocupado}
          aoAbrirWhatsApp={abrirConversa} aoFechar={aoFecharPedido} />
      ) : null}

      <Abas abas={abas} ativa={aba} aoMudar={setAba} vao={espaco(2)}>
        {/* Atendimento e proposta ficam montadas (só escondidas): trocar de aba não perde o que está sendo preenchido. */}
        <View style={aba === 'atendimento' ? estilos.corpo : estilos.escondida}>
          {desfecho}
          {/* A barra das etapas espelha o Etapa do Andamento: tocar escolhe, só o "Salvar andamento" grava. */}
          {estaAberta(situacao) ? (
            <BarraDeEtapas etapa={situacao} aoEscolher={podeAlterar && podeAceitar(dados.situacao) ? setSituacao : undefined} />
          ) : null}
          <View style={colunas}>
            <View style={coluna}>
              <ContatoDaInscricao dados={dados} podeAlterar={podeAlterar} aoAbrirWhatsApp={abrirConversa} aoResponder={() => setRespondendo(true)}
                aoRegistrar={() => aoPedir(pedidoDeContato('registrar_contato'))} />
              <Andamento dados={dados} podeAlterar={podeAlterar} responsaveis={responsaveis} situacao={situacao} aoMudarSituacao={setSituacao}
                pagamento={pagamento} aoMudarPagamento={setPagamento} responsavelId={responsavelId} aoMudarResponsavel={setResponsavelId}
                origem={origem} aoMudarOrigem={setOrigem} mudou={mudouAndamento} salvando={ocupado === 'andamento'} aoSalvar={salvarAndamento} preencher={duasColunas} />
            </View>
            <View style={coluna}>
              <RetornosDaInscricao dados={dados} podeAlterar={podeAlterar} responsaveis={responsaveis} executar={executar} ocupado={ocupado} />
              <NotasDaInscricao dados={dados} podeAlterar={podeAlterar} nota={nota} aoMudarNota={setNota} aoAcrescentar={acrescentarNota}
                acrescentando={ocupado === 'nota'} aoVerTudo={verHistorico} preencher={duasColunas} />
            </View>
          </View>
        </View>
        {aba === 'inscricao' ? <RespostasDaInscricao dados={dados} /> : null}
        <View style={aba === 'historico' ? colunas : estilos.escondida}>
          <View style={coluna}>
            <PropostaDaInscricao dados={dados} podeEditar={podeAlterar && dados.situacao !== 'ACEITA'} executar={executar} ocupado={ocupado}
              preencher={duasColunas} />
          </View>
          <View ref={historico} tabIndex={-1} style={coluna}>
            <HistoricoDaInscricao dados={dados} preencher={duasColunas} />
          </View>
        </View>
      </Abas>

      <RespostaComModelo visivel={respondendo || (pedido?.tipo === 'responder_modelo' && podeAlterar)} dados={dados} consultoria={marca?.nome ?? null}
        aoFechar={() => { setRespondendo(false); if (pedido?.tipo === 'responder_modelo') aoFecharPedido(); }}
        aoRegistrar={aoRecarregar} aoAbriuWhatsApp={estaAberta(dados.situacao) ? perguntarComoFoi : undefined} />

      <FolhaAprovarAluno visivel={pedido?.tipo === 'aprovar' && (aprovadaAqui || (podeAlterar && pode('ALUNO_ALTERAR') && podeAprovar(dados.situacao)))}
        dados={dados} aoFechar={(aprovou) => { aoFecharPedido(); if (aprovou) aoRecarregar(); }}
        aoAprovado={() => { aoAceitar(); aoMudarLista(); }} aoRecarregar={aoRecarregar} aoAbrirFicha={abrirFicha} />
      <PainelConfirmacao visivel={pedido?.tipo === 'encerrar' && podeAlterar && podeEncerrar(dados.situacao)} titulo="Encerrar atendimento?" perigo
        mensagem={mensagemDoEncerramento(dados)}
        rotuloConfirmar={encerramento === 'RECUSADA' ? 'Recusar' : 'Registrar desistência'} aoConfirmar={encerrar} aoCancelar={aoFecharPedido}
        desabilitado={!motivo || !!chamar.erro || (pagouOnline && !ciente)}
        motivo={!motivo ? 'Escolha o motivo.' : chamar.erro ? 'Confira a data de chamar de novo.' : 'Confirme que está ciente do pagamento.'}>
        <Escolha rotulo="Como encerrar" opcoes={ENCERRAMENTOS} valor={encerramento} aoMudar={setEncerramento} />
        <Escolha rotulo="Motivo" opcoes={OPCOES_MOTIVO} valor={motivo} aoMudar={setMotivo} />
        <Campo rotulo="Detalhe (opcional)" valor={motivoDetalhe} aoMudar={setMotivoDetalhe} maxLength={LIMITES_INSCRICAO.motivoDetalhe} linhas={2} />
        {encerramento === 'DESISTIU' ? (
          <View style={estilos.campoComNota}>
            <CampoData rotulo="Chamar de novo em (opcional)" valor={chamarEm} aoMudar={setChamarEm} erro={chamarEm.length === 10 ? chamar.erro : null} />
            <Texto variante="pequeno">No dia, a pessoa volta em Para fazer agora. Vale até 179 dias.</Texto>
          </View>
        ) : null}
        {pagouOnline ? (
          <CaixaSelecao rotulo="Sei que o dinheiro foi recebido e que o estorno não é automático" marcado={ciente} aoMudar={setCiente} />
        ) : null}
      </PainelConfirmacao>
      <PainelConfirmacao visivel={pedido?.tipo === 'reabrir' && podeAlterar && podeReabrir(dados.situacao)} titulo={pedido?.tipo === 'reabrir' && pedido.chamar ? 'Reabrir e chamar?' : 'Reabrir atendimento?'}
        mensagem="A inscrição volta para Em contato num novo ciclo. O encerramento anterior fica no histórico."
        rotuloConfirmar="Reabrir" aoConfirmar={reabrir} aoCancelar={aoFecharPedido}
        desabilitado={!motivoReabertura.trim()} motivo="Escreva por que está reabrindo.">
        <Campo rotulo="Por que reabrir" valor={motivoReabertura} aoMudar={setMotivoReabertura} maxLength={LIMITES_INSCRICAO.motivoReabertura}
          placeholder="Ex.: a pessoa voltou a procurar" />
      </PainelConfirmacao>
    </View>
  );
}

/** O que acontece com o dinheiro ao encerrar: o app nunca devolve pagamento sozinho. */
function mensagemDoEncerramento(dados: InscricaoDetalhe): string {
  if (dados.pagamento === 'PAGO_ONLINE') {
    return `O pagamento de ${centavosParaTela(dados.cobrancaOnline?.valorCentavos ?? null)} pelo link já foi recebido. Encerrar não devolve o dinheiro: o estorno não é automático e, se for o caso, é feito por você no provedor. A inscrição sai da fila.`;
  }
  const link = dados.cobrancaOnline?.situacao === 'ABERTA' ? ' O link de pagamento em aberto será cancelado.' : '';
  return `A inscrição sai da fila de atendimento.${link} Recusadas e desistentes sem atividade são apagadas sozinhas depois de 180 dias; dá para reabrir antes disso.`;
}

/**
 * Andamento: etapa e pagamento (registro manual) em segmentados, Responsável e Origem lado a lado com o rótulo em cima.
 * Nada grava antes do "Salvar andamento", que fica apagado sem mudança (o motivo vai na dica) e mostra "Alterações não
 * salvas" quando há. Quem não altera só lê.
 */
function Andamento({ dados, podeAlterar, responsaveis, situacao, aoMudarSituacao, pagamento, aoMudarPagamento, responsavelId,
  aoMudarResponsavel, origem, aoMudarOrigem, mudou, salvando, aoSalvar, preencher }: {
  dados: InscricaoDetalhe;
  podeAlterar: boolean;
  responsaveis: readonly ResponsavelEquipe[];
  situacao: SituacaoInscricao;
  aoMudarSituacao: (s: SituacaoInscricao) => void;
  pagamento: PagamentoInscricao;
  aoMudarPagamento: (p: PagamentoInscricao) => void;
  responsavelId: string;
  aoMudarResponsavel: (id: string) => void;
  origem: Origem | '';
  aoMudarOrigem: (o: Origem | '') => void;
  mudou: boolean;
  salvando: boolean;
  aoSalvar: () => void;
  /** Último cartão da coluna: estica até a base dela. */
  preencher?: boolean;
}) {
  const { cores } = useTema();
  const situacaoTela = seloDaSituacao(dados.situacao);
  const pagamentoTela = seloDoPagamento(dados.pagamento);
  // O responsável gravado pode ter saído da equipe: entra como opção para o campo mostrar quem é.
  const opcoesDeResponsavel = [
    { valor: SEM_RESPONSAVEL, rotulo: 'Sem responsável' },
    ...responsaveis.map((r) => ({ valor: r.id, rotulo: r.nome })),
    ...(responsavelId && !responsaveis.some((r) => r.id === responsavelId)
      ? [{ valor: responsavelId, rotulo: dados.responsavelId === responsavelId ? dados.responsavelNome ?? 'Membro inativo' : 'Membro inativo' }] : []),
  ];
  const online = dados.pagamento === 'PAGO_ONLINE';
  const confirmado = online ? (
    <Texto variante="pequeno">{`Confirmado pelo provedor em ${dataParaTela(dados.cobrancaOnline?.pagaEm ?? null)}. Não muda à mão.`}</Texto>
  ) : dados.pagamento === 'CONFIRMADO_MANUAL' ? (
    <Texto variante="pequeno">Confirmado por {dados.pagamentoConfirmadoPorNome ?? SEM_DADO} em {dataHoraParaTela(dados.pagamentoConfirmadoEm)}.</Texto>
  ) : null;
  return (
    <Cartao titulo="Andamento" nivel={3} preencher={preencher} style={preencher ? ESTICAR : undefined}
      aoLadoDoTitulo={<DicaDeTexto rotulo="Sobre o andamento" texto="O pagamento marcado aqui é registro da equipe: o app só confere o que é pago pelo link." />}>
      {podeAlterar && podeAceitar(dados.situacao) ? (
        <Escolha rotulo="Etapa" opcoes={situacoesDoAndamento(dados.situacao)} valor={situacao} aoMudar={aoMudarSituacao} />
      ) : (
        <CampoLeitura rotulo="Situação" valor={situacaoTela.texto} />
      )}
      {podeAlterar ? (
        <>
          <View style={estilos.campoComNota}>
            {online ? <CampoLeitura rotulo="Pagamento" valor={pagamentoTela.texto} />
              : <Escolha rotulo="Pagamento (registro manual)" opcoes={OPCOES_PAGAMENTO} valor={pagamento} aoMudar={aoMudarPagamento} />}
            {confirmado}
          </View>
          <View style={estilos.ladoALado}>
            <EscolhaSuspensa<string> rotulo="Responsável" titulo="Responsável pela inscrição" style={estilos.metade}
              opcoes={opcoesDeResponsavel} valor={responsavelId} aoMudar={aoMudarResponsavel} />
            {/* Dez opções: lista suspensa de escolha única, sem busca (os chips ocupavam quatro linhas). */}
            <EscolhaSuspensa<Origem | ''> rotulo="Origem" titulo="Origem da inscrição" semBusca style={estilos.metade}
              opcoes={[{ valor: SEM_ORIGEM, rotulo: 'Não informada' }, ...OPCOES_ORIGEM]} valor={origem} aoMudar={aoMudarOrigem} />
          </View>
          <View style={estilos.salvar}>
            {mudou ? <Texto variante="pequeno" cor={cores.atencao}>● Alterações não salvas</Texto> : null}
            <DicaDoBotao rotulo="Salvar andamento" motivo={mudou ? undefined : 'Nada mudou no andamento.'}>
              {(motivoNoBotao) => (
                <Botao rotulo="Salvar andamento" tipo="secundario" aoTocar={aoSalvar} carregando={salvando}
                  desabilitado={!mudou} motivo={motivoNoBotao} />
              )}
            </DicaDoBotao>
          </View>
        </>
      ) : (
        <>
          <View style={estilos.campoComNota}>
            <CampoLeitura rotulo={online ? 'Pagamento' : 'Pagamento (registro manual)'} valor={pagamentoTela.texto} />
            {confirmado}
          </View>
          <View style={estilos.ladoALado}>
            <View style={estilos.metade}>
              <CampoLeitura rotulo="Responsável" valor={dados.responsavelNome ?? (dados.responsavelId ? 'Membro inativo' : 'Sem responsável')} />
            </View>
            <View style={estilos.metade}><CampoLeitura rotulo="Origem" valor={rotuloDaOrigem(dados.origem)} /></View>
          </View>
        </>
      )}
    </Cartao>
  );
}

/** O cartão cresce até a base da coluna (o `preencher` estica o corpo dele junto). */
const ESTICAR = { flexGrow: 1 } as const;

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  selos: { flexDirection: 'row', gap: espaco(0.75), flexWrap: 'wrap', alignItems: 'center' },
  escondida: { display: 'none' },
  // As colunas esticam até a mais alta; o último cartão de cada uma cresce até a base (`preencher`), sem faixa vazia.
  duasColunas: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(2) },
  umaColuna: { gap: espaco(2) },
  coluna: { flex: 1, minWidth: 0, gap: espaco(2) },
  campoComNota: { gap: espaco(0.75) },
  ladoALado: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  metade: { flexGrow: 1, flexBasis: 200, minWidth: 0 },
  salvar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1.5) },
});
