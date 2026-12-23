import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Compromisso, EscopoDaSerie } from '../../api/agendaTipos';
import { alterarCompromisso, alterarEvento, detalheDoEvento } from '../../api/rotas';
import { type FaixaDaGrade, faixaDoItem, itemNaFaixa, instantesDaFaixa, itensNoHorario, textoDaFaixa } from '../../dominio/agendaArraste';
import type { ItemDoCalendario } from '../../dominio/agendaCalendario';
import { alvoDoEvento, ehSerieDeEventos, explicacaoDoEscopoDoEvento, formularioDoEvento, pedidoDoEvento, textoDoErroDoCalendario } from '../../dominio/agendaEvento';
import {
  conflitoNaLista, escoposPermitidos, explicacaoDoEscopo, formularioDoCompromisso, horaDosMinutos, nomesPorExtenso, pedidoDoFormulario, ROTULOS_DO_ESCOPO,
  SALVAR_MESMO_ASSIM, textoDoErroDaAgenda,
} from '../../dominio/agendaPresencial';
import { escoposDaEdicao } from '../../dominio/agendaRepeticao';
import { dataParaTela } from '../../dominio/formatos';
import { textoDoIntervalo } from '../../dominio/horarioDaAgenda';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Escolha } from '../../ui/Escolha';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { tituloDoDia } from './ListaDoCalendario';

/** O item solto num lugar novo: fica desenhado ali enquanto se pergunta e grava. */
interface Solto { item: ItemDoCalendario; faixa: FaixaDaGrade }
interface Pergunta extends Solto { escopos: EscopoDaSerie[]; escopo: EscopoDaSerie; jaPassou: boolean; erro: unknown; enviando: 'avisando' | 'calado' | null }

/** O gravado sempre passa na conferência do formulário; se não passar (responsável que saiu), o editor mostra o campo. */
const SO_PELO_EDITOR = 'Não deu para mudar por aqui. Abra o item e use “Editar”.';

/** O dado da API por trás do item: outro objeto = a lista já foi relida. */
const gravado = (i: ItemDoCalendario) => (i.fonte.origem === 'COMPROMISSO' ? i.fonte.compromisso : i.fonte.origem === 'EVENTO' ? i.fonte.ocorrencia : null);

interface Opcoes {
  itens: readonly ItemDoCalendario[];
  hoje: string;
  /** Compromissos na tela, para o aviso de conflito antes de gravar. */
  carregados: readonly Compromisso[];
  aoAlterado: () => void;
}

/**
 * Grava o que foi arrastado na grade (22/12). Compromisso com aluno: antes, "Avisar o aluno da mudança?" (o aviso é a
 * notificação de remarcado que já existe; a API não a manda se o novo horário já passou) e, numa série, o que muda. Evento avulso: grava
 * na hora; em série, pergunta. Conflito só avisa. "Desfazer" volta ao horário de antes, com a mesma escolha de aviso.
 */
