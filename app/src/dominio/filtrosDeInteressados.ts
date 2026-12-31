import type { ContagensInscricoes, FiltroInscricoes, OrdemDaFila, Origem, PerguntaDeDestaque } from '../api/inscricoesTipos';
import { ROTULO_PASSO_PENDENTE } from './atendimentoDoDia';
import {
  periodoDoEndereco, periodoParaEndereco, SEM_PERIODO, temPeriodo, textoDoPeriodo, textosDoEndereco, textosParaEndereco, um, validos, type Parametro, type Periodo,
} from './filtrosComuns';
import { estaEncerradaSemAluno, FILTROS_INSCRICOES, OPCOES_ORIGEM } from './inscricoes';
import { lerProfissoesDoEndereco, rotuloDaProfissao } from './profissoes';
import {
  lerResponsaveis, MEUS, opcoesDeResponsaveis, responsaveisParaApi, responsaveisParaEndereco, SEM_RESPONSAVEL, soMeus,
  textoDosResponsaveis,
} from './responsaveisDoFiltro';

/**
 * Filtros de Interessados (`docs/planos/filtros-nas-listas.md`, D6 e lote 2): situação (só na Lista), responsáveis e
 * origens (várias de cada), entrada e última atividade (De/Até), no endereço (`?situacao=&meus=true` ou
 * `&responsavel=<id>,nenhum`, `&origem=INSTAGRAM,NAO_INFORMADA`, `&profissao=Dentista,NAO_INFORMADA`, `&de=&ate=&atividadeDe=&atividadeAte=`,
 * `&semRetorno=true&esfriando=true&destaque=<pergunta>:<valor>,…` e, só em Aceitos, `&passoPendente=true`); a busca vai à API mas mora na tela (digitada). Lista, Kanban e contagens usam os
 * mesmos filtros. A ordem (`?ordem=`) é só da Lista e não é filtro. Funções puras.
 */
export { MEUS, SEM_RESPONSAVEL };

export type FiltroDeOrigem = Origem | 'NAO_INFORMADA';

export interface FiltrosDeInteressados {
  situacao: FiltroInscricoes;
  /** `MEUS`, `SEM_RESPONSAVEL` e ids de membros. Vazio = toda a equipe. */
  responsaveis: string[];
  /** Vazio = todas. */
  origens: FiltroDeOrigem[];
  /** Nomes das profissões e/ou `NAO_INFORMADA` (`dominio/profissoes`). Vazio = qualquer. */
  profissoes: string[];
  /** Data de entrada (inscrição). */
  entrada: Periodo;
  /** Última atividade. */
  atividade: Periodo;
  /** Sem retorno marcado. */
  semRetorno: boolean;
  /** Sem atividade há tempo demais (`seloEsfriando`). */
  esfriando: boolean;
  /** `perguntaId:valor` das perguntas em destaque (`SEM_RESPOSTA` = não respondeu). Vazio = qualquer resposta. */
  destaques: string[];
  /** Só no grupo Aceitos: algum primeiro passo falta. */
  passoPendente: boolean;
}

/** Cada pergunta em destaque é um filtro à parte (`destaque:<perguntaId>`): o ✕ do chip tira só o dela. */
export type ChaveDoFiltro = 'situacao' | 'responsavel' | 'origem' | 'profissao' | 'entrada' | 'atividade' | 'semRetorno' | 'esfriando'
  | 'passoPendente' | `destaque:${string}`;
export type VisaoDosFiltros = 'lista' | 'kanban';

export const SEM_FILTROS: FiltrosDeInteressados = {
  situacao: 'ABERTAS', responsaveis: [], origens: [], profissoes: [], entrada: SEM_PERIODO, atividade: SEM_PERIODO, semRetorno: false, esfriando: false,
  destaques: [], passoPendente: false,
};

/** A faixa no alto da Lista: quatro grupos sobre o mesmo `?situacao=`. As situações finas ficam no painel "Filtros". */
export type GrupoDaSituacao = 'ABERTAS' | 'ACEITA' | 'ENCERRADAS' | 'TODAS';
const ROTULO_DO_GRUPO: Record<GrupoDaSituacao, string> = { ABERTAS: 'Em atendimento', ACEITA: 'Aceitos', ENCERRADAS: 'Encerrados', TODAS: 'Todos' };

