import type { AvisoDeNotaNoTreino } from '../api/avisosDeNota';
import type { SessaoConcluidaDoServidor } from '../api/tipos';
import { comMaiuscula, dataRelativa } from './datasRelativas';
import type { TamanhoDoBloco } from './painelBlocos';

/**
 * Bloco "Notas para ver" do Início do treinador (D7 e D15, regra `NOTA_NO_TREINO`): as notas que os alunos escreveram nos
 * exercícios e que o treinador ainda não abriu (`vistoEm` nulo), uma linha por nota, da mais nova à mais antiga, com o aluno,
 * o exercício e um trecho curto. Tocar abre o "Ver treino" (que marca o "Visto" e tira a nota daqui). A API manda até
 * {@link LIMITE_DOS_AVISOS} avisos (vistos e não vistos) dos últimos {@link DIAS_DOS_AVISOS} dias e não manda total: no teto,
 * a contagem ganha "+" ("12+"), nunca um total inventado.
 */
export const DIAS_DOS_AVISOS = 14;
export const LIMITE_DOS_AVISOS = 50;
/** Caracteres do trecho na linha (o servidor já corta; aqui cabe numa ou duas linhas do bloco). */
export const TAMANHO_DO_TRECHO = 90;
export const TITULO_DAS_NOTAS = 'Notas para ver';
export const PERIODO_DAS_NOTAS = `Últimos ${DIAS_DOS_AVISOS} dias`;
export const VAZIO_DAS_NOTAS = `Nenhuma nota para ver nos últimos ${DIAS_DOS_AVISOS} dias.`;
/** Exercício que já não está na versão do plano (o servidor manda o nome nulo). */
export const EXERCICIO_SEM_NOME = 'Exercício fora do plano';
/** A nota existe, mas o treino não foi salvo (ou ainda não chegou ao servidor): não há "Ver treino" para abrir. */
export const TREINO_NAO_ENCONTRADO = 'Esse treino ainda não foi salvo pelo aluno. A nota aparece aqui até ele salvar.';
export const NOTAS_NAO_CARREGARAM = 'As notas para ver não carregaram.';

/** Do mais novo ao mais antigo (`criadoEm`); empate pelo id, para a ordem não depender da resposta. */
export function ordenarAvisos(avisos: readonly AvisoDeNotaNoTreino[]): AvisoDeNotaNoTreino[] {
  return [...avisos].sort((a, b) => (a.criadoEm === b.criadoEm ? a.id.localeCompare(b.id) : a.criadoEm < b.criadoEm ? 1 : -1));
}

/** As notas para ver: sem "Visto", na ordem de {@link ordenarAvisos}. */
export function notasParaVer(avisos: readonly AvisoDeNotaNoTreino[]): AvisoDeNotaNoTreino[] {
  return ordenarAvisos(avisos.filter((a) => !a.vistoEm));
}

/**
 * Quantas notas para ver, como texto do "Ver todas (N)": "3"; com a lista da API no teto ({@link LIMITE_DOS_AVISOS}), "3+",
 * porque pode haver mais fora da resposta. Zero é sempre "0".
 */
export function contagemDasNotas(avisos: readonly Pick<AvisoDeNotaNoTreino, 'vistoEm'>[]): string {
  const n = avisos.filter((a) => !a.vistoEm).length;
  return n > 0 && avisos.length >= LIMITE_DOS_AVISOS ? `${n}+` : String(n);
}

/** Linha de cima da lista inteira: "1 nota para ver", "3 notas para ver", "50+ notas para ver" (a contagem de {@link contagemDasNotas}). */
export const textoDaContagem = (contagem: string): string => `${contagem} ${contagem === '1' ? 'nota' : 'notas'} para ver`;

/** O "Ver todas (N)" aparece quando sobra nota fora do bloco ou quando a API pode ter mais (teto). */
export const temMaisNotas = (paraVer: number, limite: number, contagem: string): boolean => paraVer > limite || contagem.endsWith('+');

/**
 * Trecho curto da nota: espaços e quebras viram um espaço; até `maximo` caracteres, cortado no último espaço (se ele não
 * come mais que um terço) e com "…". Vazio ou nulo dá nulo (a linha fica sem trecho).
 */
export function trechoCurto(texto: string | null | undefined, maximo = TAMANHO_DO_TRECHO): string | null {
  const limpo = texto?.replace(/\s+/g, ' ').trim();
  if (!limpo) return null;
  if (limpo.length <= maximo) return limpo;
  const corte = limpo.slice(0, maximo);
  const espaco = corte.lastIndexOf(' ');
  return `${(espaco >= (maximo * 2) / 3 ? corte.slice(0, espaco) : corte).replace(/[\s.,;:!?…-]+$/, '')}…`;
}

export interface LinhaDaNota {
  chave: string;
  alunoId: string;
  alunoNome: string;
  exercicio: string;
  /** Nulo: sem texto (ou sem `ALUNO_SENSIVEL_LER`, que o bloco nem mostra). */
  trecho: string | null;
  /** "Hoje", "Ontem", "Há 3 dias", "17/11": o dia do treino. */
  quando: string;
  /** Nome da linha para o leitor de tela, com o que o toque faz. */
  falado: string;
}

/** A linha de uma nota. `hoje` é o dia de Brasília (`hojeEmBrasilia`). */
export function linhaDaNota(a: AvisoDeNotaNoTreino, hoje: string): LinhaDaNota {
  const exercicio = a.exercicioNome?.trim() || EXERCICIO_SEM_NOME;
  const trecho = trechoCurto(a.trecho);
  const quando = comMaiuscula(dataRelativa(a.data, hoje));
  return {
    chave: a.id, alunoId: a.alunoId, alunoNome: a.alunoNome, exercicio, trecho, quando,
    falado: `${a.alunoNome}, ${exercicio}, ${quando.toLowerCase()}${trecho ? `: ${trecho}` : ''}. Ver treino`,
  };
}

/** Linhas que cabem no bloco: Pequeno 3, Médio 5, Grande 10 (as mesmas dos Aniversários). */
export const limiteDeNotasNoBloco = (tamanho: TamanhoDoBloco): 3 | 5 | 10 => (tamanho === 1 ? 3 : tamanho === 2 ? 5 : 10);

/** O treino concluído da nota: mesma sessão do plano e mesmo dia, com `id` do servidor (o "Ver treino" precisa dele). */
export function sessaoDaNota<S extends Pick<SessaoConcluidaDoServidor, 'id' | 'sessaoUid' | 'data'>>(
  sessoes: readonly S[], nota: Pick<AvisoDeNotaNoTreino, 'sessaoUid' | 'data'>,
): S | null {
  return sessoes.find((s) => !!s.id && s.sessaoUid === nota.sessaoUid && s.data === nota.data) ?? null;
}
