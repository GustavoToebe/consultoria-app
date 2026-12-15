import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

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
import { planoDoInteressado, podeGerarCobranca } from '../../dominio/cobrancaDoInteressado';
import { dataHoraParaTela, SEM_DADO } from '../../dominio/formatos';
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
  situacoesDoAndamento,
} from '../../dominio/inscricoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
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
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useAvisoDoPlano } from '../../ui/useAvisoDoPlano';
import { useCarregar } from '../../ui/useCarregar';
import { BarraDeEtapas } from './BarraDeEtapas';
import { ContatoDaInscricao } from './ContatoDaInscricao';
import type { Executar } from './executar';
import { FolhaAprovarAluno } from './FolhaAprovarAluno';
import { GerarCobrancaDoInteressado } from './GerarCobrancaDoInteressado';
import { HistoricoDaInscricao } from './HistoricoDaInscricao';
import { PropostaDaInscricao } from './PropostaDaInscricao';
import { RespostaComModelo } from './RespostaComModelo';
import { RespostasDaInscricao } from './RespostasDaInscricao';
import { RetornosDaInscricao } from './RetornosDaInscricao';
import { SemelhantesDaInscricao } from './SemelhantesDaInscricao';

/** Largura do detalhe do interessado no PC (pedido de 14/12): cabem as duas colunas, Inscrição e Atendimento. */
export const LARGURA_DO_MODAL_DO_INTERESSADO = 1100;
/** Corpo a partir do qual as duas colunas ficam lado a lado; abaixo, uma só (Inscrição e depois Atendimento). */
const DUAS_COLUNAS = 1000;

/** Largura do corpo pela janela (sem medir: nada salta ao abrir), como a do modal da cobrança. */
export function larguraDoCorpoDoInteressado(larguraDaJanela: number): number {
  const margem = 2 * espaco(2);
  const painel = larguraDaJanela >= LARGURA_MENU_LATERAL ? Math.min(LARGURA_DO_MODAL_DO_INTERESSADO, larguraDaJanela - margem) : larguraDaJanela;
  return Math.max(0, painel - margem);
}

const SEM_RESPONSAVEL = '';
const SEM_ORIGEM = '';

/** O que abrir junto com a folha (Kanban): a aprovação do aluno, a confirmação do encerramento ou a da reabertura. */
export type PedidoDaFolha =
  | { tipo: 'aprovar' }
  | { tipo: 'encerrar'; situacao: Encerramento }
  | { tipo: 'reabrir' };

