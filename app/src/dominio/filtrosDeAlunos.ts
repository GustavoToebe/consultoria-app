import type { PatenteDoAluno } from '../api/gamificacaoTipos';
import type { FaseAtualizacao, SituacaoFiltro } from '../api/tipos';
import { textosParaEndereco } from './filtrosComuns';
import { lerProfissoesDoEndereco, PROFISSAO_NAO_INFORMADA, rotuloDaProfissao } from './profissoes';
import { lerTagsDoEndereco, tagsParaEndereco } from './tagsDeAluno';

/**
 * Filtros da lista de alunos (`docs/planos/filtros-da-lista-de-alunos.md`, 31/10): o que a tela guarda, como
 * vai para o endereço (`/treinador/alunos?acesso=SEM&...`), como vai para a API (`GET /alunos`, parâmetros repetidos), os
 * chips do "Filtrando:" e quais filtros cada permissão vê. Funções puras.
 *
 * No endereço, filtro de várias opções vai numa vírgula só (`acesso=SEM,AGUARDANDO`), como o `etapas` dos Interessados;
 * para a API cada opção vira um parâmetro repetido. Valor desconhecido no endereço é ignorado (link velho ou digitado),
 * nunca vai para a API (lá seria 400).
 */
export type AcessoDoFiltro = 'COM' | 'SEM' | 'AGUARDANDO';
export type FaseDoFiltro = FaseAtualizacao | 'SEM_PASTA';
export type PlanoDoFiltro = 'COM' | 'SEM';
export type RegistroDoFiltro = 'NUNCA' | 'HA_MAIS_DE_7' | 'HA_MAIS_DE_14' | 'HA_MAIS_DE_30';
export type PatenteDoFiltro = PatenteDoAluno['codigo'];
/** Ordem da lista: por nome (padrão da API) ou mais dias de atraso primeiro, depois nome (`ordem=ATRASO`). */
export type OrdemDosAlunos = 'NOME' | 'ATRASO';

/** "Meus alunos" no seletor de responsável (o usuário da sessão). */
export const MEUS = 'meus';
/** "Sem responsável" no seletor e na API. */
export const SEM_RESPONSAVEL = 'nenhum';

export interface FiltrosDeAlunos {
  situacao: SituacaoFiltro;
  /** `MEUS`, `SEM_RESPONSAVEL` e ids de membros. Vazio = todos. */
  responsaveis: string[];
  acesso: AcessoDoFiltro[];
  atualizacao: FaseDoFiltro[];
  plano: PlanoDoFiltro | null;
  pastaARenovar: boolean;
  registro: RegistroDoFiltro | null;
  /** Elo da gamificação (`patente=`, `COMUNIDADE_MODERAR` e gamificação ligada). */
  patente: PatenteDoFiltro | null;
  /** Só quem está sem data de nascimento (`semNascimento=true`): o aviso de Configurações › Gamificação. */
  semNascimento: boolean;
  /** Ids de tags (`docs/planos/tags-de-aluno.md`); OU entre elas, E com os outros filtros. Vazio = qualquer. */
  tags: string[];
  /** Nomes das profissões e/ou `NAO_INFORMADA` (`dominio/profissoes`); OU entre elas. Vazio = qualquer. */
  profissoes: string[];
  /** Só quem tem cobrança vencida (`emAtraso=true`, `FINANCEIRO_LER`). */
  emAtraso: boolean;
  ordem: OrdemDosAlunos;
}

export type ChaveDoFiltro = 'situacao' | 'responsavel' | 'acesso' | 'tag' | 'profissao' | 'atualizacao' | 'plano' | 'pasta' | 'emAtraso' | 'registro' | 'patente' | 'semNascimento' | 'ordem';

