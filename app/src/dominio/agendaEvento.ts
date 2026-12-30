import type {
  AgendaPessoal, AgendaPessoalRequest, AlvoDoEvento, ChaveDaCorDaAgenda, CorDaAgenda, CruzamentoDeEvento, CruzamentoRequest, DiaDaSemana, EscopoDaSerie,
  EventoDetalhe, EventoRequest, OcorrenciaDeEvento, RepeticaoDeEvento, TipoDeRepeticaoDeEvento,
} from '../api/agendaTipos';
import { CHAVES_DA_AGENDA } from '../tema/tokens';
import { conferirLembretes, LEMBRETES_PADRAO, type LinhaDeLembrete, linhasDosMinutos } from './antecedenciaDoLembrete';
import { DIAS_DA_SEMANA, DIAS_NO_TEXTO, diaDaSemanaDaData, horaValida, juntarComE } from './agendaPresencial';
import { ehHex, hexDaTag, primeiraCorLivreDe } from './corDaTag';
import { dataSemAnoCorrente } from './datasRelativas';
import { dataNaFaixa, mensagemDaFaixa } from './datasValidas';
import { dataDaTela, dataParaTela, diaDaSemanaIso, somarDias } from './formatos';

// Início–fim e rótulos da repetição são os mesmos do compromisso (o evento passa `LIMITES_DO_EVENTO` nos limites de duração e
// `FormularioDaRepeticaoDoEvento` em `rotuloDaRepeticaoAtual`: só `tipo` e `dias` importam).
export {
  AJUDA_DIAS_UTEIS, OPCOES_DE_DIA_DA_SEMANA, OPCOES_DE_REPETICAO, alternarDiaDaRepeticao, mascaraHora, horaValida,
  PERSONALIZAR_REPETICAO, duracaoEntre, erroDoFim, fimDaHora, horaDosMinutos, inicioMudou, minutosDaHora, opcoesDaRepeticao, opcoesDoFim,
  opcoesDoInicio, rotuloDaRepeticaoAtual, terminaNoDiaSeguinte, horaDigitada, opcaoDigitadaDoInicio, opcaoDigitadaDoFim,
} from './agendaPresencial';

/**
 * Regras do formulário do evento pessoal (sem aluno) e das agendas pessoais, espelho de `EventoAgendaService`,
 * `RecorrenciaDeEvento` e `AgendaPessoalService` da API (a regra é a mesma; quem decide é a API, e
 * `agendaCalendarioParidade.test.ts` confere as constantes). Nada aqui expande a repetição: isso é da API.
 */

// ---- Limites ----

export const LIMITES_DO_EVENTO = {
  titulo: 120, local: 120, descricao: 1000, duracaoMinima: 5, duracaoMaxima: 1440, vezesMinimo: 2, vezesMaximo: 999,
  eventos: 1000, anoMinimo: 2000, anoMaximo: 2100,
} as const;
export const LIMITES_DA_AGENDA = { nome: 40, agendas: 20 } as const;

/** Duração sugerida num evento novo com horário. */
export const DURACAO_PADRAO_DO_EVENTO = 60;

/** Aviso fixo do formulário (P6): só orienta, nunca bloqueia nem confere o texto. */
export const PRIVACIDADE_DO_EVENTO = 'Só você vê. Evite nome de aluno e dado de saúde: isto não faz parte do cadastro do aluno.';

/** A agenda que o app cria quando a pessoa ainda não tem nenhuma. */
export const NOME_DA_AGENDA_PADRAO = 'Pessoal';
export const COR_DA_AGENDA_PADRAO: ChaveDaCorDaAgenda = 'AZUL';

/** O nome de cada cor da paleta, para a cor nunca ser só cor (o leitor de tela e quem não distingue o tom leem o nome). */
export const ROTULOS_DAS_CORES_DA_AGENDA: Record<ChaveDaCorDaAgenda, string> = {
  AZUL: 'Azul', INDIGO: 'Índigo', VIOLETA: 'Violeta', MAGENTA: 'Magenta', TURQUESA: 'Turquesa', ARDOSIA: 'Ardósia', TERRA: 'Terra', OLIVA: 'Oliva',
};

/** As prontas do seletor de cor, na ordem da paleta. */
export const CORES_PRONTAS_DA_AGENDA = CHAVES_DA_AGENDA.map((valor) => ({ valor, rotulo: ROTULOS_DAS_CORES_DA_AGENDA[valor] }));