/**
 * Uma inscrição aberta na fila, num modal largo (14/12; tela inteira no celular): no cabeçalho o nome como veio, a data
 * da inscrição, os selos de etapa e pagamento e as decisões (Encerrar, Reabrir, Aprovar aluno); embaixo a barra das
 * etapas, o aviso de possível duplicidade e duas colunas, Inscrição (contato, respostas, proposta) e Atendimento
 * (andamento, retornos, histórico com as notas). No celular a faixa do topo não quebra linha, então selos e decisões
 * descem para a primeira linha do corpo. A API confere permissão e versão em tudo; aqui só se escolhe o que mostrar.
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
  // A decisão (Aprovar/Encerrar/Reabrir) fica no cabeçalho, sempre ao alcance; a confirmação, no conteúdo.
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
  // PC: selos e decisões no cabeçalho, ao lado do ✕. Celular: na primeira linha do corpo.
  const noCabecalho = width >= LARGURA_MENU_LATERAL;
  const topo = selos || decisoes ? <View style={estilos.topo}>{selos}{decisoes}</View> : null;
  return (
    <Folha visivel={!!id} titulo={dados?.nome ?? 'Inscrição'} subtitulo={dados ? `Inscrição em ${dataHoraParaTela(dados.criadaEm)}` : undefined}
      aoFechar={fechar} largura={LARGURA_DO_MODAL_DO_INTERESSADO} telaCheiaNoCelular acaoNoTopo={noCabecalho ? topo : undefined}>
      {detalhe.erro ? <MensagemErro texto={textoDoErro(detalhe.erro)} tentarDeNovo={detalhe.recarregar} erro={detalhe.erro} /> : null}
      {!dados && !detalhe.erro ? <Esqueleto /> : null}
      {dados ? (
        <Conteudo key={dados.id} dados={dados} responsaveis={responsaveis} aoFechar={fechar} rascunhos={rascunhos}
          topo={noCabecalho ? null : topo} larguraDoCorpo={larguraDoCorpoDoInteressado(width)}
          pedido={pedido} aoFecharPedido={() => setPedido(null)} aprovadaAqui={aceitaId === dados.id}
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
  const pagamento = seloDoPagamentoNoCabecalho(dados.pagamento);
  return (
    <View style={estilos.selos}>
      <Selo texto={situacao.texto} tipo={situacao.tipo} />
      {dados.situacao === 'ACEITA' && dados.aceitaSemCobranca ? <Selo texto="Aceita sem cobrança (cortesia)" tipo="neutro" /> : null}
      {dados.ciclo > 1 ? <Selo texto={`${dados.ciclo}º atendimento`} tipo="neutro" /> : null}
      {pagamento ? <Selo texto={pagamento.texto} tipo={pagamento.tipo} /> : null}
    </View>
  );
}

function Conteudo({ dados, responsaveis, rascunhos, topo, larguraDoCorpo, aoFechar, aoMudarLista, aoAtualizar, aoRecarregar, pedido, aoFecharPedido, aprovadaAqui, aoDecidindo, aoAceitar, aoAbrirOutra }: {
  dados: InscricaoDetalhe;
  /** Notas não enviadas, por inscrição (da folha, em memória). */
  rascunhos: Map<string, string>;
  /** Selos e decisões no topo do corpo (celular); no PC ficam no cabeçalho e isto é `null`. */
  topo: ReactNode;
  /** Largura do corpo (pela janela): decide uma ou duas colunas. */
  larguraDoCorpo: number;
  /** Botão do cabeçalho tocado (ou pedido do Kanban): abre a confirmação correspondente. */
  pedido: PedidoDaFolha | null;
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
  const { pode, marca } = useSessao();
  const { avisar } = useAviso();
  const avisoDoPlano = useAvisoDoPlano(aoFechar);
  const podeAlterar = pode('INSCRICAO_ALTERAR');
  const podeVerAluno = pode('ALUNO_LER');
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
  // Encerrar: a situação vem do pedido (Kanban) e pode ser trocada no painel; o motivo é obrigatório.
  const [encerramento, setEncerramento] = useState<Encerramento>(pedido?.tipo === 'encerrar' ? pedido.situacao : 'RECUSADA');
  const [pedidoVisto, setPedidoVisto] = useState(pedido);
  if (pedidoVisto !== pedido) {
    setPedidoVisto(pedido);
    if (pedido?.tipo === 'encerrar') setEncerramento(pedido.situacao);
  }
  const [motivo, setMotivo] = useState<MotivoEncerramento | null>(null);
  const [motivoDetalhe, setMotivoDetalhe] = useState('');
  const [motivoReabertura, setMotivoReabertura] = useState('');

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
      avisar(sucesso, 'sucesso');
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
    if (!motivo) return;
    aoFecharPedido();
    aoDecidindo('encerrar');
    executar('encerrar', () => encerrarInscricao(dados.id, {
      situacao: encerramento, motivo, detalhe: motivoDetalhe.trim() || null, versao: dados.versao,
    }), encerramento === 'RECUSADA' ? 'Inscrição recusada.' : 'Desistência registrada.', () => { setMotivo(null); setMotivoDetalhe(''); });
  };

  const reabrir = () => {
    if (!motivoReabertura.trim()) return;
    aoFecharPedido();
    aoDecidindo('reabrir');
    executar('reabrir', () => reabrirInscricao(dados.id, motivoReabertura.trim(), dados.versao), 'Atendimento reaberto.',
      () => setMotivoReabertura(''));
  };

  const abrirFicha = (alunoId: string) => {
    aoFechar();
    router.push(`/treinador/alunos/${alunoId}`);
  };

  const proposta = dados.proposta;
  const planoDaPessoa = planoDoInteressado(dados);

  const inscricaoColuna = (
    <>
      <ContatoDaInscricao dados={dados} podeAlterar={podeAlterar} aoResponder={() => setRespondendo(true)} />
      <RespostasDaInscricao dados={dados} />
      <PropostaDaInscricao dados={dados} podeEditar={podeAlterar && dados.situacao !== 'ACEITA'} executar={executar} ocupado={ocupado}
        preencher={duasColunas} />
    </>
  );
  const atendimentoColuna = (
    <>
      {dados.situacao === 'ACEITA' ? (
        <Cartao titulo="Aluno cadastrado" nivel={3}
          descricao={`Esta inscrição já virou aluno${dados.aceitaEm ? ` em ${dataHoraParaTela(dados.aceitaEm)}` : ''}.${dados.aceitaSemCobranca ? ' Aceita sem cobrança (cortesia).' : ''}`}>
          {dados.alunoId && podeGerarCobranca(dados) ? (
            <GerarCobrancaDoInteressado alunoId={dados.alunoId} nomeDoAluno={dados.nome} plano={planoDaPessoa}
              valorDaProposta={proposta.valorCentavos} pagamentoConfirmado={dados.pagamento === 'CONFIRMADO_MANUAL'} />
          ) : null}
          {dados.alunoId && podeVerAluno ? (
            <LinhaDeAcoes><Botao rotulo="Abrir ficha" aoTocar={() => abrirFicha(dados.alunoId ?? '')} /></LinhaDeAcoes>
          ) : null}
        </Cartao>
      ) : null}
      {encerrada ? (
        <Cartao titulo={dados.situacao === 'RECUSADA' ? 'Inscrição recusada' : 'A pessoa desistiu'} nivel={3}
          aoLadoDoTitulo={<DicaDeTexto rotulo="Sobre o encerramento" texto="Recusadas e desistentes sem atividade são apagadas sozinhas depois de 180 dias." />}>
          <CampoLeitura rotulo="Motivo" valor={rotuloDoMotivo(dados.motivoEncerramento)} />
          <CampoLeitura rotulo="Detalhe" valor={dados.motivoDetalhe} />
          <Texto variante="pequeno">
            {dados.encerradaEm ? `Encerrada por ${dados.encerradaPorNome ?? SEM_DADO} em ${dataHoraParaTela(dados.encerradaEm)}.` : 'Encerramento sem registro de quem e quando.'}
          </Texto>
        </Cartao>
      ) : null}
      <Andamento dados={dados} podeAlterar={podeAlterar} responsaveis={responsaveis} situacao={situacao} aoMudarSituacao={setSituacao}
        pagamento={pagamento} aoMudarPagamento={setPagamento} responsavelId={responsavelId} aoMudarResponsavel={setResponsavelId}
        origem={origem} aoMudarOrigem={setOrigem} mudou={mudouAndamento} salvando={ocupado === 'andamento'} aoSalvar={salvarAndamento} />
      <RetornosDaInscricao dados={dados} podeAlterar={podeAlterar} responsaveis={responsaveis} executar={executar} ocupado={ocupado} />
      <HistoricoDaInscricao dados={dados} podeAlterar={podeAlterar} nota={nota} aoMudarNota={setNota} aoAcrescentar={acrescentarNota}
        acrescentando={ocupado === 'nota'} preencher={duasColunas} />
    </>
  );

  return (
    <View style={estilos.corpo}>
      {topo}
      {/* A barra das etapas espelha o Etapa do Andamento: tocar escolhe, só o "Salvar andamento" grava. */}
      {estaAberta(situacao) ? (
        <BarraDeEtapas etapa={situacao} aoEscolher={podeAlterar && podeAceitar(dados.situacao) ? setSituacao : undefined} />
      ) : null}

      <SemelhantesDaInscricao dados={dados} podeAlterar={podeAlterar} podeVerAluno={podeVerAluno} executar={executar} ocupado={ocupado}
        aoAbrirOutra={aoAbrirOutra} aoAbrirFicha={abrirFicha} />

      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      {alunoExistente && podeVerAluno ? (
        <LinhaDeAcoes>
          <Botao rotulo="Abrir ficha do aluno" tipo="secundario" aoTocar={() => abrirFicha(alunoExistente)} />
        </LinhaDeAcoes>
      ) : null}

      <View style={duasColunas ? estilos.duasColunas : estilos.umaColuna}>
        <View role="region" aria-label="Inscrição" style={duasColunas ? estilos.coluna : estilos.colunaEmpilhada}>
          <Texto variante="secao">Inscrição</Texto>
          {inscricaoColuna}
        </View>
        <View role="region" aria-label="Atendimento" style={duasColunas ? estilos.coluna : estilos.colunaEmpilhada}>
          <Texto variante="secao">Atendimento</Texto>
          {atendimentoColuna}
        </View>
      </View>

      <RespostaComModelo visivel={respondendo} dados={dados} consultoria={marca?.nome ?? null} aoFechar={() => setRespondendo(false)}
        aoRegistrar={aoRecarregar} />

      <FolhaAprovarAluno visivel={pedido?.tipo === 'aprovar' && (aprovadaAqui || (podeAlterar && pode('ALUNO_ALTERAR') && podeAprovar(dados.situacao)))}
        dados={dados} aoFechar={(aprovou) => { aoFecharPedido(); if (aprovou) aoRecarregar(); }}
        aoAprovado={() => { aoAceitar(); aoMudarLista(); }} aoRecarregar={aoRecarregar} aoAbrirFicha={abrirFicha} />
      <PainelConfirmacao visivel={pedido?.tipo === 'encerrar' && podeAlterar && podeEncerrar(dados.situacao)} titulo="Encerrar atendimento?" perigo
        mensagem="A inscrição sai da fila de atendimento. Recusadas e desistentes sem atividade são apagadas sozinhas depois de 180 dias; dá para reabrir antes disso."
        rotuloConfirmar={encerramento === 'RECUSADA' ? 'Recusar' : 'Registrar desistência'} aoConfirmar={encerrar} aoCancelar={aoFecharPedido}
        desabilitado={!motivo} motivo="Escolha o motivo.">
        <Escolha rotulo="Como encerrar" opcoes={ENCERRAMENTOS} valor={encerramento} aoMudar={setEncerramento} />
        <Escolha rotulo="Motivo" opcoes={OPCOES_MOTIVO} valor={motivo} aoMudar={setMotivo} />
        <Campo rotulo="Detalhe (opcional)" valor={motivoDetalhe} aoMudar={setMotivoDetalhe} maxLength={LIMITES_INSCRICAO.motivoDetalhe} linhas={2} />
      </PainelConfirmacao>
      <PainelConfirmacao visivel={pedido?.tipo === 'reabrir' && podeAlterar && podeReabrir(dados.situacao)} titulo="Reabrir atendimento?"
        mensagem="A inscrição volta para Em contato num novo ciclo. O encerramento anterior fica no histórico."
        rotuloConfirmar="Reabrir" aoConfirmar={reabrir} aoCancelar={aoFecharPedido}
        desabilitado={!motivoReabertura.trim()} motivo="Escreva por que está reabrindo.">
        <Campo rotulo="Por que reabrir" valor={motivoReabertura} aoMudar={setMotivoReabertura} maxLength={LIMITES_INSCRICAO.motivoReabertura}
          placeholder="Ex.: a pessoa voltou a procurar" />
      </PainelConfirmacao>
    </View>
  );
}

