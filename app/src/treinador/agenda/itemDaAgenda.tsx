import { router } from 'expo-router';
import {
  Ban, Cake, CalendarClock, CalendarDays, CircleAlert, CircleCheck, Info, ClipboardCheck, FileText, Flag, Inbox, type LucideIcon, TriangleAlert, UserCheck, UserRound, UsersRound, UserX, Wallet,
} from 'lucide-react-native';
import { createElement, type ReactNode, useState } from 'react';
import { type GestureResponderEvent, Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import type { AniversarianteDoAluno } from '../../api/aniversariosTipos';
import type { CorDaAgenda, SituacaoCompromisso } from '../../api/agendaTipos';
import { type ItemDoCalendario, type RetanguloNaJanela, tituloCompleto, tituloCurto } from '../../dominio/agendaCalendario';
import { COR_DOS_ANIVERSARIOS, fundoDoBloco } from '../../dominio/agendaItem';
import { type EstadoDoItem, estadoDoItem } from '../../dominio/agendaPorDia';
import { horarioDoItemDoCalendario, horasDoItemDoCalendario } from '../../dominio/agendaDoInicio';
import { arranjoDoBloco, horarioNoBloco, LARGURA_DA_FAIXA, statusNoDiaInteiro, statusNoRotuloDoCompromisso } from '../../dominio/agendaLegivel';
import type { TipoDaAgendaExtra } from '../../dominio/agendaExtras';
import { nomesPorExtenso, resumoDaConfirmacao, seloDaSituacao, seloDoCompromisso, situacaoDoCompromisso } from '../../dominio/agendaPresencial';
import { caminhoAtualizacaoTreinador, statusAtualizacaoTreinador } from '../../dominio/atualizacao';
import { dataSemAnoCorrente } from '../../dominio/datasRelativas';
import { somarDias } from '../../dominio/formatos';
import { intervaloPorExtenso } from '../../dominio/horarioDaAgenda';
import { seloDoRetorno } from '../../dominio/inscricoes';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, contraste, corDaAgenda, espaco, fontes, LARGURA_MENU_LATERAL, marcaParaPeca } from '../../tema/tokens';
import { propsDeLink } from '../../ui/propsDeLink';
import { IconeDoGoogle } from '../googleAgenda/PecasDoGoogle';
import { Selo, type TipoSelo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/** Chave da "agenda" dos aniversários (não é agenda pessoal nem fonte do calendário: o Início a mostra). */
export const AGENDA_ANIVERSARIOS = 'aniversarios';

/**
 * Aniversário de aluno como item da agenda (Início, A1 do plano): só nome e dia, sem ano nem idade. O balão só informa
 * (sem editar nem excluir).
 */
export interface ItemDeAniversario {
  chave: string;
  origem: 'ANIVERSARIO';
  alunoId: string;
  /** O nome do aluno. */
  titulo: string;
  /** O dia deste ano (ou do próximo) em que cai, AAAA-MM-DD. */
  data: string;
  cor: CorDaAgenda;
  diaInteiro: true;
  cancelado: false;
}

/** Qualquer item que abre o balão: os do calendário (compromisso, evento, atualização) e o aniversário. */
export type ItemDaAgenda = ItemDoCalendario | ItemDeAniversario;

/** O aniversariante de `GET /alunos/aniversariantes` como item, no dia de `hoje + diasAte`. */
export function itemDeAniversario(a: Omit<AniversarianteDoAluno, 'telefone'>, hoje: string): ItemDeAniversario {
  return {
    chave: `aniversario:${a.alunoId}`, origem: 'ANIVERSARIO', alunoId: a.alunoId, titulo: a.nome, data: somarDias(hoje, a.diasAte),
    cor: COR_DOS_ANIVERSARIOS, diaInteiro: true, cancelado: false,
  };
}

/**
 * Onde o balão se ancora: o retângulo do item tocado, só na web com o menu lateral (PC). No celular, `null` (o balão vira
 * folha). Quem abre o balão de fora da Agenda (o Início) usa esta mesma regra com o `elementoDoToque`.
 */
export function ancoraDoToque(origem: HTMLElement | null | undefined, larguraDaJanela: number): RetanguloNaJanela | null {
  if (Platform.OS !== 'web' || larguraDaJanela < LARGURA_MENU_LATERAL) return null;
  const caixa = origem?.getBoundingClientRect?.();
  return caixa && caixa.width > 0 ? { x: caixa.left, y: caixa.top, w: caixa.width, h: caixa.height } : null;
}

/**
 * O que a tela faz ao tocar num item: abrir o balão dele.
 * `origem` é o elemento tocado (só na web): o resumo se ancora nele e o foco volta para ele.
 */
export type AoAbrirItem = (item: ItemDoCalendario, origem?: HTMLElement | null) => void;

/**
 * O elemento do item tocado, na web. No clique o `currentTarget` é o próprio item; no Enter/Espaço o react-native-web
 * entrega o evento do documento, e o item é o que está com o foco.
 */
export function elementoDoToque(e: GestureResponderEvent | undefined): HTMLElement | null {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
  const alvo = (e as unknown as { currentTarget?: unknown } | undefined)?.currentTarget;
  if (alvo instanceof HTMLElement) return alvo;
  return document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
}

/** "09:00 – 10:00", "Dia inteiro" ou, na atualização, "Atualização". */
export function horarioDoItem(item: ItemDoCalendario): string {
  return item.fonte.origem === 'ATUALIZACAO' ? 'Atualização' : horarioDoItemDoCalendario(item);
}

/**
 * Nome do item para o leitor de tela. O do compromisso diz o início e o fim ("Abrir compromisso de Ana, das 15h às 16h"), em
 * qualquer visão, com o status no fim quando não é "todos agendados" (", cancelado", ", realizado", ", 1 faltou"): no bloco
 * curto o status é só ícone e o nome é quem o diz. O evento diz o título e a hora; a atualização, o aluno, o dia e o selo
 * quando ele diz algo a mais.
 */
export function rotuloDoItem(item: ItemDoCalendario, hoje: string): string {
  return `${rotuloSemOGoogle(item, hoje)}${item.google ? ', no Google Agenda' : ''}`;
}

function rotuloSemOGoogle(item: ItemDoCalendario, hoje: string): string {
  const f = item.fonte;
  if (f.origem === 'COMPROMISSO') {
    const c = f.compromisso;
    const confirmacao = seloDaConfirmacao(c);
    const resposta = confirmacao ? `, ${confirmacao.texto.toLowerCase()}` : '';
    const responsavel = item.doResponsavel ? `, responsável ${item.doResponsavel}` : '';
    return `Abrir compromisso de ${nomesPorExtenso(c)}, ${intervaloPorExtenso(c.hora, c.horaFim)}${statusNoRotuloDoCompromisso(c)}${resposta}${responsavel}`;
  }
  if (f.origem === 'EXTRA') return `Abrir ${TIPO_EXTRA[f.extra.tipo].nome.toLowerCase()} ${f.extra.alunoId ? 'de ' : ''}${f.extra.nome}, ${dataSemAnoCorrente(item.data, hoje)}`;
  if (f.origem === 'RETORNO_INTERESSADO') return `Abrir retorno de ${f.retorno.inscricaoNome}, ${dataSemAnoCorrente(item.data, hoje)}${f.retorno.atrasado ? ', atrasado' : ''}`;
  if (f.origem === 'GOOGLE') return `Abrir evento do Google ${item.titulo}, ${item.diaInteiro ? 'dia inteiro' : horarioDoItemDoCalendario(item)}, agenda ${f.evento.agenda}, só leitura`;
  if (f.origem === 'EVENTO') return `Abrir evento ${item.titulo}, ${item.diaInteiro ? 'dia inteiro' : f.ocorrencia.hora ?? ''}${item.cancelado ? ', cancelado' : ''}`;
  const selo = seloDaAtualizacaoNaAgenda(f.atualizacao, hoje);
  return `Abrir atualização de ${item.titulo}, ${dataSemAnoCorrente(item.data, hoje)}${selo ? `, ${selo.curto}` : ''}`;
}

/**
 * Selo da atualização na agenda, ou `null` quando não diz nada além do dia ("Hoje", "Em 3 dias": o dia já está no item).
 * "Adiada para 21/10" é neutro desde a auditoria das cores (#70), mas diz algo a mais e continua aparecendo.
 */
export function seloDaAtualizacaoNaAgenda(a: Parameters<typeof statusAtualizacaoTreinador>[0], hoje: string) {
  const s = statusAtualizacaoTreinador(a, hoje);
  // "Revisada" é neutra (informativa) desde 11/11, mas diz algo além do dia: continua aparecendo, com o ✓.
  if (a.fase === 'REVISADA') return { ...s, Icone: CircleCheck };
  return s.tipo === 'neutro' && !a.atrasoAte ? null : { ...s, Icone: ICONE_DO_TOM[s.tipo] };
}

/** Selo da agenda: o texto e o tom de sempre, com o ícone (status sempre com texto e ícone; a cor nunca fala sozinha). */
export interface SeloDaAgenda { texto: string; tipo: TipoSelo; Icone: LucideIcon }

/** Ícone de cada situação do compromisso (o mesmo em todas as visões e na folha). */
const ICONE_DA_SITUACAO: Record<SituacaoCompromisso, LucideIcon> = {
  AGENDADO: CalendarClock, REALIZADO: CircleCheck, FALTOU: UserX, CANCELADO: Ban,
};
/** Ícone pelo tom, para o selo da atualização (o mesmo da lista de alunos). */
const ICONE_DO_TOM: Record<TipoSelo, LucideIcon> = { sucesso: CircleCheck, atencao: TriangleAlert, perigo: CircleAlert, informacao: Info, neutro: CalendarClock };

/** Selo de um participante: a situação dele, com o ícone. */
export function seloDoParticipante(situacao: SituacaoCompromisso): SeloDaAgenda {
  return { ...seloDaSituacao(situacao), Icone: ICONE_DA_SITUACAO[situacao] ?? CalendarClock };
}

/** O "Vou" / "Não posso" do aluno no compromisso ainda agendado, ou `null`. */
function seloDaConfirmacao(c: Parameters<typeof seloDoCompromisso>[0]): SeloDaAgenda | null {
  const resumo = situacaoDoCompromisso(c) === 'AGENDADO' ? resumoDaConfirmacao(c) : null;
  if (!resumo) return null;
  return resumo === 'VOU' ? { texto: 'Confirmado', tipo: 'sucesso', Icone: UserCheck } : { texto: 'Não pode ir', tipo: 'atencao', Icone: UserX };
}

/** Selo do compromisso inteiro ("2 agendados · 1 de 3 realizados"), com o ícone da situação que manda no tom. */
export function seloDoCompromissoComIcone(c: Parameters<typeof seloDoCompromisso>[0]): SeloDaAgenda {
  return seloDaConfirmacao(c) ?? { ...seloDoCompromisso(c), Icone: ICONE_DA_SITUACAO[situacaoDoCompromisso(c)] ?? CalendarClock };
}

/** O selo de status do item: a situação do compromisso, ou o da atualização e o do retorno quando dizem algo além do dia. Evento não tem. */
export function seloDoItem(item: ItemDoCalendario, hoje: string): SeloDaAgenda | null {
  const f = item.fonte;
  if (f.origem === 'COMPROMISSO') return seloDoCompromissoComIcone(f.compromisso);
  if (f.origem === 'ATUALIZACAO') {
    const s = seloDaAtualizacaoNaAgenda(f.atualizacao, hoje);
    return s ? { texto: s.curto, tipo: s.tipo, Icone: s.Icone } : null;
  }
  // Só o atrasado: "Hoje" o dia do item já diz.
  if (f.origem === 'RETORNO_INTERESSADO') {
    const s = f.retorno.atrasado ? seloDoRetorno(f.retorno.data, hoje) : null;
    return s ? { ...s, Icone: ICONE_DO_TOM[s.tipo] } : null;
  }
  return null;
}

/**
 * O status curto do item na grade (bloco e dia inteiro): a palavra da situação do compromisso ("Cancelado", "Realizado";
 * o resumo por aluno, que pode ser longo, fica na lista, no nome acessível e na folha), o selo da atualização quando não é
 * neutro e "Cancelado" em qualquer item cancelado. Evento sem status: `null`.
 */
export function seloCurtoDoItem(item: ItemDoCalendario, hoje: string): SeloDaAgenda | null {
  const f = item.fonte;
  if (f.origem === 'COMPROMISSO') return seloDaConfirmacao(f.compromisso) ?? seloDoParticipante(situacaoDoCompromisso(f.compromisso));
  if (item.cancelado) return seloDoParticipante('CANCELADO');
  return seloDoItem(item, hoje);
}

/**
 * A cor da agenda no tema em uso para ponto, caixa e ícone (o texto do item fica na cor do texto). A personalizada anda o
 * mínimo para chegar a 3:1 nas superfícies e no próprio bloco (WCAG 1.4.11): um ícone preto sumiria no tema escuro.
 */
export function useCorDaAgenda() {
  const { cores, variante } = useTema();
  return (cor: CorDaAgenda | string) => {
    const doTema = corDaAgenda(cor, variante);
    if (doTema !== cor) return doTema;
    return marcaParaPeca(doTema, [
      cores.superficie, cores.fundo, cores.superficie2, cores.superficie3,
      fundoDoBloco(doTema, cores.superficie, false, cores.textoSuave), fundoDoBloco(doTema, cores.superficie, true, cores.textoSuave),
    ]);
  };
}

/** O status só em ícone (bloco curto ou coluna estreita): decorativo, porque o nome acessível do item já o diz. */
export function IconeDoStatus({ selo }: { selo: SeloDaAgenda }) {
  const { cores } = useTema();
  const { Icone } = selo;
  return <View aria-hidden importantForAccessibility="no-hide-descendants" style={estilos.icone}>
    <Icone size={14} color={cores[selo.tipo]} strokeWidth={2.5} />
  </View>;
}

/**
 * Ponto de cor da agenda (folha do evento, escolha da agenda). Decorativo: a agenda vai no texto ou no rótulo.
 */
export function MarcadorDaAgenda({ cor }: { cor: CorDaAgenda | string }) {
  const corDe = useCorDaAgenda();
  return <View aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.ponto, { backgroundColor: corDe(cor) }]} />;
}

