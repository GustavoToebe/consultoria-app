import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { AgendaPessoal, Compromisso, DiaDoResumo, OcorrenciaDeEvento, SituacaoCompromisso } from '../../api/agendaTipos';
import type { RetornoPendente } from '../../api/inscricoesTipos';
import type { AtualizacaoDaLista, EventosDoGoogle, ItensGoogleAgenda } from '../../api/tipos';
import {
  extrasDaAgenda, listarAgendasPessoais, listarAtualizacoes, listarCompromissos, listarEventos, painelTreinador, responsaveisEquipe, resumoDaAgenda, retornosPendentes,
} from '../../api/rotas';
import { resumoDeAtrasadas } from '../../dominio/agenda';
import { type AgendaExtra, coresDaEquipe, extraDaApi, type ExtraDaAgenda, feriadosDoPeriodo } from '../../dominio/agendaExtras';
import {
  AGENDA_ATUALIZACOES, AGENDA_COMPROMISSOS, AGENDA_RETORNOS, type AgendaDoPainel, agendasDoPainel, agendasOcultasValidas, agendasParaBuscar,
  atualizacoesDaBusca, atualizacoesSemData, contagemDoAno, contagemPorDia, type ContagemDoDia, itensDoPeriodo, type ItemDoCalendario, janelaDaBusca, janelaNaFaixa, janelasVizinhas, mesclarItens,
  periodoDoCalendario, type PeriodoDoCalendario, retornosDaBusca, type VisaoDoCalendario,
} from '../../dominio/agendaCalendario';
import { marcarDoGoogle } from '../../dominio/googleAgenda';
import { buscarDaSessao, envelhecerDaSessao, esquecerDaSessao, lerNaVersao, preCarregar, useCarregarDaSessao, useVersaoDaSessao } from '../../ui/cacheDaSessao';
import { useCarregar } from '../../ui/useCarregar';
import { algumIncompleto, eventosDoPeriodo, trazerPorTras } from '../googleAgenda/outrasAgendas';

/** As chaves da Agenda no cache da sessão (só em memória, limpo ao sair da conta). */
const CACHE = 'agenda:';
/** Ao abrir a tela, o que foi guardado há mais que isto aparece na hora e é buscado de novo por trás (outra tela pode ter mudado). */
const RECENTE_AO_ABRIR = 3_000;

type Consulta = readonly [chave: string, buscar: () => Promise<unknown>];

/** Os dados da chave pedida agora; os de outra chave (o recorte anterior) não contam. */
function doRecorte<T>(chave: string | null, carga: { dados: T | undefined; dadosDeOutraChave: boolean }): T | undefined {
  return chave !== null && !carga.dadosDeOutraChave ? carga.dados : undefined;
}

type FontesDoPeriodo = { compromissos: Compromisso[]; eventos: OcorrenciaDeEvento[]; atualizacoes: AtualizacaoDaLista[]; retornos: RetornoPendente[]; extras: ExtraDaAgenda[] };

/** Um período qualquer das fontes, com os filtros e as agendas da tela (as páginas da Lista e a busca). */
export interface ConsultaDeItens {
  /** O recorte pedido; a resposta de outro nunca aparece como se fosse dele. */
  recorte: string;
  /** Sobe a cada mudança gravada: a consulta aberta é refeita sem sumir da tela. */
  mudancas: number;
  buscar: () => Promise<FontesDoPeriodo>;
  juntar: (fontes: FontesDoPeriodo) => ItemDoCalendario[];
}

export function useItensDaConsulta(consulta: ConsultaDeItens | null) {
  const { recorte = null, mudancas = 0 } = consulta ?? {};
  const carga = useCarregar(recorte === null ? null : `${recorte}#${mudancas}`, async () => ({ recorte, fontes: await consulta?.buscar() }));
  const fontes = carga.dados?.recorte === recorte ? carga.dados?.fontes : undefined;
  return { itens: fontes && consulta ? consulta.juntar(fontes) : undefined, erro: carga.erro, recarregar: carga.recarregar };
}

