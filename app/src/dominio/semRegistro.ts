import type { AlunoSemRegistroCompleto, MotivoSemRegistro } from '../api/semRegistro';
import { dataEmBrasilia } from './agendaPresencial';
import type { TamanhoDoBloco } from './painelBlocos';
import { dataCurta } from './formatos';
import { linkDoWhatsAppComTexto, primeiroNome } from './inscricoes';
import { fraseDoAvisoEnviado, textoDaPrevia } from './reengajamento';
import { semAcento } from './telas';

/**
 * "Sem registro" (`docs/planos/sem-registro-cartao-e-tela-14-12.md`): o bloco do Início e a tela própria. A regra de quem entra
 * é da API (`SemRegistroService`: aluno ativo, com acesso ao app, com treino publicado e sem registro há mais de N dias; quem
 * nunca registrou conta do primeiro treino publicado; N = preferência `diasSemRegistro`); aqui só a apresentação: a regra
 * escrita, as faixas, as linhas, o WhatsApp, os filtros e a exportação. Funções puras.
 */

export const TITULO_DO_SEM_REGISTRO = 'Sem registro';
export const CAMINHO_DO_SEM_REGISTRO = '/treinador/sem-registro';
export const enderecoDoSemRegistro = (meus: boolean): string => `${CAMINHO_DO_SEM_REGISTRO}?meus=${meus}`;

const dias1 = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

/** A regra escrita sob o título, com o N da preferência (nunca fixo no texto). */
export const regraDoSemRegistro = (dias: number): string => `Alunos sem treino registrado há mais de ${dias1(dias)}`;

/** Vazio positivo: todos com treino registrado dentro dos N dias. */
export const vazioDoSemRegistro = (dias: number): string => `Todos os alunos registraram treino nos últimos ${dias1(dias)} ✓`;

/** O ⓘ do bloco e da tela: de onde vem o N, quem fica de fora e o aviso automático. */
export const AJUDA_DO_SEM_REGISTRO = [
  'Os dias vêm da sua escolha "Dias sem registro" (3, 7, 14 ou 30), guardada neste aparelho.',
  'Entram os alunos ativos com acesso ao app e com treino publicado. Quem nunca registrou conta os dias desde o primeiro treino publicado. A linha diz se o aluno nunca entrou, entrou e não registrou ou parou, e o WhatsApp leva o texto de cada caso.',
  'O "Aviso para quem sumiu" (Configurações) manda um aviso no celular do aluno, uma vez por sumiço; quando ele já saiu, a linha mostra a data.',
] as const;

/** Faixas de gravidade fixas (decisão do Gustavo, 14/12): de 7 e de 14 dias; a primeira começa no N do Início. */
export const LIMITES_DAS_FAIXAS: readonly number[] = [7, 14];

/** Cor da faixa: âmbar nos primeiros dias, laranja de 7 a 13, vermelho de 14 em diante (todas do tema). */
export type TomDaFaixa = 'atencao' | 'laranja' | 'perigo';

export interface FaixaDoSemRegistro {
  id: string;
  rotulo: string;
  /** Primeiro dia da faixa (inclusive). */
  min: number;
  tom: TomDaFaixa;
}

const tomDaFaixa = (min: number): TomDaFaixa => (min < 7 ? 'atencao' : min < 14 ? 'laranja' : 'perigo');

/**
 * Faixas a partir do N: quem entra tem mais de N dias (N + 1 em diante). Com N = 3, "4 a 6", "7 a 13" e "14 dias ou mais"; com
 * N = 7, a primeira some ("8 a 13" e "14 dias ou mais"); com N = 14 ou 30, uma só.
 */
export function faixasDoSemRegistro(dias: number, limites: readonly number[] = LIMITES_DAS_FAIXAS): FaixaDoSemRegistro[] {
  const inicios = [dias + 1, ...limites.filter((l) => l > dias + 1)].sort((a, b) => a - b);
  return inicios.map((min, i) => {
    const proximo = inicios[i + 1];
    return { id: `d${min}`, min, tom: tomDaFaixa(min), rotulo: proximo ? `${min} a ${proximo - 1} dias` : `${min} dias ou mais` };
  });
}

export const faixaDosDias = (dias: number, faixas: readonly FaixaDoSemRegistro[]): FaixaDoSemRegistro | undefined =>
  [...faixas].reverse().find((f) => dias >= f.min) ?? faixas[0];

