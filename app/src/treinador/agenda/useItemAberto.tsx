import { useState } from 'react';

import type { AgendaPessoal, Compromisso, EscopoDaSerie, EventoDetalhe, Participante } from '../../api/agendaTipos';
import { alterarCancelamentoCompromisso, alterarSituacaoDoAluno, concluirRetorno, detalheDoEvento, excluirCompromisso, excluirEvento, listarAgendasPessoais, listarCompromissos } from '../../api/rotas';
import { NOME_DA_AGENDA_PADRAO, alvoDoEvento, ehSerieDeEventos, escoposParaExcluirEvento, explicacaoDoEscopoDoEvento, textoDeExcluirEvento, textoDoErroDoCalendario } from '../../dominio/agendaEvento';
import {
  type CamposDoItem, quandoPorExtenso, type QuandoDoItem, textoDaRepeticaoNoBalao, textoDoPeriodo, textoDoQuando, textoDosLembretes,
} from '../../dominio/agendaItem';
import {
  type AcaoDeSituacao, acaoDeCancelamento, escoposPermitidos, explicacaoDeExcluir, explicacaoDoEscopo, ROTULOS_DO_ESCOPO, textoDaOcorrencia, textoDoCancelamentoDoAluno,
  textoDaConfirmacao, textoDoCancelamentoInteiro, textoDoErroDaAgenda,
} from '../../dominio/agendaPresencial';
import { horasDoItemDoCalendario } from '../../dominio/agendaDoInicio';
import { copiaDoCompromisso, copiaDoEvento, type RascunhoDaCriacao } from '../../dominio/agendaCriacao';
import { useSessao } from '../../sessao/SessaoProvider';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { useCarregar } from '../../ui/useCarregar';
import type { ItemDaAgenda } from './itemDaAgenda';

/** A pergunta aberta antes de gravar: o escopo numa série e/ou a confirmação. */
export interface PerguntaDoItem {
  titulo: string;
  /** A frase do painel, que pode mudar com o escopo escolhido. */
  mensagem: (e: EscopoDaSerie) => string | undefined;
  rotuloConfirmar: string;
  perigo: boolean;
  escopos: EscopoDaSerie[];
  rotulosDoEscopo: Record<EscopoDaSerie, string>;
  explicar: (e: EscopoDaSerie) => string;
  executar: (e: EscopoDaSerie) => Promise<void>;
}

export interface OpcoesDoItemAberto {
  hoje: string;
  /** As agendas pessoais, se quem abre já as tem (a Agenda); sem elas, o evento busca a lista para o nome da agenda. */
  agendas?: readonly AgendaPessoal[] | null;
  aoAlterado: () => void;
  /** Depois de excluir ou cancelar: o item some ou muda de cara, e o balão e os detalhes fecham. */
  aoFechar: () => void;
}

const MSG_409 = 'Isto mudou em outra aba ou aparelho. Esta é a versão atual: confira e tente de novo.';

/**
 * O estado do item aberto, o mesmo no balão e nos detalhes: o compromisso atual (a resposta de cada mudança substitui o da
 * lista, para a próxima ação ir com a `versao` certa), o detalhe do evento (repetição, notificações e a `versao` do excluir),
 * as linhas, o cancelar/excluir com o escopo da série, a presença por aluno e o 409 de versão (relê e avisa).
 */