/** Lista vazia estável (a fonte que a pessoa não pode ver ou escondeu), para o `useMemo` não refazer a conta à toa. */
const NADA: never[] = [];

export interface PermissoesDoCalendario {
  /** `AGENDA_LER`: compromissos, agendas pessoais, eventos e o resumo do Ano. */
  agenda: boolean;
  /** `ATUALIZACAO_LER` + `ALUNO_SENSIVEL_LER`. */
  atualizacoes: boolean;
  /** `INSCRICAO_LER`: os retornos marcados com interessados. */
  retornos: boolean;
  /** `PAINEL_VER`: o contador de atrasadas. */
  painel: boolean;
  /** `ALUNO_LER` ou `INSCRICAO_LER`: a lista da equipe do filtro de responsável (`/responsaveis`). */
  equipe: boolean;
  /** As agendas extras que a permissão deixa ver (`extrasPermitidas`); vazio sem `AGENDA_LER`. */
  extras: readonly AgendaExtra[];
}

export interface FiltrosDoCalendario {
  visao: VisaoDoCalendario;
  data: string;
  /** "Só os meus": as atualizações vão com `meus` e os compromissos com o próprio id. */
  meus: boolean;
  /** Outro membro escolhido (D19): `responsavel` em todas as fontes. */
  membro: string | null;
  /** Vazio = todas. Na ordem fixa de `OPCOES_SITUACAO` (a chave de cache depende da ordem). */
  situacoes: readonly SituacaoCompromisso[];
  usuarioId: string | null;
  /** A preferência `agendasOcultas` como está gravada (pode ter id de agenda apagada). */
  ocultasGravadas: readonly string[];
  /** A preferência `agendasExtras` (as ligadas). */
  extrasLigadas: readonly string[];
  /** Visão da equipe: uma cor por responsável. */
  corPorResponsavel: boolean;
  /** Ano: o dia tocado, para o resumo dele. Só aí os itens do mês dele são pedidos (abrir o Ano não baixa listas). */
  diaDoAno?: string | null;
  /** O mês folheado no mini calendário (`AAAA-MM-DD`): o ano dele também fica carregado, para os pontinhos. */
  mesDoMini?: string | null;
  /** Os itens que estão no Google (`useItensDoGoogle`), para o ícone e para não editar o que é de lá. */
  doGoogle?: ItensGoogleAgenda;
  /** "Ver meus outros compromissos" ligada (`outrasLigadas`): os das outras agendas do Google da própria pessoa. */
  outrasDoGoogle?: boolean;
  /** A leitura das preferências terminou: antes disso `ocultasGravadas` é o padrão e nada que dependa dele é pedido. */
  preferenciasLidas: boolean;
}

export interface ErroDaFonte {
  chave: string;
  erro: unknown;
  tentarDeNovo: () => void;
}

/** As extras da API com os feriados. Hook à parte: dentro do `useCalendario` o React Compiler não preserva esta memória. */
function useListaDeExtras(daApi: ExtraDaAgenda[] | undefined, comFeriados: boolean, de: string, ate: string): ExtraDaAgenda[] {
  return useMemo(() => [...(daApi ?? []), ...(comFeriados ? feriadosDoPeriodo(de, ate) : [])], [daApi, comFeriados, de, ate]);
}