/**
 * Andamento: etapa e pagamento (registro manual) em segmentados, Responsável e Origem lado a lado com o rótulo em cima.
 * Nada grava antes do "Salvar andamento", que fica apagado sem mudança (o motivo vai na dica) e mostra "Alterações não
 * salvas" quando há. Quem não altera só lê.
 */
function Andamento({ dados, podeAlterar, responsaveis, situacao, aoMudarSituacao, pagamento, aoMudarPagamento, responsavelId,
  aoMudarResponsavel, origem, aoMudarOrigem, mudou, salvando, aoSalvar }: {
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
  const confirmado = dados.pagamento === 'CONFIRMADO_MANUAL' ? (
    <Texto variante="pequeno">Confirmado por {dados.pagamentoConfirmadoPorNome ?? SEM_DADO} em {dataHoraParaTela(dados.pagamentoConfirmadoEm)}.</Texto>
  ) : null;
  return (
    <Cartao titulo="Andamento" nivel={3}
      aoLadoDoTitulo={<DicaDeTexto rotulo="Sobre o andamento" texto="O app não confere pagamento: o registro é manual." />}>
      {podeAlterar && podeAceitar(dados.situacao) ? (
        <Escolha rotulo="Etapa" opcoes={situacoesDoAndamento(dados.situacao)} valor={situacao} aoMudar={aoMudarSituacao} />
      ) : (
        <CampoLeitura rotulo="Situação" valor={situacaoTela.texto} />
      )}
      {podeAlterar ? (
        <>
          <View style={estilos.campoComNota}>
            <Escolha rotulo="Pagamento (registro manual)" opcoes={OPCOES_PAGAMENTO} valor={pagamento} aoMudar={aoMudarPagamento} />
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
            <CampoLeitura rotulo="Pagamento (registro manual)" valor={pagamentoTela.texto} />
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

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  selos: { flexDirection: 'row', gap: espaco(0.75), flexWrap: 'wrap', alignItems: 'center' },
  // As colunas esticam até a mais alta; o último cartão de cada uma cresce até a base (`preencher`), sem faixa vazia.
  duasColunas: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(3) },
  umaColuna: { gap: espaco(3) },
  coluna: { flex: 1, minWidth: 0, gap: espaco(2) },
  // Empilhadas: sem `flex: 1` (base 0 numa coluna encolhia a de cima e ela passava por baixo da de baixo).
  colunaEmpilhada: { gap: espaco(2) },
  campoComNota: { gap: espaco(0.75) },
  ladoALado: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  metade: { flexGrow: 1, flexBasis: 200, minWidth: 0 },
  salvar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1.5) },
});