export const SITUACOES: readonly { valor: SituacaoFiltro; rotulo: string }[] = [
  { valor: 'ATIVO', rotulo: 'Ativos' },
  { valor: 'INATIVO', rotulo: 'Inativos' },
  { valor: 'TODOS', rotulo: 'Todos' },
];
export const ACESSOS: readonly { valor: AcessoDoFiltro; rotulo: string }[] = [
  { valor: 'COM', rotulo: 'Com acesso' },
  { valor: 'SEM', rotulo: 'Sem acesso' },
  { valor: 'AGUARDANDO', rotulo: 'Aguardando o primeiro acesso' },
];
/**
 * Na ordem da lista (Para revisar, Atrasados, Em dia, Sem pasta), que é também a do endereço e da API. Os rótulos dizem o
 * que a API calcula (`RegrasAtualizacao.calcular`): ABERTA = a data é hoje ou amanhã (ou já passou, dentro do prazo) e o
 * aluno não enviou; AVISO = a data é daqui a 2 ou 3 dias (hoje e amanhã são ABERTA); NENHUMA = daqui a mais de 3 dias (ou a
 * linha sem data); SEM_PASTA = sem linha de atualização, isto é, sem pasta vigente com período.
 */
export const FASES: readonly { valor: FaseDoFiltro; rotulo: string }[] = [
  { valor: 'ENVIADA', rotulo: 'Para revisar' },
  { valor: 'ATRASADA', rotulo: 'Atrasada' },
  { valor: 'ABERTA', rotulo: 'Liberada ao aluno' },
  { valor: 'AVISO', rotulo: 'Em 2 a 3 dias' },
  { valor: 'NENHUMA', rotulo: 'Em mais de 3 dias' },
  { valor: 'REVISADA', rotulo: 'Revisada' },
  { valor: 'SEM_PASTA', rotulo: 'Sem prazo definido' },
];
/** Os dois valores do filtro Atualização à vista em cima da lista (31/12): gravam no mesmo `atualizacao` do painel, por `juntarFases`. */
export const ATALHOS_DE_FASE: readonly { valor: FaseDoFiltro; rotulo: string }[] = [
  { valor: 'ENVIADA', rotulo: 'Para revisar' },
  { valor: 'ATRASADA', rotulo: 'Atrasados' },
];
const PRAZOS: readonly FaseDoFiltro[] = ['AVISO', 'NENHUMA', 'SEM_PASTA'];
/** As duas linhas do filtro Atualização no painel: o estado (o que aconteceu) e o prazo (quando vence). Partição de `FASES`. */
export const FASES_DE_ESTADO = FASES.filter((o) => !PRAZOS.includes(o.valor));
export const FASES_DE_PRAZO = FASES.filter((o) => PRAZOS.includes(o.valor));

/**
 * Junta o que foi marcado numa linha (estado ou prazo) com o que está marcado na outra: as duas gravam no mesmo
 * `atualizacao`, sempre na ordem de `FASES` (a do endereço e do pedido).
 */
export function juntarFases(atual: readonly FaseDoFiltro[], linha: readonly { valor: FaseDoFiltro }[], marcadosDaLinha: readonly FaseDoFiltro[]): FaseDoFiltro[] {
  const daLinha = new Set(linha.map((o) => o.valor));
  const juntos = new Set([...atual.filter((v) => !daLinha.has(v)), ...marcadosDaLinha]);
  return FASES.map((o) => o.valor).filter((v) => juntos.has(v));
}
export const PLANOS: readonly { valor: PlanoDoFiltro; rotulo: string }[] = [
  { valor: 'COM', rotulo: 'Com plano em uso' },
  { valor: 'SEM', rotulo: 'Sem plano em uso' },
];
/** "Há mais de N dias" não inclui quem nunca registrou (isso é o "Nunca registrou"), igual à API. */
export const REGISTROS: readonly { valor: RegistroDoFiltro; rotulo: string }[] = [
  { valor: 'NUNCA', rotulo: 'Nunca registrou' },
  { valor: 'HA_MAIS_DE_7', rotulo: 'Há mais de 7 dias' },
  { valor: 'HA_MAIS_DE_14', rotulo: 'Há mais de 14 dias' },
  { valor: 'HA_MAIS_DE_30', rotulo: 'Há mais de 30 dias' },
];
/** Da menor para a maior; os nomes são os de `gamificacao/regras/Patente.java`. */
export const PATENTES: readonly { valor: PatenteDoFiltro; rotulo: string }[] = [
  { valor: 'FERRO', rotulo: 'Ferro' }, { valor: 'BRONZE', rotulo: 'Bronze' }, { valor: 'PRATA', rotulo: 'Prata' }, { valor: 'OURO', rotulo: 'Ouro' },
  { valor: 'PLATINA', rotulo: 'Platina' }, { valor: 'DIAMANTE', rotulo: 'Diamante' }, { valor: 'MESTRE', rotulo: 'Mestre' }, { valor: 'LENDA', rotulo: 'Lenda' },
];
/** A lista já filtrada por um elo, de todos os responsáveis: a mesma gente que o cartão dos elos conta. */
export const listaDaPatente = (patente: PatenteDoFiltro) => `/treinador/alunos?meus=false&patente=${patente}` as const;
/** Para onde vai o "N alunos sem data de nascimento": todos os responsáveis, como a contagem. */
export const LISTA_SEM_NASCIMENTO = '/treinador/alunos?meus=false&semNascimento=true';
export const ROTULO_SEM_NASCIMENTO = 'Sem data de nascimento';
export const ORDENS: readonly { valor: OrdemDosAlunos; rotulo: string }[] = [
  { valor: 'NOME', rotulo: 'Nome' },
  { valor: 'ATRASO', rotulo: 'Mais dias de atraso' },
];