/**
 * Carga da Agenda: as fontes (compromissos, eventos pessoais, atualizações e retornos de interessados), as agendas pessoais, o resumo do Ano, a
 * equipe do filtro e o contador de atrasadas. Cada busca só sai com a permissão dela e com a agenda visível; sem
 * `AGENDA_LER` nada vai a `/agenda*`. O Ano não baixa as listas: só o resumo, as atualizações e os retornos do ano.
 *
 * Sem piscar (21/12): Dia, Semana e Mês usam a mesma janela, a grade do mês (`janelaDaBusca`), guardada no cache da sessão
 * (só em memória); trocar entre elas não busca nada. Com a tela pronta, a janela anterior, a próxima e o ano ficam
 * carregados, para as setas e o Ano serem imediatos. O guardado que venceu aparece e é revalidado por trás.
 *
 * As outras agendas do Google (29/12, só leitura) são um acréscimo como as extras: a tela não espera por elas, a falha não derruba
 * o resto e a janela vizinha não é pedida de antemão (cada pedido é uma ida ao Google). Ficam fora da busca e da contagem do Ano, e
 * somem com outro membro no filtro (são só de quem conectou).
 *
 * Os pontinhos do mini calendário (22/12) saem do que já está carregado (a janela aberta e o ano), sem pedido próprio.
 */
