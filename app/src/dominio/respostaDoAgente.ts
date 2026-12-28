import type { CitacaoDoAgente } from '../api/tipos';
import type { AlunoDoContexto } from './agente';
import { linhaFormatada, type LinhaFormatada } from './textoFormatado';

/**
 * A resposta do assistente em blocos: parágrafos, títulos e listas do Markdown que ele escreve, com negrito e quebras. O
 * resto do Markdown vira texto comum (link fica só com o nome, tabela vira linhas) e nenhuma marca HTML é interpretada.
 */
export interface ItemDaLista { marca: string; nivel: number; linha: LinhaFormatada }
export type BlocoDaResposta =
  | { tipo: 'paragrafo'; linhas: LinhaFormatada[] }
  | { tipo: 'titulo'; linha: LinhaFormatada }
  | { tipo: 'lista'; itens: ItemDaLista[] };

const emLinha = (t: string): LinhaFormatada => linhaFormatada(t
  // "[1](" é a citação seguida de parênteses, não um link.
  .replace(/!?\[(?!\d+\])([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/`([^`]+)`/g, '$1')
  .replace(/__(\S(?:.*?\S)?)__/g, '**$1**')
  // Itálico: o app não tem; fica o texto sem o asterisco. "3*4" e "** " não casam.
  .replace(/(^|[^*\w])\*([^*\s](?:[^*]*[^*\s])?)\*(?![*\w])/g, '$1$2'));

export function blocosDaResposta(texto: string): BlocoDaResposta[] {
  const blocos: BlocoDaResposta[] = [];
  let aberto = false;
  const linhas = texto.replace(/\r\n?/g, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<\/?[a-z][^<>]*>/gi, '').split('\n');
  for (const crua of linhas) {
    const l = crua.trim();
    // Linha vazia separa parágrafos; entre dois itens a lista continua a mesma. Régua e linha de traços da tabela somem.
    if (!l || /^([-*_])\1{2,}$/.test(l) || /^\|?[\s:|-]*--[\s:|-]*$/.test(l)) { aberto = false; continue; }
    const ultimo = blocos.at(-1);
    const titulo = /^#{1,6}\s+(.+?)\s*#*$/.exec(l);
    const item = /^(\s*)([-*•+]|\d+[.)])\s+(.+)$/.exec(crua);
    if (titulo) {
      blocos.push({ tipo: 'titulo', linha: emLinha(titulo[1].replace(/\*\*/g, '')) });
      aberto = false;
    } else if (item) {
      const novo: ItemDaLista = { marca: /\d/.test(item[2]) ? item[2].replace(')', '.') : '•', nivel: Math.min(2, Math.floor(item[1].replace(/\t/g, '  ').length / 2)), linha: emLinha(item[3]) };
      // Depois de uma linha vazia, trocar de marcador para número (ou o contrário) começa outra lista.
      const continua = ultimo?.tipo === 'lista' && (aberto || novo.nivel > 0 || (ultimo.itens[0].marca === '•') === (novo.marca === '•'));
      if (continua) ultimo.itens.push(novo);
      else blocos.push({ tipo: 'lista', itens: [novo] });
      aberto = true;
    } else {
      const linha = emLinha(l.startsWith('|') ? l.split('|').map((c) => c.trim()).filter(Boolean).join(' · ') : l);
      // Recuada logo abaixo de um item: continua o item.
      if (aberto && ultimo?.tipo === 'lista' && /^\s/.test(crua)) ultimo.itens.at(-1)?.linha.push({ texto: ' ', negrito: false, sublinhado: false }, ...linha);
      else if (aberto && ultimo?.tipo === 'paragrafo') ultimo.linhas.push(linha);
      else blocos.push({ tipo: 'paragrafo', linhas: [linha] });
      aberto = true;
    }
  }
  return blocos;
}

/** Um pedaço do texto e as citações logo depois dele. */
export interface ParteDoTexto { texto: string; citacoes: CitacaoDoAgente[] }

/** Parte o texto nas marcas "[1]" que têm citação, sem o espaço antes delas; número sem citação fica como texto comum. */
export function partirPelasCitacoes(texto: string, citacoes: readonly CitacaoDoAgente[]): ParteDoTexto[] {
  const partes: ParteDoTexto[] = [];
  let fim = 0;
  for (const m of texto.matchAll(/\s*\[(\d+)\]/g)) {
    const citacao = citacoes.find((c) => c.numero === Number(m[1]));
    if (!citacao) continue;
    if (m.index > fim || !partes.length) partes.push({ texto: texto.slice(fim, m.index), citacoes: [] });
    partes.at(-1)!.citacoes.push(citacao);
    fim = m.index + m[0].length;
  }
  if (fim < texto.length || !partes.length) partes.push({ texto: texto.slice(fim), citacoes: [] });
  return partes;
}

/** A última palavra, que não se separa do número depois dela; comprida demais para isso, ou sem palavra no fim, vazia. */
export function separarUltimaPalavra(texto: string): [inicio: string, palavra: string] {
  const palavra = /\S+$/.exec(texto)?.[0] ?? '';
  return palavra.length > 24 ? [texto, ''] : [texto.slice(0, texto.length - palavra.length), palavra];
}

export const FONTE_EXCLUIDA = 'Fonte excluída';
/** A fonte ainda existe: há o que abrir. */
export const citacaoAbre = (c: CitacaoDoAgente): c is CitacaoDoAgente & { fonteId: string; trechoId: string } => !!c.fonteId && !!c.trechoId;
export const nomeDaCitacao = (c: CitacaoDoAgente): string => (citacaoAbre(c) ? c.fonte || 'Sem nome' : FONTE_EXCLUIDA);
/** "Descanso · Página 3"; vazio sem título nem página. */
export const lugarDaCitacao = (c: Pick<CitacaoDoAgente, 'titulo' | 'pagina'>): string =>
  [c.titulo, c.pagina ? `Página ${c.pagina}` : null].filter(Boolean).join(' · ');

const escapar = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Parte o texto onde o aluno do contexto é citado. Só pelo nome inteiro ou pelo começo dele com duas palavras ou mais ("Ana
 * Souza" de "Ana Souza Lima"), e nunca seguido de outro sobrenome: "Ana" sozinha pode ser outra aluna.
 */
export function partirPeloAluno(texto: string, aluno: Pick<AlunoDoContexto, 'nome'> | null | undefined): { texto: string; aluno: boolean }[] {
  const palavras = aluno?.nome.trim().split(/\s+/) ?? [];
  const formas = palavras.map((_, i) => palavras.slice(0, palavras.length - i)).filter((f) => f.length === palavras.length || f.length >= 2);
  if (!palavras[0] || !formas.length) return [{ texto, aluno: false }];
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${formas.map((f) => f.map(escapar).join('\\s+')).join('|')})(?![\\p{L}\\p{N}]|\\s+\\p{Lu})`, 'gu');
  const partes: { texto: string; aluno: boolean }[] = [];
  let fim = 0;
  for (const m of texto.matchAll(re)) {
    const inicio = m.index + m[1].length;
    if (inicio > fim) partes.push({ texto: texto.slice(fim, inicio), aluno: false });
    partes.push({ texto: m[2], aluno: true });
    fim = m.index + m[0].length;
  }
  if (fim < texto.length || !partes.length) partes.push({ texto: texto.slice(fim), aluno: false });
  return partes;
}