/** O começo da linha da lista (celular): o ícone do tipo num pedaço do bloco da grade, com a mesma faixa, fundo e estado. */
export function MarcaDoTipo({ cor, estado, children }: { cor: CorDaAgenda | string; estado?: EstadoDoItem | null; children: ReactNode }) {
  const coresDe = useCoresDoBloco();
  return <View aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.marca, coresDe(cor, false, false, estado)]}>{children}</View>;
}

/**
 * Fundo e contorno do bloco (30/11): fundo tonal na cor da agenda (`fundoDoBloco`; mais forte no hover ou aberto), contorno
 * neutro e, no item aberto, o contorno inteiro na cor da agenda (≥ 3:1 sobre o fundo aceso; a `bordaCampo` não chegava lá).
 * Texto, faixa e ícones ≥ AA em `contrasteDoBloco.test.ts`. O estado muda o tom (22/12), sempre junto do ícone ou do selo: a
 * atualização atrasada fica em vermelho e a concluída perde o tom da agenda (só a faixa continua). A cor personalizada fica
 * como foi escolhida na faixa; a que quase some no fundo (preto no escuro, branco no claro) ganha um fio em volta do bloco.
 * `deFora` (outras agendas do Google, 29/12): só o contorno na cor da agenda, sem preenchimento. Cheio é do app; vazado, só leitura.
 */
