import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { AgendaPessoal, SituacaoCompromisso } from '../../api/agendaTipos';
import type { AtualizacaoDaLista } from '../../api/tipos';
import {
  listarAgendasPessoais, listarAtualizacoes, listarCompromissos, listarEventos, painelTreinador, responsaveisEquipe, resumoDaAgenda,
} from '../../api/rotas';
import { resumoDeAtrasadas } from '../../dominio/agenda';
import {
  AGENDA_ATUALIZACOES, AGENDA_COMPROMISSOS, type AgendaDoPainel, agendasDoPainel, agendasOcultasValidas, agendasParaBuscar,
  atualizacoesSemData, contagemDoAno, type ContagemDoDia, itensDoPeriodo, type ItemDoCalendario, janelaDaBusca, janelasVizinhas, mesclarItens,
  periodoDoCalendario, type PeriodoDoCalendario, type VisaoDoCalendario,
} from '../../dominio/agendaCalendario';
import { envelhecerDaSessao, esquecerDaSessao, preCarregar, useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { useCarregar } from '../../ui/useCarregar';

/** As chaves da Agenda no cache da sessão (só em memória, limpo ao sair da conta). */
const CACHE = 'agenda:';
/** Ao abrir a tela, o que foi guardado há mais que isto aparece na hora e é buscado de novo por trás (outra tela pode ter mudado). */
const RECENTE_AO_ABRIR = 3_000;

type Consulta = readonly [chave: string, buscar: () => Promise<unknown>];

/** Os dados da chave pedida agora; os de outra chave (o recorte anterior) não contam. */
function doRecorte<T>(chave: string | null, carga: { dados: T | undefined; dadosDeOutraChave: boolean }): T | undefined {
  return chave !== null && !carga.dadosDeOutraChave ? carga.dados : undefined;
}

/** Lista vazia estável (a fonte que a pessoa não pode ver ou escondeu), para o `useMemo` não refazer a conta à toa. */
const NADA: never[] = [];

export interface PermissoesDoCalendario {
  /** `AGENDA_LER`: compromissos, agendas pessoais, eventos e o resumo do Ano. */
  agenda: boolean;
  /** `ATUALIZACAO_LER` + `ALUNO_SENSIVEL_LER`. */
  atualizacoes: boolean;
  /** `PAINEL_VER`: o contador de atrasadas. */
  painel: boolean;
  /** `ALUNO_LER` ou `INSCRICAO_LER`: a lista da equipe do filtro de responsável (`/responsaveis`). */
  equipe: boolean;
}

export interface FiltrosDoCalendario {
  visao: VisaoDoCalendario;
  data: string;
  /** "Só os meus": as atualizações vão com `meus` e os compromissos com o próprio id. */
  meus: boolean;
  /** Outro membro escolhido (D19): `responsavel` nas três fontes. */
  membro: string | null;
  /** Vazio = todas. Na ordem fixa de `OPCOES_SITUACAO` (a chave de cache depende da ordem). */
  situacoes: readonly SituacaoCompromisso[];
  usuarioId: string | null;
  /** A preferência `agendasOcultas` como está gravada (pode ter id de agenda apagada). */
  ocultasGravadas: readonly string[];
  /** A leitura das preferências terminou: antes disso `ocultasGravadas` é o padrão e nada que dependa dele é pedido. */
  preferenciasLidas: boolean;
}

export interface ErroDaFonte {
  chave: string;
  erro: unknown;
  tentarDeNovo: () => void;
}

/**
 * Carga da Agenda: as três fontes (compromissos, eventos pessoais e atualizações), as agendas pessoais, o resumo do Ano, a
 * equipe do filtro e o contador de atrasadas. Cada busca só sai com a permissão dela e com a agenda visível; sem
 * `AGENDA_LER` nada vai a `/agenda*`. O Ano não baixa as listas: só o resumo e as atualizações do ano.
 *
 * Sem piscar (21/12): Dia, Semana e Mês usam a mesma janela, a grade do mês (`janelaDaBusca`), guardada no cache da sessão
 * (só em memória); trocar entre elas não busca nada. Com a tela pronta, a janela anterior, a próxima e o ano ficam
 * carregados, para as setas e o Ano serem imediatos. O guardado que venceu aparece e é revalidado por trás.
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

  const lidas = f.preferenciasLidas;
  const chaveDasSituacoes = f.situacoes.join(',');
  // Cada fonte: a chave do recorte e a busca dele (a mesma para a janela aberta e para as vizinhas).
  const compromissosDe = (j: PeriodoDoCalendario) => [`${CACHE}c:${j.de}:${j.ate}:${responsavel ?? ''}:${chaveDasSituacoes}`,
    () => listarCompromissos({ ...j, responsavel, situacoes: f.situacoes })] as const;
  const eventosDe = (j: PeriodoDoCalendario) => [`${CACHE}e:${j.de}:${j.ate}:${idsDasAgendas}`, () => listarEventos({ ...j, agendas: escolha.ids })] as const;
  // Atualizações do período (D14/D19): "Meus" vai como `meus`; um membro, como `responsavel`.
  const atualizacoesDe = (j: PeriodoDoCalendario) => [`${CACHE}a:${j.de}:${j.ate}:${f.meus}:${f.membro ?? ''}`,
    () => listarAtualizacoes('PROXIMAS', f.meus, { responsavel: f.membro, ...j })] as const;
  const resumoDe = (j: PeriodoDoCalendario) => [`${CACHE}r:${j.de}:${responsavel ?? ''}:${chaveDasSituacoes}:${idsDasAgendas}`,
    async () => (await resumoDaAgenda({ ...j, responsavel, situacoes: f.situacoes, agendas: escolha.ids })).dias] as const;

  const buscaCompromissos = lidas && verCompromissos;
  // Eventos só depois de saber as agendas (sem nenhuma, ou todas escondidas, não pede).
  const buscaEventos = lidas && permissoes.agenda && agendasLidas && !escolha.semEventos;
  const buscaAtualizacoes = lidas && verAtualizacoes;
  // Ano: o resumo por dia (compromissos e eventos, só contagens). Com a leitura das agendas falhando, vai sem os eventos.
  const buscaResumo = lidas && permissoes.agenda && (agendasLidas || !!agendas.erro);

  const [chaveC, buscarC] = compromissosDe(janela);
  const [chaveE, buscarE] = eventosDe(janela);
  const [chaveA, buscarA] = atualizacoesDe(janela);
  const [chaveR, buscarR] = resumoDe(janela);
  const chaveCompromissos = buscaCompromissos && !ano ? chaveC : null;
  const chaveEventos = buscaEventos && !ano ? chaveE : null;
  const chaveAtualizacoes = buscaAtualizacoes ? chaveA : null;
  const chaveResumo = buscaResumo && ano ? chaveR : null;
  const compromissos = useCarregarDaSessao(chaveCompromissos, buscarC);
  const eventos = useCarregarDaSessao(chaveEventos, buscarE);
  const atualizacoes = useCarregarDaSessao(chaveAtualizacoes, buscarA);
  const resumo = useCarregarDaSessao(chaveResumo, buscarR);

  const equipe = useCarregar(permissoes.equipe && (permissoes.agenda || permissoes.atualizacoes) ? 'agenda-equipe' : null, () => responsaveisEquipe());
  const painel = useCarregar(permissoes.atualizacoes && permissoes.painel && !f.membro ? `agenda-painel:${f.meus}` : null, () => painelTreinador(f.meus));

  // Só os dados da chave atual: enquanto o novo recorte chega, nada do anterior aparece como se fosse dele.
  const listaCompromissos = !lidas ? undefined : !verCompromissos || ano ? NADA : doRecorte(chaveCompromissos, compromissos);
  const listaAtualizacoes: AtualizacaoDaLista[] | undefined = !lidas ? undefined : !verAtualizacoes ? NADA : doRecorte(chaveAtualizacoes, atualizacoes);
  const listaEventos = !permissoes.agenda || ano ? NADA : !lidas ? undefined
    : agendas.erro || (agendasLidas && escolha.semEventos) ? NADA : doRecorte(chaveEventos, eventos);
  const diasDoResumo = !permissoes.agenda ? NADA : doRecorte(chaveResumo, resumo);

  // A janela buscada é maior que o Dia e a Semana: a tela recebe só o que toca o período aberto.
  const itens: ItemDoCalendario[] | undefined = useMemo(() => (listaCompromissos && listaEventos && listaAtualizacoes
    ? itensDoPeriodo(mesclarItens({ compromissos: listaCompromissos, eventos: listaEventos, atualizacoes: listaAtualizacoes, agendas: pessoais ?? [], ocultas }), de, ate)
    : undefined), [listaCompromissos, listaEventos, listaAtualizacoes, pessoais, ocultas, de, ate]);
  const semData = useMemo(() => (listaAtualizacoes ? atualizacoesSemData(listaAtualizacoes) : NADA), [listaAtualizacoes]);
  const contagem: Map<string, ContagemDoDia> | undefined = ano && diasDoResumo && listaAtualizacoes
    ? contagemDoAno(diasDoResumo, listaAtualizacoes, { ocultas, semEventos: escolha.semEventos }) : undefined;

  const painelDeAgendas: AgendaDoPainel[] = useMemo(() => agendasDoPainel(pessoais ?? [], ocultas,
    { compromissos: permissoes.agenda, atualizacoes: permissoes.atualizacoes }), [pessoais, ocultas, permissoes.agenda, permissoes.atualizacoes]);

  const possiveis: (ErroDaFonte | null)[] = [
    agendas.erro ? { chave: 'agendas', erro: agendas.erro, tentarDeNovo: agendas.recarregar } : null,
    compromissos.erro ? { chave: 'compromissos', erro: compromissos.erro, tentarDeNovo: compromissos.recarregar } : null,
    eventos.erro ? { chave: 'eventos', erro: eventos.erro, tentarDeNovo: eventos.recarregar } : null,
    atualizacoes.erro ? { chave: 'atualizacoes', erro: atualizacoes.erro, tentarDeNovo: atualizacoes.recarregar } : null,
    resumo.erro ? { chave: 'resumo', erro: resumo.erro, tentarDeNovo: resumo.recarregar } : null,
  ];
  const erros = possiveis.filter((e): e is ErroDaFonte => e !== null);

  const pronto = ano ? contagem !== undefined : itens !== undefined;
  // Com erro numa fonte, o que chegou das outras ainda aparece (a fonte que falhou fica vazia, com a mensagem acima).
  const comFalha = erros.length > 0;
  const itensMostrados = itens ?? (comFalha ? itensDoPeriodo(mesclarItens({
    compromissos: listaCompromissos ?? [], eventos: listaEventos ?? [], atualizacoes: listaAtualizacoes ?? [], agendas: pessoais ?? [], ocultas,
  }), de, ate) : undefined);
  const contagemMostrada = contagem ?? (ano && comFalha ? contagemDoAno(diasDoResumo ?? [], listaAtualizacoes ?? [], { ocultas, semEventos: escolha.semEventos }) : undefined);

  // O que fica carregado por trás: a janela anterior e a próxima (as setas) e, fora do Ano, o ano da data (trocar para o Ano).
  const vizinhas: Consulta[] = [
    ...janelasVizinhas(f.visao, f.data).flatMap((j) => [
      ...(ano ? (buscaResumo ? [resumoDe(j)] : []) : [...(buscaCompromissos ? [compromissosDe(j)] : []), ...(buscaEventos ? [eventosDe(j)] : [])]),
      ...(buscaAtualizacoes ? [atualizacoesDe(j)] : []),
    ]),
    ...(ano ? [] : [janelaDaBusca('ano', f.data)].flatMap((j) => [...(buscaResumo ? [resumoDe(j)] : []), ...(buscaAtualizacoes ? [atualizacoesDe(j)] : [])])),
  ];
  const vizinhasAtuais = useRef(vizinhas);
  useEffect(() => { vizinhasAtuais.current = vizinhas; });
  const carregarVizinhas = useCallback(() => { for (const [chave, buscar] of vizinhasAtuais.current) preCarregar(chave, buscar); }, []);
  const chavesVizinhas = vizinhas.map(([chave]) => chave).join('|');
  const calmo = pronto && !comFalha;
  useEffect(() => { if (calmo) carregarVizinhas(); }, [calmo, chavesVizinhas, carregarVizinhas]);

  const { recarregar: recAgendas } = agendas;
  const { recarregar: recCompromissos } = compromissos;
  const { recarregar: recEventos } = eventos;
  const { recarregar: recAtualizacoes } = atualizacoes;
  const { recarregar: recResumo } = resumo;
  const { recarregar: recPainel } = painel;
  // Uma mudança pode cair em qualquer janela (série, outro mês): as guardadas da fonte saem, a aberta segue na tela até a
  // resposta nova e as vizinhas voltam a ser carregadas.
  const recarregarFontes = useCallback((fontes: readonly string[], recarregar: readonly (() => void)[]) => {
    fontes.forEach((fonte) => esquecerDaSessao(`${CACHE}${fonte}:`));
    recarregar.forEach((r) => r());
    carregarVizinhas();
  }, [carregarVizinhas]);
  const recarregarCompromissos = useCallback(() => recarregarFontes(['c', 'r'], [recCompromissos, recResumo]), [recarregarFontes, recCompromissos, recResumo]);
  const recarregarEventos = useCallback(() => recarregarFontes(['e', 'r'], [recEventos, recResumo]), [recarregarFontes, recEventos, recResumo]);
  const recarregarTudo = useCallback(() => {
    recarregarFontes(['c', 'e', 'a', 'r'], [recAgendas, recCompromissos, recEventos, recAtualizacoes, recResumo, recPainel]);
  }, [recarregarFontes, recAgendas, recCompromissos, recEventos, recAtualizacoes, recResumo, recPainel]);

  return {
    de, ate, responsavel, pronto,
    itens: itensMostrados,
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
    recarregarTudo,
    recarregarAgendas: recAgendas,
    recarregarCompromissos,
    recarregarEventos,
  };
}