/** O que a linha precisa (o item do `/painel` ou o da tela). */
export interface AlunoParaLinha {
  id: string;
  nome: string;
  ultimoRegistro: string | null;
  avisoEnviadoEm?: string | null;
  planoDesde?: string | null;
  dias?: number;
  ultimaSessao?: string | null;
  telefone?: string | null;
  motivo?: MotivoSemRegistro;
}

export interface LinhaDoSemRegistro {
  alunoId: string;
  nome: string;
  dias: number;
  /** "há 12 dias". */
  diasTexto: string;
  /** "Último treino: 02/12 · Treino A", ou "Nunca registrou · plano desde 20/11". */
  ultimo: string;
  /** "Aviso enviado em 03/12" (o push do sumiço atual) ou `null`. */
  aviso: string | null;
  faixa: FaixaDoSemRegistro | undefined;
  falado: string;
  href: string;
}

/** Só a primeira letra: o nome da sessão ("Treino A") fica como o treinador escreveu. */
const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

const diasEntre = (de: string, ate: string): number => Math.round((Date.parse(ate.slice(0, 10)) - Date.parse(de.slice(0, 10))) / 86_400_000);

export const ROTULOS_DO_MOTIVO: Readonly<Record<MotivoSemRegistro, string>> = {
  NUNCA_ENTROU: 'Nunca entrou', NAO_REGISTROU: 'Entrou e não registrou', PAROU: 'Parou',
};

export function textoDoUltimo(a: Pick<AlunoParaLinha, 'ultimoRegistro' | 'planoDesde' | 'ultimaSessao' | 'motivo'>): string {
  // Histórico trazido de fora: tem treino anotado, mas nunca abriu o app.
  if (a.motivo === 'NUNCA_ENTROU') {
    return `Nunca entrou no app${a.ultimoRegistro ? ` · último treino ${dataCurta(a.ultimoRegistro)}` : a.planoDesde ? ` · plano desde ${dataCurta(a.planoDesde)}` : ''}`;
  }
  if (a.motivo === 'NAO_REGISTROU') return `Entrou, nunca registrou${a.planoDesde ? ` · plano desde ${dataCurta(a.planoDesde)}` : ''}`;
  if (a.ultimoRegistro) return `Último treino: ${dataCurta(a.ultimoRegistro)}${a.ultimaSessao ? ` · ${a.ultimaSessao}` : ''}`;
  return a.planoDesde ? `Nunca registrou · plano desde ${dataCurta(a.planoDesde)}` : 'Nunca registrou';
}

/** As linhas na ordem que vieram (a API manda mais dias primeiro). */
export function linhasDoSemRegistro(alunos: readonly AlunoParaLinha[], o: { hoje: string; faixas: readonly FaixaDoSemRegistro[] }): LinhaDoSemRegistro[] {
  return alunos.map((a) => {
    const base = a.ultimoRegistro ?? a.planoDesde ?? null;
    const dias = a.dias ?? (base ? diasEntre(base, o.hoje) : 0);
    const diasTexto = `há ${dias1(dias)}`;
    const ultimo = textoDoUltimo(a);
    const aviso = fraseDoAvisoEnviado(a.avisoEnviadoEm, o.hoje);
    return {
      alunoId: a.id, nome: a.nome, dias, diasTexto, ultimo, aviso, faixa: faixaDosDias(dias, o.faixas), href: `/treinador/alunos/${a.id}`,
      falado: `${a.nome}, sem registro ${diasTexto}, ${minuscula(ultimo)}${aviso ? `, ${minuscula(aviso)}` : ''}. Abrir a ficha`,
    };
  });
}

/** Quantas linhas o bloco mostra pelo tamanho (o mesmo das Notas para ver): Pequeno 3, Médio 5, Grande 10. */
export const limiteDoSemRegistroNoBloco = (tamanho: TamanhoDoBloco): 3 | 5 | 10 => (tamanho === 1 ? 3 : tamanho === 2 ? 5 : 10);

// ---- WhatsApp ----

export const MOTIVO_SEM_TELEFONE = 'Sem telefone no cadastro.';

/** Nome do botão do WhatsApp; sem telefone, o motivo vai no próprio nome (o `accessibilityHint` não chega à web). */
export const rotuloDoLembrete = (nome: string, comTelefone: boolean): string =>
  comTelefone ? `Lembrar ${nome} no WhatsApp` : `Lembrar ${nome} no WhatsApp (sem telefone no cadastro)`;