export function useCalendario(permissoes: PermissoesDoCalendario, f: FiltrosDoCalendario) {
  const ano = f.visao === 'ano';
  const { de, ate } = periodoDoCalendario(f.visao, f.data);
  const janela = janelaDaBusca(f.visao, f.data);
  useState(() => { envelhecerDaSessao((c) => c.startsWith(CACHE), RECENTE_AO_ABRIR); return null; });
  const responsavel = f.membro ?? (f.meus ? f.usuarioId : null);

  // Agendas pessoais: dão as cores, o filtro dos eventos e quais ids da preferência ainda valem.
  const agendas = useCarregarDaSessao(permissoes.agenda ? `${CACHE}agendas` : null, () => listarAgendasPessoais());
  const pessoais: AgendaPessoal[] | null = agendas.erro ? null : agendas.dados ?? null;
  // Ao recarregar (voltar à tela) a lista anterior continua valendo: os eventos não somem enquanto a nova chega.
  const agendasLidas = !!pessoais;
  // Só com a lista lida a preferência é limpa; com a leitura falhando vale a gravada (e nada é regravado).
  const ocultas = useMemo(() => (pessoais ? agendasOcultasValidas(f.ocultasGravadas, pessoais.map((a) => a.id)) : [...f.ocultasGravadas]),
    [pessoais, f.ocultasGravadas]);
  const escondida = (chave: string) => ocultas.includes(chave);
  const escolha = pessoais ? agendasParaBuscar(pessoais, ocultas) : { ids: [], semEventos: true };
  const idsDasAgendas = escolha.ids.join(',');

  const verCompromissos = permissoes.agenda && !escondida(AGENDA_COMPROMISSOS);
  const verAtualizacoes = permissoes.atualizacoes && !escondida(AGENDA_ATUALIZACOES);
  const verRetornos = permissoes.retornos && !escondida(AGENDA_RETORNOS);

  const lidas = f.preferenciasLidas;
  const chaveDasSituacoes = f.situacoes.join(',');
  // Cada fonte: a chave do recorte e a busca dele (a mesma para a janela aberta e para as vizinhas).
  const compromissosDe = (j: PeriodoDoCalendario) => [`${CACHE}c:${j.de}:${j.ate}:${responsavel ?? ''}:${chaveDasSituacoes}`,
    () => listarCompromissos({ ...j, responsavel, situacoes: f.situacoes })] as const;
  const eventosDe = (j: PeriodoDoCalendario) => [`${CACHE}e:${j.de}:${j.ate}:${idsDasAgendas}`, () => listarEventos({ ...j, agendas: escolha.ids })] as const;
  // Atualizações do período (D14/D19): "Meus" vai como `meus`; um membro, como `responsavel`.
  const atualizacoesDe = (j: PeriodoDoCalendario) => [`${CACHE}a:${j.de}:${j.ate}:${f.meus}:${f.membro ?? ''}`,
    async () => {
      const aceita = janelaNaFaixa(j);
      return aceita ? listarAtualizacoes('PROXIMAS', f.meus, { responsavel: f.membro, ...aceita }) : [];
    }] as const;
  // A rota só conhece "meus": o retorno de um membro escolhido é separado aqui.
  const retornosDe = (j: PeriodoDoCalendario) => [`${CACHE}i:${j.de}:${j.ate}:${f.meus}:${f.membro ?? ''}`,
    async () => {
      const aceita = janelaNaFaixa(j);
      return aceita ? (await retornosPendentes(f.meus, aceita)).filter((r) => !f.membro || r.responsavelId === f.membro) : [];
    }] as const;
  const resumoDe = (j: PeriodoDoCalendario) => [`${CACHE}r:${j.de}:${responsavel ?? ''}:${chaveDasSituacoes}:${idsDasAgendas}`,
    async () => (await resumoDaAgenda({ ...j, responsavel, situacoes: f.situacoes, agendas: escolha.ids })).dias] as const;

  // Agendas extras (só leitura): os feriados são do app; os outros tipos vêm numa rota só.
  const ligadas = permissoes.extras.filter((a) => f.extrasLigadas.includes(a.chave));
  const tipos = ligadas.flatMap((a) => (a.tipo === 'FERIADO' ? [] : [a.tipo]));
  const comFeriados = ligadas.some((a) => a.tipo === 'FERIADO');
  const buscaExtras = lidas && tipos.length > 0;
  const extrasDe = (j: PeriodoDoCalendario) => [`${CACHE}x:${j.de}:${j.ate}:${tipos.join(',')}:${responsavel ?? ''}`,
    async () => (await extrasDaAgenda({ ...j, tipos, responsavel })).map(extraDaApi)] as const;

  const buscaCompromissos = lidas && verCompromissos;
  // Eventos só depois de saber as agendas (sem nenhuma, ou todas escondidas, não pede).
  const buscaEventos = lidas && permissoes.agenda && agendasLidas && !escolha.semEventos;
  const buscaAtualizacoes = lidas && verAtualizacoes;
  const buscaRetornos = lidas && verRetornos;
  // Ano: o resumo por dia (compromissos e eventos, só contagens). Com a leitura das agendas falhando, vai sem os eventos.
  const buscaResumo = lidas && permissoes.agenda && (agendasLidas || !!agendas.erro);

  // No Ano, compromissos e eventos só com um dia tocado, e os do mês dele (a mesma janela das outras visões).
  const janelaDosItens = !ano ? janela : f.diaDoAno ? janelaDaBusca('mes', f.diaDoAno) : null;
  const [chaveC, buscarC] = compromissosDe(janelaDosItens ?? janela);
  const [chaveE, buscarE] = eventosDe(janelaDosItens ?? janela);
  const [chaveA, buscarA] = atualizacoesDe(janela);
  const [chaveI, buscarI] = retornosDe(janela);
  const [chaveR, buscarR] = resumoDe(janela);
  const chaveCompromissos = buscaCompromissos && janelaDosItens ? chaveC : null;
  const chaveEventos = buscaEventos && janelaDosItens ? chaveE : null;
  const chaveAtualizacoes = buscaAtualizacoes ? chaveA : null;
  const chaveRetornos = buscaRetornos ? chaveI : null;
  const chaveResumo = buscaResumo && ano ? chaveR : null;
  const compromissos = useCarregarDaSessao(chaveCompromissos, buscarC);
  const eventos = useCarregarDaSessao(chaveEventos, buscarE);
  const atualizacoes = useCarregarDaSessao(chaveAtualizacoes, buscarA);
  const retornos = useCarregarDaSessao(chaveRetornos, buscarI);
  const resumo = useCarregarDaSessao(chaveResumo, buscarR);
  const [chaveX, buscarX] = extrasDe(janela);
  const chaveExtras = buscaExtras ? chaveX : null;
  const extras = useCarregarDaSessao(chaveExtras, buscarX);

  const versao = useVersaoDaSessao();
  const verGoogle = lidas && permissoes.agenda && !!f.outrasDoGoogle && !f.membro;
  const googleDe = (j: PeriodoDoCalendario) => eventosDoPeriodo(j, versao);
  const [chaveG, buscarG] = googleDe(janelaDosItens ?? janela);
  const chaveGoogle = verGoogle && janelaDosItens ? chaveG : null;
  const google = useCarregarDaSessao(chaveGoogle, buscarG);

  const equipe = useCarregar(permissoes.equipe && (permissoes.agenda || permissoes.atualizacoes) ? 'agenda-equipe' : null, () => responsaveisEquipe());
  const painel = useCarregar(permissoes.atualizacoes && permissoes.painel && !f.membro ? `agenda-painel:${f.meus}` : null, () => painelTreinador(f.meus));

  // Só os dados da chave atual: enquanto o novo recorte chega, nada do anterior aparece como se fosse dele.
  const comItens = janelaDosItens !== null;
  const listaCompromissos = !lidas ? undefined : !verCompromissos || !comItens ? NADA : doRecorte(chaveCompromissos, compromissos);
  const listaAtualizacoes: AtualizacaoDaLista[] | undefined = !lidas ? undefined : !verAtualizacoes ? NADA : doRecorte(chaveAtualizacoes, atualizacoes);
  const listaRetornos: RetornoPendente[] | undefined = !lidas ? undefined : !verRetornos ? NADA : doRecorte(chaveRetornos, retornos);
  const listaEventos = !permissoes.agenda || !comItens ? NADA : !lidas ? undefined
    : agendas.erro || (agendasLidas && escolha.semEventos) ? NADA : doRecorte(chaveEventos, eventos);
  const diasDoResumo = !permissoes.agenda ? NADA : doRecorte(chaveResumo, resumo);

  // As extras são um acréscimo: a tela não espera por elas.
  const extrasCarregadas = doRecorte(chaveExtras, extras);
  const listaExtras = useListaDeExtras(extrasCarregadas, comFeriados, janela.de, janela.ate);
  const doGoogleNaJanela = doRecorte(chaveGoogle, google)?.eventos ?? NADA;
  const idsDaEquipe = (equipe.dados ?? []).map((r) => r.id).join(',');
  const coresDosResponsaveis = useMemo(() => (f.corPorResponsavel && idsDaEquipe ? coresDaEquipe(idsDaEquipe.split(',')) : null),
    [f.corPorResponsavel, idsDaEquipe]);

  // A janela buscada é maior que o Dia e a Semana: a tela recebe só o que toca o período aberto.
  const daJanela: ItemDoCalendario[] | undefined = useMemo(() => (listaCompromissos && listaEventos && listaAtualizacoes && listaRetornos
    ? marcarDoGoogle(mesclarItens({ compromissos: listaCompromissos, eventos: listaEventos, atualizacoes: listaAtualizacoes, retornos: listaRetornos, extras: listaExtras, doGoogle: doGoogleNaJanela, agendas: pessoais ?? [], ocultas, coresDosResponsaveis }), f.doGoogle)
    : undefined), [listaCompromissos, listaEventos, listaAtualizacoes, listaRetornos, listaExtras, doGoogleNaJanela, pessoais, ocultas, coresDosResponsaveis, f.doGoogle]);
  const itens = useMemo(() => (daJanela ? itensDoPeriodo(daJanela, de, ate) : undefined), [daJanela, de, ate]);
  const semData = useMemo(() => (listaAtualizacoes ? atualizacoesSemData(listaAtualizacoes) : NADA), [listaAtualizacoes]);
  const contagem: Map<string, ContagemDoDia> | undefined = ano && diasDoResumo && listaAtualizacoes && listaRetornos
    ? contagemDoAno(diasDoResumo, listaAtualizacoes, { ocultas, semEventos: escolha.semEventos }, listaExtras, listaRetornos) : undefined;

  // Pontinhos do mini calendário: os dias da janela aberta e, já carregado por trás, o ano da data (e o do mês folheado).
  const anosDoMini = [...new Set([f.data, f.mesDoMini ?? f.data].map((d) => d.slice(0, 4)))].map((a) => janelaDaBusca('ano', `${a}-01-01`));
  const diasComItem = new Set([
    ...(daJanela ? contagemPorDia(daJanela).keys() : []),
    ...anosDoMini.flatMap((j) => {
      const dias = buscaResumo ? lerNaVersao<DiaDoResumo[]>(resumoDe(j)[0], versao) : undefined;
      const atualizacoesDoAno = buscaAtualizacoes ? lerNaVersao<AtualizacaoDaLista[]>(atualizacoesDe(j)[0], versao) : undefined;
      const retornosDoAno = buscaRetornos ? lerNaVersao<RetornoPendente[]>(retornosDe(j)[0], versao) : undefined;
      return [...contagemDoAno(dias ?? [], atualizacoesDoAno ?? [], { ocultas, semEventos: escolha.semEventos }, [], retornosDoAno).keys()];
    }),
  ]);

  const painelDeAgendas: AgendaDoPainel[] = useMemo(() => [...agendasDoPainel(pessoais ?? [], ocultas,
    { compromissos: permissoes.agenda, atualizacoes: permissoes.atualizacoes, retornos: permissoes.retornos }),
  ...permissoes.extras.map((a) => ({ chave: a.chave, nome: a.nome, cor: a.cor, fixa: true, visivel: f.extrasLigadas.includes(a.chave) }))],
  [pessoais, ocultas, permissoes.agenda, permissoes.atualizacoes, permissoes.retornos, permissoes.extras, f.extrasLigadas]);

  const possiveis: (ErroDaFonte | null)[] = [
    agendas.erro ? { chave: 'agendas', erro: agendas.erro, tentarDeNovo: agendas.recarregar } : null,
    compromissos.erro ? { chave: 'compromissos', erro: compromissos.erro, tentarDeNovo: compromissos.recarregar } : null,
    eventos.erro ? { chave: 'eventos', erro: eventos.erro, tentarDeNovo: eventos.recarregar } : null,
    atualizacoes.erro ? { chave: 'atualizacoes', erro: atualizacoes.erro, tentarDeNovo: atualizacoes.recarregar } : null,
    retornos.erro ? { chave: 'retornos', erro: retornos.erro, tentarDeNovo: retornos.recarregar } : null,
    resumo.erro ? { chave: 'resumo', erro: resumo.erro, tentarDeNovo: resumo.recarregar } : null,
    extras.erro ? { chave: 'extras', erro: extras.erro, tentarDeNovo: extras.recarregar } : null,
  ];
  const todosOsErros = possiveis.filter((e): e is ErroDaFonte => e !== null);
  // No Ano, a falha dos itens do dia tocado aparece no resumo dele, não em cima do calendário.
  const errosDoDia = ano ? todosOsErros.filter((e) => e.chave === 'compromissos' || e.chave === 'eventos') : [];
  const erros = todosOsErros.filter((e) => !errosDoDia.includes(e));

  const pronto = ano ? contagem !== undefined : itens !== undefined;
  // Com erro numa fonte, o que chegou das outras ainda aparece (a fonte que falhou fica vazia, com a mensagem acima).
  const comFalha = erros.length > 0;
  const itensMostrados = itens ?? (comFalha || errosDoDia.length ? itensDoPeriodo(marcarDoGoogle(mesclarItens({
    compromissos: listaCompromissos ?? [], eventos: listaEventos ?? [], atualizacoes: listaAtualizacoes ?? [], retornos: listaRetornos ?? [], extras: listaExtras, doGoogle: doGoogleNaJanela, agendas: pessoais ?? [], ocultas, coresDosResponsaveis,
  }), f.doGoogle), de, ate) : undefined);
  const contagemMostrada = contagem ?? (ano && comFalha ? contagemDoAno(diasDoResumo ?? [], listaAtualizacoes ?? [], { ocultas, semEventos: escolha.semEventos }, listaExtras, listaRetornos) : undefined);

  // O que fica carregado por trás: a janela anterior e a próxima (as setas) e, fora do Ano, o ano da data (trocar para o Ano).
  const vizinhas: Consulta[] = [
    ...janelasVizinhas(f.visao, f.data).flatMap((j) => [
      ...(ano ? (buscaResumo ? [resumoDe(j)] : []) : [...(buscaCompromissos ? [compromissosDe(j)] : []), ...(buscaEventos ? [eventosDe(j)] : [])]),
      ...(buscaAtualizacoes ? [atualizacoesDe(j)] : []),
      ...(buscaRetornos ? [retornosDe(j)] : []),
      ...(buscaExtras ? [extrasDe(j)] : []),
    ]),
    ...anosDoMini.filter((j) => !ano || j.de !== janela.de).flatMap((j) => [...(buscaResumo ? [resumoDe(j)] : []), ...(buscaAtualizacoes ? [atualizacoesDe(j)] : []), ...(buscaRetornos ? [retornosDe(j)] : []), ...(buscaExtras ? [extrasDe(j)] : [])]),
  ];
  const vizinhasAtuais = useRef(vizinhas);
  useEffect(() => { vizinhasAtuais.current = vizinhas; });
  const carregarVizinhas = useCallback(() => { for (const [chave, buscar] of vizinhasAtuais.current) preCarregar(chave, buscar); }, []);
  const chavesVizinhas = vizinhas.map(([chave]) => chave).join('|');
  const calmo = pronto && !comFalha;
  useEffect(() => { if (calmo) carregarVizinhas(); }, [calmo, chavesVizinhas, carregarVizinhas]);

  // As páginas da Lista vêm das mesmas janelas do mês (já carregadas por trás); a busca vai à API com o texto, sem guardar.
  const [mudancas, setMudancas] = useState(0);
  const consultaDeItens = (periodo: PeriodoDoCalendario, busca = ''): ConsultaDeItens | null => {
    if (!lidas || (permissoes.agenda && !agendasLidas && !agendas.erro)) return null;
    const j = busca ? periodo : janelaDaBusca('mes', periodo.de);
    const [c, e, a, i, x] = [compromissosDe(j), eventosDe(j), atualizacoesDe(j), retornosDe(j), extrasDe(j)];
    // Chegam depois da página: `juntar` lê o que já veio e a tela redesenha quando o Google responde.
    const g = verGoogle && !busca ? googleDe(j) : null;
    return {
      recorte: [buscaCompromissos && c[0], buscaEventos && e[0], buscaAtualizacoes && a[0], buscaRetornos && i[0], buscaExtras && x[0], g?.[0], comFeriados, periodo.de, periodo.ate, busca, !!coresDosResponsaveis].join('|'), mudancas,
      buscar: async () => {
        if (g) trazerPorTras(g);
        const [compromissosDoPeriodo, eventosDoPeriodo, atualizacoesDoPeriodo, retornosDoPeriodo, extrasDoPeriodo] = await Promise.all([
          !buscaCompromissos ? [] : busca ? listarCompromissos({ ...j, responsavel, situacoes: f.situacoes, busca }) : buscarDaSessao(...c),
          !buscaEventos ? [] : busca ? listarEventos({ ...j, agendas: escolha.ids, busca }) : buscarDaSessao(...e),
          buscaAtualizacoes ? buscarDaSessao(...a) : [],
          buscaRetornos ? buscarDaSessao(...i) : [],
          // A busca é por aluno, título ou local dos compromissos, eventos, atualizações e retornos: as extras ficam fora.
          buscaExtras && !busca ? buscarDaSessao(...x) : [],
        ]);
        return { compromissos: compromissosDoPeriodo, eventos: eventosDoPeriodo, atualizacoes: busca ? atualizacoesDaBusca(atualizacoesDoPeriodo, busca) : atualizacoesDoPeriodo,
          retornos: busca ? retornosDaBusca(retornosDoPeriodo, busca) : retornosDoPeriodo,
          extras: [...extrasDoPeriodo, ...(comFeriados && !busca ? feriadosDoPeriodo(j.de, j.ate) : [])] };
      },
      juntar: (fontes) => itensDoPeriodo(marcarDoGoogle(mesclarItens({ ...fontes, doGoogle: g ? lerNaVersao<EventosDoGoogle>(g[0], versao)?.eventos : undefined, agendas: pessoais ?? [], ocultas, coresDosResponsaveis }), f.doGoogle), periodo.de, periodo.ate),
    };
  };

  const { recarregar: recAgendas } = agendas;
  const { recarregar: recCompromissos } = compromissos;
  const { recarregar: recEventos } = eventos;
  const { recarregar: recAtualizacoes } = atualizacoes;
  const { recarregar: recRetornos } = retornos;
  const { recarregar: recResumo } = resumo;
  const { recarregar: recPainel } = painel;
  const { recarregar: recExtras } = extras;
  const { recarregar: recGoogle } = google;
  // Uma mudança pode cair em qualquer janela (série, outro mês): as guardadas da fonte saem, a aberta segue na tela até a
  // resposta nova e as vizinhas voltam a ser carregadas.
  const recarregarFontes = useCallback((fontes: readonly string[], recarregar: readonly (() => void)[]) => {
    fontes.forEach((fonte) => esquecerDaSessao(`${CACHE}${fonte}:`));
    recarregar.forEach((r) => r());
    setMudancas((n) => n + 1);
    carregarVizinhas();
  }, [carregarVizinhas]);
  const recarregarCompromissos = useCallback(() => recarregarFontes(['c', 'r'], [recCompromissos, recResumo]), [recarregarFontes, recCompromissos, recResumo]);
  const recarregarEventos = useCallback(() => recarregarFontes(['e', 'r'], [recEventos, recResumo]), [recarregarFontes, recEventos, recResumo]);
  const recarregarRetornos = useCallback(() => recarregarFontes(['i'], [recRetornos]), [recarregarFontes, recRetornos]);
  const recarregarGoogle = useCallback(() => recarregarFontes(['g'], [recGoogle]), [recarregarFontes, recGoogle]);
  const recarregarTudo = useCallback(() => {
    recarregarFontes(['c', 'e', 'a', 'i', 'r', 'x', 'g'], [recAgendas, recCompromissos, recEventos, recAtualizacoes, recRetornos, recResumo, recPainel, recExtras, recGoogle]);
  }, [recarregarFontes, recAgendas, recCompromissos, recEventos, recAtualizacoes, recRetornos, recResumo, recPainel, recExtras, recGoogle]);

  return {
    de, ate, responsavel, pronto,
    itens: itensMostrados,
    /** Os itens da janela inteira (a grade do mês), para achar o próximo horário livre. */
    daJanela: daJanela ?? NADA,
    consultaDeItens,
    /** Os dias com algo marcado, para os pontinhos do mini calendário. */
    diasComItem,
    /** Ano: as falhas dos itens do dia tocado (`diaDoAno`). */
    errosDoDia,
    semData,
    contagem: contagemMostrada,
    compromissosCarregados: listaCompromissos ?? NADA,
    agendas: pessoais,
    agendasCarregando: agendas.carregando && !agendas.dados,
    agendasLidas,
    painelDeAgendas,
    ocultas,
    equipe: equipe.dados ?? NADA,
    equipeCarregando: equipe.carregando,
    atrasadas: permissoes.atualizacoes && !f.membro ? resumoDeAtrasadas(painel.dados?.atualizacoesAtrasadas) : null,
    erros,
    /** As outras agendas do Google: à parte dos `erros`, porque a falha delas não é da agenda. Na Lista, vale qualquer página aberta. */
    google: { erro: google.erro, incompleto: verGoogle && (f.visao === 'lista' ? algumIncompleto(versao) : !!doRecorte(chaveGoogle, google)?.incompleto), recarregar: recarregarGoogle },
    recarregarTudo,
    recarregarAgendas: recAgendas,
    recarregarCompromissos,
    recarregarEventos,
    recarregarRetornos,
  };
}
