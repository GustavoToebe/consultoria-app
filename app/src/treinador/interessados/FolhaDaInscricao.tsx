import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Copy, MessageSquareText } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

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
import { QuestionarioAtualizacao } from '../../aluno/atualizacao/QuestionarioAtualizacao';
import { planoDoInteressado, podeGerarCobranca } from '../../dominio/cobrancaDoInteressado';
import { dataHoraParaTela, SEM_DADO } from '../../dominio/formatos';
import { planoEscolhidoNaPagina } from '../../dominio/planosDaInscricao';
import { linkDoPerfilDoAluno } from '../../dominio/redesSociais';
import { rotuloDoSexo } from '../../dominio/sexo';
import {
  alunoDoConflito,
  ENCERRAMENTOS,
  estaEncerradaSemAluno,
  INTERESSES,
  LIMITES_INSCRICAO,
  linhasDoQueEscreveu,
  linkDoWhatsApp,
  MODALIDADES_DESEJADAS,
  OPCOES_MOTIVO,
  OPCOES_ORIGEM,
  OPCOES_PAGAMENTO,
  ORIGENS_INFORMADAS,
  podeAceitar,
  podeAprovar,
  podeEncerrar,
  podeReabrir,
  PREVISOES,
  rotuloDaOrigem,
  rotuloDoMotivo,
  rotuloOpcional,
  seloDaSituacao,
  seloDoPagamento,
  situacoesDoAndamento,
} from '../../dominio/inscricoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_EDITOR, LARGURA_FORMULARIO } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { ICONE_DA_REDE } from '../../ui/IconesDeRedes';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { Campo } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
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
import type { Executar } from './executar';
import { FolhaAprovarAluno } from './FolhaAprovarAluno';
import { GerarCobrancaDoInteressado } from './GerarCobrancaDoInteressado';
import { HistoricoDaInscricao } from './HistoricoDaInscricao';
import { PropostaDaInscricao } from './PropostaDaInscricao';
import { RespostaComModelo } from './RespostaComModelo';
import { RetornosDaInscricao } from './RetornosDaInscricao';
import { SemelhantesDaInscricao } from './SemelhantesDaInscricao';

const SEM_RESPONSAVEL = '';
const SEM_ORIGEM = '';

/** O que abrir junto com a folha (Kanban): a aprovação do aluno, a confirmação do encerramento ou a da reabertura. */
export type PedidoDaFolha =
  | { tipo: 'aprovar' }
  | { tipo: 'encerrar'; situacao: Encerramento }
  | { tipo: 'reabrir' };

