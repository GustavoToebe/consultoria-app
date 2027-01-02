import { X } from 'lucide-react-native';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { AgendaPessoal, Compromisso, EscopoDaSerie, EventoDetalhe } from '../../api/agendaTipos';
import type { ResponsavelEquipe } from '../../api/equipeTipos';
import { detalheDoEvento, listarAgendasPessoais, listarCompromissos, responsaveisEquipe } from '../../api/rotas';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import type { FaixaDaGrade } from '../../dominio/agendaArraste';
import { horariosOcupados, itemDeCompromisso, minutoDoDiaEmBrasilia, type RetanguloNaJanela } from '../../dominio/agendaCalendario';
import {
  faltaParaSalvar, proximoHorarioLivre, type RascunhoDaCriacao, ROTULOS_DA_CRIACAO, textoDasPerdas, type TipoDaCriacao, TITULOS_DA_CRIACAO, trocarTipoDaCriacao,
} from '../../dominio/agendaCriacao';
import {
  agendaDoFormulario, alvoDoEvento, ehSerieDeEventos, explicacaoDoEscopoDoEvento, formularioDeEventoNovo, formularioDoEvento,
} from '../../dominio/agendaEvento';
import { faixaDoFormulario, horarioDaFaixa, itemDoRascunho, nomeDoRascunho } from '../../dominio/agendaLinhas';
import {
  explicacaoDoEscopo, formularioDoCompromisso, formularioNovo, nomeDoCompromisso, ROTULOS_DO_ESCOPO, textoDaOcorrencia,
} from '../../dominio/agendaPresencial';
import { escoposDaEdicao, travasDoEscopo } from '../../dominio/agendaRepeticao';
import { dataDaTela, dataParaTela, somarDias } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_EDITOR, LARGURA_FOLHA_LARGA, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { RodapeDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { CartaoAncorado } from './BalaoDoItem';
import { DiaDaPessoa } from './DiaDaPessoa';
import type { ItemDaAgenda } from './itemDaAgenda';
import { type ChaveDaLinha, LinhasDoFormulario } from './LinhasDoFormulario';
import type { Digitacao } from './PecasDoFormulario';
import { useFormularioDoCompromisso } from './useFormularioDoCompromisso';
import { useFormularioDoEvento } from './useFormularioDoEvento';

/** O horário que a janela aberta vai ocupar e o nome do item, para a marca na grade. */
export interface MarcaDaCriacao { faixa: FaixaDaGrade; nome: string }

export interface PropsDoEditorDaAgenda {
  visivel: boolean;
  /** Fechar sem salvar (Cancelar, X, Esc ou toque fora; com algo digitado, pergunta "Sair sem salvar?"). */
  aoFechar: () => void;
  /**
   * Abrir para criar: o tipo do segmento (padrão: compromisso), o dia (AAAA-MM-DD; padrão: hoje), a hora (HH:MM; padrão: o próximo horário
   * livre do expediente), a duração em minutos (a faixa arrastada na grade) e o `aluno` do compromisso ("Marcar compromisso" da ficha).
   * Ou um `rascunho` já preenchido, que abre a janela grande. `tipoEscolhido`: veio do menu "Criar", então no PC não há o seletor de tipo.
   */
  inicial?: { tipo?: 'COMPROMISSO' | 'EVENTO'; tipoEscolhido?: boolean; data?: string; hora?: string; duracao?: string; aluno?: { id: string; nome: string }; rascunho?: RascunhoDaCriacao };
  /** Abrir para editar: o compromisso ou a ocorrência do evento (o tipo não muda). Aniversário e atualização não se editam aqui. */
  editar?: ItemDaAgenda;
  /** PC: o horário na grade; a janela pequena abre ao lado dele. Sem âncora, centralizada. */
  ancora?: RetanguloNaJanela | null;
  /** Na janela pequena: o que marcar na grade enquanto se preenche (`null` = nada). Precisa ser estável (um `setState`). */
  aoMarcar?: (marca: MarcaDaCriacao | null) => void;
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

const OPCOES_DO_TIPO: { valor: TipoDaCriacao; rotulo: string }[] = [{ valor: 'compromisso', rotulo: 'Compromisso' }, { valor: 'evento', rotulo: 'Evento pessoal' }];
const NADA: readonly Compromisso[] = [];
/** A janela pequena, ao lado do horário ou no centro. */
const LARGURA_PEQUENA = 480;
/** Janela do navegador a partir da qual a janela grande mostra o dia da pessoa ao lado dos campos. */
const LARGURA_COM_O_DIA = 1100;
const larguraDaGrande = (janela: number) => (janela >= LARGURA_COM_O_DIA ? LARGURA_EDITOR : LARGURA_FOLHA_LARGA);
/** O corpo do editor na web, para achar a janela dele e levar o foco. */
const ID_DO_CORPO = 'editor-da-agenda';

/** Leva o foco ao primeiro `seletor` da janela do editor (web; no celular o leitor anuncia o erro do campo). */
function focarNaJanela(seletor: string) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
  return setTimeout(() => {
    const corpo = document.getElementById(ID_DO_CORPO);
    (corpo?.closest('[role="dialog"]') ?? corpo)?.querySelector<HTMLElement>(seletor)?.focus();
  }, 0);
}

/**
 * O editor da Agenda, um só para o compromisso com aluno e o evento pessoal, para criar e editar (29/12; contrato em
 * `docs/planos/agenda-criar-google-29-12.md`). Os formulários moram acima da casca, então trocar de casca não perde nada:
 * - pequena (PC, ao criar): ao lado do horário clicado na grade ou centralizada (botão "Criar"); os alunos ou o título, o tipo e o resto em linhas que
 *   abrem no lugar. "Mais opções" vira a grande;
 * - grande (PC; "Mais opções", Editar e Duplicar): o topo e o horário fixos, todas as linhas abertas e, com espaço, o dia da pessoa à direita;
 * - celular: uma folha de tela cheia, com as mesmas linhas da pequena.
 * Ao criar, trocar o tipo leva data, horário, repetição, local, notificações e observação (o que não passa é avisado). Ao editar, o tipo
 * é fixo e, numa série, "Salvar em" vem antes de tudo e trava o que a API não deixa mudar naquele escopo, com o motivo. Enter num
 * campo de uma linha salva; salvar não dispara duas vezes; o que foi digitado sobrevive ao erro (422 no campo, com a linha dele aberta; 409 no rodapé).
 * Faltando algo, o "Salvar" fica desabilitado e diz o que falta; marcar em cima de outro compromisso avisa e deixa salvar (22/12).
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
  const { width } = useWindowDimensions();
  const alvo = editavel(props.editar);
  const evento = alvo?.tipo === 'evento' ? alvo : null;
  // Cada busca só sai quando a tela não passou o dado.
  const equipe = useCarregar(props.responsaveis ? null : 'agenda-equipe', () => responsaveisEquipe());
  const agendas = useCarregar(props.agendas ? null : 'agenda-agendas', () => listarAgendasPessoais());
  const detalhe = useCarregar(evento ? `editor-evento:${evento.eventoId}:${evento.ocorrencia ?? ''}` : null,
    () => detalheDoEvento(evento?.eventoId ?? '', evento?.ocorrencia));

  const titulo = props.editar ? (alvo?.tipo === 'evento' ? 'Editar evento' : 'Editar compromisso')
    : width < LARGURA_MENU_LATERAL ? 'Criar' : TITULOS_DA_CRIACAO[props.inicial?.tipo === 'EVENTO' ? 'evento' : 'compromisso'];
  const so = (corpo: ReactNode) => (
    <Folha visivel titulo={titulo} aoFechar={props.aoFechar} largura={props.editar || props.inicial?.rascunho ? larguraDaGrande(width) : LARGURA_PEQUENA} telaCheiaNoCelular
      rodape={<Botao rotulo="Fechar" tipo="secundario" aoTocar={props.aoFechar} />}>{corpo}</Folha>
  );
  if (!pode('AGENDA_ALTERAR')) return so(<Texto>Você não tem permissão para alterar a agenda. Peça a um administrador da equipe.</Texto>);
  if (props.editar && !alvo) return so(<Texto>Este item não se edita por aqui.</Texto>);
  if (detalhe.erro) return so(<MensagemErro texto={textoDoErro(detalhe.erro)} erro={detalhe.erro} tentarDeNovo={detalhe.recarregar} />);
  const responsaveis = props.responsaveis ?? (equipe.dados ?? (equipe.erro ? [] : null));
  if (responsaveis === null || (evento && !detalhe.dados)) return so(<Esqueleto texto="Carregando o editor" cartoes={1} />);
  return (
    <Formulario {...props} alvo={alvo} detalheDoEvento={detalhe.dados ?? null} responsaveis={responsaveis}
      agendas={props.agendas ?? agendas.dados ?? null} erroDasAgendas={agendas.erro} recarregarAgendas={agendas.recarregar} />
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

function Formulario({ editar, alvo, detalheDoEvento: e, responsaveis, agendas, erroDasAgendas, recarregarAgendas, inicial, ancora, aoMarcar, carregados, ocupados, aoFechar, aoSalvar }: PropsDoFormulario) {
  const hoje = useHojeEmBrasilia();
  const { usuario } = useSessao();
  const { cores, preferencias } = useTema();
  const { width } = useWindowDimensions();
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
    // Com a equipe ainda carregando, vale quem está criando (a API confere).
    const eu = !responsaveis.length || responsaveis.some((x) => x.id === usuario?.id) ? usuario?.id ?? '' : '';
    const duracao = inicial?.duracao ? { duracao: inicial.duracao } : null;
    const aluno = inicial?.aluno ? { alunoIds: [inicial.aluno.id] } : null;
    return {
      compromisso: c0 ? formularioDoCompromisso(c0) : r?.compromisso ?? { ...formularioNovo(eu, data, hora), ...duracao, ...aluno },
      evento: e ? formularioDoEvento(e) : r?.evento ?? { ...formularioDeEventoNovo('', data, hora), ...duracao },
    };
  });

  // shortcut: sem `carregados` da tela, o aviso de horário do responsável olha só a véspera, o dia aberto e o seguinte; a API
  // continua barrando o conflito (409) em qualquer data. Trocar por uma busca pela data do formulário se fizer falta.
  const diaAberto = c0?.data ?? inicial?.data ?? hoje;
  const proximos = useCarregar(carregados || tipo !== 'compromisso' ? null : `editor-conflitos:${diaAberto}`,
    () => listarCompromissos({ de: somarDias(diaAberto, -1), ate: somarDias(diaAberto, 1) }));
  const c = useFormularioDoCompromisso({
    compromisso: c0, inicial: () => iniciais.compromisso, nomesDosAlunos: inicial?.aluno ? { [inicial.aluno.id]: inicial.aluno.nome } : inicial?.rascunho?.nomes, ativo: tipo === 'compromisso', hoje, responsaveis, carregados: carregados ?? proximos.dados ?? NADA,
  });
  const ev = useFormularioDoEvento({ evento: e, inicial: () => iniciais.evento, agendas, erroDasAgendas, recarregarAgendas, ativo: tipo === 'evento', hoje });
  const [digitacao, setDigitacao] = useState<Digitacao>({ fim: null, personalizando: false });
  const [perdas, setPerdas] = useState<string | null>(null);

  // A casca: no celular sempre a folha; no PC, a pequena ao criar e a grande ao editar, duplicar ou em "Mais opções".
  const celular = width < LARGURA_MENU_LATERAL;
  const [comTudo, setComTudo] = useState(editando || !!inicial?.rascunho);
  const casca = celular ? 'celular' : comTudo ? 'grande' : ancora ? 'cartao' : 'pequena';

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
  const alterado = editando ? (tipo === 'compromisso' ? mudouCompromisso : mudouEvento) : mudouCompromisso || mudouEvento;
  const { fechar, aviso: perguntaDeSaida } = useFecharComAviso(true, alterado, aoFechar);

  // Trocar o tipo não encolhe a janela: os campos novos ocupam pelo menos a altura dos que saíram.
  const alturaDosCampos = useRef(0);
  const [alturaMinima, setAlturaMinima] = useState(0);
  const trocar = (para: TipoDaCriacao) => {
    if (para === tipo) return;
    const r = trocarTipoDaCriacao(para, c.form, ev.form, c.comObservacao);
    if (para === 'evento') ev.substituir(r.evento); else c.substituir(r.compromisso);
    setDigitacao((d) => ({ ...d, fim: null }));
    setPerdas(textoDasPerdas(para, r.perdas));
    setAlturaMinima(alturaDosCampos.current);
    setTipo(para);
  };

  const concluir = () => { aoSalvar(); aoFechar(); };
  const salvando = c.salvando || ev.salvando;
  const semAgendas = tipo === 'evento' && agendas === null;
  const [tentativas, setTentativas] = useState(0);
  const focarErro = () => setTentativas((n) => n + 1);
  // Depois de a linha com erro abrir na tela: um relógio solto na hora do envio pode chegar antes do React.
  useEffect(() => {
    if (!tentativas) return undefined;
    const relogio = focarNaJanela('[aria-invalid="true"]');
    return () => clearTimeout(relogio);
  }, [tentativas]);
  const salvar = async () => {
    if (salvando || semAgendas) return;
    if (tipo === 'compromisso') {
      const pedido = c.conferirPedido();
      if (pedido && await c.enviar(pedido, escopo ?? 'ESTA')) concluir();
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
  const falta = semAgendas ? (erroDasAgendas ? 'As suas agendas não carregaram' : 'Carregando as suas agendas') : faltaParaSalvar(tipo, c.form, ev.form);

  const partes = (tipo === 'compromisso' ? c : ev).partes({
    arranjo: casca === 'grande' ? 'largo' : casca === 'celular' ? 'celular' : 'pequeno', comRepeticao: !editando || (tipo === 'evento' && serie), travas,
    aoEnviar: enviar, digitacao, aoDigitar: (d) => setDigitacao((x) => ({ ...x, ...d })),
  });

  // A linha com erro abre sozinha: quando o erro aparece e a cada tentativa de salvar. Fechada depois, ela mostra a mensagem.
  const [abertas, setAbertas] = useState<ChaveDaLinha[]>([]);
  const comErro = partes.linhas.filter((l) => l.erro).map((l) => l.chave);
  const [vistos, setVistos] = useState<{ tentativas: number; linhas: ChaveDaLinha[] }>({ tentativas: 0, linhas: [] });
  if (vistos.tentativas !== tentativas || vistos.linhas.join() !== comErro.join()) {
    const novas = comErro.filter((l) => !abertas.includes(l) && (vistos.tentativas !== tentativas || !vistos.linhas.includes(l)));
    setVistos({ tentativas, linhas: comErro });
    if (novas.length) setAbertas([...abertas, ...novas]);
  }
  const alternar = (chave: ChaveDaLinha) => {
    setAlturaMinima(0);
    setAbertas(abertas.includes(chave) ? abertas.filter((x) => x !== chave) : [...abertas, chave]);
  };

  // O foco entra no título ou em "Adicionar aluno" ao abrir e ao virar a janela grande; no celular, no X (sem abrir o teclado).
  useEffect(() => {
    if (casca === 'celular') return undefined;
    const relogio = focarNaJanela('[data-primeiro-campo] input, [data-adicionar-aluno] [role="button"], [data-adicionar-aluno] button');
    return () => clearTimeout(relogio);
  }, [casca]);

  // A marca na grade acompanha o que se preenche, só na janela pequena.
  const doTipo = tipo === 'compromisso' ? c.form : ev.form;
  const faixaDoItem = faixaDoFormulario(doTipo);
  const faixa = casca === 'cartao' || casca === 'pequena' ? faixaDoItem : null;
  const nomeDoTipo = tipo === 'compromisso' && c.form.tipo !== 'OUTRO' ? nomeDoCompromisso(c.form) : null;
  const nomeDaMarca = [nomeDoRascunho(tipo, c.form.alunoIds, c.nomes, ev.form.titulo), nomeDoTipo].filter(Boolean).join(' · ');
  const { data: diaDaMarca, inicio, fim } = faixa ?? {};
  useEffect(() => {
    aoMarcar?.(diaDaMarca && inicio !== undefined && fim !== undefined ? { faixa: { data: diaDaMarca, inicio, fim }, nome: nomeDaMarca } : null);
  }, [aoMarcar, diaDaMarca, inicio, fim, nomeDaMarca]);

  const ocorrencia = c0 ? textoDaOcorrencia(c0) : null;
  const dataDaOcorrencia = c0?.data ?? e?.ocorrencia?.data ?? e?.data ?? hoje;
  // Na janela grande fica numa linha só: a altura é do dia e dos campos.
  const salvarEm = escopo ? (
    <View style={casca === 'grande' ? estilos.escopoEmLinha : estilos.bloco}>
      {ocorrencia && casca !== 'grande' ? <Texto variante="suave">{ocorrencia}.</Texto> : null}
      <Escolha<EscopoDaSerie> rotulo="Salvar em" valor={escopo} aoMudar={mudarEscopo}
        opcoes={escopos.map((x) => ({ valor: x, rotulo: ROTULOS_DO_ESCOPO[x] }))} />
      <Texto variante="suave" accessibilityLiveRegion="polite" style={casca === 'grande' ? estilos.explicacao : undefined}>
        {ocorrencia && casca === 'grande' ? <><Texto variante="suave">{ocorrencia}.</Texto>{' '}</> : null}
        {tipo === 'compromisso' ? explicacaoDoEscopo(escopo, dataDaOcorrencia, hoje) : explicacaoDoEscopoDoEvento(escopo, dataDaOcorrencia, hoje)}
      </Texto>
    </View>
  ) : null;
  const segmento = editando || (inicial?.tipoEscolhido && !celular) ? null : <Escolha<TipoDaCriacao> descricao="O que criar" valor={tipo} opcoes={OPCOES_DO_TIPO} aoMudar={trocar} distribuida={celular ? 'larguraToda' : undefined} />;
  const avisoDasPerdas = editando ? null : <View accessibilityLiveRegion="polite" aria-live="polite">{perdas ? <Texto variante="pequeno">{perdas}</Texto> : null}</View>;

  const mensagem = (tipo === 'compromisso' ? c.mensagem : ev.mensagem) ?? undefined;
  const botaoSalvar = <Botao rotulo={tipo === 'compromisso' ? c.rotuloDoSalvar : 'Salvar'} aoTocar={enviar} carregando={salvando}
    desabilitado={salvando || !!falta} motivo={salvando ? 'Salvando.' : falta ?? undefined} />;
  const rodape = casca === 'celular' ? botaoSalvar : casca === 'grande' ? <>
    <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
    {botaoSalvar}
  </> : <>
    <Botao rotulo="Mais opções" tipo="fantasma" aoTocar={() => { setAlturaMinima(0); setComTudo(true); }} desabilitado={salvando} motivo="Salvando." />
    {botaoSalvar}
  </>;

  const corpo = (dentro: ReactNode) => (
    <View nativeID={ID_DO_CORPO} onLayout={(l) => { alturaDosCampos.current = l.nativeEvent.layout.height; }} style={[estilos.corpo, { minHeight: alturaMinima }]}>{dentro}</View>
  );
  const pequeno = corpo(<>
    {salvarEm}
    {partes.topo}
    {segmento}
    {avisoDasPerdas}
    {partes.tipo}
    <LinhasDoFormulario linhas={partes.linhas} abertas={abertas} aoAlternar={alternar} avisos={partes.avisos} />
  </>);

  if (casca === 'cartao' && ancora) return (
    <CartaoAncorado ancora={ancora} titulo={TITULOS_DA_CRIACAO[tipo]} largura={LARGURA_PEQUENA} aoFechar={fechar} testID="criacao-rapida"
      topo={<View style={[estilos.cabecalho, { borderBottomColor: cores.divisor }]}>
        <Texto variante="bloco" nivel={2} style={estilos.cresce}>{TITULOS_DA_CRIACAO[tipo]}</Texto>
        <IconeBotao Icone={X} rotulo="Fechar" aoTocar={fechar} />
      </View>}
      rodape={<View style={[estilos.rodape, { borderTopColor: cores.divisor }]}><RodapeDeAcoes empilhar={false} status={mensagem}>{rodape}</RodapeDeAcoes></View>}>
      {pequeno}
      {perguntaDeSaida}
    </CartaoAncorado>
  );
  const grande = casca === 'grande';
  const responsavel = tipo === 'evento' ? usuario?.id ?? '' : c.form.responsavelId;
  const mudarQuando = (campo: 'data' | 'hora' | 'duracao', valor: string) => { if (tipo === 'compromisso') c.mudar(campo, valor); else ev.mudar(campo, valor); };
  const dia = grande && width >= LARGURA_COM_O_DIA ? (
    <DiaDaPessoa data={dataDaTela(doTipo.data) ?? ''} hoje={hoje} diaInteiro={tipo === 'evento' && ev.form.diaInteiro} gravado={editar?.chave ?? null} agendas={agendas ?? []}
      pessoa={{ id: responsavel, nome: responsaveis.find((x) => x.id === responsavel)?.nome ?? '', ehVoce: responsavel === usuario?.id }}
      novo={faixaDoItem ? itemDoRascunho({ tipo, faixa: faixaDoItem, compromisso: c.form, evento: ev.form, nomes: c.nomes, agendas: agendas ?? [] }) : null}
      dataTravada={travas.data} aoMudarData={(data) => mudarQuando('data', dataParaTela(data))}
      aoMudarFaixa={(nova) => {
        const { hora, duracao } = horarioDaFaixa(nova);
        setDigitacao((d) => ({ ...d, fim: null }));
        mudarQuando('hora', hora);
        // Mover não mexe na duração: a do evento que passa da meia-noite não cabe inteira na grade.
        if (!faixaDoItem || duracao !== horarioDaFaixa(faixaDoItem).duracao) mudarQuando('duracao', duracao);
      }} />
  ) : undefined;
  return (
    <Folha visivel titulo={editando ? (tipo === 'evento' ? 'Editar evento' : 'Editar compromisso') : grande ? ROTULOS_DA_CRIACAO[tipo] : celular ? 'Criar' : TITULOS_DA_CRIACAO[tipo]} aoFechar={fechar}
      largura={grande ? larguraDaGrande(width) : LARGURA_PEQUENA} telaCheiaNoCelular rodape={rodape} statusDoRodape={mensagem}
      faixa={grande ? <View style={estilos.fixo}>
        {salvarEm}
        <View style={estilos.linhaDoTopo}><View style={estilos.cresce}>{partes.topo}</View>{segmento}</View>
        {partes.horario}
      </View> : undefined} aoLado={dia}>
      {grande ? corpo(<>
        {avisoDasPerdas}
        {partes.avisos}
        <LinhasDoFormulario linhas={partes.linhas} />
      </>) : pequeno}
      {perguntaDeSaida}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1.5) },
  bloco: { gap: espaco(1) },
  fixo: { gap: espaco(1.5), paddingVertical: espaco(0.5) },
  escopoEmLinha: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(2) },
  explicacao: { flex: 1, minWidth: 0, paddingBottom: espaco(1.5) },
  linhaDoTopo: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(2) },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingLeft: espaco(2), paddingRight: espaco(1.5), paddingVertical: espaco(1), borderBottomWidth: 1 },
  cresce: { flex: 1, minWidth: 0 },
  rodape: { padding: espaco(2), borderTopWidth: 1 },
});