export function useItemAberto(item: ItemDaAgenda, { hoje, agendas, aoAlterado, aoFechar }: OpcoesDoItemAberto) {
  const { pode } = useSessao();
  // O que nasceu no Google e o app não representa só se edita lá (a API recusa com `EVENTO_SO_NO_GOOGLE`).
  const podeAlterar = pode('AGENDA_ALTERAR') && !(item.origem !== 'ANIVERSARIO' && item.google === 'SO_LA');
  const f = item.origem === 'COMPROMISSO' || item.origem === 'EVENTO' ? item.fonte : null;

  // Compromisso: o da lista, ou o mais novo que voltou de uma mudança (ou da releitura do 409).
  const [local, setLocal] = useState<Compromisso | null>(null);
  const daLista = f?.origem === 'COMPROMISSO' ? f.compromisso : null;
  const c = daLista && local && local.id === daLista.id && local.versao >= daLista.versao ? local : daLista;

  const google = item.origem !== 'ANIVERSARIO' && item.fonte.origem === 'GOOGLE' ? { item, evento: item.fonte.evento, horas: horasDoItemDoCalendario(item) } : null;
  const retorno = item.origem === 'RETORNO_INTERESSADO' && item.fonte.origem === 'RETORNO_INTERESSADO' ? item.fonte.retorno : null;
  const o = f?.origem === 'EVENTO' ? f.ocorrencia : null;
  const detalhe = useCarregar<EventoDetalhe>(o ?`evento:${o.eventoId}:${o.dataOriginal}` : null, () => detalheDoEvento(o?.eventoId ?? '', o?.dataOriginal));
  const listaDeAgendas = useCarregar(o && !agendas ? 'agendas-do-item' : null, () => listarAgendasPessoais());
  const agenda = o ? (agendas ?? listaDeAgendas.dados ?? []).find((a) => a.id === o.agendaId) ?? null : null;
  const e: EventoDetalhe | null = detalhe.dados ?? null;

  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pergunta, setPergunta] = useState<PerguntaDoItem | null>(null);
  const [escopo, setEscopo] = useState<EscopoDaSerie>('ESTA');
  // O instante em que o item abriu: decide se realizado e falta já valem (o balão e os detalhes ficam abertos pouco tempo).
  const [agora] = useState(() => new Date());
  const comecou = !!c && Date.parse(c.inicio) <= agora.getTime();

  const quando: QuandoDoItem = c ? { data: c.data, diaInteiro: false, hora: c.hora, horaFim: c.horaFim }
    : o ? { data: o.data, diaInteiro: o.diaInteiro, hora: o.hora, horaFim: o.horaFim }
      : google ? { data: item.data, diaInteiro: google.evento.diaInteiro, ...google.horas }
        : { data: item.data, diaInteiro: false };
  // O "quando" falado substitui o escrito no leitor de tela ("Hoje, 19/10, das 9h às 10h").
  const periodo = google ? textoDoPeriodo(google.item, hoje) : null;
  const quandoFalado = periodo ?? quandoPorExtenso(quando, hoje);
  const quandoEscrito = periodo ?? textoDoQuando(quando, hoje);
  const campos: CamposDoItem = c ? {
    quando: quandoEscrito,
    repeticao: textoDaOcorrencia(c),
    agenda: 'Compromissos com alunos',
    responsavel: c.responsavelNome ?? (c.responsavelId ? 'Membro inativo' : null),
    local: c.local,
    confirmacao: c.cancelado ? null : textoDaConfirmacao(c),
    notificacoes: textoDosLembretes(c.lembretesMinutos),
    // A API já devolve nula sem `ALUNO_SENSIVEL_LER`; a tela confere de novo.
    observacao: pode('ALUNO_SENSIVEL_LER') ? c.observacao : null,
  } : o ? {
    quando: quandoEscrito,
    repeticao: textoDaRepeticaoNoBalao(e?.repeticao, hoje),
    agenda: agenda?.nome ?? (agendas || listaDeAgendas.dados ? NOME_DA_AGENDA_PADRAO : null),
    local: o.local,
    notificacoes: textoDosLembretes(e?.lembretesMinutos),
    descricao: o.descricao,
  } : retorno ? {
    quando: quandoEscrito,
    responsavel: retorno.responsavelNome ?? (retorno.responsavelId ? 'Membro inativo' : 'Sem responsável'),
    descricao: retorno.descricao,
  } : google ? {
    quando: quandoEscrito,
    agenda: google.evento.agenda,
  } : {
    // Atualização, aniversário e agenda extra: só o dia (o chip do cabeçalho já diz o que é).
    quando: quandoEscrito,
  };

  const tratarErro = async (x: unknown) => {
    if (codigoApi(x) !== 'CONFLITO_EDICAO') { setErro(x); return; }
    setErro(null);
    // O balão guarda o retorno que abriu: a lista relê, e reabrir traz a versão atual.
    setAviso(retorno ? 'Este retorno mudou em outro lugar. Feche e abra de novo para ver a versão atual.' : MSG_409);
    aoAlterado();
    if (o) { detalhe.recarregar(); return; }
    if (!c) return;
    try {
      const atual = (await listarCompromissos({ de: c.data, ate: c.data })).find((x2) => x2.id === c.id);
      if (atual) setLocal(atual);
    } catch {
      // A releitura falhou: a lista da tela já foi pedida de novo (`aoAlterado`); o aviso continua.
    }
  };
  /** Roda a mudança com o "enviando" da chave, limpa a pergunta e trata o erro (409 relê). */
  const rodar = async (chave: string, acao: () => Promise<void>) => {
    setEnviando(chave);
    setErro(null);
    setAviso(null);
    try {
      await acao();
    } catch (x) {
      await tratarErro(x);
    } finally {
      setPergunta(null);
      setEnviando(null);
    }
  };
  const perguntar = (p: PerguntaDoItem) => { setEscopo(p.escopos[0] ?? 'ESTA'); setErro(null); setPergunta(p); };

  const cancelamento = c ? acaoDeCancelamento(c) : null;
  const serieDoEvento = !!e && ehSerieDeEventos(e);
  /** Cancelar ou reabrir o compromisso, ou excluir o evento (`null` sem permissão ou sem o que fazer). */
  const remover = !podeAlterar ? null : c && cancelamento ? {
    rotulo: cancelamento.rotulo, perigo: cancelamento.perigo, destrutivo: cancelamento.cancelado, disponivel: true,
    pedir: () => {
      const escopos = escoposPermitidos(c);
      const executar = (x: EscopoDaSerie) => rodar(`inteiro:${cancelamento.cancelado}`, async () => {
        setLocal(await alterarCancelamentoCompromisso(c.id, { cancelado: cancelamento.cancelado, versao: c.versao }, x));
        aoAlterado();
        if (cancelamento.cancelado) aoFechar();
      });
      if (!cancelamento.confirmar && escopos.length <= 1) { void executar('ESTA'); return; }
      const varios = c.participantes.length > 1;
      perguntar({
        titulo: cancelamento.cancelado ? (varios ? 'Cancelar o compromisso inteiro?' : 'Cancelar este compromisso?') : 'Reabrir o compromisso?',
        mensagem: () => (cancelamento.cancelado ? textoDoCancelamentoInteiro(c, new Date())
          : 'O compromisso volta a ocupar o horário do responsável. Aluno inativo precisa sair da lista antes.'),
        rotuloConfirmar: cancelamento.rotulo, perigo: cancelamento.perigo, escopos, rotulosDoEscopo: ROTULOS_DO_ESCOPO,
        explicar: (x) => explicacaoDoEscopo(x, c.data, hoje), executar,
      });
    },
  } : o ? {
    rotulo: 'Excluir evento', perigo: true, destrutivo: true, disponivel: !!e,
    pedir: () => {
      if (!e) return;
      const executar = (x: EscopoDaSerie) => rodar('excluir', async () => {
        await excluirEvento(e.id, e.versao, alvoDoEvento(serieDoEvento, x, o.dataOriginal));
        aoAlterado();
        aoFechar();
      });
      perguntar({
        titulo: serieDoEvento ? 'Excluir quais eventos da série?' : 'Excluir o evento?',
        mensagem: (x) => textoDeExcluirEvento(x, serieDoEvento), rotuloConfirmar: 'Excluir', perigo: true,
        escopos: escoposParaExcluirEvento(serieDoEvento), rotulosDoEscopo: ROTULOS_DO_ESCOPO,
        explicar: (x) => explicacaoDoEscopoDoEvento(x, o.data, hoje), executar,
      });
    },
  } : null;

  /** Só o compromisso já cancelado se exclui (o "Cancelar" é que avisa o aluno e libera o horário). */
  const excluir = podeAlterar && c?.cancelado ? {
    pedir: () => perguntar({
      titulo: 'Excluir o compromisso?', mensagem: () => 'Ele some da agenda e do app do aluno, e não dá para desfazer.',
      rotuloConfirmar: 'Excluir', perigo: true, escopos: escoposPermitidos(c), rotulosDoEscopo: ROTULOS_DO_ESCOPO,
      explicar: (x) => explicacaoDeExcluir(x, c.data, hoje),
      executar: (x) => rodar('excluir', async () => {
        await excluirCompromisso(c.id, c.versao, x);
        aoAlterado();
        aoFechar();
      }),
    }),
  } : null;
  /** A cópia para o "Duplicar"; `undefined` = o evento ainda carrega. */
  const copia: RascunhoDaCriacao | null | undefined = !podeAlterar ? null : c ? copiaDoCompromisso(c) : !o ? null : e ? copiaDoEvento(e) : undefined;

  /** Muda a situação de um aluno (realizado, falta, cancelar ou reabrir a participação). */
  const marcar = (aluno: Participante, acao: AcaoDeSituacao) => {
    if (!c || !podeAlterar) return;
    const escopos = escoposPermitidos(c, { situacao: acao.situacao });
    const executar = (x: EscopoDaSerie) => rodar(`${aluno.id}:${acao.situacao}`, async () => {
      setLocal(await alterarSituacaoDoAluno(c.id, aluno.id, { situacao: acao.situacao, versao: c.versao }, x));
      aoAlterado();
    });
    if (!acao.confirmar && escopos.length <= 1) { void executar('ESTA'); return; }
    const nome = aluno.nome ?? 'Aluno';
    const cancelando = acao.situacao === 'CANCELADO';
    perguntar({
      titulo: cancelando ? `Cancelar a participação de ${nome}?` : `${acao.rotulo}: ${nome}`,
      mensagem: () => (cancelando ? textoDoCancelamentoDoAluno(nome, c, new Date()) : undefined),
      rotuloConfirmar: acao.rotulo, perigo: cancelando, escopos, rotulosDoEscopo: ROTULOS_DO_ESCOPO,
      explicar: (x) => explicacaoDoEscopo(x, c.data, hoje), executar,
    });
  };

  /** Concluir o retorno do interessado num clique, como em Interessados (`INSCRICAO_ALTERAR`); `depois` confirma na tela. */
  const concluir = retorno && pode('INSCRICAO_ALTERAR') ? (depois: () => void) => rodar('concluir', async () => {
    await concluirRetorno(retorno.id, retorno.versao);
    depois();
    aoAlterado();
    aoFechar();
  }) : null;

  const mensagemDoErro = erro ? (o ? textoDoErroDoCalendario(erro, 'evento') : textoDoErroDaAgenda(erro, hoje)) ?? textoDoErro(erro) : null;
  return {
    item, hoje, google: google?.evento ?? null, agora, comecou, compromisso: c, ocorrencia: o, evento: e, retorno, concluir, detalhe, agenda, campos, quandoFalado, podeAlterar, remover, excluir, copia, marcar, enviando,
    erro, mensagemDoErro, aviso,
    pergunta, escopo, setEscopo, confirmar: () => { if (pergunta) void pergunta.executar(escopo); }, voltar: () => setPergunta(null),
  };
}

export type ItemAberto = ReturnType<typeof useItemAberto>;