/** O grupo de uma situação: "Novas" marca "Em atendimento", "Recusadas" marca "Encerrados". */
export function grupoDaSituacao(s: FiltroInscricoes): GrupoDaSituacao {
  if (s === 'ABERTAS' || s === 'ENCERRADAS' || s === 'TODAS' || s === 'ACEITA') return s;
  return estaEncerradaSemAluno(s) ? 'ENCERRADAS' : 'ABERTAS';
}

/** Os grupos da faixa com a contagem do servidor (sem ela enquanto não chega). `soAceitos`: o filtro é só de lá (passo pendente) e os outros grupos dariam zero falso. */
export function gruposDaFaixa(c: ContagensInscricoes | null | undefined, soAceitos = false): { valor: GrupoDaSituacao; rotulo: string; contagem?: number }[] {
  const n: Partial<Record<GrupoDaSituacao, number>> = c && soAceitos ? { ACEITA: c.porSituacao.ACEITA } : c ? { ABERTAS: c.abertas, ACEITA: c.porSituacao.ACEITA, ENCERRADAS: c.encerradas, TODAS: c.todas } : {};
  return (Object.keys(ROTULO_DO_GRUPO) as GrupoDaSituacao[]).map((valor) => ({ valor, rotulo: ROTULO_DO_GRUPO[valor], contagem: n[valor] }));
}

export const ROTULO_SEM_RETORNO = 'Sem retorno marcado';
export const ROTULO_ESFRIANDO = 'Esfriando (sem atividade)';

export const ORDENS_DA_FILA: { valor: OrdemDaFila; rotulo: string }[] = [
  { valor: 'FILA', rotulo: 'Mais novas' },
  { valor: 'SEM_ATIVIDADE', rotulo: 'Há mais tempo sem atividade' },
  { valor: 'ENTRADA', rotulo: 'Data de entrada' },
  { valor: 'RETORNO', rotulo: 'Próximo retorno' },
];
export const ordemDoEndereco = (valor: Parametro): OrdemDaFila => um(valor, ORDENS_DA_FILA) ?? 'FILA';

export const CHAVES_DO_ENDERECO = ['situacao', 'meus', 'responsavel', 'origem', 'profissao', 'de', 'ate', 'atividadeDe', 'atividadeAte', 'semRetorno', 'esfriando', 'destaque', 'passoPendente'] as const;

export const OPCOES_FILTRO_ORIGEM: { valor: FiltroDeOrigem; rotulo: string }[] = [
  ...OPCOES_ORIGEM,
  { valor: 'NAO_INFORMADA', rotulo: 'Não informada' },
];

export interface ParametrosDoEndereco {
  situacao?: Parametro;
  meus?: Parametro;
  responsavel?: Parametro;
  origem?: Parametro;
  profissao?: Parametro;
  de?: Parametro;
  ate?: Parametro;
  atividadeDe?: Parametro;
  atividadeAte?: Parametro;
  semRetorno?: Parametro;
  esfriando?: Parametro;
  destaque?: Parametro;
  passoPendente?: Parametro;
}

// ---- Perguntas em destaque ----

/** Quem não respondeu à pergunta (ou não teve essa pergunta na página). */
export const SEM_RESPOSTA = 'SEM_RESPOSTA';
const TAMANHO_DO_DESTAQUE = 200;
const perguntaDo = (destaque: string) => destaque.slice(0, destaque.indexOf(':'));

/** O filtro de uma pergunta: as respostas que alguém pode ter dado e "Não respondeu" no fim. */
export const opcoesDoDestaque = (p: PerguntaDeDestaque): { valor: string; rotulo: string }[] =>
  [...p.opcoes, { valor: SEM_RESPOSTA, rotulo: 'Não respondeu' }].map((o) => ({ valor: `${p.perguntaId}:${o.valor}`, rotulo: o.rotulo }));

export const respostasDaPergunta = (destaques: readonly string[], perguntaId: string) => destaques.filter((d) => perguntaDo(d) === perguntaId);

export const comRespostasDaPergunta = (destaques: readonly string[], perguntaId: string, respostas: readonly string[]) =>
  [...destaques.filter((d) => perguntaDo(d) !== perguntaId), ...respostas];

/** Tira o filtro de pergunta que deixou de ser destaque (link antigo): a API recusaria a lista inteira. */
export function soDestaquesEscolhidos(f: FiltrosDeInteressados, escolhidas: readonly PerguntaDeDestaque[]): FiltrosDeInteressados {
  const destaques = f.destaques.filter((d) => escolhidas.some((p) => p.perguntaId === perguntaDo(d)));
  return destaques.length === f.destaques.length ? f : { ...f, destaques };
}