/** "Azul" ou "Personalizada #12AB34". */
export const nomeDaCorDaAgenda = (cor: CorDaAgenda): string => (ehHex(cor) ? `Personalizada ${hexDaTag(cor)}` : ROTULOS_DAS_CORES_DA_AGENDA[cor]);

/** Cor de uma agenda nova: a primeira pronta que nenhuma outra agenda usa (nem as fixas do painel); todas em uso, a menos usada. */
export const corInicialDaAgenda = (agendas: readonly { cor: CorDaAgenda }[]): ChaveDaCorDaAgenda =>
  primeiraCorLivreDe(CHAVES_DA_AGENDA, agendas.map((a) => a.cor));

// ---- Repetição ----

/** A repetição como o formulário a guarda (texto digitado). O fim é opcional: `NUNCA` não manda `ate` nem `vezes`. */
export interface FormularioDaRepeticaoDoEvento {
  tipo: TipoDeRepeticaoDeEvento;
  /** Só no semanal. */
  dias: DiaDaSemana[];
  fim: 'NUNCA' | 'DATA' | 'VEZES';
  /** DD/MM/AAAA, quando `fim` é `DATA`. */
  ate: string;
  /** Quando `fim` é `VEZES`. */
  vezes: string;
}

export const SEM_REPETICAO_DO_EVENTO: FormularioDaRepeticaoDoEvento = { tipo: 'NENHUMA', dias: [], fim: 'NUNCA', ate: '', vezes: '' };

export type CampoDaRepeticaoDoEvento = 'tipo' | 'dias' | 'fim' | 'ate' | 'vezes';
export type ErrosDaRepeticaoDoEvento = Partial<Record<CampoDaRepeticaoDoEvento, string>>;

const ehFimDeSemana = (iso: string) => diaDaSemanaIso(iso) >= 6;

/** Trocar o tipo: "Toda semana" já nasce com o dia da semana da data marcado; os outros tipos não guardam dias. */
export function trocarTipoDaRepeticaoDoEvento(r: FormularioDaRepeticaoDoEvento, tipo: TipoDeRepeticaoDeEvento, dataDoFormulario: string):
  FormularioDaRepeticaoDoEvento {
  if (tipo !== 'SEMANAL') return { ...r, tipo, dias: [] };
  const data = dataDaTela(dataDoFormulario);
  return { ...r, tipo, dias: r.dias.length ? r.dias : data ? [diaDaSemanaDaData(data)] : [] };
}

/**
 * O primeiro dia da regra a partir da data do evento (espelho de `RecorrenciaDeEvento.primeira`): o próprio dia, salvo no
 * semanal (o primeiro dos dias escolhidos, a partir dela) e nos dias úteis (sábado e domingo começam na segunda).
 */
export function primeiroDiaDaRegra(data: string, tipo: TipoDeRepeticaoDeEvento, dias: readonly DiaDaSemana[]): string {
  if (tipo === 'SEMANAL' && dias.length > 0 && !dias.includes(diaDaSemanaDaData(data))) {
    let proximo = somarDias(data, 1);
    while (!dias.includes(diaDaSemanaDaData(proximo))) proximo = somarDias(proximo, 1);
    return proximo;
  }
  if (tipo === 'DIAS_UTEIS' && ehFimDeSemana(data)) {
    let proximo = somarDias(data, 1);
    while (ehFimDeSemana(proximo)) proximo = somarDias(proximo, 1);
    return proximo;
  }
  return data;
}

/** "O primeiro evento será em 02/11." quando a regra começa depois da data escolhida; senão `null`. */
export function avisoDoPrimeiroDia(data: string, tipo: TipoDeRepeticaoDeEvento, dias: readonly DiaDaSemana[], hoje: string): string | null {
  const primeiro = primeiroDiaDaRegra(data, tipo, dias);
  return primeiro === data ? null : `O primeiro evento será em ${dataSemAnoCorrente(primeiro, hoje)}.`;
}

/**
 * A repetição do formulário em `RepeticaoDeEvento`, conferida como a API (`RecorrenciaDeEvento.validar`). `primeira` é a data
 * do evento (AAAA-MM-DD); sem ela só confere o que dá. `NENHUMA` devolve `repeticao: null`.
 */
