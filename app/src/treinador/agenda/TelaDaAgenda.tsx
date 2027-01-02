import { router, Slot, useGlobalSearchParams, usePathname } from 'expo-router';
import { CalendarDays, ChevronRight, CircleAlert, Keyboard } from 'lucide-react-native';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import {
  type AcaoDoAtalho, acaoDoAtalho, agruparPorDia, alternarAgendaOculta, ATALHOS_DA_AGENDA, deslocarCalendario, diasDoPeriodo, horariosOcupados, itemDeCompromisso, type ItemDoCalendario,
  lerEnderecoDoCalendario, minutoDoDiaEmBrasilia, modoDaVisao, periodoDaPesquisa, periodoDoCalendario, type RetanguloNaJanela, type VisaoDoCalendario, visaoPadrao,
} from '../../dominio/agendaCalendario';
import { retryAfterDe } from '../../api/cliente';
import type { FaixaDaGrade } from '../../dominio/agendaArraste';
import { dicaDaGradeVazia, proximoHorarioLivre, type RascunhoDaCriacao, type TipoDaCriacao } from '../../dominio/agendaCriacao';
import { chaveDoMembro, coresDaEquipe, extrasPermitidas } from '../../dominio/agendaExtras';
import { horarioDaFaixa } from '../../dominio/agendaLinhas';
import { DURACAO_PADRAO, minutosDaHora, OPCOES_SITUACAO } from '../../dominio/agendaPresencial';
import { caminhoListaAtualizacoes } from '../../dominio/atualizacao';
import { limiteDasOutras, outrasLigadas, textoDasPendencias } from '../../dominio/googleAgenda';
import {
  AGENDA_SEM_FILTRO, chipsDaAgenda, comInicioDoTrabalho, enderecoDaAgenda, type ChaveDoFiltroDaAgenda, type ExibicaoDaAgenda, lerFiltrosDaAgenda, type PainelDaAgenda,
  semOFiltroDaAgenda,
  SO_OS_MEUS, TODA_A_EQUIPE,
} from '../../dominio/filtrosDaAgenda';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_LISTA, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { PeriodoDoCalendario, SegmentoDaVisao } from './BarraDoCalendario';
import { CampoDaBusca, ResultadoDaBusca } from './BuscaDaAgenda';
import { LARGURA_DO_PAINEL_DO_ITEM, PainelDoItemNaPagina } from './DetalhesDoItem';
import { EditorDaAgenda, type MarcaDaCriacao, type PropsDoEditorDaAgenda } from './EditorDaAgenda';
import { GradeDeHorarios } from './GradeDeHorarios';
import { ListaContinua } from './ListaContinua';
import { CartaoSemData, ListaDoCalendario } from './ListaDoCalendario';
import { ancoraDoToque, type ItemDaAgenda } from './itemDaAgenda';
import { ItemDaAgendaAberto } from './ItemDaAgendaAberto';
import { ItensDoDia } from './ItensDoDia';
import { MenuCriar } from './MenuCriar';
import { LARGURA_DA_LATERAL, MiniCalendario } from './MiniCalendario';
import { TABULAR } from './NumeroDoDia';
import { AgendaDaEquipe, PainelDeAgendas, SecaoDaLateral } from './PainelDeAgendas';
import { useCalendario } from './useCalendario';
import { useMudancaDeHorario } from './useMudancaDeHorario';
import { GoogleAgendaNaLateral } from '../googleAgenda/PecasDoGoogle';
import { pararamSozinhas } from '../googleAgenda/outrasAgendas';
import { useItensDoGoogle, useSincronizarAoAbrir } from '../googleAgenda/useGoogle';
import { AtalhoDaReserva } from '../reservaOnline/AtalhoDaReserva';
import { UmaOpcao } from '../SeletoresDeFiltro';
import { VisaoDoAno } from './VisaoDoAno';
import { VisaoDoMes } from './VisaoDoMes';
import { useAteABaseDaJanela } from '../../ui/ateABaseDaJanela';
import { BarraDeFiltros, GrupoDoPainel } from '../../ui/BarraDeFiltros';
import { ALVOS_DO_TUTORIAL } from '../../dominio/tutorial';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { useVersaoDaSessao } from '../../ui/cacheDaSessao';
import { Interruptor } from '../../ui/Campos';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { LinkTexto } from '../../ui/LinkTexto';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { depoisDeFecharAsFolhas, portalDaFolhaDoTopo } from '../../ui/historicoDasFolhas';
import { propsDeLink } from '../../ui/propsDeLink';
import { ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { sobre } from '../../ui/sobre';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useAtrasado } from '../../ui/useCarregar';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';

/** Conteúdo a partir do qual o mini calendário e as agendas ficam numa coluna à esquerda (PC). */
const LARGURA_DO_PAINEL_LATERAL = 960;
/** PC: menos que isto de altura (janela muito baixa), as colunas param de encolher e a página rola. */
const ALTURA_MINIMA_DAS_COLUNAS = 480;
/** O que há acima das colunas até a medida chegar (o cabeçalho da tela); no nativo vale sempre. */
const TOPO_ESTIMADO = 176;

/** O editor aberto (do G3): criar com o tipo, o dia e a hora sugeridos, ou editar um item. `vez` recomeça o editor. */
type Editor = { vez: number } & Pick<PropsDoEditorDaAgenda, 'inicial' | 'editar' | 'ancora'>;

/** O "Criar" pedido no Dia ou na Semana: espera a grade mostrar o horário sugerido para abrir ao lado dele. */
type Pendente = { vez: number; tipo: TipoDaCriacao; faixa: FaixaDaGrade };

/** "Mais opções" nasce de um cartão que já saiu: ao fechar, o foco cairia no corpo da página. */
function focoPerdidoVaiAoCriar() {
  if (Platform.OS !== 'web') return;
  setTimeout(() => {
    if (document.activeElement === document.body) document.querySelector<HTMLElement>('[aria-haspopup="menu"][aria-label="Criar"]')?.focus();
  }, 0);
}

const inicialDaFaixa = (tipo: TipoDaCriacao, faixa: FaixaDaGrade): PropsDoEditorDaAgenda['inicial'] =>
  ({ tipo: tipo === 'evento' ? 'EVENTO' : 'COMPROMISSO', data: faixa.data, ...horarioDaFaixa(faixa) });