/** O texto de cada motivo; quem parou recebe o do "Aviso para quem sumiu" (`aviso`, o que a consultoria escreveu). */
export function mensagemDoLembrete(motivo: MotivoSemRegistro | undefined, aviso: string): string {
  if (motivo === 'NUNCA_ENTROU') return 'Oi, {primeiro_nome}! Seu treino já está no app, mas você ainda não entrou. Quer ajuda para acessar?';
  if (motivo === 'NAO_REGISTROU') return 'Oi, {primeiro_nome}! Vi que você já entrou no app, mas ainda não registrou nenhum treino. Ficou alguma dúvida?';
  return aviso;
}

/** `wa.me` com o texto do motivo (editável no WhatsApp); `null` sem telefone válido. */
export function linkDoLembrete(a: Pick<AlunoParaLinha, 'nome' | 'telefone' | 'motivo'>, aviso: string): string | null {
  return linkDoWhatsAppComTexto(a.telefone, textoDaPrevia(mensagemDoLembrete(a.motivo, aviso), { primeiroNome: primeiroNome(a.nome), consultoria: '' }));
}

// ---- Tela: grupos, filtros, ordem e exportação ----

/** O segmentado "Ordenar por" da tela (o mesmo `Escolha` da lista de Alunos). */
export type OrdemDoSemRegistro = 'dias' | 'nome';
export const ORDENS_DO_SEM_REGISTRO: readonly { valor: OrdemDoSemRegistro; rotulo: string }[] = [
  { valor: 'dias', rotulo: 'Mais dias sem registro' },
  { valor: 'nome', rotulo: 'Nome' },
];

export type AvisoDoFiltro = 'enviado' | 'nao';
export const AVISOS_DO_FILTRO: readonly { valor: AvisoDoFiltro | 'todos'; rotulo: string }[] = [
  { valor: 'todos', rotulo: 'Todos' }, { valor: 'enviado', rotulo: 'Já enviado' }, { valor: 'nao', rotulo: 'Não enviado' },
];
export const NENHUM_RESPONSAVEL = 'nenhum';
/** O "Meus alunos" do filtro de responsável (o mesmo `MEUS` de `dominio/filtrosDeAlunos`). */
const MEUS = 'meus';

/** O painel "Filtros": responsável e tag com os mesmos valores do painel de Alunos (`MEUS`, `nenhum`, ids), mais o aviso. */
export interface FiltrosDoSemRegistro {
  responsaveis: string[];
  tags: string[];
  aviso: AvisoDoFiltro | null;
}

export const FILTROS_VAZIOS: FiltrosDoSemRegistro = { responsaveis: [], tags: [], aviso: null };

/** Só "Meus alunos" no responsável: a API já filtra (`meus=true`), como o painel do Início e o selo do menu. */
export const soOsMeus = (f: FiltrosDoSemRegistro): boolean => f.responsaveis.length === 1 && f.responsaveis[0] === MEUS;

const porNome = (x: { nome: string }, y: { nome: string }) => x.nome.localeCompare(y.nome, 'pt-BR');

/** Busca no nome (sem acento, como a lista de Alunos), filtros (OU dentro de cada um, E entre eles) e a ordem. */
export function itensDaTela(itens: readonly AlunoSemRegistroCompleto[], f: FiltrosDoSemRegistro, o: { ordem: OrdemDoSemRegistro; busca: string; usuarioId?: string | null }): AlunoSemRegistroCompleto[] {
  const termo = semAcento(o.busca);
  const doResponsavel = (a: AlunoSemRegistroCompleto) => f.responsaveis.some((r) => (r === MEUS ? !!o.usuarioId && a.responsavel?.id === o.usuarioId
    : r === NENHUM_RESPONSAVEL ? !a.responsavel : a.responsavel?.id === r));
  const lista = itens.filter((a) => (!termo || semAcento(a.nome).includes(termo))
    && (!f.responsaveis.length || doResponsavel(a))
    && (!f.tags.length || a.tags.some((t) => f.tags.includes(t.id)))
    && (!f.aviso || (f.aviso === 'enviado') === !!a.avisoEnviadoEm));
  return o.ordem === 'nome' ? lista.sort(porNome) : lista.sort((x, y) => y.dias - x.dias || porNome(x, y));
}

/** Os chips de motivo da tela (vazio = todos). */
export const doMotivo = <T extends { motivo: MotivoSemRegistro }>(itens: readonly T[], motivo: MotivoSemRegistro | ''): T[] =>
  (motivo ? itens.filter((a) => a.motivo === motivo) : [...itens]);

