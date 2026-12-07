import type { ConteudoQuestionario } from '../api/tipos';
import { VAO_ENTRE_COLUNAS, type ColunasComPrevia } from './colunasDoEditor';
import { aceitaObrigatoria, localDoProblema } from './editorQuestionario';
import type { ProblemaDoQuestionario } from './questionario';
import { rotulosDosProblemas } from './resumoDoQuestionario';

/**
 * Editor de questionário em tela larga (Gustavo, 24/11, 25/11 e 07/12; `docs/design-e-front.md` 4.10, "editor com índice e
 * prévia ao vivo"). A medida é a da área do próprio editor (o `onLayout` dele, como o `MuralComLateral`), não a da janela:
 * - abaixo de 1024 px: só o editor, com o índice numa lista suspensa no topo e as abas Editar e Prévia (`simples`);
 * - de 1024 a < 1280: a lista suspensa no topo, o editor e a prévia ao vivo ao lado; as abas somem (`previa`);
 * - de 1280 em diante: índice "Nesta página", editor e prévia ao vivo (`tres`).
 * Antes (até 06/12) eram 1000 (índice) e 1440 (prévia). Sem teto em Automática: as colunas enchem a área (07/12); em
 * Limitada, 1800 centralizado. Só na web: no celular e no tablet nativo nada muda (lá não há `sticky` nem a rolagem até a seção).
 */
export type ArranjoDoEditor = 'simples' | 'previa' | 'tres';

export const LIMIAR_DA_PREVIA = 1024;
export const LIMIAR_DO_INDICE = 1280;

export function arranjoDoEditor(largura: number | null, web: boolean): ArranjoDoEditor {
  if (!web || largura === null) return 'simples';
  if (largura >= LIMIAR_DO_INDICE) return 'tres';
  if (largura >= LIMIAR_DA_PREVIA) return 'previa';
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

/** Índice "Nesta página" do questionário (07/12; antes 260, o da mobilidade, que continua em `LARGURA_DO_INDICE_DO_EDITOR`). */
export const LARGURA_DO_INDICE_DO_QUESTIONARIO = 240;
/** Prévia ao vivo do questionário: de 520 a 600 (07/12; antes de 440 a 720 e só depois de o editor chegar a 1100). */
export const PREVIA_MINIMA_DO_QUESTIONARIO = 520;
export const PREVIA_MAXIMA_DO_QUESTIONARIO = 600;
/** Parte do que sobra (fora índice e vãos) que vai à prévia, dentro do mínimo e do máximo: 520 até ~2020 px de área, 600 de ~2290 em diante. */
const PARTE_DA_PREVIA = 0.3;

/**
 * Larguras da linha [índice |] editor | prévia do questionário (07/12, Gustavo): vãos fixos de 24, índice fixo de 240 (só
 * em `tres`), a prévia de 520 a 600 e o editor flexível com todo o resto, sem teto: a linha enche a área e não sobra faixa
 * vazia de nenhum lado. Arredonda para baixo e deixa a fração em `sobra` (o `onLayout` da web traz fração).
 */
export function colunasDoQuestionario(largura: number, arranjo: 'previa' | 'tres'): ColunasComPrevia {
  const indice = arranjo === 'tres' ? LARGURA_DO_INDICE_DO_QUESTIONARIO : 0;
  const vaos = (arranjo === 'tres' ? 2 : 1) * VAO_ENTRE_COLUNAS;
  const livre = Math.max(0, Math.floor(largura) - indice - vaos);
  const previa = Math.min(livre, PREVIA_MAXIMA_DO_QUESTIONARIO, Math.max(PREVIA_MINIMA_DO_QUESTIONARIO, Math.floor(livre * PARTE_DA_PREVIA)));
  const editor = livre - previa;
  return { indice, editor, previa, vao: VAO_ENTRE_COLUNAS, sobra: largura - indice - vaos - editor - previa };
}