export function repeticaoDoEvento(f: FormularioDaRepeticaoDoEvento, primeira: string | null):
  { erros: ErrosDaRepeticaoDoEvento; repeticao: RepeticaoDeEvento | null } {
  if (f.tipo === 'NENHUMA') return { erros: {}, repeticao: null };
  const erros: ErrosDaRepeticaoDoEvento = {};
  const dias = DIAS_DA_SEMANA.filter((d) => f.dias.includes(d));
  if (f.tipo === 'SEMANAL' && dias.length === 0) erros.dias = 'Escolha os dias da semana.';
  const repeticao: RepeticaoDeEvento = { tipo: f.tipo };
  if (f.tipo === 'SEMANAL') repeticao.diasDaSemana = dias;
  let ate: string | null = null;
  if (f.fim === 'DATA') {
    const data = dataDaTela(f.ate);
    if (data === null) erros.ate = 'Informe a data final.';
    else if (data === undefined) erros.ate = 'Data final inválida.';
    else if (!dataNaFaixa(data, 'PLANEJAMENTO')) erros.ate = mensagemDaFaixa('Última data da repetição', 'PLANEJAMENTO');
    else { ate = data; repeticao.ate = data; }
  } else if (f.fim === 'VEZES') {
    const texto = f.vezes.trim();
    const vezes = /^\d+$/.test(texto) ? Number(texto) : NaN;
    if (!texto) erros.vezes = 'Informe quantas vezes.';
    else if (!Number.isInteger(vezes)) erros.vezes = 'Use só números.';
    else if (vezes < LIMITES_DO_EVENTO.vezesMinimo || vezes > LIMITES_DO_EVENTO.vezesMaximo) {
      erros.vezes = `O número de vezes precisa ser de ${LIMITES_DO_EVENTO.vezesMinimo} a ${LIMITES_DO_EVENTO.vezesMaximo}.`;
    } else repeticao.vezes = vezes;
  }
  if (ate && primeira && ate < primeiroDiaDaRegra(primeira, f.tipo, dias)) erros.ate = 'A data final não pode ser antes do primeiro dia do evento.';
  return Object.keys(erros).length ? { erros, repeticao: null } : { erros, repeticao };
}

/**
 * A repetição gravada por extenso, para o detalhe do evento: "Não se repete", "Toda semana: segunda e quarta, até 30/11",
 * "Todo dia, 10 vezes", "Dias úteis (segunda a sexta), sem fim".
 */
export function textoDaRepeticaoDoEvento(r: RepeticaoDeEvento | null | undefined, hoje: string): string {
  if (!r || r.tipo === 'NENHUMA') return 'Não se repete';
  const base: Record<Exclude<TipoDeRepeticaoDeEvento, 'NENHUMA'>, string> = {
    DIARIA: 'Todo dia', DIAS_UTEIS: 'Dias úteis (segunda a sexta)', SEMANAL: 'Toda semana', MENSAL: 'Todo mês', ANUAL: 'Todo ano',
  };
  const dias = r.tipo === 'SEMANAL' ? DIAS_DA_SEMANA.filter((d) => r.diasDaSemana?.includes(d)).map((d) => DIAS_NO_TEXTO[d]) : [];
  const inicio = dias.length ? `${base[r.tipo]}: ${juntarComE(dias)}` : base[r.tipo];
  if (r.ate) return `${inicio}, até ${dataSemAnoCorrente(r.ate, hoje)}`;
  if (r.vezes != null) return `${inicio}, ${r.vezes} vezes`;
  return `${inicio}, sem fim`;
}

// ---- Escopo de série ----

interface RestricoesDoEscopoDoEvento {
  /** A data do formulário é outra que a da ocorrência: só vale em `ESTA` (400 `DATA_SO_NESTA_OCORRENCIA`). */
  mudouData?: boolean;
  /** A agenda do formulário é outra: só vale para a série toda (400 `AGENDA_SO_NA_SERIE_TODA`). */
  mudouAgenda?: boolean;
}

/**
 * Os escopos que a API aceita para alterar: evento avulso, só `ESTA` (senão `EVENTO_SEM_SERIE`); numa série, os três, menos
 * as restrições acima. Lista vazia = mudou a data e a agenda de uma vez numa série: a tela pede uma mudança por vez.
 */