export function useCoresDoBloco() {
  const { cores, variante } = useTema();
  const corVisivel = useCorDaAgenda();
  return (cor: CorDaAgenda | string, aceso: boolean, escolhido: boolean, estado: EstadoDoItem | null = null) => {
    const faixa = estado === 'atrasada' ? cores.perigo : corDaAgenda(cor, variante);
    const forte = aceso || escolhido;
    const vazado = estado === 'deFora';
    const fundo = (estado === 'concluida' || vazado) && !forte ? cores.superficie : fundoDoBloco(faixa, cores.superficie, forte && estado !== 'concluida', cores.textoSuave);
    return {
      backgroundColor: fundo,
      borderColor: escolhido || vazado ? (estado === 'atrasada' ? faixa : corVisivel(cor)) : cores.borda,
      borderLeftColor: faixa,
      ...(!vazado && contraste(faixa, fundo) < 3 ? { boxShadow: `0px 0px 0px 1px ${cores.bordaCampo}` } : null),
    };
  };
}

/** Nome e ícone de cada agenda extra (etapa 4). */
const TIPO_EXTRA: Record<TipoDaAgendaExtra, { nome: string; Icone: LucideIcon }> = {
  COBRANCA: { nome: 'Cobrança a vencer', Icone: Wallet },
  CONTRATO: { nome: 'Fim de contrato', Icone: FileText },
  ANIVERSARIO: { nome: 'Aniversário', Icone: Cake },
  FERIADO: { nome: 'Feriado', Icone: Flag },
};

