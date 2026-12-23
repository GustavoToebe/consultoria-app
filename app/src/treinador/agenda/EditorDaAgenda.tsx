import { type ReactNode, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import type { AgendaPessoal, Compromisso, EscopoDaSerie, EventoDetalhe } from '../../api/agendaTipos';
import type { ResponsavelEquipe } from '../../api/equipeTipos';
import { detalheDoEvento, listarAgendasPessoais, listarCompromissos, responsaveisEquipe } from '../../api/rotas';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { horariosOcupados, itemDeCompromisso, minutoDoDiaEmBrasilia } from '../../dominio/agendaCalendario';
import {
  faltaParaSalvar, proximoHorarioLivre, type RascunhoDaCriacao, ROTULOS_DA_CRIACAO, textoDasPerdas, type TipoDaCriacao, trocarTipoDaCriacao,
} from '../../dominio/agendaCriacao';
import {
  agendaDoFormulario, alvoDoEvento, ehSerieDeEventos, explicacaoDoEscopoDoEvento, formularioDeEventoNovo, formularioDoEvento,
} from '../../dominio/agendaEvento';
import {
  explicacaoDoEscopo, formularioDoCompromisso, formularioNovo, hojeEmBrasilia, ROTULOS_DO_ESCOPO, textoDaOcorrencia,
} from '../../dominio/agendaPresencial';
import { escoposDaEdicao, travasDoEscopo } from '../../dominio/agendaRepeticao';
import { dataDaTela, somarDias } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_EDITOR } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import type { ItemDaAgenda } from './itemDaAgenda';
import { useFormularioDoCompromisso } from './useFormularioDoCompromisso';
import { useFormularioDoEvento } from './useFormularioDoEvento';

export interface PropsDoEditorDaAgenda {
  visivel: boolean;
  /** Fechar sem salvar (Cancelar, X, Esc ou toque fora; com algo digitado, pergunta "Sair sem salvar?"). */
  aoFechar: () => void;
  /** Abrir para criar: o tipo do segmento (padrão: compromisso), o dia (AAAA-MM-DD; padrão: hoje) e a hora (HH:MM; padrão: o próximo horário livre do expediente). Ou um `rascunho` já preenchido. */
  inicial?: { tipo?: 'COMPROMISSO' | 'EVENTO'; data?: string; hora?: string; rascunho?: RascunhoDaCriacao };
  /** Abrir para editar: o compromisso ou a ocorrência do evento (o tipo não muda). Aniversário e atualização não se editam aqui. */
  editar?: ItemDaAgenda;
  /** Gravou: quem abriu relê a agenda. O editor fecha logo depois (chama `aoFechar`). */
  aoSalvar: () => void;
  /** Opcionais: o que a tela já carregou (sem eles, o editor busca). */
  responsaveis?: readonly ResponsavelEquipe[];
  agendas?: readonly AgendaPessoal[] | null;
  /** Compromissos já na tela, para o aviso de horário do responsável antes de salvar (quem decide é a API). */
  carregados?: readonly Compromisso[];
  /** Os horários em que a pessoa já está ocupada (compromissos e eventos), para sugerir o início; sem eles, os `carregados`. */
  ocupados?: readonly { inicio: string; fim: string }[];
}

const OPCOES_DO_TIPO = (['compromisso', 'evento'] as const).map((valor) => ({ valor, rotulo: ROTULOS_DA_CRIACAO[valor] }));
const NADA: readonly Compromisso[] = [];
/** O corpo do editor na web, para levar o foco ao primeiro campo com erro. */
const ID_DO_CORPO = 'editor-da-agenda';

/**
 * O editor da Agenda, um só para o compromisso com aluno e o evento pessoal (agenda: editor unificado, 30/11; contrato em
 * `docs/planos/agenda-lista-e-editor-unificado-30-11.md`). Ao criar, o segmento "Compromisso com aluno | Evento pessoal" no
 * topo (trocar leva data, horário, repetição, local, notificações e observação; o que não passa é avisado). Ao editar, o tipo é fixo e,
 * numa série, "Só este | Este e os próximos | Todos" vem antes dos campos e trava o que a API não deixa mudar naquele escopo
 * (a data só em "Só este"; no evento, a agenda só em "Todos" e as notificações fora de "Só este"), com o motivo escrito.
 * Os dois tipos têm a mesma estrutura e altura (21/12): o primeiro bloco são os alunos ou o título e, embaixo, duas colunas no
 * PC (Quando | Detalhes), uma no celular; Salvar e Cancelar no rodapé fixo. Enter num campo de uma
 * linha salva; salvar não dispara duas vezes; o que foi digitado sobrevive ao erro (422 no campo, 409 no rodapé). Faltando algo, o
 * "Salvar" fica desabilitado e diz o que falta; marcar em cima de outro compromisso avisa e deixa salvar (22/12).
 */
