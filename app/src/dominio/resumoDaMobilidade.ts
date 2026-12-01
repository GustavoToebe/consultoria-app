import { type ConteudoMobilidade, type ItemMobilidade, observacaoDoItemValida, type SecaoMobilidade } from './mobilidade';
import { videoValido } from './video';

/**
 * Resumo do editor de mobilidade (receita do treino, 30/11): só contagens do que está no editor (salvo ou não), sem meta,
 * média nem cor de bom/ruim. As pendências são o que o aluno receberia incompleto ou o que trava o salvar.
 */
export type TipoDePendencia = 'semNome' | 'semPrescricao' | 'linkInvalido' | 'secaoSemItem';

export interface PendenciaDaMobilidade {
  tipo: TipoDePendencia;
  secaoUid: string;
  /** Nulo na seção sem item. */
  itemUid: string | null;
  /** "Aquecimento · Item 2 sem prescrição". */
  texto: string;
}

export interface ResumoDaMobilidade {
  secoes: number;
  itens: number;
  comVideo: number;
  /** Itens por seção, na ordem do editor (as barras). */
  porSecao: { uid: string; titulo: string; itens: number }[];
  pendencias: PendenciaDaMobilidade[];
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "3 seções · 10 itens". */
export const textoDosTotais = (secoes: number, itens: number) => `${plural(secoes, 'seção', 'seções')} · ${plural(itens, 'item', 'itens')}`;

/** "3 itens" na linha de meta da seção ("Seção 1 de 3 · 3 itens"); sem item, "nenhum item". */
export const metaDaSecao = (s: SecaoMobilidade) => (s.itens.length ? plural(s.itens.length, 'item', 'itens') : 'nenhum item');

export const tituloDaSecao = (s: SecaoMobilidade, i: number) => s.titulo.trim() || `Seção ${i + 1}`;
export const nomeDoItem = (it: ItemMobilidade, i: number) => it.nome.trim() || `Item ${i + 1}`;

/** O que falta no item, na ordem em que a tela mostra (o nome e o link travam o salvar; a prescrição só avisa). */
export function pendenciasDoItem(it: ItemMobilidade): TipoDePendencia[] {
  const achadas: (TipoDePendencia | null)[] = [
    !it.nome.trim() ? 'semNome' : null,
    !it.prescricao.trim() ? 'semPrescricao' : null,
    it.videoUrl.trim() && !videoValido(it.videoUrl) ? 'linkInvalido' : null,
  ];
  return achadas.filter((p): p is TipoDePendencia => p !== null);
}

const TEXTO: Record<TipoDePendencia, string> = {
  semNome: 'sem nome',
  semPrescricao: 'sem prescrição',
  linkInvalido: 'com link de vídeo inválido',
  secaoSemItem: 'sem item',
};

export function resumoDaMobilidade(c: ConteudoMobilidade): ResumoDaMobilidade {
  const pendencias: PendenciaDaMobilidade[] = [];
  c.secoes.forEach((s, si) => {
    const secao = tituloDaSecao(s, si);
    if (!s.itens.length) pendencias.push({ tipo: 'secaoSemItem', secaoUid: s.uid, itemUid: null, texto: `${secao} ${TEXTO.secaoSemItem}` });
    s.itens.forEach((it, ii) => {
      for (const tipo of pendenciasDoItem(it)) {
        pendencias.push({ tipo, secaoUid: s.uid, itemUid: it.uid, texto: `${secao} · ${nomeDoItem(it, ii)} ${TEXTO[tipo]}` });
      }
    });
  });
  const itens = c.secoes.flatMap((s) => s.itens);
  return {
    secoes: c.secoes.length,
    itens: itens.length,
    comVideo: itens.filter((i) => videoValido(i.videoUrl)).length,
    porSecao: c.secoes.map((s, si) => ({ uid: s.uid, titulo: tituloDaSecao(s, si), itens: s.itens.length })),
    pendencias,
  };
}

/**
 * O que trava o salvar na seção, para o ponto de pendência do índice "Nesta página" ("corrigir 2 itens", "seção sem
 * item"); nulo na seção válida. Conta itens, não problemas: o item com nome e link errados é um item a corrigir.
 */
export function correcaoDaSecao(s: SecaoMobilidade): string | null {
  if (!s.itens.length) return 'seção sem item';
  const n = s.itens.filter((i) => !i.nome.trim() || (!!i.videoUrl.trim() && !videoValido(i.videoUrl)) || !observacaoDoItemValida(i.observacao)).length;
  return n ? `corrigir ${plural(n, 'item', 'itens')}` : null;
}

/** "N pendências" no título da caixa âmbar. */
export const textoDasPendencias = (n: number) => plural(n, 'pendência', 'pendências');

/** "Sobre o modelo" recolhido: "Mobilidade de quadril · com orientações"; sem nome, "Sem nome". */
export function resumoDoSobre(nome: string, orientacoes: string): string {
  return `${nome.trim() || 'Sem nome'} · ${orientacoes.trim() ? 'com orientações' : 'sem orientações'}`;
}