/** Nada filtrado: ativos de todos os responsáveis. É o que o "Limpar filtros" deixa. */
export const SEM_FILTROS: FiltrosDeAlunos = {
  situacao: 'ATIVO', responsaveis: [], acesso: [], atualizacao: [], plano: null, pastaARenovar: false, registro: null, patente: null, semNascimento: false, tags: [], profissoes: [], emAtraso: false, ordem: 'NOME',
};

/** O que cada permissão libera; sem ela o filtro some (a API daria 403). Situação, responsável, acesso, tag e profissão (`ALUNO_LER`, que a lista já exige) valem para todos. */
export interface PermissoesDosFiltros {
  /** `ATUALIZACAO_LER` + `ALUNO_SENSIVEL_LER`. */
  atualizacao: boolean;
  /** `TREINO_LER`: plano em uso e pasta a renovar. */
  treino: boolean;
  /** `REGISTRO_LER`: último registro. */
  registro: boolean;
  /** `FINANCEIRO_LER` com o financeiro ligado: "Em atraso" e a ordem por atraso (sem a permissão a API dá 403). */
  financeiro: boolean;
  /** `COMUNIDADE_MODERAR` (quem vê os alunos por elo em Configurações › Gamificação) com a gamificação ligada. */
  patente: boolean;
}

export function permissoesDosFiltros(pode: (codigo: string) => boolean, financeiroLigado = false, gamificacaoLigada = false): PermissoesDosFiltros {
  return {
    atualizacao: pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER'),
    treino: pode('TREINO_LER'),
    registro: pode('REGISTRO_LER'),
    financeiro: financeiroLigado && pode('FINANCEIRO_LER'),
    patente: gamificacaoLigada && pode('COMUNIDADE_MODERAR'),
  };
}

/** Os filtros do painel, na ordem em que aparecem. */
export function filtrosVisiveis(p: PermissoesDosFiltros): ChaveDoFiltro[] {
  return [
    'situacao', 'responsavel', 'acesso', 'tag', 'profissao', 'semNascimento',
    ...(p.atualizacao ? ['atualizacao' as const] : []),
    ...(p.treino ? ['plano' as const, 'pasta' as const] : []),
    ...(p.financeiro ? ['emAtraso' as const] : []),
    ...(p.registro ? ['registro' as const] : []),
    ...(p.patente ? ['patente' as const] : []),
    ...(p.financeiro ? ['ordem' as const] : []),
  ];
}

/** Tira o que a pessoa não pode filtrar (o endereço pode ter vindo de outra pessoa ou de outro perfil). */
export function semOQueNaoPode(f: FiltrosDeAlunos, p: PermissoesDosFiltros): FiltrosDeAlunos {
  return {
    ...f,
    atualizacao: p.atualizacao ? f.atualizacao : [],
    plano: p.treino ? f.plano : null,
    pastaARenovar: p.treino ? f.pastaARenovar : false,
    registro: p.registro ? f.registro : null,
    patente: p.patente ? f.patente : null,
    emAtraso: p.financeiro && f.emAtraso,
    ordem: p.financeiro ? f.ordem : 'NOME',
  };
}