export function escoposDoEvento(serie: boolean, restricoes: RestricoesDoEscopoDoEvento = {}): EscopoDaSerie[] {
  if (!serie) return ['ESTA'];
  if (restricoes.mudouData && restricoes.mudouAgenda) return [];
  if (restricoes.mudouData) return ['ESTA'];
  if (restricoes.mudouAgenda) return ['TODAS'];
  return ['ESTA', 'SEGUINTES', 'TODAS'];
}

/** Os escopos de excluir: todos numa série; só `ESTA` no avulso. */
export const escoposParaExcluirEvento = (serie: boolean): EscopoDaSerie[] => (serie ? ['ESTA', 'SEGUINTES', 'TODAS'] : ['ESTA']);

/** O que cada escopo alcança, para a pergunta "só este, este e os próximos ou todos". `data` é a da ocorrência aberta. */
export function explicacaoDoEscopoDoEvento(escopo: EscopoDaSerie, data: string, hoje: string): string {
  if (escopo === 'ESTA') return `Só o evento de ${dataSemAnoCorrente(data, hoje)}. A repetição da série não muda por aqui.`;
  if (escopo === 'SEGUINTES') return `O de ${dataSemAnoCorrente(data, hoje)} e todos os próximos. Os anteriores não mudam.`;
  return 'Todos os eventos da série, inclusive os que já passaram.';
}

/** Texto do painel de confirmar a exclusão. */
export function textoDeExcluirEvento(escopo: EscopoDaSerie, serie: boolean): string {
  if (!serie) return 'Excluir este evento? Não dá para desfazer.';
  if (escopo === 'ESTA') return 'Excluir só este evento? Os outros da série continuam.';
  if (escopo === 'SEGUINTES') return 'Excluir este evento e os próximos? Os anteriores continuam.';
  return 'Excluir a série inteira? Não dá para desfazer.';
}

/**
 * O `escopo` e a `ocorrencia` dos pedidos de alterar e excluir. Avulso: nada (a API assume `ESTA`). Série: `ESTA` e
 * `SEGUINTES` levam o `dataOriginal` da ocorrência aberta; `TODAS` não precisa dela (usa o primeiro dia da regra).
 */
export function alvoDoEvento(serie: boolean, escopo: EscopoDaSerie, ocorrencia: string | null): AlvoDoEvento {
  if (!serie) return {};
  if (escopo === 'TODAS') return { escopo };
  return { escopo, ocorrencia };
}

// ---- Formulário ----

export interface FormularioDoEvento {
  agendaId: string;
  titulo: string;
  local: string;
  descricao: string;
  /** DD/MM/AAAA, como no `CampoData`. */
  data: string;
  diaInteiro: boolean;
  /** HH:MM digitado. */
  hora: string;
  duracao: string;
  repeticao: FormularioDaRepeticaoDoEvento;
  /** As notificações (0 a 5), como as do compromisso; o evento novo sugere 30 min, o antigo sem lembrete fica vazio. */
  lembretes: LinhaDeLembrete[];
}

export type ErrosDoEvento = Partial<Record<keyof FormularioDoEvento, string>>;

/** Evento novo; `hora` já preenchida quando a pessoa tocou num horário da grade. */
export function formularioDeEventoNovo(agendaId: string, data: string, hora = ''): FormularioDoEvento {
  return {
    agendaId, titulo: '', local: '', descricao: '', data: dataParaTela(data), diaInteiro: false, hora, duracao: String(DURACAO_PADRAO_DO_EVENTO),
    repeticao: { ...SEM_REPETICAO_DO_EVENTO, dias: [] }, lembretes: linhasDosMinutos(LEMBRETES_PADRAO),
  };
}

const minutosEntre = (inicio: string, fim: string) => Math.round((Date.parse(fim) - Date.parse(inicio)) / 60_000);

/**
 * O formulário de um evento já gravado. Mostra a ocorrência aberta (com a exceção aplicada: data, hora, título) e a regra de
 * repetição; sem ocorrência (a aberta foi cancelada), a regra.
 */