export function lerDoEndereco(q: ParametrosDoEndereco): FiltrosDeInteressados {
  const situacao = um(q.situacao, FILTROS_INSCRICOES) ?? 'ABERTAS';
  return {
    situacao,
    responsaveis: lerResponsaveis(q.meus, q.responsavel),
    origens: validos(q.origem, OPCOES_FILTRO_ORIGEM),
    profissoes: lerProfissoesDoEndereco(q.profissao),
    entrada: periodoDoEndereco(q.de, q.ate),
    atividade: periodoDoEndereco(q.atividadeDe, q.atividadeAte),
    semRetorno: q.semRetorno === 'true',
    esfriando: q.esfriando === 'true',
    destaques: textosDoEndereco(q.destaque, TAMANHO_DO_DESTAQUE).filter((d) => d.indexOf(':') > 0),
    passoPendente: situacao === 'ACEITA' && q.passoPendente === 'true',
  };
}

/** Os filtros que não são de uma visão só (todos menos a situação): vão junto quando muda a visão. */
export function paraEnderecoSemSituacao(f: FiltrosDeInteressados): Record<string, string> {
  const atividade = periodoParaEndereco(f.atividade);
  return {
    ...responsaveisParaEndereco(f.responsaveis),
    ...(f.origens.length ? { origem: f.origens.join(',') } : {}),
    ...(f.profissoes.length ? { profissao: textosParaEndereco(f.profissoes) } : {}),
    ...periodoParaEndereco(f.entrada),
    ...(atividade.de ? { atividadeDe: atividade.de } : {}),
    ...(atividade.ate ? { atividadeAte: atividade.ate } : {}),
    ...(f.semRetorno ? { semRetorno: 'true' } : {}),
    ...(f.esfriando ? { esfriando: 'true' } : {}),
    ...(f.destaques.length ? { destaque: textosParaEndereco(f.destaques) } : {}),
  };
}

export function paraEndereco(f: FiltrosDeInteressados): Record<string, string> {
  return {
    ...(f.situacao !== 'ABERTAS' ? { situacao: f.situacao } : {}), ...paraEnderecoSemSituacao(f),
    ...(f.passoPendente && f.situacao === 'ACEITA' ? { passoPendente: 'true' } : {}),
  };
}

/** "Meus" sozinho (o filtro dos retornos e do estado vazio). */
export const ehSoMeus = (f: FiltrosDeInteressados) => soMeus(f.responsaveis);

/** Os filtros da lista, das contagens e do Kanban (`FiltrosDoQuadro`), com a busca digitada. */
export function filtrosDaFila(f: FiltrosDeInteressados, busca: string, usuarioId?: string | null) {
  const r = responsaveisParaApi(f.responsaveis, usuarioId);
  return {
    meus: r.meus,
    busca: busca.trim() || undefined,
    responsavel: r.responsavel.length ? r.responsavel : undefined,
    origem: f.origens.length ? [...f.origens] : undefined,
    profissao: f.profissoes.length ? [...f.profissoes] : undefined,
    de: f.entrada.de ?? undefined,
    ate: f.entrada.ate ?? undefined,
    atividadeDe: f.atividade.de ?? undefined,
    atividadeAte: f.atividade.ate ?? undefined,
    semRetorno: f.semRetorno || undefined,
    esfriando: f.esfriando || undefined,
    destaque: f.destaques.length ? [...f.destaques] : undefined,
    passoPendente: (f.passoPendente && f.situacao === 'ACEITA') || undefined,
  };
}

export const chaveDosFiltros = (f: FiltrosDeInteressados, busca: string) =>
  JSON.stringify([[...f.responsaveis].sort(), [...f.origens].sort(), [...f.profissoes].sort(), f.entrada, f.atividade, f.semRetorno, f.esfriando, busca.trim(), [...f.destaques].sort(),
    f.passoPendente && f.situacao === 'ACEITA']);

/** A situação só vale na Lista; o Kanban já separa por etapa. */
export function filtrosVisiveis(visao: VisaoDosFiltros): ChaveDoFiltro[] {
  const comuns: ChaveDoFiltro[] = ['responsavel', 'origem', 'profissao', 'semRetorno', 'esfriando', 'entrada', 'atividade'];
  return visao === 'lista' ? ['situacao', ...comuns] : comuns;
}