type Parametro = string | string[] | undefined;

function lista(valor: Parametro): string[] {
  const partes = (Array.isArray(valor) ? valor : valor ? [valor] : []).flatMap((v) => v.split(','));
  return partes.map((v) => v.trim()).filter(Boolean);
}

function validos<T extends string>(valor: Parametro, opcoes: readonly { valor: T }[]): T[] {
  const aceitos = new Set<string>(opcoes.map((o) => o.valor));
  return [...new Set(lista(valor).map((v) => v.toUpperCase()).filter((v) => aceitos.has(v)))] as T[];
}

function um<T extends string>(valor: Parametro, opcoes: readonly { valor: T }[]): T | null {
  return validos(valor, opcoes)[0] ?? null;
}

const ehId = (v: string) => /^[0-9a-z-]{8,64}$/i.test(v);

/** Todas as chaves que os filtros usam no endereço (para tirar as que saíram). */
export const CHAVES_DO_ENDERECO = ['situacao', 'meus', 'responsavel', 'acesso', 'tag', 'profissao', 'atualizacao', 'plano', 'pasta', 'registro', 'patente', 'semNascimento', 'emAtraso', 'ordem'] as const;

export interface ParametrosDoEndereco {
  situacao?: Parametro;
  meus?: Parametro;
  responsavel?: Parametro;
  acesso?: Parametro;
  tag?: Parametro;
  profissao?: Parametro;
  atualizacao?: Parametro;
  plano?: Parametro;
  pasta?: Parametro;
  registro?: Parametro;
  patente?: Parametro;
  semNascimento?: Parametro;
  emAtraso?: Parametro;
  ordem?: Parametro;
}

/**
 * Lê o endereço. Responsável: `meus=true` = Meus; `meus=false` = todos (o jeito de dizer "todos" a quem começa em Meus);
 * `responsavel=` = as pessoas e/ou `nenhum`; nada disso = o padrão do perfil (`comecaEmMeus`: quem não tem acesso total
 * abre a lista nos seus, como antes).
 */
export function lerDoEndereco(q: ParametrosDoEndereco, comecaEmMeus: boolean): FiltrosDeAlunos {
  const meus = lista(q.meus)[0];
  const pessoas = lista(q.responsavel).filter((v) => v.toLowerCase() === SEM_RESPONSAVEL || v.toLowerCase() === MEUS || ehId(v))
    .map((v) => (v.toLowerCase() === SEM_RESPONSAVEL || v.toLowerCase() === MEUS ? v.toLowerCase() : v));
  const responsaveis = meus === 'true' ? [MEUS] : meus === 'false' ? [] : pessoas.length ? [...new Set(pessoas)] : comecaEmMeus ? [MEUS] : [];
  return {
    situacao: um(q.situacao, SITUACOES) ?? 'ATIVO',
    responsaveis,
    acesso: validos(q.acesso, ACESSOS),
    tags: lerTagsDoEndereco(q.tag),
    profissoes: lerProfissoesDoEndereco(q.profissao),
    atualizacao: validos(q.atualizacao, FASES),
    plano: um(q.plano, PLANOS),
    pastaARenovar: lista(q.pasta).some((v) => v.toUpperCase() === 'A_RENOVAR'),
    registro: um(q.registro, REGISTROS),
    patente: um(q.patente, PATENTES),
    semNascimento: lista(q.semNascimento)[0]?.toLowerCase() === 'true',
    emAtraso: lista(q.emAtraso)[0]?.toLowerCase() === 'true',
    ordem: um(q.ordem, ORDENS) ?? 'NOME',
  };
}

/**
 * Os parâmetros do endereço (para `router.replace`). Só o que muda do padrão; o responsável segue a regra de
 * {@link lerDoEndereco} (só Meus = `meus=true`; todos, para quem começa em Meus = `meus=false`).
 */
