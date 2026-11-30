import type { ConteudoQuestionario } from '../api/tipos';
import { aceitaObrigatoria, localDoProblema } from './editorQuestionario';
import type { ProblemaDoQuestionario } from './questionario';
import { rotulosDosProblemas } from './resumoDoQuestionario';

/**
 * Editor de questionário em tela larga (Gustavo, 24/11 e 25/11; `docs/design-e-front.md` 4.10, "editor com índice e prévia
 * ao vivo"). A medida é a da área do próprio editor (o `onLayout` dele, como o `MuralComLateral`), não a da janela:
 * - abaixo de 1000 px: só o editor, com as abas Editar e Prévia (`simples`);
 * - de 1000 a < 1440: índice das seções à esquerda + editor, abas como antes (`indice`);
 * - de 1440 em diante: índice, editor e a prévia ao vivo (de 440 a 720; regra `colunasComPrevia`, em que o editor fica
 *   com o que passar dos máximos); as abas somem (`tres`). Sem teto em Automática; em Limitada, 1800 centralizado.
 * Só na web: no celular e no tablet nativo nada muda (lá não há `sticky` nem a rolagem até a seção).
 */
export type ArranjoDoEditor = 'simples' | 'indice' | 'tres';

export const LIMIAR_DO_INDICE = 1000;
export const LIMIAR_DAS_TRES_COLUNAS = 1440;

export function arranjoDoEditor(largura: number | null, web: boolean): ArranjoDoEditor {
  if (!web || largura === null) return 'simples';
  if (largura >= LIMIAR_DAS_TRES_COLUNAS) return 'tres';
  if (largura >= LIMIAR_DO_INDICE) return 'indice';
  return 'simples';
}

/** Contagem da seção: "Sem pergunta", "1 pergunta", "12 perguntas". */
export const quantasPerguntas = (n: number): string => (n === 0 ? 'Sem pergunta' : n === 1 ? '1 pergunta' : `${n} perguntas`);

export interface ItemDoIndice {
  /** `instrucoes` ou `secao:<n>` (posição da seção no conteúdo). */
  chave: string;
  titulo: string;
  /** "6 perguntas · 2 obrigatórias", "Sem pergunta"; nas Instruções, "2 instruções" ou "Sem instrução". */
  meta: string;
  /** O que trava a publicação ali ("1 pergunta sem texto; 1 seção sem título"); nula sem pendência. */
  pendencia: string | null;
}

export const CHAVE_DAS_INSTRUCOES = 'instrucoes';
export const chaveDaSecao = (n: number) => `secao:${n}`;
/** Id do bloco na página (web: `nativeID` vira `id`), destino da rolagem do índice e da leitura da seção visível. */
export const idDoBloco = (chave: string) => `questionario-${chave.replace(':', '-')}`;
/** Posição da seção na chave do índice; `null` nas Instruções. */
export const secaoDaChave = (chave: string): number | null => (chave.startsWith('secao:') ? Number(chave.slice(6)) : null);

const quantasInstrucoes = (n: number): string => (n === 0 ? 'Sem instrução' : n === 1 ? '1 instrução' : `${n} instruções`);
const quantasObrigatorias = (n: number): string => (n === 1 ? '1 obrigatória' : `${n} obrigatórias`);

/**
 * Itens do índice: "Instruções" e cada seção com quantas perguntas tem (e quantas vão obrigatórias, se alguma). A
 * pendência junta, por item, os `erros` que caem nele (os do validador ao vivo e os do último publicar; o repetido conta
 * uma vez), agrupados como no "Para publicar" (`rotulosDosProblemas`): os da seção, das perguntas dela e, nas Instruções,
 * os de `instrucoes[...]`. O título fica como o treinador escreveu (emoji incluído); vazio vira "Seção N".
 */
export function itensDoIndice(c: ConteudoQuestionario, erros: readonly ProblemaDoQuestionario[] = []): ItemDoIndice[] {
  const unicos = [...new Map(erros.map((e) => [`${e.caminho}|${e.mensagem}`, e])).values()];
  const pendencia = (de: (e: ProblemaDoQuestionario) => boolean): string | null =>
    rotulosDosProblemas(unicos.filter(de)).map((r) => r.rotulo).join('; ') || null;
  return [
    { chave: CHAVE_DAS_INSTRUCOES, titulo: 'Instruções', meta: quantasInstrucoes(c.instrucoes.length), pendencia: pendencia((e) => e.caminho.startsWith('instrucoes')) },
    ...c.secoes.map((s, i) => {
      const obrigatorias = s.perguntas.filter((p) => aceitaObrigatoria(p.tipo) && p.obrigatoria).length;
      return {
        chave: chaveDaSecao(i),
        titulo: s.titulo.trim() || `Seção ${i + 1}`,
        meta: obrigatorias ? `${quantasPerguntas(s.perguntas.length)} · ${quantasObrigatorias(obrigatorias)}` : quantasPerguntas(s.perguntas.length),
        pendencia: pendencia((e) => localDoProblema(e.caminho).secao === i),
      };
    }),
  ];
}

/**
 * Qual item está à vista: o último cujo topo já passou da `linha` (a base da barra fixa, com folga). Antes do primeiro,
 * o primeiro. `noFim` (a rolagem chegou ao fim) dá o último: uma seção curta no fim nunca chegaria à linha.
 */
export function itemVisivel(topos: readonly number[], linha: number, noFim: boolean): number {
  if (!topos.length) return 0;
  if (noFim) return topos.length - 1;
  let atual = 0;
  topos.forEach((t, i) => { if (t <= linha) atual = i; });
  return atual;
}