export function formularioDoEvento(e: EventoDetalhe,ocorrencia: OcorrenciaDeEvento | null = e.ocorrencia): FormularioDoEvento {
  const o = ocorrencia;
  const r = e.repeticao;
  const duracao = o && !o.diaInteiro ? minutosEntre(o.inicio, o.fim) : e.duracaoMinutos;
  return {
    agendaId: o?.agendaId ?? e.agendaId,
    titulo: o?.titulo ?? e.titulo,
    local: (o ? o.local : e.local) ?? '',
    descricao: (o ? o.descricao : e.descricao) ?? '',
    data: dataParaTela(o?.data ?? e.data),
    diaInteiro: o?.diaInteiro ?? e.diaInteiro,
    hora: o?.hora ?? e.hora ?? '',
    duracao: duracao != null ? String(duracao) : String(DURACAO_PADRAO_DO_EVENTO),
    repeticao: !r || r.tipo === 'NENHUMA' ? { ...SEM_REPETICAO_DO_EVENTO, dias: [] } : {
      tipo: r.tipo,
      dias: DIAS_DA_SEMANA.filter((d) => r.diasDaSemana?.includes(d)),
      fim: r.ate ? 'DATA' : r.vezes != null ? 'VEZES' : 'NUNCA',
      ate: dataParaTela(r.ate ?? null),
      vezes: r.vezes != null ? String(r.vezes) : '',
    },
    lembretes: linhasDosMinutos(e.lembretesMinutos),
  };
}

/** O evento tem regra de repetição? (O detalhe traz `repeticao` nula no avulso.) */
export const ehSerieDeEventos = (e: Pick<EventoDetalhe, 'repeticao'>): boolean => !!e.repeticao && e.repeticao.tipo !== 'NENHUMA';

/** A data do formulário é outra que a da ocorrência aberta (numa série, só vale para `ESTA`). */
export const mudouADataDoEvento = (f: Pick<FormularioDoEvento, 'data'>, o: Pick<OcorrenciaDeEvento, 'data'>): boolean => dataDaTela(f.data) !== o.data;

export const mudouAAgendaDoEvento = (f: Pick<FormularioDoEvento, 'agendaId'>, e: Pick<EventoDetalhe, 'agendaId'>): boolean => f.agendaId !== e.agendaId;

export interface OpcoesDoPedidoDoEvento {
  /** Presente = alterar (PUT); ausente = criar. */
  versao?: number;
  /**
   * Alterar numa série. `ocorrencia` é o `dataOriginal` da aberta e `primeiroDia` o primeiro dia da regra. A `data` do corpo
   * não é a do formulário em `SEGUINTES` (vale a ocorrência) nem em `TODAS` (vale o primeiro dia): a API exige. Em `ESTA` a
   * repetição não vai (a API a ignora). Ausente = evento novo ou avulso.
   */
  serie?: { escopo: EscopoDaSerie; ocorrencia: string | null; primeiroDia: string };
}