export function paraEndereco(f: FiltrosDeAlunos, comecaEmMeus: boolean): Record<string, string> {
  const q: Record<string, string> = {};
  if (f.situacao !== 'ATIVO') q.situacao = f.situacao;
  const soMeus = f.responsaveis.length === 1 && f.responsaveis[0] === MEUS;
  if (soMeus) {
    if (!comecaEmMeus) q.meus = 'true';
  } else if (f.responsaveis.length) {
    q.responsavel = f.responsaveis.join(',');
  } else if (comecaEmMeus) {
    q.meus = 'false';
  }
  if (f.acesso.length) q.acesso = f.acesso.join(',');
  const tags = tagsParaEndereco(f.tags);
  if (tags.length) q.tag = tags.join(',');
  if (f.profissoes.length) q.profissao = textosParaEndereco(f.profissoes);
  if (f.atualizacao.length) q.atualizacao = f.atualizacao.join(',');
  if (f.plano) q.plano = f.plano;
  if (f.pastaARenovar) q.pasta = 'A_RENOVAR';
  if (f.registro) q.registro = f.registro;
  if (f.patente) q.patente = f.patente;
  if (f.semNascimento) q.semNascimento = 'true';
  if (f.emAtraso) q.emAtraso = 'true';
  if (f.ordem !== 'NOME') q.ordem = f.ordem;
  return q;
}

/**
 * Parâmetros de `GET /alunos` (sem busca nem página). Só Meus vai como `meus=true`; Meus junto de outras pessoas vira o
 * id do usuário em `responsavel` (a API recusa `meus` com `responsavel`). Sem o id do usuário, "Meus" é ignorado.
 */
export function pedidoDaApi(f: FiltrosDeAlunos, usuarioId: string | null | undefined): [string, string][] {
  const q: [string, string][] = [['situacao', f.situacao]];
  const soMeus = f.responsaveis.length === 1 && f.responsaveis[0] === MEUS;
  if (soMeus) {
    q.push(['meus', 'true']);
  } else {
    q.push(['meus', 'false']);
    for (const r of f.responsaveis) {
      if (r === MEUS) {
        if (usuarioId) q.push(['responsavel', usuarioId]);
      } else {
        q.push(['responsavel', r]);
      }
    }
  }
  for (const a of f.acesso) q.push(['acesso', a]);
  for (const t of tagsParaEndereco(f.tags)) q.push(['tag', t]);
  for (const p of f.profissoes) q.push(['profissao', p]);
  for (const a of f.atualizacao) q.push(['atualizacao', a]);
  if (f.plano) q.push(['plano', f.plano]);
  if (f.pastaARenovar) q.push(['pasta', 'A_RENOVAR']);
  if (f.registro) q.push(['registro', f.registro]);
  if (f.patente) q.push(['patente', f.patente]);
  if (f.semNascimento) q.push(['semNascimento', 'true']);
  // Só o que difere do padrão: `ordem=NOME` nunca vai (é o padrão da API).
  if (f.emAtraso) q.push(['emAtraso', 'true']);
  if (f.ordem !== 'NOME') q.push(['ordem', f.ordem]);
  return q;
}

/** Chave estável dos filtros (para recarregar a lista quando mudam). */
export function chaveDosFiltros(f: FiltrosDeAlunos): string {
  return JSON.stringify([f.situacao, [...f.responsaveis].sort(), [...f.acesso].sort(), [...f.tags].sort(), [...f.profissoes].sort(), [...f.atualizacao].sort(), f.plano, f.pastaARenovar, f.registro, f.patente, f.semNascimento, f.emAtraso, f.ordem]);
}

export interface ChipDeFiltro {
  chave: ChaveDoFiltro;
  /** "Acesso: Sem acesso, Aguardando o primeiro acesso". */
  texto: string;
}

const rotulos = <T extends string>(valores: readonly T[], opcoes: readonly { valor: T; rotulo: string }[]) =>
  opcoes.filter((o) => valores.includes(o.valor)).map((o) => o.rotulo).join(', ');

/** Rótulo de um responsável marcado: "Meus alunos", "Sem responsável" ou o nome (sem nome conhecido, "Outro membro"). */
export function rotuloDoResponsavel(valor: string, nomeDe: (id: string) => string | null): string {
  if (valor === MEUS) return 'Meus alunos';
  if (valor === SEM_RESPONSAVEL) return 'Sem responsável';
  return nomeDe(valor) ?? 'Outro membro';
}