/** As opções dos chips, com a contagem de cada motivo sobre a busca e os filtros em uso. */
export const contagemPorMotivo = (itens: readonly { motivo: MotivoSemRegistro }[]): { valor: MotivoSemRegistro | ''; rotulo: string }[] => [
  { valor: '', rotulo: `Todos · ${itens.length}` },
  ...(Object.keys(ROTULOS_DO_MOTIVO) as MotivoSemRegistro[]).map((m) => ({ valor: m, rotulo: `${ROTULOS_DO_MOTIVO[m]} · ${itens.filter((a) => a.motivo === m).length}` })),
];

/** "Voltaram a registrar": a mesma busca e a mesma ordem (dias = quantos ficou sem registro). */
export function voltaramDaTela<T extends { nome: string; diasParado: number }>(itens: readonly T[], o: { ordem: OrdemDoSemRegistro; busca: string }): T[] {
  const termo = semAcento(o.busca);
  const lista = itens.filter((v) => !termo || semAcento(v.nome).includes(termo));
  return o.ordem === 'nome' ? lista.sort(porNome) : lista.sort((x, y) => y.diasParado - x.diasParado || porNome(x, y));
}

/** A frase do subtítulo de cada grupo, pela cor da faixa. */
const SIGNIFICADO_DA_FAIXA: Record<TomDaFaixa, string> = {
  perigo: 'Sem registrar há duas semanas ou mais.',
  laranja: 'Sem registrar há uma semana ou mais.',
  atencao: 'Sem registrar há poucos dias.',
};

export interface GrupoDoSemRegistro {
  faixa: FaixaDoSemRegistro;
  /** "5 alunos · Sem registrar há duas semanas ou mais." (o padrão dos grupos de Alunos). */
  resumo: string;
  itens: AlunoSemRegistroCompleto[];
}

/** Um grupo por faixa, da mais urgente (mais dias) para a menos; grupo vazio não aparece. A ordem de dentro é a da lista. */
export function gruposDoSemRegistro(itens: readonly AlunoSemRegistroCompleto[], faixas: readonly FaixaDoSemRegistro[]): GrupoDoSemRegistro[] {
  return [...faixas].reverse()
    .map((faixa) => ({ faixa, itens: itens.filter((a) => faixaDosDias(a.dias, faixas)?.id === faixa.id) }))
    .filter((g) => g.itens.length > 0)
    .map((g) => ({ ...g, resumo: `${g.itens.length} ${g.itens.length === 1 ? 'aluno' : 'alunos'} · ${SIGNIFICADO_DA_FAIXA[g.faixa.tom]}` }));
}

/** O ⓘ da tela: o que conta como registro, as faixas (com o N da preferência) e o aviso automático. */
export function ajudaDaTela(faixas: readonly FaixaDoSemRegistro[]): readonly [string, string, string] {
  const nomes = faixas.map((f) => f.rotulo.replace(' dias', ''));
  const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0] ?? '';
  return [
    'Registro é qualquer série que o aluno lança no app (carga, repetições ou o ✓) ou um cardio por conta própria. Quem nunca registrou conta desde o primeiro treino publicado.',
    `Faixas de dias sem registro: ${lista}. Entram alunos ativos, com acesso e treino publicado.`,
    'O aviso automático ("Aviso para quem sumiu", em Configurações) vai ao celular do aluno uma vez por sumiço. No WhatsApp, quem parou leva esse texto; quem nunca entrou ou nunca registrou leva um texto próprio.',
  ];
}

const celula = (v: string) => (/[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** CSV (separador `;`, como a exportação do Financeiro) das linhas escolhidas. Sem telefone. */
export function csvDoSemRegistro(itens: readonly AlunoSemRegistroCompleto[]): string {
  const cabeca = ['aluno', 'dias_sem_registro', 'ultimo_treino', 'sessao', 'plano_desde', 'pasta', 'responsavel', 'aviso_enviado_em', 'motivo'];
  const linhas = itens.map((a) => [a.nome, String(a.dias), a.ultimoRegistro ?? '', a.ultimaSessao ?? '', a.planoDesde ?? '', a.pasta?.titulo ?? '',
    a.responsavel?.nome ?? '', a.avisoEnviadoEm ? dataEmBrasilia(a.avisoEnviadoEm) : '', ROTULOS_DO_MOTIVO[a.motivo]].map(celula).join(';'));
  return [cabeca.join(';'), ...linhas].join('\n');
}