export function EditorDaAgenda(props: PropsDoEditorDaAgenda) {
  if (!props.visivel) return null;
  return <EditorAberto key={props.editar?.chave ?? 'novo'} {...props} />;
}

type Editavel = { tipo: 'compromisso'; compromisso: Compromisso } | { tipo: 'evento'; eventoId: string; ocorrencia: string | null };

function editavel(item: ItemDaAgenda | undefined): Editavel | null {
  if (!item || item.origem === 'ANIVERSARIO') return null;
  if (item.fonte.origem === 'COMPROMISSO') return { tipo: 'compromisso', compromisso: item.fonte.compromisso };
  if (item.fonte.origem === 'EVENTO') return { tipo: 'evento', eventoId: item.fonte.ocorrencia.eventoId, ocorrencia: item.ocorrencia };
  return null;
}

function EditorAberto(props: PropsDoEditorDaAgenda) {
  const { pode } = useSessao();
  const alvo = editavel(props.editar);
  const evento = alvo?.tipo === 'evento' ? alvo : null;
  // Cada busca só sai quando a tela não passou o dado.
  const equipe = useCarregar(props.responsaveis ? null : 'agenda-equipe', () => responsaveisEquipe());
  const agendas = useCarregar(props.agendas !== undefined ? null : 'agenda-agendas', () => listarAgendasPessoais());
  const detalhe = useCarregar(evento ? `editor-evento:${evento.eventoId}:${evento.ocorrencia ?? ''}` : null,
    () => detalheDoEvento(evento?.eventoId ?? '', evento?.ocorrencia));

  const titulo = props.editar ? (alvo?.tipo === 'evento' ? 'Editar evento' : 'Editar compromisso') : 'Criar';
  const so = (corpo: ReactNode) => (
    <Folha visivel titulo={titulo} aoFechar={props.aoFechar} largura={LARGURA_EDITOR}
      rodape={<Botao rotulo="Fechar" tipo="secundario" aoTocar={props.aoFechar} />}>{corpo}</Folha>
  );
  if (!pode('AGENDA_ALTERAR')) return so(<Texto>Você não tem permissão para alterar a agenda. Peça a um administrador da equipe.</Texto>);
  if (props.editar && !alvo) return so(<Texto>Este item não se edita por aqui.</Texto>);
  if (detalhe.erro) return so(<MensagemErro texto={textoDoErro(detalhe.erro)} erro={detalhe.erro} tentarDeNovo={detalhe.recarregar} />);
  const responsaveis = props.responsaveis ?? (equipe.dados ?? (equipe.erro ? [] : null));
  if (responsaveis === null || (evento && !detalhe.dados)) return so(<Esqueleto texto="Carregando o editor" cartoes={1} />);
  return (
    <Formulario {...props} alvo={alvo} detalheDoEvento={detalhe.dados ?? null} responsaveis={responsaveis}
      agendas={props.agendas !== undefined ? props.agendas : agendas.dados ?? null} erroDasAgendas={agendas.erro} recarregarAgendas={agendas.recarregar} />
  );
}

interface PropsDoFormulario extends PropsDoEditorDaAgenda {
  alvo: Editavel | null;
  detalheDoEvento: EventoDetalhe | null;
  responsaveis: readonly ResponsavelEquipe[];
  agendas: readonly AgendaPessoal[] | null;
  erroDasAgendas?: unknown;
  recarregarAgendas: () => void;
}