/** Um chip por filtro ligado, na ordem do painel. A busca fica de fora (tem o próprio campo). */
export function chipsDosFiltros(
  f: FiltrosDeAlunos,
  nomeDe: (id: string) => string | null = () => null,
  nomeDaTag: (id: string) => string | null = () => null,
): ChipDeFiltro[] {
  const chips: ChipDeFiltro[] = [];
  if (f.situacao !== 'ATIVO') chips.push({ chave: 'situacao', texto: `Situação: ${rotulos([f.situacao], SITUACOES)}` });
  if (f.responsaveis.length) {
    const ordem = [MEUS, ...f.responsaveis.filter((r) => r !== MEUS && r !== SEM_RESPONSAVEL), SEM_RESPONSAVEL].filter((r) => f.responsaveis.includes(r));
    chips.push({ chave: 'responsavel', texto: `Responsável: ${ordem.map((r) => rotuloDoResponsavel(r, nomeDe)).join(', ')}` });
  }
  if (f.acesso.length) chips.push({ chave: 'acesso', texto: `Acesso: ${rotulos(f.acesso, ACESSOS)}` });
  if (f.tags.length) chips.push({ chave: 'tag', texto: `Tags: ${f.tags.map((id) => nomeDaTag(id) ?? 'Outra tag').join(', ')}` });
  if (f.profissoes.length) chips.push({ chave: 'profissao', texto: `Profissão: ${f.profissoes.map(rotuloDaProfissao).join(', ')}` });
  if (f.atualizacao.length) chips.push({ chave: 'atualizacao', texto: `Atualização: ${rotulos(f.atualizacao, FASES)}` });
  if (f.plano) chips.push({ chave: 'plano', texto: `Plano: ${rotulos([f.plano], PLANOS)}` });
  if (f.pastaARenovar) chips.push({ chave: 'pasta', texto: 'Pasta a renovar' });
  if (f.emAtraso) chips.push({ chave: 'emAtraso', texto: 'Cobrança: Em atraso' });
  if (f.registro) chips.push({ chave: 'registro', texto: `Último registro: ${rotulos([f.registro], REGISTROS)}` });
  if (f.patente) chips.push({ chave: 'patente', texto: `Elo: ${rotulos([f.patente], PATENTES)}` });
  if (f.semNascimento) chips.push({ chave: 'semNascimento', texto: ROTULO_SEM_NASCIMENTO });
  // A ordem também vira chip: diz por que a lista não está por nome e o ✕ volta ao padrão.
  if (f.ordem !== 'NOME') chips.push({ chave: 'ordem', texto: `Ordem: ${rotulos([f.ordem], ORDENS)}` });
  return chips;
}

/** Quantos filtros estão ligados (o número do botão "Filtros"). */
export function quantosFiltros(f: FiltrosDeAlunos): number {
  return chipsDosFiltros(f).length;
}

/** Tira um filtro (o ✕ do chip): volta ao valor de "nada filtrado". */
export function semOFiltro(f: FiltrosDeAlunos, chave: ChaveDoFiltro): FiltrosDeAlunos {
  switch (chave) {
    case 'situacao': return { ...f, situacao: SEM_FILTROS.situacao };
    case 'responsavel': return { ...f, responsaveis: [] };
    case 'acesso': return { ...f, acesso: [] };
    case 'tag': return { ...f, tags: [] };
    case 'profissao': return { ...f, profissoes: [] };
    case 'atualizacao': return { ...f, atualizacao: [] };
    case 'plano': return { ...f, plano: null };
    case 'pasta': return { ...f, pastaARenovar: false };
    case 'registro': return { ...f, registro: null };
    case 'patente': return { ...f, patente: null };
    case 'semNascimento': return { ...f, semNascimento: false };
    case 'emAtraso': return { ...f, emAtraso: false };
    case 'ordem': return { ...f, ordem: 'NOME' };
  }
}

