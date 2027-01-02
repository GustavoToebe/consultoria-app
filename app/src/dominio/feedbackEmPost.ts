import type { PaginaDoPost } from '../api/posts';
import type { CartaoDeResposta } from './respostasDaRevisao';
import { LIMITES_DO_POST, novaPagina, PAGINAS_MAXIMAS, type PaginaEmEdicao } from './post';

/**
 * O feedback do aluno em um post: o que ele escreveu na atualização vira os balões da página Feedbacks. O texto nunca muda sozinho:
 * a pessoa edita, e o que passa do limite trava em vez de ser cortado. É dado sensível: vive só na memória do app, por usuário, e
 * nunca vai para o endereço, para o aparelho nem para log.
 */
export interface RespostaParaOPost { id: string; pergunta: string; texto: string }

/** Um texto escolhido e a atualização (`origem`) de onde ele saiu: sem a origem a API não tem como conferir a autorização. */
export interface FeedbackDoAluno { texto: string; origem: string }

/**
 * Item 45 de `docs/planos/criador-de-posts-24-12.md`. Falso esconde o convite a autorizar e o "Usar em um post"; retirar e os
 * avisos do editor continuam. A API recusa o texto de quem não autorizou de qualquer jeito.
 */
export const FEEDBACK_EM_POST_LIGADO: boolean = true;
/** A linha da Conta do aluno: desligado, só quem já autorizou a vê, para retirar. */
export const usoDoFeedbackAparece = (autorizadoEm: string | null | undefined, ligado = FEEDBACK_EM_POST_LIGADO): boolean => ligado || !!autorizadoEm;
export const SEM_AUTORIZACAO_DO_ALUNO = 'FEEDBACK_EM_POST_NAO_AUTORIZADO';
export const SEM_CONFERIR_O_TRECHO = 'FEEDBACK_EM_POST_SEM_CONFIRMACAO';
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
export function motivoDosFeedbacks({ textos, guardados, conferiu }: { textos: readonly string[]; guardados: number; conferiu: boolean }): string | null {
  if (!textos.length) return 'Escolha uma resposta.';
  if (textos.some((t) => !t.trim())) return 'Há um texto em branco.';
  if (textos.some((t) => t.trim().length > LIMITES_DO_POST.feedback)) return `Deixe cada texto com até ${LIMITES_DO_POST.feedback} letras.`;
  if (textos.length + guardados > FEEDBACKS_MAXIMOS) return `Um post leva até ${FEEDBACKS_MAXIMOS} feedbacks.`;
  return conferiu ? null : 'Marque que você conferiu o trecho.';
}

/** Três balões por página, na ordem em que foram escolhidos; a página leva as origens dos balões dela. */
export function paginasDeFeedbacks(feedbacks: readonly FeedbackDoAluno[]): Partial<PaginaDoPost>[] {
  const por = LIMITES_DO_POST.feedbacks;
  return Array.from({ length: Math.ceil(feedbacks.length / por) }, (_, i) => {
    const daPagina = feedbacks.slice(i * por, (i + 1) * por);
    return {
      tipo: 'FEEDBACKS', titulo: 'Feedbacks', itens: daPagina.map((f) => f.texto), origens: [...new Set(daPagina.map((f) => f.origem))],
      origensDosItens: daPagina.map((f) => f.origem),
    };
  });
}

/** Apagou ou colou por cima: não é corte nem acréscimo, e quase nada do começo e do fim ficou. */
function trocado(antes: string, agora: string): boolean {
  if (!agora.trim()) return !!antes.trim();
  if (antes.includes(agora) || agora.includes(antes)) return false;
  const menor = Math.min(antes.length, agora.length);
  let i = 0;
  let f = 0;
  while (i < menor && antes[i] === agora[i]) i++;
  while (f < menor - i && antes[antes.length - 1 - f] === agora[agora.length - 1 - f]) f++;
  return (i + f) * 4 <= menor;
}

/**
 * Os donos dos itens depois de mexer na lista: editar mantém, o novo não tem dono e o `removido` leva o dele. Balão com dono
 * esvaziado ou trocado numa página misturada pode ser texto mudando de lugar: os donos deixam de ser conhecidos (`[]`).
 */
export function comItens(p: PaginaDoPost, itens: string[], removido?: number): Partial<PaginaDoPost> {
  if (!p.origensDosItens?.length) return { itens };
  const donos = p.origensDosItens.filter((_, i) => i !== removido);
  const antes = p.itens.filter((_, i) => i !== removido);
  if (new Set([...donos, ...(p.origens ?? [])]).size > 1 && donos.some((d, i) => d && trocado(antes[i] ?? '', itens[i] ?? ''))) return { itens, origensDosItens: [] };
  return { itens, origensDosItens: itens.map((_, i) => donos[i] ?? null) };
}

export const temTextoDeAluno = (p: PaginaDoPost): boolean => !!p.origens?.length;
/** O post sem nenhuma página com texto de aluno; nunca fica sem página. */
export function semTextoDeAluno(paginas: readonly PaginaEmEdicao[]): PaginaEmEdicao[] {
  const ficam = paginas.filter((p) => !temTextoDeAluno(p));
  return ficam.length ? ficam : [novaPagina()];
}
/** Página com origem e sem texto: a que a API escondeu (`paginasEscondidas` diz se há) ou a que a própria pessoa esvaziou. */
export const textoEscondido = (p: PaginaDoPost): boolean => temTextoDeAluno(p)
  && ![p.titulo, p.texto, p.textoAlternativo, ...p.itens, ...p.colunas.flatMap((c) => [c.titulo, ...c.itens])].some((t) => t.trim());

let guardado: { usuarioId: string; feedbacks: FeedbackDoAluno[] } | null = null;

/** O que esta pessoa já juntou, de um ou mais alunos; o de outro login no mesmo aparelho não aparece. */
export const feedbacksGuardados = (usuarioId: string): readonly FeedbackDoAluno[] => (guardado?.usuarioId === usuarioId ? guardado.feedbacks : []);
export function guardarFeedbacks(usuarioId: string, feedbacks: readonly FeedbackDoAluno[]) {
  guardado = { usuarioId, feedbacks: feedbacks.map((f) => ({ texto: f.texto.trim(), origem: f.origem })) };
}
export function esquecerFeedbacks() { guardado = null; }