/** O ícone do tipo do item: um aluno, vários, evento, atualização, aniversário (o bolo) ou a agenda extra. */
export function iconeDoTipo(item: ItemDaAgenda): LucideIcon {
  if (item.origem === 'ANIVERSARIO') return Cake;
  if (item.fonte.origem === 'EXTRA') return TIPO_EXTRA[item.fonte.extra.tipo].Icone;
  if (item.origem === 'EVENTO' || item.origem === 'GOOGLE') return CalendarDays;
  if (item.origem === 'ATUALIZACAO') return ClipboardCheck;
  // O mesmo ícone de Interessados no menu.
  if (item.origem === 'RETORNO_INTERESSADO') return Inbox;
  return item.fonte.origem === 'COMPROMISSO' && item.fonte.compromisso.participantes.length > 1 ? UsersRound : UserRound;
}

/** O ícone do tipo desenhado (decorativo: o nome acessível do item diz o tipo). O que vem do Google leva o "G" no lugar do tipo. */
export function IconeDoTipo({ item, cor, tamanho = 16 }: { item: ItemDaAgenda; cor: string; tamanho?: number }) {
  if (item.origem === 'GOOGLE') return <IconeDoGoogle size={tamanho} color={cor} />;
  // `createElement`: o ícone vem de uma tabela, não é um componente criado no render.
  return createElement(iconeDoTipo(item), { size: tamanho, color: cor, strokeWidth: 2.25 });
}