/** A lista de um dia, por cima do calendário (o "+N", o grupo de atualizações ou um dia do Ano). `gatilho` recebe o foco de volta. */
type DiaAberto = { visao: VisaoDoCalendario; data: string; soAtualizacoes: boolean; ancora: RetanguloNaJanela | null; gatilho: HTMLElement | null };

type Parametros = { meus?: string; membro?: string; visao?: string; data?: string; situacao?: string | string[]; novo?: string };

const NOMES_DAS_FONTES: Record<string, string> = {
  agendas: 'Agendas', compromissos: 'Compromissos', eventos: 'Eventos', atualizacoes: 'Atualizações', retornos: 'Retornos de interessados', resumo: 'Resumo do ano', extras: 'Agendas extras',
};

/** O foco está num campo de digitar (os atalhos de teclado não valem ali). */
function focoEmCampo(): boolean {
  const el = typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null);
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

/** O foco está em algo que já usa as setas (o segmento da visão, um menu): ← e → são dele. */
const setasOcupadas = () => typeof document !== 'undefined' && !!document.activeElement?.closest('[role="radiogroup"],[role="tablist"],[role="menu"],[role="listbox"],[role="combobox"]');

/** Alguma Folha, painel ou menu aberto por cima da agenda. */
function algoPorCima(menuAberto: boolean): boolean {
  if (menuAberto || portalDaFolhaDoTopo() !== undefined) return true;
  return typeof document !== 'undefined' && document.querySelector('[role="dialog"],[role="alertdialog"]') !== null;
}

/**
 * O layout desenha antes da rota de dentro, e até lá o roteador ainda está no pai, com os parâmetros vazios: a tela abria na
 * visão padrão e pedia o mês no lugar do que está no endereço (`?visao=`, `?meus=`). Só monta com o endereço já o da Agenda;
 * depois fica montada, mesmo com outra rota por cima.
 */
export function TelaDaAgenda() {
  const naAgenda = usePathname() === '/treinador/agenda';
  const [montada, setMontada] = useState(naAgenda);
  if (naAgenda && !montada) setMontada(true);
  return <><Slot />{montada ? <Agenda /> : null}</>;
}

/**
 * Agenda do treinador, no jeito do Google Agenda: Dia, Semana, Mês, Ano e Lista (`?visao=&data=` no endereço), com as fontes
 * juntas: compromissos com alunos (`AGENDA_LER`), eventos pessoais das agendas visíveis, as atualizações que vencem
 * (`ATUALIZACAO_LER` + `ALUNO_SENSIVEL_LER`) e os retornos de interessados (`INSCRICAO_LER`). No PC, Dia e Semana são a grade de horários e o mini calendário, as agendas e
 * os filtros ficam à esquerda; no celular, a Lista contínua (22/12) e o painel abre numa folha. Setas e "Hoje" trocam a data sem
 * empilhar passos; trocar de visão e abrir um dia empilham (o voltar desfaz). Atalhos de teclado (só web): `ATALHOS_DA_AGENDA`, na janela do "?". Datas e horas
 * de Brasília. `?novo=1` (atalho da busca) abre a janela de criação no compromisso e `?novo=evento`, no evento; os dois saem
 * do endereço. Criar (29/12): o "Criar" fica no topo da coluna da esquerda no PC (no cabeçalho sem
 * ela) e abre o `EditorDaAgenda` pequeno; no Dia e na Semana ele nasce ao lado do próximo horário livre, marcado na grade, como ao clicar
 * ou arrastar num horário vazio. Tocar
 * num item abre o balão (`ItemDaAgendaAberto`); "Abrir detalhes" vai ao painel ao lado do calendário com "Na lateral"
 * e espaço, senão à folha de detalhe (30/11). Uma barra só acima da grade: "Hoje", setas e o
 * período à esquerda; "Filtros" e o segmento da visão à direita.
 *
 * Sem piscar (21/12): esta tela é o layout de `/treinador/agenda` (`agenda/_layout.tsx`) e a rota de dentro é vazia. Trocar a
 * visão continua empilhando no histórico (o voltar desfaz), mas quem troca é só a rota vazia: a coluna da esquerda, a barra e
 * os dados ficam montados. No PC, as colunas têm a altura da janela nas quatro visões e só o conteúdo delas rola.
 */