// shortcut: sem "Desfazer" em "Este e os próximos" e "Todos" (cada ocorrência tinha a sua hora), trocar quando a API desfizer a série.
export function useMudancaDeHorario({ itens, hoje, carregados, aoAlterado }: Opcoes) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const comObservacao = pode('ALUNO_SENSIVEL_ALTERAR');
  const [solto, setSolto] = useState<Solto | null>(null);
  const [pergunta, setPergunta] = useState<Pergunta | null>(null);

  const gravarCompromisso = (c: Compromisso, faixa: FaixaDaGrade, o: { escopo: EscopoDaSerie; avisarAluno: boolean; aceitarConflito: boolean }) => {
    const { pedido } = pedidoDoFormulario({
      ...formularioDoCompromisso(c), data: dataParaTela(faixa.data), hora: horaDosMinutos(faixa.inicio), duracao: String(faixa.fim - faixa.inicio),
    }, comObservacao, c.versao, c.linkChamada ?? '');
    if (!pedido) return Promise.reject<Compromisso>(new Error(SO_PELO_EDITOR));
    return alterarCompromisso(c.id, { ...pedido, avisarAluno: o.avisarAluno, aceitarConflito: o.aceitarConflito }, o.escopo);
  };
  const gravarEvento = async (item: ItemDoCalendario, faixa: FaixaDaGrade, escopo: EscopoDaSerie) => {
    if (item.fonte.origem !== 'EVENTO') return;
    const { eventoId, dataOriginal } = item.fonte.ocorrencia;
    const e = await detalheDoEvento(eventoId, dataOriginal);
    const serie = ehSerieDeEventos(e);
    const { pedido } = pedidoDoEvento({
      ...formularioDoEvento(e), data: dataParaTela(faixa.data), hora: horaDosMinutos(faixa.inicio), duracao: String(faixa.fim - faixa.inicio),
    }, { versao: e.versao, serie: serie ? { escopo, ocorrencia: dataOriginal, primeiroDia: e.data } : undefined });
    if (!pedido) throw new Error(SO_PELO_EDITOR);
    await alterarEvento(e.id, pedido, alvoDoEvento(serie, escopo, dataOriginal));
  };

  const textoDaFalha = (item: ItemDoCalendario, erro: unknown) => erro instanceof Error && erro.message === SO_PELO_EDITOR ? SO_PELO_EDITOR : (item.origem === 'EVENTO' ? textoDoErroDoCalendario(erro, 'evento') : textoDoErroDaAgenda(erro, hoje, true)) ?? textoDoErro(erro);
  const concluir = (item: ItemDoCalendario, faixa: FaixaDaGrade, extra: string, desfazer: (() => Promise<unknown>) | null) => {
    aoAlterado();
    avisar(`${item.titulo}: ${tituloDoDia(faixa.data, hoje)}, ${textoDaFaixa(faixa)}.${extra}`, 'sucesso', desfazer ? {
      rotulo: 'Desfazer',
      aoTocar: () => {
        setSolto(null);
        desfazer().then(() => avisar('Horário de antes de volta.', 'sucesso'), (erro: unknown) => avisar(`Não deu para desfazer. ${textoDaFalha(item, erro)}`, 'perigo')).finally(aoAlterado);
      },
    } : undefined);
  };

  const enviarEvento = async ({ item, faixa }: Solto, escopo: EscopoDaSerie) => {
    await gravarEvento(item, faixa, escopo);
    const outros = itensNoHorario(itens, item.chave, faixa).length;
    concluir(item, faixa, outros ? ' Há outro item nesse horário.' : '', escopo === 'ESTA' ? () => gravarEvento(item, faixaDoItem(item), 'ESTA') : null);
  };

  /** Chamado pela grade ao soltar. */
  const mudar = (item: ItemDoCalendario, faixa: FaixaDaGrade) => {
    const f = item.fonte;
    if (f.origem !== 'COMPROMISSO' && f.origem !== 'EVENTO') return;
    const mudouData = faixa.data !== item.data;
    setSolto({ item, faixa });
    const escopos = f.origem === 'COMPROMISSO' ? escoposPermitidos(f.compromisso, { mudouData }) : mudouData ? [] : escoposDaEdicao(f.ocorrencia.recorrente);
    if (f.origem === 'EVENTO' && escopos.length <= 1) {
      enviarEvento({ item, faixa }, 'ESTA').catch((erro: unknown) => { setSolto(null); avisar(textoDaFalha(item, erro), 'perigo'); aoAlterado(); });
      return;
    }
    setPergunta({ item, faixa, escopos, escopo: 'ESTA', jaPassou: Date.parse(instantesDaFaixa(faixa).fim) <= Date.now(), erro: null, enviando: null });
  };

  const p = pergunta;
  const c = p?.item.fonte.origem === 'COMPROMISSO' ? p.item.fonte.compromisso : null;
  const conflito = p && c ? conflitoNaLista(carregados, { id: c.id, responsavelId: c.responsavelId ?? '', ...instantesDaFaixa(p.faixa) }) : null;
  const desistir = () => { if (p?.enviando) return; setPergunta(null); setSolto(null); };
  const responder = async (avisarAluno: boolean) => {
    if (!p || p.enviando) return;
    setPergunta({ ...p, erro: null, enviando: avisarAluno ? 'avisando' : 'calado' });
    try {
      if (c) {
        const aceitarConflito = codigoApi(p.erro) === 'HORARIO_OCUPADO' || (!!conflito && p.escopo === 'ESTA');
        const novo = await gravarCompromisso(c, p.faixa, { escopo: p.escopo, avisarAluno, aceitarConflito });
        concluir(p.item, p.faixa, '', p.escopo === 'ESTA' ? () => gravarCompromisso(novo, faixaDoItem(p.item), { escopo: 'ESTA', avisarAluno, aceitarConflito: true }) : null);
      } else await enviarEvento(p, p.escopo);
      setPergunta(null);
    } catch (erro) {
      setPergunta({ ...p, erro, enviando: null });
      if (codigoApi(erro) === 'CONFLITO_EDICAO') aoAlterado();
    }
  };

  const plural = (c?.participantes.length ?? 0) > 1;
  const comAviso = !!c && !p?.jaPassou;
  const de = p ? faixaDoItem(p.item) : null;
  const painel = p && de ? (
    <PainelConfirmacao visivel titulo={comAviso ? `Avisar ${plural ? 'os alunos' : 'o aluno'} da mudança?` : c ? 'Mudar o compromisso?' : 'Mudar quais eventos da série?'}
      mensagem={`${c ? nomesPorExtenso(c) : p.item.titulo}: de ${tituloDoDia(de.data, hoje).toLowerCase()}, ${textoDaFaixa(de)} para ${tituloDoDia(p.faixa.data, hoje).toLowerCase()}, ${textoDaFaixa(p.faixa)}.`}
      rotuloConfirmar={comAviso ? 'Não avisar' : 'Mudar'} carregando={p.enviando === 'calado'} aoConfirmar={() => void responder(false)}
      acaoPrincipal={comAviso ? { rotulo: 'Avisar', aoTocar: () => void responder(true), carregando: p.enviando === 'avisando' } : undefined} aoCancelar={desistir}>
      <View style={estilos.corpo}>
        {p.escopos.length > 1 ? <View style={estilos.grupo}>
          <Escolha<EscopoDaSerie> rotulo="Mudar" valor={p.escopo} opcoes={p.escopos.map((e) => ({ valor: e, rotulo: ROTULOS_DO_ESCOPO[e] }))}
            aoMudar={(escopo) => setPergunta({ ...p, escopo, erro: null })} />
          <Texto variante="suave" accessibilityLiveRegion="polite">{(c ? explicacaoDoEscopo : explicacaoDoEscopoDoEvento)(p.escopo, p.item.data, hoje)}</Texto>
        </View> : c?.serieId ? <Texto variante="suave">Só este muda de dia; os outros da série ficam como estão.</Texto> : null}
        {conflito ? <Alerta tom="atencao" texto={`O responsável já tem um compromisso nesse período (${textoDoIntervalo(conflito.hora, conflito.horaFim)}). ${SALVAR_MESMO_ASSIM}`} /> : null}
        {c && p.jaPassou ? <Texto variante="suave">O novo horário já passou: ninguém recebe aviso.</Texto> : null}
        {p.erro ? <MensagemErro texto={textoDaFalha(p.item, p.erro)} erro={p.erro} /> : null}
      </View>
    </PainelConfirmacao>
  ) : null;

  // O solto vale enquanto a lista ainda traz o dado de antes; relida, manda ela.
  const comOSolto = solto ? itens.map((i) => (i.chave === solto.item.chave && gravado(i) === gravado(solto.item) ? itemNaFaixa(i, solto.faixa) : i)) : itens;
  return { itens: comOSolto, mudar, painel };
}

const estilos = StyleSheet.create({ corpo: { gap: espaco(1.5) }, grupo: { gap: espaco(1) } });