function Formulario({ alvo, detalheDoEvento: e, responsaveis, agendas, erroDasAgendas, recarregarAgendas, inicial, carregados, ocupados, aoFechar, aoSalvar }: PropsDoFormulario) {
  const { usuario } = useSessao();
  const { preferencias } = useTema();
  const hoje = hojeEmBrasilia();
  const c0 = alvo?.tipo === 'compromisso' ? alvo.compromisso : null;
  const editando = alvo !== null;
  const [tipo, setTipo] = useState<TipoDaCriacao>(alvo?.tipo ?? inicial?.rascunho?.tipo ?? (inicial?.tipo === 'EVENTO' ? 'evento' : 'compromisso'));
  // Os formulários de abrir, uma vez: são também a referência do "Sair sem salvar?" e do que o escopo devolve.
  const [iniciais] = useState(() => {
    const r = inicial?.rascunho;
    const veio = r?.compromisso ?? r?.evento;
    const { data, hora } = veio ? { data: dataDaTela(veio.data) || hoje, hora: veio.hora } : inicial?.hora ? { data: inicial.data ?? hoje, hora: inicial.hora }
      : proximoHorarioLivre({
        data: inicial?.data ?? hoje, hoje, minutoDeAgora: minutoDoDiaEmBrasilia(new Date()), trabalho: preferencias.horarioDeTrabalho,
        ocupados: ocupados ?? horariosOcupados((carregados ?? NADA).map(itemDeCompromisso), usuario?.id ?? null),
      });
    const eu = responsaveis.some((r) => r.id === usuario?.id) ? usuario?.id ?? '' : '';
    return {
      compromisso: c0 ? formularioDoCompromisso(c0) : r?.compromisso ?? formularioNovo(eu, data, hora),
      evento: e ? formularioDoEvento(e) : r?.evento ?? formularioDeEventoNovo('', data, hora),
    };
  });

  // shortcut: sem `carregados` da tela, o aviso de horário do responsável olha só a véspera, o dia aberto e o seguinte; a API
  // continua barrando o conflito (409) em qualquer data. Trocar por uma busca pela data do formulário se fizer falta.
  const diaAberto = c0?.data ?? inicial?.data ?? hoje;
  const proximos = useCarregar(carregados || tipo !== 'compromisso' ? null : `editor-conflitos:${diaAberto}`,
    () => listarCompromissos({ de: somarDias(diaAberto, -1), ate: somarDias(diaAberto, 1) }));
  const c = useFormularioDoCompromisso({
    compromisso: c0, inicial: () => iniciais.compromisso, nomesDosAlunos: inicial?.rascunho?.nomes, ativo: tipo === 'compromisso', hoje, responsaveis, carregados: carregados ?? proximos.dados ?? NADA,
  });
  const ev = useFormularioDoEvento({ evento: e, inicial: () => iniciais.evento, agendas, ativo: tipo === 'evento', hoje });
  const [perdas, setPerdas] = useState<string | null>(null);

  // Escopo da série: escolhido antes de salvar ("Só este" de partida).
  const serie = c0 ? !!c0.serieId : !!e && ehSerieDeEventos(e);
  const escopos = escoposDaEdicao(editando && serie);
  const [escopo, setEscopo] = useState<EscopoDaSerie | null>(escopos.length ? 'ESTA' : null);
  const travas = travasDoEscopo(escopo);
  const mudarEscopo = (novo: EscopoDaSerie) => {
    const t = travasDoEscopo(novo);
    // O que o novo escopo trava volta ao gravado (a mudança não seria aceita pela API).
    if (tipo === 'compromisso') {
      if (t.data && c.form.data !== iniciais.compromisso.data) c.mudar('data', iniciais.compromisso.data);
    } else {
      if (t.data && ev.form.data !== iniciais.evento.data) ev.mudar('data', iniciais.evento.data);
      if (t.agenda && ev.form.agendaId !== iniciais.evento.agendaId) ev.mudar('agendaId', iniciais.evento.agendaId);
      if (t.notificacoes) ev.mudar('lembretes', iniciais.evento.lembretes);
    }
    setEscopo(novo);
  };

  const agendaDeAbrir = iniciais.evento.agendaId || (agendaDoFormulario(agendas ?? [])?.id ?? '');
  const mudouCompromisso = JSON.stringify(c.form) !== JSON.stringify(iniciais.compromisso);
  const mudouEvento = editando ? JSON.stringify(ev.form) !== JSON.stringify(iniciais.evento)
    : JSON.stringify({ ...ev.form, agendaId: '' }) !== JSON.stringify({ ...iniciais.evento, agendaId: '' }) || ev.form.agendaId !== agendaDeAbrir;
  const alterado = editando ? (tipo === 'compromisso' ? mudouCompromisso : mudouEvento) : !!inicial?.rascunho?.alterado || mudouCompromisso || mudouEvento;
  const { fechar, aviso: perguntaDeSaida } = useFecharComAviso(true, alterado, aoFechar);

  // Trocar o tipo não encolhe a janela: os campos novos ocupam pelo menos a altura dos que saíram.
  const alturaDosCampos = useRef(0);
  const [alturaMinima, setAlturaMinima] = useState(0);
  const trocar = (para: TipoDaCriacao) => {
    if (para === tipo) return;
    const r = trocarTipoDaCriacao(para, c.form, ev.form, c.comObservacao);
    if (para === 'evento') ev.substituir(r.evento); else c.substituir(r.compromisso);
    setPerdas(textoDasPerdas(para, r.perdas));
    setAlturaMinima(alturaDosCampos.current);
    setTipo(para);
  };

  // Foco no primeiro campo com erro depois de tentar salvar (web; no celular o leitor anuncia o erro do campo).
  const focarErro = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    setTimeout(() => document.getElementById(ID_DO_CORPO)?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
  };
  const concluir = () => { aoSalvar(); aoFechar(); };
  const salvando = c.salvando || ev.salvando;
  const salvar = async () => {
    if (salvando) return;
    if (tipo === 'compromisso') {
      const pedido = c.conferirPedido();
      if (!pedido) { focarErro(); return; }
      if (await c.enviar(pedido, escopo ?? 'ESTA')) concluir();
      else focarErro();
      return;
    }
    const ocorrencia = e?.ocorrencia?.dataOriginal ?? null;
    const opcoes = e ? { versao: e.versao, serie: serie && escopo ? { escopo, ocorrencia, primeiroDia: e.data } : undefined } : {};
    const r = await ev.enviar(opcoes, e ? alvoDoEvento(serie, escopo ?? 'ESTA', ocorrencia) : undefined);
    if (r.ok) { concluir(); return; }
    if (r.erro) ev.mostrarErro(r.erro);
    focarErro();
  };
  const enviar = () => void salvar();
  const falta = faltaParaSalvar(tipo, c.form, ev.form);

  const semAgendas = tipo === 'evento' && agendas === null;
  const ocorrencia = c0 ? textoDaOcorrencia(c0) : null;
  const dataDaOcorrencia = c0?.data ?? e?.ocorrencia?.data ?? e?.data ?? hoje;
  const topo = editando ? (escopo ? (
    <View style={estilos.topo}>
      {ocorrencia ? <Texto variante="suave">{ocorrencia}.</Texto> : null}
      <Escolha<EscopoDaSerie> rotulo="Salvar em" valor={escopo} aoMudar={mudarEscopo}
        opcoes={escopos.map((x) => ({ valor: x, rotulo: ROTULOS_DO_ESCOPO[x] }))} />
      <Texto variante="suave" accessibilityLiveRegion="polite">
        {tipo === 'compromisso' ? explicacaoDoEscopo(escopo, dataDaOcorrencia, hoje) : explicacaoDoEscopoDoEvento(escopo, dataDaOcorrencia, hoje)}
      </Texto>
    </View>
  ) : null) : (
    <View style={estilos.topo}>
      <Escolha<TipoDaCriacao> descricao="O que criar" valor={tipo} opcoes={OPCOES_DO_TIPO} aoMudar={trocar} />
      <View accessibilityLiveRegion="polite" aria-live="polite">
        {/* A linha do aviso fica reservada: ele aparecer não empurra os campos. */}
        <Texto variante="pequeno">{perdas ?? ' '}</Texto>
      </View>
    </View>
  );
  const campos = semAgendas ? (
    erroDasAgendas ? <MensagemErro texto={`Não deu para carregar as suas agendas. ${textoDoErro(erroDasAgendas)}`} erro={erroDasAgendas}
      tentarDeNovo={recarregarAgendas} />
      : <Esqueleto texto="Carregando as suas agendas" cartoes={1} />
  ) : tipo === 'compromisso' ? c.campos({ comRepeticao: !editando, travas, aoEnviar: enviar })
    : ev.campos({ comRepeticao: !editando || serie, travas, aoEnviar: enviar });

  const rodape = <>
    <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
    {semAgendas ? null : <Botao rotulo={tipo === 'compromisso' ? c.rotuloDoSalvar : 'Salvar'} aoTocar={enviar} carregando={salvando}
      desabilitado={salvando || !!falta} motivo={salvando ? 'Salvando.' : falta ?? undefined} />}
  </>;
  return (
    <Folha visivel titulo={editando ? (tipo === 'evento' ? 'Editar evento' : 'Editar compromisso') : 'Criar'} aoFechar={fechar} rodape={rodape}
      statusDoRodape={semAgendas ? undefined : (tipo === 'compromisso' ? c.mensagem : ev.mensagem) ?? undefined} largura={LARGURA_EDITOR}>
      <View nativeID={ID_DO_CORPO} style={estilos.corpo}>
        {topo}
        <View onLayout={(evLayout) => { alturaDosCampos.current = evLayout.nativeEvent.layout.height; }} style={{ minHeight: alturaMinima }}>{campos}</View>
      </View>
      {perguntaDeSaida}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  topo: { gap: espaco(1) },
});