function Agenda() {
  const hoje = useHojeEmBrasilia();
  // Os parâmetros são os da rota de dentro (o layout não os recebe em `useLocalSearchParams`).
  const p = useGlobalSearchParams<Parametros>();
  const { pode, usuario, offline, pagamentosHabilitados, soAlunosProprios, googleAgendaHabilitado } = useSessao();
  const { preferencias, preferenciasLidas, escolherPreferencia, modo: modoDoTema } = useTema();
  const permissoes = useMemo(() => ({
    agenda: pode('AGENDA_LER'),
    atualizacoes: pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER'),
    retornos: pode('INSCRICAO_LER'),
    painel: pode('PAINEL_VER'),
    equipe: pode('ALUNO_LER') || pode('INSCRICAO_LER'),
    extras: pode('AGENDA_LER') ? extrasPermitidas((x) => pode(x) && (x !== 'FINANCEIRO_LER' || pagamentosHabilitados)) : [],
  }), [pode, pagamentosHabilitados]);
  const podeAlterar = permissoes.agenda && pode('AGENDA_ALTERAR');
  // Agenda da equipe: quem consulta a equipe (`EQUIPE_LER`) e não está preso aos próprios alunos.
  const verEquipe = permissoes.agenda && permissoes.equipe && pode('EQUIPE_LER') && !soAlunosProprios;

  // Celular × PC é pela janela (abaixo de 768 px há a barra de baixo, como no resto do app); o painel lateral é pelo conteúdo
  // medido, que desconta o menu lateral.
  const { width: larguraDaJanela, height: alturaDaJanela } = useWindowDimensions();
  const [largura, setLargura] = useState(0);
  const { visao, data } = lerEnderecoDoCalendario(p, hoje, larguraDaJanela);
  // Filtros aplicados (responsável, situação), lidos do endereço; o painel "Filtros da agenda" grava lá só no Aplicar.
  const filtros = useMemo(() => lerFiltrosDaAgenda({ meus: p.meus, membro: p.membro, situacao: p.situacao }, permissoes),
    [p.meus, p.membro, p.situacao, permissoes]);
  const meus = filtros.responsavel === SO_OS_MEUS;
  const membro = meus || filtros.responsavel === TODA_A_EQUIPE ? null : filtros.responsavel;
  const { situacoes } = filtros;
  const modo = modoDaVisao(visao, larguraDaJanela);
  const lateral = largura >= LARGURA_DO_PAINEL_LATERAL;
  // PC: a altura das colunas é a da janela, igual nas quatro visões (o conteúdo rola por dentro). Celular: rola a página.
  const alturaPresa = larguraDaJanela >= LARGURA_MENU_LATERAL;
  const colunas = useRef<View>(null);
  const base = useAteABaseDaJanela(colunas);
  // Web: a largura sai antes da primeira pintura, para o "Criar" não nascer no cabeçalho e pular para a coluna.
  useLayoutEffect(() => {
    const no = colunas.current as unknown as HTMLElement | null;
    if (Platform.OS === 'web' && no?.getBoundingClientRect) setLargura(Math.round(no.getBoundingClientRect().width));
  }, []);
  const alturaDasColunas = Math.max(ALTURA_MINIMA_DAS_COLUNAS, base.disponivel ?? alturaDaJanela - TOPO_ESTIMADO);
  const reduzido = useMovimentoReduzido();
  // "Detalhes abrem: Na lateral" com espaço para a coluna da esquerda, a grade e o painel do item lado a lado.
  const detalhesNaPagina = preferencias.detalhesAbrem === 'LATERAL' && largura >= LARGURA_DO_PAINEL_LATERAL + LARGURA_DO_PAINEL_DO_ITEM + espaco(3);

  // A lista do dia só vale na visão em que foi aberta: trocar de visão (até pelo voltar do navegador) a fecha.
  const [diaTocado, setDiaTocado] = useState<DiaAberto | null>(null);
  if (diaTocado && diaTocado.visao !== visao) setDiaTocado(null);
  const diaAberto = diaTocado?.visao === visao ? diaTocado : null;
  // A faixa "Dia todo" aberta: mora aqui para valer nas outras semanas (a grade sai da tela enquanto uma semana carrega).
  const [diaTodoAberto, setDiaTodoAberto] = useState(false);
  const [mesDoMini, setMesDoMini] = useState<string | null>(null);
  const corPorResponsavel = verEquipe && preferencias.corPorResponsavel;
  const google = useItensDoGoogle();
  const outrasPararam = pararamSozinhas(useVersaoDaSessao());
  const cal = useCalendario(permissoes, {
    doGoogle: google.itens, outrasDoGoogle: outrasLigadas(google.conexao),
    extrasLigadas: preferencias.agendasExtras, corPorResponsavel,
    diaDoAno: visao === 'ano' ? diaAberto?.data : null, mesDoMini,
    visao, data, meus, membro, situacoes, usuarioId: usuario?.id ?? null, ocultasGravadas: preferencias.agendasOcultas, preferenciasLidas,
  });
  const { recarregarTudo } = cal;
  // Só os eventos pessoais vêm do Google; compromisso e retorno mudados lá esperam a decisão na tela do Google Agenda.
  useSincronizarAoAbrir(google.ligada, () => { cal.recarregarEventos(); google.recarregarItens(); });
  // A busca fica só na tela: o texto pode ser o nome de um aluno e não vai para o endereço.
  const [busca, setBusca] = useState('');
  const textoDaBusca = useAtrasado(busca.trim(), 350);
  const buscando = busca.trim() !== '';

  const [pendente, setPendente] = useState<Pendente | null>(null);

  // Endereço: setas, "Hoje", mini calendário e o dia do Mês no celular substituem; trocar de visão e abrir um dia empilham.
  // A visão padrão da largura fica fora do endereço.
  const paraVisao = (v: VisaoDoCalendario) => (v === visaoPadrao(larguraDaJanela) ? undefined : v);
  const ir = (novos: Partial<Parametros>, como: 'replace' | 'push') => {
    const atual: Parametros = {
      visao: paraVisao(visao), data: data === hoje ? undefined : data,
      ...enderecoDaAgenda(filtros),
    };
    const juntos = { ...atual, ...novos };
    const params = Object.fromEntries(Object.entries(juntos).filter(([, v]) => v !== undefined && v !== '')) as Record<string, string>;
    setBusca('');
    setPendente(null);
    const destino = { pathname: '/treinador/agenda' as const, params };
    if (como === 'push') router.push(destino); else router.replace(destino);
  };
  const mudarVisao = (v: VisaoDoCalendario) => { setBusca(''); if (v !== visao) ir({ visao: paraVisao(v) }, 'push'); };
  const abrirDia = (d: string) => ir({ visao: 'dia', data: d === hoje ? undefined : d }, 'push');
  const escolherData = (d: string) => ir({ data: d === hoje ? undefined : d }, 'replace');

  const irParaHoje = () => { setBusca(''); if (data !== hoje) ir({ data: undefined }, 'replace'); };

  // O editor (criar ou editar; `?novo=` abre e sai do endereço na hora), o item aberto (balão e detalhes) e, no celular, as agendas.
  const [editor, setEditor] = useState<Editor | null>(null);
  const [marca, setMarca] = useState<MarcaDaCriacao | null>(null);
  // Cada abertura ganha um número novo: o editor começa limpo mesmo no mesmo dia e na mesma hora.
  const vezes = useRef(0);
  const abrirEditor = (e: Omit<Editor, 'vez'>) => {
    vezes.current += 1;
    setPendente(null);
    setEditor({ vez: vezes.current, ...e });
  };
  const diaSugerido = data < hoje ? hoje : data;
  const { de, ate } = periodoDoCalendario(visao, data);
  // O horário livre do "Criar" não depende do que está à vista: os compromissos vêm sem o filtro por pessoa.
  const ocupadosParaSugerir = horariosOcupados([...(cal.daJanela ?? []).filter((i) => i.origem !== 'COMPROMISSO'), ...cal.compromissosCarregados.map(itemDeCompromisso)], usuario?.id ?? null);
  const naGrade = modo === 'grade' && !buscando && Platform.OS === 'web';
  /** Na grade, abre ao lado do próximo horário livre (indo até o dia dele, se preciso); fora dela, no centro. Devolve se trocou o endereço. */
  const abrirCriacao = (tipo: TipoDaCriacao): boolean => {
    if (!naGrade) { abrirEditor({ inicial: { tipo: tipo === 'evento' ? 'EVENTO' : 'COMPROMISSO', data: diaSugerido } }); return false; }
    const livre = proximoHorarioLivre({
      data: diaSugerido, hoje, minutoDeAgora: minutoDoDiaEmBrasilia(new Date()), trabalho: preferencias.horarioDeTrabalho, ocupados: ocupadosParaSugerir,
    });
    const inicio = minutosDaHora(livre.hora) ?? 0;
    const sai = livre.data < de || livre.data > ate;
    if (sai) escolherData(livre.data);
    vezes.current += 1;
    setPendente({ vez: vezes.current, tipo, faixa: { data: livre.data, inicio, fim: inicio + DURACAO_PADRAO } });
    return sai;
  };
  // Trocou de visão ou buscou antes de a grade responder: abre no centro.
  if (pendente && !naGrade) {
    setPendente(null);
    setEditor({ vez: pendente.vez, inicial: inicialDaFaixa(pendente.tipo, pendente.faixa) });
  }

  // Atalhos (web, `acaoDoAtalho`): nunca num campo, com algo aberto por cima ou com Ctrl/Alt/Meta.
  const [menuAberto, setMenuAberto] = useState(false);
  const [atalhosAbertos, setAtalhosAbertos] = useState(false);
  const fazer = (a: AcaoDoAtalho) => {
    if (a.tipo === 'visao') mudarVisao(a.visao);
    else if (a.tipo === 'andar') escolherData(deslocarCalendario(visao, data, a.sentido));
    else if (a.tipo === 'hoje') irParaHoje();
    else if (a.tipo === 'ajuda') setAtalhosAbertos(true);
    else if (podeAlterar) abrirCriacao('compromisso');
  };
  const aoAtalho = useRef<(a: AcaoDoAtalho) => void>(() => undefined);
  const menuAbertoRef = useRef(menuAberto);
  useEffect(() => {
    aoAtalho.current = fazer;
    menuAbertoRef.current = menuAberto;
  });
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const ouvir = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const acao = acaoDoAtalho(e.key, {
        ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, emCampo: focoEmCampo(), sobreposto: algoPorCima(menuAbertoRef.current), setasOcupadas: setasOcupadas(),
      });
      if (!acao) return;
      e.preventDefault();
      aoAtalho.current(acao);
    };
    document.addEventListener('keydown', ouvir, true);
    return () => document.removeEventListener('keydown', ouvir, true);
  }, []);

  // O roteador só guarda o estado da rota de dentro na primeira navegação e, sem ele, a primeira troca de visão entraria no
  // lugar da entrada atual do histórico (o voltar sairia da Agenda). Parâmetros vazios registram o estado sem mudar o endereço.
  useEffect(() => { router.setParams({}); }, []);

  const abrirRascunho = (rascunho: RascunhoDaCriacao) => {
    setNaPagina(null);
    abrirEditor({ inicial: { rascunho } });
  };
  const [aberto, setAberto] = useState<{ item: ItemDaAgenda; ancora: RetanguloNaJanela | null } | null>(null);
  // Detalhes "Na lateral" com a Agenda larga: o painel ao lado do calendário (sem modal).
  const [naPagina, setNaPagina] = useState<ItemDaAgenda | null>(null);
  const [agendasAbertas, setAgendasAbertas] = useState(false);
  // `setParams` e não `replace`/`push`: troca o endereço sem remontar a tela e sem criar passo (o Voltar não desfaz o filtro).
  // O painel lateral chama o `aoAplicar` depois de fechar (fora da entrada de histórico dele).
  const exibicao: ExibicaoDaAgenda = { agruparAtualizacoes: preferencias.agruparAtualizacoes, horarioDeTrabalho: preferencias.horarioDeTrabalho };
  const noPainel: PainelDaAgenda = { ...filtros, ...exibicao };
  const aplicarFiltros = ({ agruparAtualizacoes, horarioDeTrabalho, ...f }: PainelDaAgenda) => {
    if (JSON.stringify(exibicao) !== JSON.stringify({ agruparAtualizacoes, horarioDeTrabalho })) escolherPreferencia({ agruparAtualizacoes, horarioDeTrabalho });
    router.setParams(enderecoDaAgenda(f));
  };
  const abrirPeloEndereco = useRef<(tipo: TipoDaCriacao) => void>(() => undefined);
  // Ir até o dia sugerido já tira o `novo` do endereço.
  useEffect(() => { abrirPeloEndereco.current = (tipo) => { if (!abrirCriacao(tipo)) router.setParams({ novo: undefined }); }; });
  // Na grade, o horário livre só se sabe com os itens do período (ou com o erro deles).
  const prontoParaCriar = !naGrade || cal.pronto || cal.erros.length > 0;
  useEffect(() => {
    if ((p.novo !== '1' && p.novo !== 'evento') || !podeAlterar || !prontoParaCriar) return;
    let vivo = true;
    const tipo: TipoDaCriacao = p.novo === 'evento' ? 'evento' : 'compromisso';
    void Promise.resolve().then(() => { if (vivo) abrirPeloEndereco.current(tipo); });
    return () => { vivo = false; };
  }, [p.novo, podeAlterar, prontoParaCriar]);
  // O item aberto no balão ou nos detalhes fica marcado na grade e na lista (contorno forte).
  const escolhido = aberto?.item.chave ?? (detalhesNaPagina ? naPagina?.chave : null) ?? null;
  // Todo item abre o mesmo balão (ao lado do bloco no PC, numa folha no celular).
  const abrirItem = (item: ItemDoCalendario, origem?: HTMLElement | null) => {
    setNaPagina(null);
    setAberto({ item, ancora: ancoraDoToque(origem, larguraDaJanela) });
  };
  const verDia = (d: string, origem: HTMLElement | null, soAtualizacoes = false) =>
    setDiaTocado({ visao, data: d, soAtualizacoes, ancora: ancoraDoToque(origem, larguraDaJanela), gatilho: origem });
  // Fecha a lista do dia, devolve o foco a quem a abriu e segue: no PC o próximo balão se ancora no mesmo lugar; no celular, a
  // folha sai do histórico antes.
  const fecharDia = (depois?: () => void) => {
    const gatilho = diaAberto?.gatilho;
    setDiaTocado(null);
    if (!diaAberto?.ancora) { if (depois) depoisDeFecharAsFolhas(depois); return; }
    setTimeout(() => { if (gatilho?.isConnected) gatilho.focus(); depois?.(); }, 0);
  };
  const itensDoDiaAberto = diaAberto && cal.itens
    ? agruparPorDia(cal.itens, diaAberto.data, diaAberto.data)[0].itens.filter((i) => !diaAberto.soAtualizacoes || i.origem === 'ATUALIZACAO') : undefined;
  // O item aberto como está na lista agora (a recarga depois de uma mudança traz a versão nova).
  const atual = (i: ItemDaAgenda | null): ItemDaAgenda | null => (i ? cal.itens?.find((x) => x.chave === i.chave) ?? i : null);
  const recarregarItens = () => { cal.recarregarCompromissos(); cal.recarregarEventos(); };
  const editarItem = (item: ItemDaAgenda) => {
    if (item.origem !== 'COMPROMISSO' && item.origem !== 'EVENTO') return;
    setNaPagina(null);
    abrirEditor({ editar: item });
  };
  // As extras guardam as ligadas; as outras, as escondidas.
  const alternar = (chave: string) => (permissoes.extras.some((e) => e.chave === chave)
    ? escolherPreferencia({ agendasExtras: alternarAgendaOculta(preferencias.agendasExtras, chave) })
    : escolherPreferencia({ agendasOcultas: alternarAgendaOculta(cal.ocultas, chave) }));
  const coresDasPessoas = coresDaEquipe(cal.equipe.map((r) => r.id));
  const daEquipe = verEquipe && cal.equipe.length ? <AgendaDaEquipe porCor={preferencias.corPorResponsavel} aoLigar={(v) => escolherPreferencia({ corPorResponsavel: v })}
    pessoas={cal.equipe.map((r) => ({ chave: chaveDoMembro(r.id), nome: r.nome, cor: coresDasPessoas.get(r.id)!, fixa: true, visivel: !cal.ocultas.includes(chaveDoMembro(r.id)) }))}
    aoAlternar={alternar} /> : null;

  const nomesDasAgendas = useMemo(() => new Map((cal.agendas ?? []).map((a) => [a.id, a.nome])), [cal.agendas]);
  const mudanca = useMudancaDeHorario({ itens: cal.itens ?? [], hoje, carregados: cal.compromissosCarregados, aoAlterado: recarregarItens });
  const itens = mudanca.itens;
  const vazio = cal.pronto && itens.length === 0 && cal.semData.length === 0 && (visao !== 'ano' || (cal.contagem?.size ?? 0) === 0);
  // O clique num horário vazio cria só na grade da web, com `AGENDA_ALTERAR` (`GradeDeHorarios`): a dica só fala nele aí.
  const criaNoHorario = podeAlterar && Platform.OS === 'web';
  const dicaDoVazio = vazio && modo === 'grade' && (visao === 'dia' || visao === 'semana') ? dicaDaGradeVazia(visao, criaNoHorario) : null;
  const comSemData = cal.semData.length > 0 && de <= hoje && hoje <= ate;

  const nomeDoMembro = (id: string) => cal.equipe.find((r) => r.id === id)?.nome;
  const opcoesDeResponsavel = [
    { valor: TODA_A_EQUIPE, rotulo: 'Toda a equipe' },
    { valor: SO_OS_MEUS, rotulo: 'Só os meus' },
    ...(permissoes.equipe ? cal.equipe.filter((r) => r.id !== usuario?.id).map((r) => ({ valor: r.id, rotulo: r.nome })) : []),
  ];
  const atrasadas = cal.atrasadas ? <SecaoDaLateral titulo="Atualizações" divisoria={cal.painelDeAgendas.length > 0}>
    <LinkDasAtrasadas texto={cal.atrasadas} meus={meus} />
  </SecaoDaLateral> : null;
  const painel = cal.painelDeAgendas.length ? <PainelDeAgendas agendas={cal.painelDeAgendas} pessoais={cal.agendas} carregando={cal.agendasCarregando}
    podeAlterar={podeAlterar} aoAlternar={alternar} aoMudar={() => { cal.recarregarAgendas(); cal.recarregarEventos(); }} /> : null;
  // Junto das agendas, com a chave ligada e quem vê a Agenda (a mesma permissão das rotas). Na folha, ela fecha antes de sair.
  const linhaDoGoogle = googleAgendaHabilitado && permissoes.agenda ? <GoogleAgendaNaLateral situacao={google.conexao?.situacao}
    aoAbrir={(navegar) => { setAgendasAbertas(false); depoisDeFecharAsFolhas(navegar); }} /> : null;

  const conteudo = buscando ? <ResultadoDaBusca texto={textoDaBusca} consulta={cal.consultaDeItens(periodoDaPesquisa(hoje), textoDaBusca)} hoje={hoje}
    nomesDasAgendas={nomesDasAgendas} aoAbrir={abrirItem} escolhido={escolhido} /> : !cal.pronto && !cal.erros.length ? <Esqueleto texto="Carregando a agenda" /> : <>
    {/* Grade: a dica fica no meio dela. Lista: cada dia com o seu "Nada marcado" (nunca esconder datas). Mês e Ano: a linha. */}
    {vazio && (modo === 'mes' || modo === 'mesCompacto' || modo === 'ano') ? <Texto variante="suave" accessibilityLiveRegion="polite">Nada neste período.</Texto> : null}
    {modo === 'grade' ? <GradeDeHorarios dias={diasDoPeriodo(de, ate)} itens={itens} hoje={hoje} chaveDoPeriodo={`${visao}:${de}`}
      aoAbrir={abrirItem} aoAbrirDia={visao === 'semana' ? abrirDia : undefined} aoVerDia={verDia} vazio={dicaDoVazio}
      diaTodoAberto={diaTodoAberto} aoAbrirDiaTodo={setDiaTodoAberto}
      aoCriarNaFaixa={podeAlterar ? (faixa, ancora) => { setNaPagina(null); abrirEditor({ inicial: inicialDaFaixa('compromisso', faixa), ancora }); } : undefined}
      revelar={pendente?.faixa} aoRevelar={(ancora) => { if (pendente) { setPendente(null); setEditor({ vez: pendente.vez, inicial: inicialDaFaixa(pendente.tipo, pendente.faixa), ancora }); } }}
      aoMudarHorario={podeAlterar ? mudanca.mudar : undefined} marcada={marca} escolhido={escolhido} /> : null}
    {modo === 'lista' ? <ListaDoCalendario itens={itens} de={de} ate={ate} hoje={hoje} meus={meus} nomesDasAgendas={nomesDasAgendas}
      semData={cal.semData} aoAbrir={abrirItem} escolhido={escolhido} /> : null}
    {modo === 'proximos' ? <ListaContinua consultar={cal.consultaDeItens} itens={itens} de={de} ate={ate} hoje={hoje} meus={meus} nomesDasAgendas={nomesDasAgendas}
      semData={cal.semData} aoAbrir={abrirItem} escolhido={escolhido} /> : null}
    {modo === 'mes' ? <VisaoDoMes data={data} hoje={hoje} itens={itens} compacta={false} aoTocarDia={abrirDia} agrupar={preferencias.agruparAtualizacoes} aoVerDia={verDia} /> : null}
    {modo === 'mesCompacto' ? <>
      <VisaoDoMes data={data} hoje={hoje} itens={itens} compacta aoTocarDia={escolherData} />
      <ListaDoCalendario itens={itens} de={data} ate={data} hoje={hoje} nomesDasAgendas={nomesDasAgendas} aoAbrir={abrirItem} escolhido={escolhido} />
    </> : null}
    {modo === 'ano' && cal.contagem ? <VisaoDoAno ano={Number(data.slice(0, 4))} hoje={hoje} contagem={cal.contagem} aoVerDia={verDia}
      aoAbrirMes={(primeiro) => ir({ visao: 'mes', data: primeiro.slice(0, 7) === hoje.slice(0, 7) ? undefined : primeiro }, 'push')} /> : null}
    {modo === 'ano' && outrasLigadas(google.conexao) && !membro
      ? <Texto variante="suave">Seus outros compromissos do Google não entram na contagem do ano. Toque num dia para ver os dele.</Texto> : null}
    {modo === 'ano' && corPorResponsavel && cal.ocultas.some((c) => c.startsWith(chaveDoMembro('')))
      ? <Texto variante="suave" accessibilityLiveRegion="polite">O filtro por pessoa não se aplica ao Ano: as contagens são de toda a equipe.</Texto> : null}
    {comSemData && modo !== 'lista' && modo !== 'proximos' && modo !== 'ano' ? <CartaoSemData semData={cal.semData} meus={meus} /> : null}
  </>;

  const avisos = <>
    {offline ? <MensagemErro texto="Sem conexão. A agenda precisa de internet; tente de novo quando ela voltar." tentarDeNovo={recarregarTudo} /> : null}
    {offline ? null : cal.erros.map((e) => <MensagemErro key={e.chave} texto={`${NOMES_DAS_FONTES[e.chave] ?? 'Agenda'}: ${textoDoErro(e.erro)}`} erro={e.erro}
      tentarDeNovo={e.tentarDeNovo} />)}
    {google.ligada && google.conexao?.mudancas ? <Alerta tom="atencao" texto={textoDasPendencias(google.conexao.mudancas)}>
      <LinkTexto texto="Ver o que mudou" href="/treinador/google-agenda" />
    </Alerta> : null}
    {offline ? null : outrasPararam ? <Alerta tom="atencao" texto="Seus outros compromissos do Google pararam de aparecer: o acesso foi retirado no Google.">
      <LinkTexto texto="Ligar de novo" href="/treinador/google-agenda" />
    </Alerta> : cal.google.erro || cal.google.incompleto ? <Alerta tom="atencao" texto={cal.google.erro ? ['Seus outros compromissos do Google não carregaram.', limiteDasOutras(codigoApi(cal.google.erro), retryAfterDe(cal.google.erro))].filter(Boolean).join(' ') : 'Alguns dos seus outros compromissos do Google podem não estar aqui.'}>
      <Botao rotulo="Tentar de novo" tipo="secundario" tamanho="pequeno" rotuloAcessivel="Tentar de novo: outros compromissos do Google" aoTocar={cal.google.recarregar} style={estilos.noComeco} />
    </Alerta> : null}
  </>;
  // A barra única: "Hoje", setas e período à esquerda; "Filtros" (com o contador) e a visão à direita. As etiquetas
  // "Filtrando" ficam embaixo da linha inteira. Uma árvore só nas duas larguras (o painel aberto sobrevive à troca).
  const barra = <BarraDeFiltros alvo={ALVOS_DO_TUTORIAL.filtrosDaAgenda} valor={noPainel} aoAplicar={aplicarFiltros} limpo={{ ...AGENDA_SEM_FILTRO, ...exibicao }}
    chips={chipsDaAgenda(filtros, nomeDoMembro)} aoTirar={(chave) => router.setParams(enderecoDaAgenda(semOFiltroDaAgenda(filtros, chave as ChaveDoFiltroDaAgenda)))}
    painelLateral={{ titulo: 'Filtros da agenda' }}
    seletores={(atuais, mudar) => <SeletoresDaAgenda filtros={atuais} aoMudar={mudar} opcoesDeResponsavel={opcoesDeResponsavel} comSituacao={permissoes.agenda}
      comExibicao={alturaPresa} />}
    antes={<PeriodoDoCalendario visao={visao} data={data} aoDeslocar={(s) => escolherData(deslocarCalendario(visao, data, s))}
      aoHoje={irParaHoje} />}
    depois={<>
      {lateral || (!painel && !atrasadas && !linhaDoGoogle) ? null : <Botao rotulo="Agendas" tipo="secundario" Icone={CalendarDays} aoTocar={() => setAgendasAbertas(true)} />}
      <SegmentoDaVisao visao={visao} aoMudar={mudarVisao} />
    </>} />;
  // PC com a coluna da esquerda: o Criar no topo dela; sem ela (celular, PC estreito), no cabeçalho. Antes de medir a área não há
  // Criar: no cabeçalho ele pulava para a coluna logo em seguida e o menu aberto sumia junto.
  const menuCriar = (naColuna: boolean) => (podeAlterar ? <MenuCriar naColuna={naColuna} aoMudarAberto={setMenuAberto}
    aoCompromisso={() => { abrirCriacao('compromisso'); }} aoEvento={() => { abrirCriacao('evento'); }} /> : undefined);

  // PC: no cabeçalho, ao lado do sino (na coluna, a busca empurrava as agendas para fora da primeira tela); celular: em cima da barra.
  const campoDaBusca = <CampoDaBusca valor={busca} aoMudar={setBusca} />;

  const barraFina = { dataSet: { rolagemFina: modoDoTema === 'ESCURO' && !preferencias.barrasEscuras ? 'clara' : 'tema' } } as object;

  return <><Tela largura={LARGURA_LISTA} bordas={['top']}>
    <Cabecalho titulo="Agenda" mostrarMarca="celular" descricao="Seus compromissos com alunos e eventos pessoais, por dia, semana, mês, ano ou em lista. Crie, repita e cancele; o aluno vê no app os compromissos dele." acoes={alturaPresa ? <>
      <View style={estilos.buscaNoCabecalho}>{campoDaBusca}</View>
      {largura === 0 || lateral ? null : menuCriar(false)}
    </> : largura === 0 ? undefined : menuCriar(false)} />
    <View ref={colunas} onLayout={(e) => { setLargura(Math.round(e.nativeEvent.layout.width)); base.aoMedir(); }}>
      {/* Uma árvore só nas duas larguras: a coluna principal (barra de filtros, grade) fica no mesmo lugar e só a lateral entra e
          sai, então cruzar o limite não remonta a barra (o painel de filtros aberto e o rascunho sobrevivem). */}
      {largura === 0 ? null : (
        // `colunasLivres` (regra de 15/12): a coluna da esquerda pode acabar antes; a sobra fica no fim dela.
        <View style={[lateral && estilos.colunas, alturaPresa && { height: alturaDasColunas }]} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
          {lateral ? (
            <ScrollView testID="lateral-da-agenda" {...barraFina} style={estilos.lateral} contentContainerStyle={estilos.conteudoDaLateral}>
              {menuCriar(true)}
              <MiniCalendario visao={visao} data={data} hoje={hoje} diasComItem={cal.diasComItem} aoEscolher={escolherData} aoFolhear={setMesDoMini} />
              {painel}
              {linhaDoGoogle}
              {daEquipe}
              {atrasadas}
              {permissoes.agenda ? <AtalhoDaReserva /> : null}
              {Platform.OS === 'web' ? <Botao rotulo="Atalhos do teclado" tipo="fantasma" tamanho="pequeno" Icone={Keyboard} aoTocar={() => setAtalhosAbertos(true)} /> : null}
            </ScrollView>
          ) : null}
          <View style={[estilos.principal, alturaPresa && estilos.presa]}>
            {alturaPresa ? null : campoDaBusca}
            {barra}
            {avisos}
            {/* `key`: a visão nova começa no topo e esmaece; a coluna e a barra, fora daqui, não são tocadas. */}
            {alturaPresa ? (
              <ScrollView key={buscando ? 'busca' : visao} testID="conteudo-da-agenda" {...barraFina} style={[estilos.presa, estilos.rolagem, reduzido ? null : ESMAECER]} contentContainerStyle={[estilos.conteudo, estilos.folga]}>{conteudo}</ScrollView>
            ) : <View key={visao} testID="conteudo-da-agenda" style={[estilos.conteudo, reduzido ? null : ESMAECER]}>{conteudo}</View>}
          </View>
          {detalhesNaPagina && naPagina ? <PainelDoItemNaPagina key={naPagina.chave} item={atual(naPagina) ?? naPagina} hoje={hoje} agendas={cal.agendas}
            aoFechar={() => setNaPagina(null)} aoEditar={editarItem} aoAlterado={recarregarItens} /> : null}
        </View>
      )}
    </View>

    {lateral ? null : <Folha visivel={agendasAbertas} titulo="Agendas" aoFechar={() => setAgendasAbertas(false)}>
      <View style={estilos.painelDaFolha}>
        {painel}
        {linhaDoGoogle}
        {daEquipe}
        {atrasadas}
        {permissoes.agenda ? <AtalhoDaReserva aoAbrir={(navegar) => { setAgendasAbertas(false); depoisDeFecharAsFolhas(navegar); }} /> : null}
      </View>
    </Folha>}
    {diaAberto ? <ItensDoDia data={diaAberto.data} itens={itensDoDiaAberto} erros={cal.errosDoDia} hoje={hoje} ancora={diaAberto.ancora}
      aoFechar={() => fecharDia()} aoAbrir={(item) => fecharDia(() => abrirItem(item, diaAberto.gatilho))} aoAbrirDia={() => fecharDia(() => abrirDia(diaAberto.data))} /> : null}
    {permissoes.agenda || permissoes.atualizacoes ? <ItemDaAgendaAberto item={atual(aberto?.item ?? null)} ancora={aberto?.ancora} hoje={hoje} agendas={cal.agendas}
      aoFechar={() => setAberto(null)} aoEditar={editarItem} aoDuplicar={podeAlterar ? abrirRascunho : undefined} meus={meus} aoAlterado={aberto?.item.origem === 'RETORNO_INTERESSADO' ? cal.recarregarRetornos : recarregarItens}
      aoAbrirDetalhesNaPagina={detalhesNaPagina ? setNaPagina : undefined} /> : null}
    {podeAlterar ? <EditorDaAgenda key={editor?.vez ?? 0} visivel={editor !== null} inicial={editor?.inicial} editar={editor?.editar} ancora={editor?.ancora} aoMarcar={setMarca}
      responsaveis={cal.equipe} agendas={cal.agendas} carregados={cal.compromissosCarregados} ocupados={ocupadosParaSugerir}
      aoFechar={() => { setEditor(null); setMarca(null); focoPerdidoVaiAoCriar(); }} aoSalvar={() => { recarregarItens(); cal.recarregarAgendas(); }} /> : null}
    {mudanca.painel}
    <Folha visivel={atalhosAbertos} titulo="Atalhos da Agenda" aoFechar={() => setAtalhosAbertos(false)}><ListaDeAtalhos /></Folha>
  </Tela></>;
}

