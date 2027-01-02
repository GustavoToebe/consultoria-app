import type { PaginaDoPost } from '../api/posts';
import type { CartaoDeResposta } from './respostasDaRevisao';
import { LIMITES_DO_POST, PAGINAS_MAXIMAS } from './post';

/**
 * O feedback do aluno em um post: o que ele escreveu na atualização vira os balões da página Feedbacks. O texto nunca muda sozinho:
 * a pessoa edita, e o que passa do limite trava em vez de ser cortado. É dado sensível: vive só na memória do app, por usuário, e
 * nunca vai para o endereço, para o aparelho nem para log.
 */
export interface RespostaParaOPost { id: string; pergunta: string; texto: string }

/** Um texto escolhido e a atualização (`origem`) de onde ele saiu: sem a origem a API não tem como conferir a autorização. */
export interface FeedbackDoAluno { texto: string; origem: string }

/**
 * Desligado até as telas do item 45 (`docs/planos/criador-de-posts-24-12.md`): a do aluno autorizar e a da revisão mostrar o
 * estado. Ligar junto com elas, a Ajuda e a novidade. A API já recusa o texto de quem não autorizou.
 */
export const FEEDBACK_EM_POST_LIGADO: boolean = false;
/** Quantos feedbacks cabem num post só de feedbacks. */
export const FEEDBACKS_MAXIMOS = LIMITES_DO_POST.feedbacks * PAGINAS_MAXIMAS;

/** O que o aluno escreveu com as próprias palavras: resposta curta ("Sim, 3 vezes") e número ficam de fora. */
export const respostasParaOPost = (cartoes: readonly CartaoDeResposta[]): RespostaParaOPost[] => cartoes.flatMap((c) =>
  (c.lida?.forma === 'texto' && (c.p.tipo === 'TEXTO_LONGO' || (c.p.tipo === 'TEXTO' && c.longo)) ? [{ id: c.p.id, pergunta: c.p.rotulo, texto: c.lida.texto }] : []));

const semAcento = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Ligações do nome e o que é curto demais para identificar alguém. */
const LIGACOES = new Set(['dos', 'das', 'del']);
const MEDIDA = /\d+(?:[.,]\d+)?\s*(?:kg|quilos?|kilos?|cm|%)/i;

/** O que conferir antes de publicar: ajuda a achar, não garante que o texto não identifica ninguém. */
export function avisosDoFeedback(texto: string, nomeDoAluno: string | null): string[] {
  const palavras = new Set(semAcento(texto).split(/[^\p{L}\p{N}]+/u));
  const nomes = semAcento(nomeDoAluno ?? '').split(/\s+/).filter((n) => n.length > 2 && !LIGACOES.has(n));
  return [
    ...(nomes.some((n) => palavras.has(n)) ? ['Tem o nome do aluno.'] : []),
    ...(MEDIDA.test(texto) ? ['Tem peso ou medida.'] : []),
  ];
}

/** Por que ainda não dá para usar os textos escolhidos; `null` quando dá. */
export function motivoDosFeedbacks({ textos, guardados, autorizou }: { textos: readonly string[]; guardados: number; autorizou: boolean }): string | null {
  if (!textos.length) return 'Escolha uma resposta.';
  if (textos.some((t) => !t.trim())) return 'Há um texto em branco.';
  if (textos.some((t) => t.trim().length > LIMITES_DO_POST.feedback)) return `Deixe cada texto com até ${LIMITES_DO_POST.feedback} letras.`;
  if (textos.length + guardados > FEEDBACKS_MAXIMOS) return `Um post leva até ${FEEDBACKS_MAXIMOS} feedbacks.`;
  return autorizou ? null : 'Confirme que o aluno autorizou.';
}

/** Três balões por página, na ordem em que foram escolhidos; a página leva as origens dos balões dela. */
export function paginasDeFeedbacks(feedbacks: readonly FeedbackDoAluno[]): Partial<PaginaDoPost>[] {
  const por = LIMITES_DO_POST.feedbacks;
  return Array.from({ length: Math.ceil(feedbacks.length / por) }, (_, i) => {
    const daPagina = feedbacks.slice(i * por, (i + 1) * por);
    return { tipo: 'FEEDBACKS', titulo: 'Feedbacks', itens: daPagina.map((f) => f.texto), origens: [...new Set(daPagina.map((f) => f.origem))] };
  });
}

let guardado: { usuarioId: string; feedbacks: FeedbackDoAluno[] } | null = null;

/** O que esta pessoa já juntou, de um ou mais alunos; o de outro login no mesmo aparelho não aparece. */
export const feedbacksGuardados = (usuarioId: string): readonly FeedbackDoAluno[] => (guardado?.usuarioId === usuarioId ? guardado.feedbacks : []);
export function guardarFeedbacks(usuarioId: string, feedbacks: readonly FeedbackDoAluno[]) {
  guardado = { usuarioId, feedbacks: feedbacks.map((f) => ({ texto: f.texto.trim(), origem: f.origem })) };
}
export function esquecerFeedbacks() { guardado = null; }
