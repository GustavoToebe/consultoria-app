import type { AlunoSemRegistroCompleto } from '../api/semRegistro';
import { dataEmBrasilia } from './agendaPresencial';
import type { TamanhoDoBloco } from './painelBlocos';
import { dataCurta } from './formatos';
import { linkDoWhatsAppComTexto, primeiroNome } from './inscricoes';
import { fraseDoAvisoEnviado, textoDaPrevia } from './reengajamento';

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
  'Entram os alunos ativos com acesso ao app e com treino publicado. Quem nunca registrou conta os dias desde o primeiro treino publicado.',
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

export function textoDoUltimo(a: Pick<AlunoParaLinha, 'ultimoRegistro' | 'planoDesde' | 'ultimaSessao'>): string {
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

/** `wa.me` com o texto do "Aviso para quem sumiu" (o mesmo do push, editável no WhatsApp); `null` sem telefone válido. */
export function linkDoLembrete(a: Pick<AlunoParaLinha, 'nome' | 'telefone'>, mensagem: string): string | null {
  return linkDoWhatsAppComTexto(a.telefone, textoDaPrevia(mensagem, { primeiroNome: primeiroNome(a.nome), consultoria: '' }));
}

// ---- Tela: filtros, ordem e exportação ----

export type OrdemDoSemRegistro = 'dias' | 'nome' | 'ultimo';
export const ORDENS_DO_SEM_REGISTRO: readonly { valor: OrdemDoSemRegistro; rotulo: string }[] = [
  { valor: 'dias', rotulo: 'Mais dias sem registro' },
  { valor: 'nome', rotulo: 'Nome' },
  { valor: 'ultimo', rotulo: 'Último treino' },
];

export type AvisoDoFiltro = 'enviado' | 'nao';
export const NENHUM_RESPONSAVEL = 'nenhum';

export interface FiltrosDoSemRegistro {
  faixa: string | null;
  tag: string | null;
  /** Id do membro, `nenhum` (sem responsável) ou `null` (todos). */
  responsavel: string | null;
  aviso: AvisoDoFiltro | null;
  ordem: OrdemDoSemRegistro;
}

export const FILTROS_VAZIOS: FiltrosDoSemRegistro = { faixa: null, tag: null, responsavel: null, aviso: null, ordem: 'dias' };

export const filtrando = (f: FiltrosDoSemRegistro): boolean => !!(f.faixa || f.tag || f.responsavel || f.aviso);

/** Filtra e ordena. Empate (e "Nome") pela ordem de nome em português; "Último treino": o mais antigo primeiro, nunca no fim. */
export function itensDaTela(itens: readonly AlunoSemRegistroCompleto[], f: FiltrosDoSemRegistro, faixas: readonly FaixaDoSemRegistro[]): AlunoSemRegistroCompleto[] {
  const lista = itens.filter((a) =>
    (!f.faixa || faixaDosDias(a.dias, faixas)?.id === f.faixa)
    && (!f.tag || a.tags.some((t) => t.id === f.tag))
    && (!f.responsavel || (f.responsavel === NENHUM_RESPONSAVEL ? !a.responsavel : a.responsavel?.id === f.responsavel))
    && (!f.aviso || (f.aviso === 'enviado') === !!a.avisoEnviadoEm));
  const porNome = (x: AlunoSemRegistroCompleto, y: AlunoSemRegistroCompleto) => x.nome.localeCompare(y.nome, 'pt-BR');
  if (f.ordem === 'nome') return lista.sort(porNome);
  if (f.ordem === 'ultimo') {
    return lista.sort((x, y) => (x.ultimoRegistro && y.ultimoRegistro ? x.ultimoRegistro.localeCompare(y.ultimoRegistro)
      : x.ultimoRegistro ? -1 : y.ultimoRegistro ? 1 : 0) || porNome(x, y));
  }
  return lista.sort((x, y) => y.dias - x.dias || porNome(x, y));
}

const celula = (v: string) => (/[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** CSV (separador `;`, como a exportação do Financeiro) das linhas escolhidas. Sem telefone. */
export function csvDoSemRegistro(itens: readonly AlunoSemRegistroCompleto[]): string {
  const cabeca = ['aluno', 'dias_sem_registro', 'ultimo_treino', 'sessao', 'plano_desde', 'pasta', 'responsavel', 'aviso_enviado_em'];
  const linhas = itens.map((a) => [a.nome, String(a.dias), a.ultimoRegistro ?? '', a.ultimaSessao ?? '', a.planoDesde ?? '', a.pasta?.titulo ?? '',
    a.responsavel?.nome ?? '', a.avisoEnviadoEm ? dataEmBrasilia(a.avisoEnviadoEm) : ''].map(celula).join(';'));
  return [cabeca.join(';'), ...linhas].join('\n');
}