/** Opções do seletor de responsável: Meus alunos, as outras pessoas da equipe (por nome) e Sem responsável. */
export function opcoesDeResponsavel(pessoas: readonly { id: string; nome: string }[], usuarioId: string | null | undefined) {
  const outras = pessoas.filter((p) => p.id !== usuarioId).map((p) => ({ valor: p.id, rotulo: p.nome }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
  return [{ valor: MEUS, rotulo: 'Meus alunos' }, ...outras, { valor: SEM_RESPONSAVEL, rotulo: 'Sem responsável' }];
}

/** Há filtro ligado além da busca? (texto do estado vazio). */
export const temFiltro = (f: FiltrosDeAlunos) => quantosFiltros(f) > 0;

// ---- Painel "Filtros de alunos" (docs/planos/filtros-de-alunos-painel.md): seções, chips do rascunho e limpar ----

/** Plano em uso no segmento: rótulos curtos ao lado de "Todos" (o chip do "Filtrando:" segue com o texto inteiro de `PLANOS`). */
export const PLANOS_CURTOS: readonly { valor: PlanoDoFiltro; rotulo: string }[] = [
  { valor: 'COM', rotulo: 'Com plano' },
  { valor: 'SEM', rotulo: 'Sem plano' },
];
/** O único valor do filtro Pasta (`PastaRepository.aRenovar`: fim até hoje + 7, inclui a que já terminou, sem pasta mais nova depois). */
export const ROTULO_DA_PASTA = 'Termina em até 7 dias ou já terminou';

export type ChaveDaSecao = 'aluno' | 'acompanhamento' | 'planoEPasta' | 'financeiro';
export interface SecaoDoPainel { chave: ChaveDaSecao; titulo: string; filtros: readonly ChaveDoFiltro[] }

/** As seções do painel, na ordem; a ordem da lista não é filtro do painel (fica no "Ordenar por" da lista). */
export const SECOES_DO_PAINEL: readonly SecaoDoPainel[] = [
  { chave: 'aluno', titulo: 'Aluno', filtros: ['situacao', 'responsavel', 'tag', 'profissao', 'acesso', 'semNascimento'] },
  { chave: 'acompanhamento', titulo: 'Acompanhamento', filtros: ['atualizacao', 'registro', 'patente'] },
  { chave: 'planoEPasta', titulo: 'Plano e pasta', filtros: ['plano', 'pasta'] },
  { chave: 'financeiro', titulo: 'Financeiro', filtros: ['emAtraso'] },
];

/** As seções com ao menos um filtro que a pessoa pode usar, cada uma só com esses filtros. */
export function secoesVisiveis(visiveis: readonly ChaveDoFiltro[]): SecaoDoPainel[] {
  return SECOES_DO_PAINEL.map((s) => ({ ...s, filtros: s.filtros.filter((c) => visiveis.includes(c)) })).filter((s) => s.filtros.length > 0);
}

/** Quantos filtros da seção estão ligados no rascunho (um por filtro, como o número do botão "Filtros"). */
export function ativosDaSecao(f: FiltrosDeAlunos, secao: SecaoDoPainel): number {
  return chipsDosFiltros(f).filter((c) => secao.filtros.includes(c.chave)).length;
}

/** Ao abrir o painel: a primeira seção sempre aberta; as outras só com filtro ligado. Não vai ao endereço. */
export function secoesAbertasAoAbrir(f: FiltrosDeAlunos, secoes: readonly SecaoDoPainel[]): ChaveDaSecao[] {
  return secoes.filter((s, i) => i === 0 || ativosDaSecao(f, s) > 0).map((s) => s.chave);
}

/** "Limpar" do painel: tira os filtros e mantém a ordem, que não aparece no painel (só o "Filtrando:" da página a tira). */
export const rascunhoLimpo = (f: FiltrosDeAlunos): FiltrosDeAlunos => ({ ...SEM_FILTROS, ordem: f.ordem });

/** Um chip por valor marcado no rascunho; a `chave` diz o filtro e o valor ("acesso:SEM"). */
export interface ChipDoRascunho { chave: string; texto: string }

const SITUACAO_NO_CHIP: Record<SituacaoFiltro, string> = { ATIVO: 'Ativos', INATIVO: 'Inativos', TODOS: 'Ativos e inativos' };
const REGISTRO_NO_CHIP: Record<RegistroDoFiltro, string> = {
  NUNCA: 'Nunca registrou', HA_MAIS_DE_7: 'Último registro há mais de 7 dias', HA_MAIS_DE_14: 'Último registro há mais de 14 dias',
  HA_MAIS_DE_30: 'Último registro há mais de 30 dias',
};
/** O prazo sozinho num chip ("Em 2 a 3 dias") não diz de quê. */
const PRAZO_NO_CHIP: Partial<Record<FaseDoFiltro, string>> = {
  AVISO: 'Atualização em 2 a 3 dias', NENHUMA: 'Atualização em mais de 3 dias', SEM_PASTA: 'Sem prazo de atualização',
};
const rotuloDe = <T extends string>(valor: T, opcoes: readonly { valor: T; rotulo: string }[]) => opcoes.find((o) => o.valor === valor)?.rotulo ?? valor;

/**
 * Os chips do topo do painel: o que está marcado no rascunho agora, só dos filtros à vista (`visiveis`; a ordem nunca),
 * um por valor e com o texto curto que se entende sozinho ("Inativos", "Sem acesso", "Atualização em 2 a 3 dias").
 */
export function chipsDoRascunho(
  f: FiltrosDeAlunos,
  visiveis: readonly ChaveDoFiltro[],
  nomeDe: (id: string) => string | null = () => null,
  nomeDaTag: (id: string) => string | null = () => null,
): ChipDoRascunho[] {
  const ve = (c: ChaveDoFiltro) => visiveis.includes(c);
  const chips: ChipDoRascunho[] = [];
  if (ve('situacao') && f.situacao !== 'ATIVO') chips.push({ chave: 'situacao', texto: SITUACAO_NO_CHIP[f.situacao] });
  if (ve('responsavel')) for (const r of f.responsaveis) chips.push({ chave: `responsavel:${r}`, texto: rotuloDoResponsavel(r, nomeDe) });
  if (ve('tag')) for (const t of f.tags) chips.push({ chave: `tag:${t}`, texto: nomeDaTag(t) ?? 'Outra tag' });
  if (ve('profissao')) for (const p of f.profissoes) chips.push({ chave: `profissao:${p}`, texto: p === PROFISSAO_NAO_INFORMADA ? 'Sem profissão informada' : p });
  if (ve('acesso')) for (const a of f.acesso) chips.push({ chave: `acesso:${a}`, texto: rotuloDe(a, ACESSOS) });
  if (ve('atualizacao')) for (const a of f.atualizacao) chips.push({ chave: `atualizacao:${a}`, texto: PRAZO_NO_CHIP[a] ?? rotuloDe(a, FASES) });
  if (ve('registro') && f.registro) chips.push({ chave: 'registro', texto: REGISTRO_NO_CHIP[f.registro] });
  if (ve('patente') && f.patente) chips.push({ chave: 'patente', texto: `Elo ${rotuloDe(f.patente, PATENTES)}` });
  if (ve('semNascimento') && f.semNascimento) chips.push({ chave: 'semNascimento', texto: ROTULO_SEM_NASCIMENTO });
  if (ve('plano') && f.plano) chips.push({ chave: 'plano', texto: rotuloDe(f.plano, PLANOS) });
  if (ve('pasta') && f.pastaARenovar) chips.push({ chave: 'pasta', texto: 'Pasta a renovar' });
  if (ve('emAtraso') && f.emAtraso) chips.push({ chave: 'emAtraso', texto: 'Em atraso' });
  return chips;
}

/** O ✕ de um chip do topo do painel: tira só aquele valor do rascunho. */
export function semOChipDoRascunho(f: FiltrosDeAlunos, chave: string): FiltrosDeAlunos {
  const i = chave.indexOf(':');
  const filtro = i < 0 ? chave : chave.slice(0, i);
  const valor = i < 0 ? '' : chave.slice(i + 1);
  switch (filtro) {
    case 'responsavel': return { ...f, responsaveis: f.responsaveis.filter((r) => r !== valor) };
    case 'tag': return { ...f, tags: f.tags.filter((t) => t !== valor) };
    case 'profissao': return { ...f, profissoes: f.profissoes.filter((p) => p !== valor) };
    case 'acesso': return { ...f, acesso: f.acesso.filter((a) => a !== valor) };
    case 'atualizacao': return { ...f, atualizacao: f.atualizacao.filter((a) => a !== valor) };
    case 'situacao': case 'registro': case 'patente': case 'semNascimento': case 'plano': case 'pasta': case 'emAtraso': return semOFiltro(f, filtro);
    default: return f;
  }
}