/** O nome do tipo, para o chip do balão e o leitor de tela. */
export function nomeDoTipo(item: ItemDaAgenda): string {
  if (item.origem === 'ANIVERSARIO') return 'Aniversário';
  if (item.fonte.origem === 'EXTRA') return TIPO_EXTRA[item.fonte.extra.tipo].nome;
  if (item.origem === 'EVENTO') return 'Evento';
  if (item.origem === 'GOOGLE') return 'Evento do Google';
  if (item.origem === 'ATUALIZACAO') return 'Atualização';
  if (item.origem === 'RETORNO_INTERESSADO') return 'Retorno de interessado';
  return 'Compromisso';
}

/** Nome acessível de qualquer item (o do aniversário: "Abrir aniversário de Ana, 03/12"). */
export function rotuloDoItemDaAgenda(item: ItemDaAgenda, hoje: string): string {
  if (item.origem === 'ANIVERSARIO') return `Abrir aniversário de ${item.titulo}, ${dataSemAnoCorrente(item.data, hoje)}`;
  return rotuloDoItem(item, hoje);
}

/** Abaixo disto (7 colunas num PC estreito) o "G" tiraria o nome do bloco. */
const LARGURA_PARA_O_GOOGLE = 96;

interface PropsDoBloco<T extends ItemDaAgenda> {
  item: T;
  hoje: string;
  /** Início: a atualização é link direto para a tela dela (`<a href>`), sem o balão. */
  atualizacaoEhLink?: boolean;
  aoAbrir?: (item: T, origem?: HTMLElement | null) => void;
  /** Aberto no balão ou nos detalhes: contorno forte e o fundo mais forte. */
  escolhido?: boolean;
  /**
   * Altura medida na grade de horários: o arranjo (título em uma ou duas linhas, horário embaixo, status em selo ou ícone)
   * depende dela. Sem altura, o bloco é uma linha só (dia inteiro, listas), com o horário à direita.
   */
  altura?: number;
  /** Ao passar o mouse ou focar, o bloco mostra o nome e o horário inteiros; quem posiciona o bloco cresce junto. */
  aoMudarAberto?: (aberto: boolean) => void;
  /** Estilo extra enquanto aberto (a faixa de dia inteiro solta o bloco do fluxo). */
  estiloAberto?: ViewStyle;
  /** Uma linha baixa, com o status só em ícone (a faixa de dia inteiro da Semana, só no PC). */
  compacto?: boolean;
  /** Em linha: o nome inteiro (quebra a linha) e o status sempre escrito embaixo dele (as listas do dia). */
  statusEmbaixo?: boolean;
}