/** Confere o formulário e monta o pedido. Hora e duração só no evento com horário; título, local e descrição aparados. */
export function pedidoDoEvento(f: FormularioDoEvento, opcoes: OpcoesDoPedidoDoEvento = {}):
  { erros: ErrosDoEvento; errosDaRepeticao: ErrosDaRepeticaoDoEvento; errosDosLembretes: Record<string, string>; pedido: EventoRequest | null } {
  const erros: ErrosDoEvento = {};
  if (!f.agendaId) erros.agendaId = 'Escolha a agenda.';
  const titulo = f.titulo.trim();
  if (!titulo) erros.titulo = 'Informe o título.';
  else if (titulo.length > LIMITES_DO_EVENTO.titulo) erros.titulo = `Use até ${LIMITES_DO_EVENTO.titulo} caracteres.`;
  const local = f.local.trim();
  if (local.length > LIMITES_DO_EVENTO.local) erros.local = `Use até ${LIMITES_DO_EVENTO.local} caracteres.`;
  const descricao = f.descricao.trim();
  if (descricao.length > LIMITES_DO_EVENTO.descricao) erros.descricao = `Use até ${LIMITES_DO_EVENTO.descricao} caracteres.`;
  const dataDoFormulario = dataDaTela(f.data);
  if (!dataDoFormulario) erros.data = dataDoFormulario === null ? 'Informe a data.' : 'Data inválida.';
  else if (!dataNaFaixa(dataDoFormulario, 'PLANEJAMENTO')) erros.data = mensagemDaFaixa('Data do evento', 'PLANEJAMENTO');
  let hora: string | null = null;
  let duracaoMinutos: number | null = null;
  if (!f.diaInteiro) {
    hora = f.hora.trim();
    if (!hora) erros.hora = 'Informe a hora.';
    else if (!horaValida(hora)) erros.hora = 'Use HH:MM, de 00:00 a 23:59.';
    const duracao = /^\d+$/.test(f.duracao.trim()) ? Number(f.duracao.trim()) : NaN;
    if (!Number.isInteger(duracao) || duracao < LIMITES_DO_EVENTO.duracaoMinima || duracao > LIMITES_DO_EVENTO.duracaoMaxima) {
      erros.duracao = `De ${LIMITES_DO_EVENTO.duracaoMinima} a ${LIMITES_DO_EVENTO.duracaoMaxima} minutos.`;
    } else duracaoMinutos = duracao;
  }
  const serie = opcoes.serie;
  let data = dataDoFormulario || null;
  if (serie?.escopo === 'SEGUINTES') {
    data = serie.ocorrencia;
    if (!data) erros.data = 'Abra o evento pela agenda para alterar este e os próximos.';
  } else if (serie?.escopo === 'TODAS') data = serie.primeiroDia;
  const semRepeticao = serie?.escopo === 'ESTA';
  const rep = semRepeticao ? { erros: {} as ErrosDaRepeticaoDoEvento, repeticao: null } : repeticaoDoEvento(f.repeticao, data);
  if (Object.keys(rep.erros).length) erros.repeticao = 'Confira a repetição.';
  const lembretes = conferirLembretes(f.lembretes);
  if (lembretes.lista) erros.lembretes = lembretes.lista;
  const errosDosLembretes = lembretes.porLinha;
  if (Object.keys(erros).length || !data || !lembretes.minutos) return { erros, errosDaRepeticao: rep.erros, errosDosLembretes, pedido: null };
  return {
    erros,
    errosDaRepeticao: rep.erros,
    errosDosLembretes,
    pedido: {
      agendaId: f.agendaId, titulo, local: local || null, descricao: descricao || null, data, diaInteiro: f.diaInteiro, hora, duracaoMinutos,
      repeticao: rep.repeticao, lembretesMinutos: lembretes.minutos, ...(opcoes.versao !== undefined ? { versao: opcoes.versao } : {}),
    },
  };
}

// ---- Aviso de cruzamento (P5) ----

/**
 * A pergunta do aviso "cruza com outro evento seu?" (`POST /agenda/eventos/cruzamentos`): os mesmos horário e repetição do
 * salvar, conferidos pelas mesmas regras do `pedidoDoEvento`. Título, local, descrição e agenda não vão nem contam (o aviso
 * aparece antes de o título ser digitado). Sem pergunta (`null`) com o horário ou a repetição incompletos e no dia inteiro
 * (a API responderia zero). `eventoId`, na edição, para o evento não cruzar consigo.
 */
export function pedidoDeCruzamento(f: FormularioDoEvento, eventoId: string | null = null): CruzamentoRequest | null {
  if (f.diaInteiro) return null;
  const { pedido } = pedidoDoEvento({ ...f, agendaId: 'aviso', titulo: 'aviso', local: '', descricao: '' });
  if (!pedido) return null;
  return {
    eventoId, data: pedido.data, diaInteiro: pedido.diaInteiro, hora: pedido.hora, duracaoMinutos: pedido.duracaoMinutos,
    repeticao: pedido.repeticao,
  };
}

const DATAS_NO_AVISO = 5;

/**
 * O aviso de cruzamento, só aviso (nunca impede salvar): "Cruza com 3 horários: 26/10, 27/10 e 28/10. Dá para salvar mesmo
 * assim." Mais horários que datas na resposta: "… e mais 7"; `incompleto` (a API parou num teto): "pode haver mais" e
 * "… e outros". Datas no formato curto da Agenda (o ano só fora do corrente). Zero: nenhum aviso. Nunca traz texto do outro evento.
 */