/**
 * Uma inscrição aberta na fila: dados que a pessoa mandou, possível duplicidade e "mesma pessoa", contato pelo WhatsApp
 * (com ou sem resposta pronta: o app só prepara, a pessoa envia), proposta negociada, andamento, retornos, histórico com
 * as notas, Aprovar aluno (`FolhaAprovarAluno`: cadastro, acesso, plano e anamnese num passo), Encerrar (recusa ou desistência, com motivo) e
 * Reabrir. A API confere permissão e versão em tudo; aqui só se escolhe o que mostrar.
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
  const detalhe = useCarregar(id ? `inscricao:${id}` : null, () => inscricao(id ?? ''));
  const dados = detalhe.dados && detalhe.dados.id === id ? detalhe.dados : null;
  // A decisão (Aprovar/Encerrar/Reabrir) fica no rodapé fixo da folha, sempre ao alcance; a confirmação, no conteúdo.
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
  const rodape = podeAprovarAqui || podeEncerrarAqui || podeReabrirAqui ? (
    <>
      {podeEncerrarAqui ? <Botao rotulo="Encerrar" tipo="perigoTexto" aoTocar={() => setPedido({ tipo: 'encerrar', situacao: 'RECUSADA' })} carregando={decidindo === 'encerrar'} desabilitado={!!decidindo} /> : null}
      {podeReabrirAqui ? <Botao rotulo="Reabrir atendimento" aoTocar={() => setPedido({ tipo: 'reabrir' })} carregando={decidindo === 'reabrir'} desabilitado={!!decidindo} /> : null}
      {podeAprovarAqui ? <Botao rotulo="Aprovar aluno" aoTocar={() => setPedido({ tipo: 'aprovar' })} desabilitado={!!decidindo} /> : null}
    </>
  ) : undefined;
  return (
    <Folha visivel={!!id} titulo={dados?.nome ?? 'Inscrição'} aoFechar={fechar} rodape={rodape} largura={LARGURA_EDITOR}>
      {detalhe.erro ? <MensagemErro texto={textoDoErro(detalhe.erro)} tentarDeNovo={detalhe.recarregar} erro={detalhe.erro} /> : null}
      {!dados && !detalhe.erro ? <Esqueleto /> : null}
      {dados ? (
        <Conteudo key={dados.id} dados={dados} responsaveis={responsaveis} aoFechar={fechar} rascunhos={rascunhos}
          pedido={pedido} aoFecharPedido={() => setPedido(null)} aprovadaAqui={aceitaId === dados.id}
          aoDecidindo={setDecidindo} aoAceitar={() => setAceitaId(dados.id)}
          aoMudarLista={aoMudar} aoAtualizar={(d) => { detalhe.definir(d, `inscricao:${d.id}`); aoMudar(); }}
          aoRecarregar={() => { detalhe.recarregar(); aoMudar(); }} aoAbrirOutra={aoAbrirOutra} />
      ) : null}
    </Folha>
  );
}

function Conteudo({ dados, responsaveis, rascunhos, aoFechar, aoMudarLista, aoAtualizar, aoRecarregar, pedido, aoFecharPedido, aprovadaAqui, aoDecidindo, aoAceitar, aoAbrirOutra }: {
  dados: InscricaoDetalhe;
  /** Notas não enviadas, por inscrição (da folha, em memória). */
  rascunhos: Map<string, string>;
  /** Botão do rodapé tocado (ou pedido do Kanban): abre a confirmação correspondente. */
  pedido: PedidoDaFolha | null;
  aoFecharPedido: () => void;
  /** Aprovada nesta folha: o resultado (com o link da anamnese, que não volta) fica aberto mesmo que o detalhe já diga ACEITA. */
  aprovadaAqui: boolean;
  /** Mantém o rodapé em "carregando" enquanto a decisão vai à API. */
  aoDecidindo: (d: PedidoDaFolha['tipo'] | null) => void;
  /** A inscrição virou aluno: as decisões saem do rodapé. */
  aoAceitar: () => void;
  responsaveis: readonly ResponsavelEquipe[];
  aoFechar: () => void;
  aoMudarLista: () => void;
  aoAtualizar: (d: InscricaoDetalhe) => void;
  aoRecarregar: () => void;
  aoAbrirOutra: (id: string) => void;
}) {
  // Plano da lista ou o texto de "Outro" da página completa (V116).
  const planoDaPagina = planoEscolhidoNaPagina(dados);
  const linhas = linhasDoQueEscreveu(dados, planoDaPagina);
  const { pode, marca } = useSessao();
  const { avisar } = useAviso();
  const avisoDoPlano = useAvisoDoPlano(aoFechar);
  const podeAlterar = pode('INSCRICAO_ALTERAR');
  const podeVerAluno = pode('ALUNO_LER');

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
  const whatsapp = linkDoWhatsApp(dados.whatsapp);
  const situacaoTela = seloDaSituacao(dados.situacao);
  const pagamentoTela = seloDoPagamento(dados.pagamento);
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

  const abrirWhatsApp = () => {
    if (!whatsapp) return;
    Linking.openURL(whatsapp).catch(() => avisar('Não foi possível abrir o WhatsApp neste aparelho.', 'perigo'));
  };

  // A API guarda só o usuário; o link é montado aqui e só abre https do Instagram (`abrirLinkExterno`, sem token).
  const linkDoInstagram = linkDoPerfilDoAluno('instagram', dados.instagram);
  const abrirInstagram = () => {
    void abrirLinkExterno(linkDoInstagram).then((ok) => { if (!ok) avisar('Não foi possível abrir o Instagram. Tente de novo.', 'perigo'); });
  };

  const copiar = (texto: string, oque: string) => {
    Clipboard.setStringAsync(texto).then(
      () => avisar(`${oque} copiado.`, 'sucesso'),
      () => avisar('Não foi possível copiar. Selecione e copie à mão.', 'perigo'),
    );
  };

  const abrirFicha = (alunoId: string) => {
    aoFechar();
    router.push(`/treinador/alunos/${alunoId}`);
  };

  const proposta = dados.proposta;
  const planoDaPessoa = planoDoInteressado(dados);

  return (
    <View style={estilos.corpo}>
      <View style={estilos.selos}>
        <Selo texto={situacaoTela.texto} tipo={situacaoTela.tipo} />
        {dados.situacao === 'ACEITA' && dados.aceitaSemCobranca ? <Selo texto="Aceita sem cobrança (cortesia)" tipo="neutro" /> : null}
        {dados.ciclo > 1 ? <Selo texto={`${dados.ciclo}º atendimento`} tipo="neutro" /> : null}
        {/* "Não controlado" é o padrão: o selo só aparece quando o pagamento está sendo acompanhado. */}
        {dados.pagamento !== 'NAO_CONTROLADO' ? <Selo texto={`Pagamento: ${pagamentoTela.texto}`} tipo={pagamentoTela.tipo} /> : null}
      </View>

      <SemelhantesDaInscricao dados={dados} podeAlterar={podeAlterar} podeVerAluno={podeVerAluno} executar={executar} ocupado={ocupado}
        aoAbrirOutra={aoAbrirOutra} aoAbrirFicha={abrirFicha} />

      <Cartao titulo="Contato" descricao={`Inscrição em ${dataHoraParaTela(dados.criadaEm)}.`}>
        <CampoLeitura rotulo="WhatsApp" valor={dados.whatsapp} />
        <CampoLeitura rotulo="E-mail" valor={dados.email} />
        <CampoLeitura rotulo="Instagram" valor={dados.instagram ? `@${dados.instagram}` : null} />
        <LinhaDeAcoes>
          {podeAlterar ? <Botao rotulo="Responder com modelo" Icone={MessageSquareText} tipo="secundario" aoTocar={() => setRespondendo(true)} /> : null}
          <Botao rotulo="Abrir WhatsApp" Icone={iconeWhatsApp(!!whatsapp)} tipo="secundario" aoTocar={abrirWhatsApp}
            desabilitado={!whatsapp} motivo="O número não tem DDD válido." />
          <Botao rotulo="Copiar WhatsApp" Icone={Copy} tipo="secundario" aoTocar={() => copiar(dados.whatsapp, 'WhatsApp')} />
          {linkDoInstagram ? <Botao rotulo="Abrir Instagram" Icone={ICONE_DA_REDE.instagram} tipo="secundario" aoTocar={abrirInstagram} /> : null}
        </LinhaDeAcoes>
        <Texto variante="pequeno">Abrir o WhatsApp não envia nada: registre o contato numa nota ou no andamento.</Texto>
      </Cartao>

      {/* Só o que o formulário daquela inscrição perguntou (a ficha rápida não pergunta sexo, objetivo, interesse, modalidade,
          previsão nem origem): campo que ninguém foi chamado a responder não aparece, nem como "—". */}
      {linhas.algumaLinha ? (
      <Cartao titulo="O que a pessoa escreveu">
        {linhas.sexo ? <CampoLeitura rotulo="Sexo" valor={dados.sexo ? rotuloDoSexo(dados.sexo) : null} /> : null}
        {linhas.objetivo ? <CampoLeitura rotulo="Objetivo" valor={dados.objetivo} /> : null}
        {planoDaPagina ? <CampoLeitura rotulo="Plano escolhido na página" valor={planoDaPagina} /> : null}
        {/* A "Observação" deixou de ser campo fixo (virou pergunta do treinador); só as inscrições de antes a têm. */}
        {dados.observacao ? <CampoLeitura rotulo="Observação" valor={dados.observacao} /> : null}
        {linhas.interesse ? <CampoLeitura rotulo="O que procura" valor={rotuloOpcional(INTERESSES, dados.interesse)} /> : null}
        {linhas.modalidade ? <CampoLeitura rotulo="Acompanhamento" valor={rotuloOpcional(MODALIDADES_DESEJADAS, dados.modalidadeDesejada)} /> : null}
        {linhas.previsao ? <CampoLeitura rotulo="Quando quer começar" valor={rotuloOpcional(PREVISOES, dados.previsaoInicio)} /> : null}
        {linhas.origem ? <CampoLeitura rotulo="Como conheceu"
          valor={`${rotuloOpcional(ORIGENS_INFORMADAS, dados.origemInformada)}${dados.origemLink ? ` · Link: ${dados.origemLink}` : ''}`} /> : null}
        {dados.indicadoPorAluno ? <CampoLeitura rotulo="Indicado por" valor={dados.indicadoPorAluno} /> : null}
        {dados.indicadoPor ? <CampoLeitura rotulo="Informado pela pessoa, não conferido" valor={dados.indicadoPor} /> : null}
        {linhas.ciencia ? <CampoLeitura rotulo="Ciência do texto da consultoria"
          valor={dados.cienciaEm ? `Marcada em ${dataHoraParaTela(dados.cienciaEm)}` : 'Não marcada'} /> : null}
      </Cartao>
      ) : null}

      {/* Respostas às perguntas da página (D9), na versão que a pessoa respondeu; só leitura. O aceite não as copia. */}
      {dados.respostas ? <>
        <Cartao titulo="Respostas às perguntas da página">
          <Texto variante="pequeno">{`Versão ${dados.respostas.questionarioVersaoNumero} das perguntas. Não vão para o cadastro do aluno no aceite.`}</Texto>
        </Cartao>
        <QuestionarioAtualizacao modelo={dados.respostas.modelo} respostas={dados.respostas.respostas} />
      </> : null}

      {encerrada ? (
        <Cartao titulo={dados.situacao === 'RECUSADA' ? 'Inscrição recusada' : 'A pessoa desistiu'}
          descricao="Recusadas e desistentes sem atividade são apagadas sozinhas depois de 180 dias.">
          <CampoLeitura rotulo="Motivo" valor={rotuloDoMotivo(dados.motivoEncerramento)} />
          <CampoLeitura rotulo="Detalhe" valor={dados.motivoDetalhe} />
          <Texto variante="pequeno">
            {dados.encerradaEm ? `Encerrada por ${dados.encerradaPorNome ?? SEM_DADO} em ${dataHoraParaTela(dados.encerradaEm)}.` : 'Encerramento sem registro de quem e quando.'}
          </Texto>
        </Cartao>
      ) : null}

      <PropostaDaInscricao dados={dados} podeEditar={podeAlterar && dados.situacao !== 'ACEITA'} executar={executar} ocupado={ocupado} />

      <Cartao titulo="Andamento">
        {podeAlterar && podeAceitar(dados.situacao) ? (
          <Escolha rotulo="Etapa" opcoes={situacoesDoAndamento(dados.situacao)} valor={situacao} aoMudar={setSituacao} />
        ) : (
          <CampoLeitura rotulo="Situação" valor={situacaoTela.texto} />
        )}
        {podeAlterar ? (
          <>
            <Escolha rotulo="Pagamento (registro manual)" opcoes={OPCOES_PAGAMENTO} valor={pagamento} aoMudar={setPagamento} />
            <EscolhaEmFolha rotulo="Responsável" valor={responsavelId} aoMudar={setResponsavelId}
              opcoes={[{ valor: SEM_RESPONSAVEL, rotulo: 'Sem responsável' }, ...responsaveis.map((r) => ({ valor: r.id, rotulo: r.nome }))]}
              rotuloDoValor={dados.responsavelNome ?? 'Membro inativo'} style={estilos.seletor} />
            {/* Dez opções: lista suspensa de escolha única, sem busca (os chips ocupavam quatro linhas). */}
            <EscolhaSuspensa<Origem | ''> rotulo="Origem" titulo="Origem da inscrição" semBusca style={estilos.seletor}
              opcoes={[{ valor: SEM_ORIGEM, rotulo: 'Não informada' }, ...OPCOES_ORIGEM]} valor={origem} aoMudar={setOrigem} />
          </>
        ) : (
          <>
            <CampoLeitura rotulo="Pagamento (registro manual)" valor={pagamentoTela.texto} />
            <CampoLeitura rotulo="Responsável" valor={dados.responsavelNome ?? (dados.responsavelId ? 'Membro inativo' : 'Sem responsável')} />
            <CampoLeitura rotulo="Origem" valor={rotuloDaOrigem(dados.origem)} />
          </>
        )}
        {dados.pagamento === 'CONFIRMADO_MANUAL' ? (
          <Texto variante="pequeno">
            Confirmado por {dados.pagamentoConfirmadoPorNome ?? SEM_DADO} em {dataHoraParaTela(dados.pagamentoConfirmadoEm)}. O app não confere pagamento.
          </Texto>
        ) : null}
        {podeAlterar ? (
          <LinhaDeAcoes>
            <Botao rotulo="Salvar andamento" tipo="secundario" aoTocar={salvarAndamento} carregando={ocupado === 'andamento'}
              desabilitado={!mudouAndamento} motivo="Nada mudou no andamento." />
          </LinhaDeAcoes>
        ) : null}
      </Cartao>

      <RetornosDaInscricao dados={dados} podeAlterar={podeAlterar} responsaveis={responsaveis} executar={executar} ocupado={ocupado} />

      <HistoricoDaInscricao dados={dados} podeAlterar={podeAlterar} nota={nota} aoMudarNota={setNota} aoAcrescentar={acrescentarNota}
        acrescentando={ocupado === 'nota'} />

      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      {alunoExistente && podeVerAluno ? (
        <LinhaDeAcoes>
          <Botao rotulo="Abrir ficha do aluno" tipo="secundario" aoTocar={() => abrirFicha(alunoExistente)} />
        </LinhaDeAcoes>
      ) : null}

      {dados.situacao === 'ACEITA' ? (
        <Cartao
          titulo="Aluno cadastrado"
          descricao={`Esta inscrição já virou aluno${dados.aceitaEm ? ` em ${dataHoraParaTela(dados.aceitaEm)}` : ''}.${dados.aceitaSemCobranca ? ' Aceita sem cobrança (cortesia).' : ''}`}
        >
          {dados.alunoId && podeGerarCobranca(dados) ? (
            <GerarCobrancaDoInteressado alunoId={dados.alunoId} nomeDoAluno={dados.nome} plano={planoDaPessoa}
              valorDaProposta={proposta.valorCentavos} pagamentoConfirmado={dados.pagamento === 'CONFIRMADO_MANUAL'} />
          ) : null}
          {dados.alunoId && podeVerAluno ? (
            <LinhaDeAcoes><Botao rotulo="Abrir ficha" aoTocar={() => abrirFicha(dados.alunoId ?? '')} /></LinhaDeAcoes>
          ) : null}
        </Cartao>
      ) : null}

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

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  // A origem é curta: o campo não atravessa a folha inteira (a 390 px ele já cabe na largura toda).
  // Responsável e Origem um sob o outro com a mesma largura (as duas peças têm alturas próprias: 44 e 52).
  seletor: { alignSelf: 'stretch', maxWidth: LARGURA_FORMULARIO / 2 },
  selos: { flexDirection: 'row', gap: espaco(0.75), flexWrap: 'wrap' },
});