/**
 * O bloco da agenda, o mesmo para compromisso, evento, atualização e aniversário (30/11): barra de 8 px à esquerda e fundo
 * tonal na cor da agenda, o ícone do tipo, o título em semibold e, antes dele (22/12), o horário na fonte normal com algarismos
 * tabulares ("09:00 – 10:00", `dominio/horarioDaAgenda`; formato da hora, 01/12), e o status (situação do
 * compromisso, atualização atrasada, cancelado) em selo quando cabe ou em ícone (o nome acessível o diz por extenso). A
 * toque abre o balão (`aoAbrir`, com o elemento tocado para a âncora), também o da atualização (22/12); no Início ela é link.
 */
export function BlocoDaAgenda<T extends ItemDaAgenda>({ item, hoje, atualizacaoEhLink = false, aoAbrir, escolhido = false, altura, aoMudarAberto, estiloAberto, compacto = false, statusEmbaixo = false }: PropsDoBloco<T>) {
  const { cores, fatorTexto } = useTema();
  const coresDe = useCoresDoBloco();
  const corDe = useCorDaAgenda();
  const [aberto, setAberto] = useState(false);
  const [largura, setLargura] = useState(0);
  const mudar = (v: boolean) => { setAberto(v); aoMudarAberto?.(v); };
  const linha = escalar(16, fatorTexto);
  // O genérico não estreita pela origem: o item como a união.
  const umItem: ItemDaAgenda = item;
  const calendario = umItem.origem === 'ANIVERSARIO' ? null : umItem;
  const status = calendario ? seloCurtoDoItem(calendario, hoje) : null;
  // Concluída: o texto recua para o tom secundário (nunca opacidade, que baixava o contraste).
  const estado = calendario ? estadoDoItem(calendario) : null;
  const corDoTexto = estado === 'concluida' ? cores.textoSuave : cores.texto;
  // Na grade o dia inteiro já tem a faixa dele; em linha (listas, Início) o evento de dia inteiro escreve "Dia inteiro".
  const horario = !calendario ? null : !calendario.diaInteiro ? horarioDoItem(calendario)
    : altura === undefined && (calendario.origem === 'EVENTO' || calendario.origem === 'GOOGLE') ? 'Dia inteiro' : null;
  const horas = calendario ? horasDoItemDoCalendario(calendario) : null;
  // Compromisso em grupo: "3 alunos" no bloco (A2 do plano); ao passar o mouse ou focar, todos os nomes.
  const alunos = calendario?.fonte.origem === 'COMPROMISSO' ? calendario.fonte.compromisso.participantes.length : 0;
  const nomeInteiro = aberto || statusEmbaixo;
  const titulo = nomeInteiro && calendario ? tituloCompleto(calendario) : alunos > 1 ? `${alunos} alunos` : calendario ? tituloCurto(calendario) : item.titulo;
  const href = atualizacaoEhLink && calendario?.fonte.origem === 'ATUALIZACAO' ? caminhoAtualizacaoTreinador(calendario.fonte.atualizacao, { situacao: 'PROXIMAS', meus: false }) : null;
  // Sem `aoAbrir` é só para olhar: o nome vai inteiro ao leitor, sem botão nem Tab.
  const toque = !aoAbrir ? { role: 'img' as const, focusable: false, tabIndex: -1 as const } : href ? { accessibilityRole: 'link' as const, ...propsDeLink(href, () => router.push(href)) }
    : { accessibilityRole: 'button' as const, onPress: (e?: GestureResponderEvent) => aoAbrir(item, elementoDoToque(e)) };
  const iconeDoTipoVisto = <View aria-hidden importantForAccessibility="no-hide-descendants" style={estilos.icone}>
    <IconeDoTipo item={item} cor={corDe(item.cor)} tamanho={TAMANHO_DO_ICONE} />
  </View>;
  // Decorativo (o nome acessível diz); na coluna muito estreita o título fica com o lugar.
  const doGoogle = calendario?.google && (altura === undefined || largura >= LARGURA_PARA_O_GOOGLE)
    ? <View style={estilos.icone}><IconeDoGoogle size={12} color={cores.textoSuave} /></View> : null;
  const tituloVisto = (linhas: number | undefined, comHora: boolean) => (
    <Texto variante="pequeno" cor={corDoTexto} numberOfLines={nomeInteiro ? undefined : linhas}
      style={[estilos.titulo, item.cancelado && estilos.riscado]}>
      {comHora && horas ? <Texto variante="pequeno" cor={corDoTexto} style={estilos.tabular}>{`${horas.hora} `}</Texto> : null}
      {titulo}
    </Texto>
  );

  let corpo;
  if (altura !== undefined) {
    const arranjo = arranjoDoBloco(altura, Math.max(0, largura - 16), !!status, linha);
    const icone = arranjo.status === 'icone' && status ? <IconeDoStatus selo={status} /> : null;
    const horarioEscrito = horario ? (aberto || !horas ? horario : horarioNoBloco(horas.hora, horas.horaFim, largura - 16, !!icone, linha)) : null;
    corpo = <>
      {arranjo.horarioSeparado && horarioEscrito ? (
        <View style={estilos.linha}>
          <Texto variante="pequeno" cor={corDoTexto} numberOfLines={aberto ? undefined : 1} style={[estilos.tabular, estilos.encolhe]}>{horarioEscrito}</Texto>
          {icone}
        </View>
      ) : null}
      <View style={estilos.linha}>
        {iconeDoTipoVisto}
        {arranjo.horarioSeparado ? null : icone}
        {tituloVisto(arranjo.linhasDoTitulo, !arranjo.horarioSeparado)}
        {doGoogle}
      </View>
      {arranjo.status === 'selo' && status ? <View style={estilos.linha}><Selo texto={status.texto} tipo={status.tipo} Icone={status.Icone} /></View> : null}
    </>;
  } else {
    // Compacto aberto (mouse ou foco) escreve o status: o ícone sozinho não basta para quem vê.
    const embaixo = statusEmbaixo || (compacto && aberto);
    const forma = embaixo ? null : compacto && status ? 'icone' : statusNoDiaInteiro(largura, !!status, linha);
    // Em linha (o Início, as listas do dia) o item com hora tem duas linhas: a hora em cima e o título inteiro na largura. Na
    // mesma linha o nome era cortado no celular ("Ana Fic…").
    const horaEmCima = !!horario && !calendario?.diaInteiro;
    const seloVisto = status ? <Selo texto={status.texto} tipo={status.tipo} Icone={status.Icone} /> : null;
    corpo = <>
      {horaEmCima ? <Texto variante="pequeno" cor={corDoTexto} numberOfLines={1} style={estilos.tabular}>{horario}</Texto> : null}
      <View style={estilos.linha}>
        {iconeDoTipoVisto}
        {forma === 'icone' && status ? <IconeDoStatus selo={status} /> : null}
        {tituloVisto(1, false)}
        {doGoogle}
        {horario && !horaEmCima && !compacto && !embaixo ? <Texto variante="pequeno" cor={corDoTexto} numberOfLines={1} style={[estilos.tabular, estilos.aDireita]}>{horario}</Texto> : null}
        {forma === 'selo' ? <View style={horario && !horaEmCima ? estilos.depoisDaHora : estilos.aDireita}>{seloVisto}</View> : null}
      </View>
      {embaixo && seloVisto ? <View style={estilos.linha}>{seloVisto}</View> : null}
    </>;
  }

  return (
    <Pressable {...toque} accessibilityLabel={rotuloDoItemDaAgenda(item, hoje)}
      onHoverIn={() => mudar(true)} onHoverOut={() => mudar(false)} onFocus={() => mudar(true)} onBlur={() => mudar(false)}
      onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))}
      style={(e) => [altura !== undefined ? estilos.bloco : estilos.blocoEmLinha, compacto && estilos.compacto, coresDe(item.cor, sobre(e), escolhido, estado), aberto && estiloAberto, !aoAbrir && CURSOR_DE_QUEM_CONTEM]}>
      {corpo}
    </Pressable>
  );
}