export function textoDoCruzamento(r: CruzamentoDeEvento | null | undefined, hoje: string): string | null {
  if (!r || r.quantidade <= 0) return null;
  const n = r.quantidade;
  const cabeca = `Cruza com ${n} ${n === 1 ? 'horário' : 'horários'}${r.incompleto ? ', pode haver mais' : ''}`;
  const fim = 'Dá para salvar mesmo assim.';
  const datas = r.datas.slice(0, DATAS_NO_AVISO).map((d) => dataSemAnoCorrente(d, hoje));
  if (datas.length === 0) return `${cabeca}. ${fim}`;
  const resto = n - datas.length;
  const lista = r.incompleto ? `${datas.join(', ')} e outros`
    : resto > 0 ? `${datas.join(', ')} e mais ${resto}`
      : datas.length === 1 ? datas[0] : `${datas.slice(0, -1).join(', ')} e ${datas[datas.length - 1]}`;
  return `${cabeca}: ${lista}. ${fim}`;
}

// ---- Agendas pessoais ----

const chaveDoNome = (nome: string) => nome.trim().toLowerCase();

/** A agenda que o formulário traz marcada: a escolhida (se ainda existe), senão "Pessoal", senão a primeira; sem agenda, nenhuma. */
export function agendaDoFormulario(agendas: readonly AgendaPessoal[], escolhida?: string | null): AgendaPessoal | null {
  return agendas.find((a) => a.id === escolhida) ?? agendas.find((a) => chaveDoNome(a.nome) === chaveDoNome(NOME_DA_AGENDA_PADRAO)) ?? agendas[0] ?? null;
}

interface ApiDeAgendas {
  criar(corpo: AgendaPessoalRequest): Promise<AgendaPessoal>;
  listar(): Promise<AgendaPessoal[]>;
}

/**
 * Quem ainda não tem agenda ganha a "Pessoal" (azul) ao salvar o primeiro evento: a API não cria sozinha. Relê a lista antes
 * (nome repetido só avisa, 22/12): se outra aba já criou uma agenda, usa essa; qualquer erro sobe.
 */
export async function garantirAgendaPadrao(api: ApiDeAgendas): Promise<AgendaPessoal> {
  return agendaDoFormulario(await api.listar()) ?? api.criar({ nome: NOME_DA_AGENDA_PADRAO, cor: COR_DA_AGENDA_PADRAO });
}

/** Outra agenda com o mesmo nome (sem diferenciar maiúsculas): o formulário só avisa, não bloqueia (22/12). */
export function avisoDeNomeRepetido(nome: string, existentes: readonly AgendaPessoal[], idEditada?: string): string | null {
  const chave = chaveDoNome(nome);
  return chave && existentes.some((a) => a.id !== idEditada && chaveDoNome(a.nome) === chave)
    ? NOME_REPETIDO : null;
}

/** O contador do nome só aparece quando faltam poucos caracteres (32 de 40). */
export const contadorDoNomeDaAgenda = (nome: string): string | undefined =>
  (nome.length >= LIMITES_DA_AGENDA.nome * 0.8 ? `${nome.length}/${LIMITES_DA_AGENDA.nome}` : undefined);

const NOME_REPETIDO = 'Você já tem uma agenda com esse nome.';
const COR_INVALIDA = 'Escolha uma cor da lista ou use um código como #2B6CD0.';

export interface ErrosDaAgenda { nome?: string; cor?: string; geral?: string }

/**
 * Confere nome e cor da agenda pessoal (nome de 1 a 40 caracteres, uma das 8 cores ou `#RRGGBB`, no máximo 20 agendas; nome
 * repetido só avisa, `avisoDeNomeRepetido`) e monta o pedido. `id` e `versao` presentes = renomear ou recolorir; ausentes = criar.
 */
export function pedidoDaAgenda(nome: string, cor: string, existentes: readonly AgendaPessoal[], editando?: { id: string; versao: number }):
  { erros: ErrosDaAgenda; pedido: AgendaPessoalRequest | null } {
  const erros: ErrosDaAgenda = {};
  const limpo = nome.trim();
  if (!limpo) erros.nome = 'Informe o nome da agenda.';
  else if (limpo.length > LIMITES_DA_AGENDA.nome) erros.nome = `Use até ${LIMITES_DA_AGENDA.nome} caracteres.`;
  const daPaleta = CHAVES_DA_AGENDA.find((c) => c === cor);
  const corValida = daPaleta ?? (ehHex(cor) ? hexDaTag(cor) : null);
  if (!corValida) erros.cor = COR_INVALIDA;
  if (!editando && existentes.length >= LIMITES_DA_AGENDA.agendas) {
    erros.geral = `Você já tem ${LIMITES_DA_AGENDA.agendas} agendas. Apague uma para criar outra.`;
  }
  if (Object.keys(erros).length || !corValida) return { erros, pedido: null };
  return { erros, pedido: { nome: limpo, cor: corValida, ...(editando ? { versao: editando.versao } : {}) } };
}