/** Há filtro além da situação, da busca e do "Meus" sozinho? (estado vazio). */
export const temOutrosFiltros = (f: FiltrosDeInteressados) =>
  (f.responsaveis.length > 0 && !soMeus(f.responsaveis)) || f.origens.length > 0 || f.profissoes.length > 0 || temPeriodo(f.entrada) || temPeriodo(f.atividade)
  || f.semRetorno || f.esfriando || f.destaques.length > 0 || f.passoPendente;

export interface ChipDeFiltro { chave: ChaveDoFiltro; texto: string }

export function chipsDosFiltros(f: FiltrosDeInteressados, visao: VisaoDosFiltros, nomeDe: (id: string) => string | null = () => null,
  perguntas: readonly PerguntaDeDestaque[] = []): ChipDeFiltro[] {
  const visiveis = filtrosVisiveis(visao);
  const chips: ChipDeFiltro[] = [];
  // O grupo já está marcado na faixa da Lista: só a situação fina vira chip.
  if (visiveis.includes('situacao') && f.situacao !== grupoDaSituacao(f.situacao)) {
    chips.push({ chave: 'situacao', texto: `Situação: ${FILTROS_INSCRICOES.find((o) => o.valor === f.situacao)?.rotulo ?? f.situacao}` });
  }
  if (f.responsaveis.length) chips.push({ chave: 'responsavel', texto: `Responsável: ${textoDosResponsaveis(f.responsaveis, nomeDe, 'Meus')}` });
  if (f.origens.length) {
    chips.push({ chave: 'origem', texto: `Origem: ${OPCOES_FILTRO_ORIGEM.filter((o) => f.origens.includes(o.valor)).map((o) => o.rotulo).join(', ')}` });
  }
  if (f.profissoes.length) chips.push({ chave: 'profissao', texto: `Profissão: ${f.profissoes.map(rotuloDaProfissao).join(', ')}` });
  if (f.semRetorno) chips.push({ chave: 'semRetorno', texto: ROTULO_SEM_RETORNO });
  if (f.esfriando) chips.push({ chave: 'esfriando', texto: 'Esfriando' });
  for (const id of new Set(f.destaques.map(perguntaDo))) {
    const p = perguntas.find((x) => x.perguntaId === id);
    const respostas = respostasDaPergunta(f.destaques, id);
    const textos = p ? opcoesDoDestaque(p).filter((o) => respostas.includes(o.valor)).map((o) => o.rotulo) : [];
    chips.push({ chave: `destaque:${id}`, texto: textos.length ? `${p?.rotulo ?? 'Resposta em destaque'}: ${textos.join(', ')}` : 'Resposta em destaque' });
  }
  if (f.passoPendente) chips.push({ chave: 'passoPendente', texto: ROTULO_PASSO_PENDENTE });
  if (temPeriodo(f.entrada)) chips.push({ chave: 'entrada', texto: `Entrada: ${textoDoPeriodo(f.entrada)}` });
  if (temPeriodo(f.atividade)) chips.push({ chave: 'atividade', texto: `Última atividade: ${textoDoPeriodo(f.atividade)}` });
  return chips;
}

export function semOFiltro(f: FiltrosDeInteressados, chave: ChaveDoFiltro): FiltrosDeInteressados {
  switch (chave) {
    case 'situacao': return { ...f, situacao: grupoDaSituacao(f.situacao) };
    case 'responsavel': return { ...f, responsaveis: [] };
    case 'origem': return { ...f, origens: [] };
    case 'profissao': return { ...f, profissoes: [] };
    case 'entrada': return { ...f, entrada: SEM_PERIODO };
    case 'atividade': return { ...f, atividade: SEM_PERIODO };
    case 'semRetorno': return { ...f, semRetorno: false };
    case 'esfriando': return { ...f, esfriando: false };
    case 'passoPendente': return { ...f, passoPendente: false };
    default: return { ...f, destaques: comRespostasDaPergunta(f.destaques, chave.slice('destaque:'.length), []) };
  }
}

/** "Limpar filtros" tira o que a visão mostra e fica no grupo da faixa; na Kanban a situação da Lista fica como estava. */
export function limpos(f: FiltrosDeInteressados, visao: VisaoDosFiltros): FiltrosDeInteressados {
  return { ...SEM_FILTROS, situacao: visao === 'lista' ? grupoDaSituacao(f.situacao) : f.situacao };
}

/** Meus, as outras pessoas (por nome) e Sem responsável; nada marcado = toda a equipe. */
export const opcoesDeResponsavel = (pessoas: readonly { id: string; nome: string }[], usuarioId: string | null | undefined) =>
  opcoesDeResponsaveis(pessoas, usuarioId, 'Meus');