/** Evento de exemplo, "Estudos · 14:00", no desenho do bloco: a prévia ao escolher a cor da agenda (22/12). Só para olhar. */
export function EventoDeExemplo({ cor, nome }: { cor: CorDaAgenda; nome: string }) {
  const { cores } = useTema();
  const coresDe = useCoresDoBloco();
  const corDe = useCorDaAgenda();
  const titulo = nome.trim() || 'Evento';
  return (
    <View accessible accessibilityLabel={`Prévia do evento: ${titulo}, 14:00`} testID="evento-de-exemplo" style={[estilos.blocoEmLinha, coresDe(cor, false, false)]}>
      <View style={estilos.linha}>
        <View aria-hidden style={estilos.icone}><CalendarDays size={14} color={corDe(cor)} strokeWidth={2.25} /></View>
        <Texto variante="pequeno" cor={cores.texto} numberOfLines={1} style={estilos.titulo}>{titulo}</Texto>
        <Texto variante="pequeno" cor={cores.texto} style={[estilos.tabular, estilos.icone]}>· 14:00</Texto>
      </View>
    </View>
  );
}

/** Altura do item na faixa de dia inteiro da Semana (só com o mouse à mão, no PC): como os dias do mini calendário. */
export const ALTURA_COMPACTA = 32;
const TAMANHO_DO_ICONE = 14;
const VAO_DA_LINHA = 4;
/** Onde começa o texto do item compacto (faixa, respiro, ícone do tipo e vão): o "+7" se alinha nele. */
export const INICIO_DO_TEXTO = LARGURA_DA_FAIXA + espaco(0.5) + TAMANHO_DO_ICONE + VAO_DA_LINHA;