/** Dá para criar mais uma agenda? */
export const podeCriarAgenda = (quantas: number): boolean => quantas < LIMITES_DA_AGENDA.agendas;

/** Texto do painel de apagar a agenda: diz quantos eventos (séries, não ocorrências) vão junto. */
export function textoDeApagarAgenda(eventos: number): string {
  if (eventos <= 0) return 'Apagar esta agenda? Ela não tem eventos. Não dá para desfazer.';
  const quantos = eventos === 1 ? '1 evento' : `${eventos} eventos`;
  return `Apagar esta agenda e ${quantos} dela? Não dá para desfazer.`;
}

// ---- Erros da API ----

/**
 * Texto próprio do calendário para um erro da API ao salvar ou apagar uma agenda ou um evento; `null` = mostrar a mensagem
 * da API. `contexto` só muda a frase do `CONFLITO_EDICAO`.
 */
export function textoDoErroDoCalendario(erro: unknown, contexto: 'agenda' | 'evento' = 'evento'): string | null {
  const codigo = (erro as { codigo?: unknown } | null)?.codigo;
  switch (codigo) {
    case 'LIMITE_DE_AGENDAS': return `Você já tem ${LIMITES_DA_AGENDA.agendas} agendas. Apague uma para criar outra.`;
    case 'AGENDA_INVALIDA': return `O nome da agenda precisa ter de 1 a ${LIMITES_DA_AGENDA.nome} caracteres.`;
    case 'COR_INVALIDA': return COR_INVALIDA;
    case 'LIMITE_DE_EVENTOS': return `Você já tem ${LIMITES_DO_EVENTO.eventos} eventos. Exclua algum para criar outro.`;
    case 'REPETICAO_INVALIDA': return 'Confira a repetição do evento.';
    case 'EVENTO_INVALIDO': return 'Confira o título, a hora e a duração do evento.';
    case 'EVENTO_SEM_SERIE': return 'Este evento não se repete mais. Feche e abra de novo para ver a versão atual.';
    case 'OCORRENCIA_OBRIGATORIA': return 'Abra o evento pela agenda para alterar só este ou os próximos.';
    case 'DATA_SO_NESTA_OCORRENCIA': return 'A data só muda em "Só este".';
    case 'LEMBRETES_SO_NA_SERIE': return 'As notificações valem para a série inteira: escolha "Este e os próximos" ou "Todos".';
    case 'AGENDA_SO_NA_SERIE_TODA': return 'A agenda só muda para a série toda.';
    case 'PERIODO_INVALIDO': return 'O período escolhido é inválido. Volte e tente de novo.';
    case 'EVENTO_SO_NO_GOOGLE': return 'Este evento vem do Google Agenda e só muda por lá. Edite no Google.';
    case 'FILTRO_INVALIDO': return 'O filtro escolhido é inválido. Tente de novo.';
    case 'CONFLITO_EDICAO':
      return `Outra pessoa ou aba alterou ${contexto === 'agenda' ? 'esta agenda' : 'este evento'}. Feche e abra de novo para ver a versão atual.`;
    default: return null;
  }
}

// ---- Lembretes no aparelho (A3 do plano de 30/11) ----

/**
 * As ocorrências de evento no formato dos lembretes locais do compromisso (`dominio/lembretesCompromisso`), para o mesmo
 * agendador disparar os dois: id único por ocorrência (`evento:<id>:<dataOriginal>`) e sempre "agendada" (evento excluído
 * não vem na lista).
 */
export function eventosParaLembrete(ocorrencias: readonly OcorrenciaDeEvento[]):
  { id: string; inicio: string; situacao: 'AGENDADO'; lembretesMinutos: number[] }[] {
  return ocorrencias.map((o) => ({
    id: `evento:${o.eventoId}:${o.dataOriginal}`, inicio: o.inicio, situacao: 'AGENDADO', lembretesMinutos: o.lembretesMinutos,
  }));
}
