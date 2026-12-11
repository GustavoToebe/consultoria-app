import type { Problema, ResultadoValidacao } from '../api/tipos';
import { type ConteudoMobilidade, type ItemMobilidade, OBSERVACAO_DO_ITEM_MAXIMO, observacaoDoItemValida, type SecaoMobilidade } from './mobilidade';
import { videoValido } from './video';

/**
 * Resumo do editor de mobilidade (receita do treino, 30/11): só contagens do que está no editor (salvo ou não), sem meta,
 * média nem cor de bom/ruim. As pendências são o que o aluno receberia incompleto ou o que trava o salvar.
 *
 * Validação (11/12, pedido do Gustavo: "a mesma do treino e da dieta"): as seis regras abaixo, e só elas, num lugar só
 * (`problemasDaMobilidade`), que alimenta as pendências do Resumo, o botão de estado e a lista de problemas. Erro e aviso
 * seguem o `ValidadorMobilidade` da API, que decide o publicar como no treino (erro bloqueia; aviso pede "Publicar mesmo
 * assim"): seção sem item, item sem nome, link de vídeo inválido e observação acima de 300 são erro; seção sem nome é aviso;
 * item sem prescrição a API não confere, então aqui só avisa (o aluno vê "—"), como os "pontos para revisar" do treino.
 */
export type TipoDePendencia = 'secaoSemNome' | 'secaoSemItem' | 'semNome' | 'semPrescricao' | 'linkInvalido' | 'observacaoLonga';

export interface PendenciaDaMobilidade {
  tipo: TipoDePendencia;
  secaoUid: string;
  /** Nulo nas pendências da seção (sem nome, sem item). */
  itemUid: string | null;
  /** O campo no formato do validador da API (`secoes[0].itens[1].prescricao`): a lista de problemas e o foco usam este. */
  caminho: string;
  /** Erro (trava o publicar na API) ou aviso. */
  erro: boolean;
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

/** O que falta no item, na ordem em que a tela mostra (nome, link e observação longa travam o salvar; a prescrição só avisa). */
export function pendenciasDoItem(it: ItemMobilidade): TipoDePendencia[] {
  const achadas: (TipoDePendencia | null)[] = [
    !it.nome.trim() ? 'semNome' : null,
    !it.prescricao.trim() ? 'semPrescricao' : null,
    it.videoUrl.trim() && !videoValido(it.videoUrl) ? 'linkInvalido' : null,
    observacaoDoItemValida(it.observacao) ? null : 'observacaoLonga',
  ];
  return achadas.filter((p): p is TipoDePendencia => p !== null);
}

const TEXTO: Record<TipoDePendencia, string> = {
  secaoSemNome: 'sem nome',
  secaoSemItem: 'sem item',
  semNome: 'sem nome',
  semPrescricao: 'sem prescrição',
  linkInvalido: 'com link de vídeo inválido',
  observacaoLonga: `com observação acima de ${OBSERVACAO_DO_ITEM_MAXIMO} caracteres`,
};

/** O campo de cada regra e a frase da lista de problemas (as da API, para a lista não mudar de texto depois do Validar). */
const REGRA: Record<TipoDePendencia, { campo: string; erro: boolean; mensagem: string }> = {
  secaoSemNome: { campo: 'titulo', erro: false, mensagem: 'Seção sem título.' },
  secaoSemItem: { campo: 'itens', erro: true, mensagem: 'Seção sem item.' },
  semNome: { campo: 'nome', erro: true, mensagem: 'Item sem nome.' },
  semPrescricao: { campo: 'prescricao', erro: false, mensagem: 'Item sem prescrição: o aluno vê “—”.' },
  linkInvalido: { campo: 'videoUrl', erro: true, mensagem: 'Link de vídeo não aceito. Use um link https do YouTube.' },
  observacaoLonga: { campo: 'observacao', erro: true, mensagem: `Observação com mais de ${OBSERVACAO_DO_ITEM_MAXIMO} caracteres.` },
};

/** As pendências na ordem da tela (seção por seção: o nome e a falta de item; depois cada item, campo a campo). */
export function problemasDaMobilidade(c: ConteudoMobilidade): PendenciaDaMobilidade[] {
  const pendencias: PendenciaDaMobilidade[] = [];
  const nova = (tipo: TipoDePendencia, s: SecaoMobilidade, caminho: string, texto: string, itemUid: string | null = null) =>
    pendencias.push({ tipo, secaoUid: s.uid, itemUid, caminho: `${caminho}.${REGRA[tipo].campo}`, erro: REGRA[tipo].erro, texto });
  c.secoes.forEach((s, si) => {
    const secao = tituloDaSecao(s, si);
    const cs = `secoes[${si}]`;
    if (!s.titulo.trim()) nova('secaoSemNome', s, cs, `${secao} ${TEXTO.secaoSemNome}`);
    if (!s.itens.length) nova('secaoSemItem', s, cs, `${secao} ${TEXTO.secaoSemItem}`);
    s.itens.forEach((it, ii) => {
      for (const tipo of pendenciasDoItem(it)) nova(tipo, s, `${cs}.itens[${ii}]`, `${secao} · ${nomeDoItem(it, ii)} ${TEXTO[tipo]}`, it.uid);
    });
  });
  return pendencias;
}

/** A validação local no formato da API (erros e avisos com o caminho): a lista de problemas e o botão de estado do topo. */
export function validarMobilidade(c: ConteudoMobilidade): ResultadoValidacao {
  const erros: Problema[] = [];
  const avisos: Problema[] = [];
  for (const p of problemasDaMobilidade(c)) (p.erro ? erros : avisos).push({ caminho: p.caminho, mensagem: REGRA[p.tipo].mensagem });
  return { erros, avisos };
}

/** O resultado do servidor (Validar, Publicar) junto com o local: o que um tem e o outro não (o período, a prescrição) fica. */
export function juntarValidacoes(servidor: ResultadoValidacao, local: ResultadoValidacao): ResultadoValidacao {
  const juntar = (a: Problema[], b: Problema[]) => [...a, ...b.filter((p) => !a.some((x) => x.caminho === p.caminho))];
  return { erros: juntar(servidor.erros, local.erros), avisos: juntar(servidor.avisos, local.avisos) };
}

export function resumoDaMobilidade(c: ConteudoMobilidade): ResumoDaMobilidade {
  const pendencias = problemasDaMobilidade(c);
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