/** A lista que o "?" abre. */
function ListaDeAtalhos() {
  const { cores } = useTema();
  return (
    <View role="list">
      {ATALHOS_DA_AGENDA.map((a) => (
        <View key={a.acao} role="listitem" style={[estilos.atalho, { borderBottomColor: cores.divisor }]}>
          <Texto style={estilos.textoDasAtrasadas}>{a.acao}</Texto>
          {a.teclas.map((t) => <View key={t} style={[estilos.tecla, { backgroundColor: cores.superficie2, borderColor: cores.bordaCampo }]}><Texto style={TABULAR}>{t}</Texto></View>)}
        </View>
      ))}
      <Texto variante="pequeno" style={estilos.notaDosAtalhos}>Não valem enquanto você digita num campo.</Texto>
    </View>
  );
}

/** "13 atrasadas" num botão só (22/12), que leva à lista das atualizações atrasadas: vermelho com ícone e texto. */
function LinkDasAtrasadas({ texto, meus }: { texto: string; meus: boolean }) {
  const { cores } = useTema();
  const href = caminhoListaAtualizacoes('ATRASADAS', meus);
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${texto}. Ver atrasadas`} {...propsDeLink(href, () => depoisDeFecharAsFolhas(() => router.push(href)))}
      style={(e) => [estilos.atrasadas, { borderColor: sobre(e) ? cores.bordaCampo : cores.borda, backgroundColor: cores.superficie2 }]}>
      <CircleAlert size={16} color={cores.perigo} strokeWidth={2.5} aria-hidden />
      <Texto cor={cores.perigo} style={[estilos.textoDasAtrasadas, TABULAR]}>{texto}</Texto>
      <ChevronRight size={18} color={cores.textoSuave} aria-hidden />
    </Pressable>
  );
}

const HORAS = Array.from({ length: 25 }, (_, h) => ({ valor: h, rotulo: `${String(h).padStart(2, '0')}:00` }));

/**
 * O que vai no painel "Filtros da agenda": o responsável (D19: toda a equipe, só os meus ou um membro, nas três fontes;
 * escolha única), com `AGENDA_LER` a situação dos compromissos (várias; nenhuma = sem filtro) e, no PC, a exibição (agrupar as
 * atualizações no Mês e o horário de trabalho da grade), que fica na preferência da pessoa e não conta como filtro.
 */
function SeletoresDaAgenda({ filtros, aoMudar, opcoesDeResponsavel, comSituacao, comExibicao }: {
  filtros: PainelDaAgenda; aoMudar: (f: PainelDaAgenda) => void;
  opcoesDeResponsavel: { valor: string; rotulo: string }[]; comSituacao: boolean; comExibicao: boolean;
}) {
  const { situacoes, horarioDeTrabalho: horario } = filtros;
  return <>
    <GrupoDoPainel titulo="Identificação" primeiro>
      <UmaOpcao rotulo="Responsável" valor={filtros.responsavel} opcoes={opcoesDeResponsavel} aoMudar={(responsavel) => aoMudar({ ...filtros, responsavel })} />
    </GrupoDoPainel>
    {comSituacao ? (
      <GrupoDoPainel titulo="Situação">
        <ChipsMultiplos rotulo="Compromissos" opcoes={OPCOES_SITUACAO.map((o) => ({ ...o, tom: o.valor === 'REALIZADO' ? 'sucesso' as const : o.valor === 'FALTOU' ? 'perigo' as const : undefined }))}
          marcados={situacoes} aoMudar={(marcados) => aoMudar({ ...filtros, situacoes: marcados })} />
        {situacoes.length && situacoes.length < OPCOES_SITUACAO.length
          ? <Texto variante="pequeno">Com vários alunos, aparecem os compromissos em que algum aluno está em alguma dessas situações.</Texto> : null}
      </GrupoDoPainel>
    ) : null}
    {comExibicao ? (
      <GrupoDoPainel titulo="Exibição">
        <Interruptor rotulo="Agrupar atualizações" ajuda="No Mês, três ou mais no mesmo dia viram uma linha só." valor={filtros.agruparAtualizacoes}
          aoMudar={(agruparAtualizacoes) => aoMudar({ ...filtros, agruparAtualizacoes })} />
        <View style={estilos.horario}>
          <EscolhaSuspensa rotulo="Início do trabalho" valor={horario.inicio} opcoes={HORAS.slice(0, 24)} semBusca style={estilos.hora}
            aoMudar={(inicio) => aoMudar({ ...filtros, horarioDeTrabalho: comInicioDoTrabalho(horario, inicio) })} />
          <EscolhaSuspensa rotulo="Fim do trabalho" valor={horario.fim} opcoes={HORAS.slice(horario.inicio + 1)} semBusca style={estilos.hora}
            aoMudar={(fim) => aoMudar({ ...filtros, horarioDeTrabalho: { ...horario, fim } })} />
        </View>
        <Texto variante="pequeno">O Dia e a Semana mostram estas horas; as outras ficam recolhidas e abrem quando há algo marcado.</Texto>
      </GrupoDoPainel>
    ) : null}
  </>;
}

/**
 * A visão nova esmaece em 120 ms, só na opacidade e a partir de 0,4: nenhum quadro fica vazio. Animação de CSS do
 * react-native-web (já vale no primeiro quadro, sem JS), que não está no tipo do React Native. No nativo a troca é direta.
 */
const ESMAECER = (Platform.OS === 'web' ? StyleSheet.create({ e: {
  animationKeyframes: [{ from: { opacity: 0.4 }, to: { opacity: 1 } }], animationDuration: '120ms', animationTimingFunction: 'ease-out',
} as object }).e : null) as ViewStyle | null;

/** Folga em volta do que rola: a caixa com rolagem cortaria o anel de foco do que encosta na borda. */
const ANEL = espaco(0.5);

const estilos = StyleSheet.create({
  colunas: { flexDirection: 'row', gap: espaco(3) },
  // F20: lateral compacta (272 px, seções com 12 px entre si); o resto da largura é da grade.
  lateral: { width: LARGURA_DA_LATERAL + 2 * ANEL, margin: -ANEL, flexGrow: 0, flexShrink: 0 },
  buscaNoCabecalho: { width: 280 },
  conteudoDaLateral: { gap: espaco(1.5), padding: ANEL },
  principal: { flex: 1, minWidth: 0, gap: espaco(2) },
  presa: { flex: 1, minHeight: 0 },
  // O conteúdo vai até a base quando sobra altura (sem faixa vazia) e rola quando falta.
  conteudo: { flexGrow: 1, gap: espaco(2) },
  rolagem: { margin: -ANEL },
  folga: { padding: ANEL },
  painelDaFolha: { gap: espaco(3) },
  atrasadas: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  textoDasAtrasadas: { flex: 1, minWidth: 0, fontFamily: fontes.semi },
  atalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, borderBottomWidth: 1 },
  tecla: { minWidth: 32, minHeight: 32, paddingHorizontal: espaco(1), alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 4 },
  noComeco: { alignSelf: 'flex-start' },
  notaDosAtalhos: { marginTop: espaco(1.5) },
  horario: { flexDirection: 'row', gap: espaco(1) },
  hora: { flex: 1, minWidth: 0 },
});