/** O bloco só para olhar segue o cursor da grade (o de arrastar, no que se arrasta). O `inherit` não está no tipo do React Native. */
const CURSOR_DE_QUEM_CONTEM = (Platform.OS === 'web' ? { cursor: 'inherit' } : {}) as unknown as ViewStyle;

const estilos = StyleSheet.create({
  // A faixa da cor é a borda esquerda (8 px); o que entra já foi medido para caber (`arranjoDoBloco`), com reticências.
  bloco: {
    flex: 1, borderWidth: 1, borderLeftWidth: LARGURA_DA_FAIXA, borderRadius: 4, paddingHorizontal: espaco(0.5), paddingVertical: 2, overflow: 'hidden', gap: 2,
  },
  blocoEmLinha: {
    minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: espaco(0.75), paddingVertical: 4, borderWidth: 1, borderLeftWidth: LARGURA_DA_FAIXA,
    borderRadius: 4, gap: 2,
  },
  compacto: { minHeight: ALTURA_COMPACTA, paddingHorizontal: espaco(0.5), paddingVertical: 2 },
  depoisDaHora: { flexShrink: 0, marginLeft: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: VAO_DA_LINHA, minWidth: 0 },
  // `minWidth: 0` deixa o texto encolher e cortar com reticências (sem ele a palavra empurra a largura).
  titulo: { fontFamily: fontes.semi, flexShrink: 1, minWidth: 0 },
  // O horário na fonte da linha, com algarismos tabulares (formato da hora, 01/12: sem Geist Mono).
  tabular: { fontVariant: ['tabular-nums'] },
  encolhe: { flexShrink: 1, minWidth: 0 },
  aDireita: { flexShrink: 0, marginLeft: 'auto' },
  riscado: { textDecorationLine: 'line-through' },
  ponto: { width: 10, height: 10, borderRadius: 5 },
  // Altura fixa: a linha da lista centraliza o `inicio`, então `stretch` deixaria a marca sem altura.
  marca: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderLeftWidth: LARGURA_DA_FAIXA, borderRadius: 4 },
  icone: { flexShrink: 0 },
});
