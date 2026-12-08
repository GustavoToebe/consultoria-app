import type { PreviaNoEditor } from './preferencias';

/**
 * A seção em edição (a do inspetor) e o alvo da prévia: a escolhida, se ainda existe; senão a primeira (a escolhida saiu,
 * o modelo foi trocado); `null` sem seções.
 */
export function secaoEmEdicao<S extends { uid: string }>(secoes: readonly S[], escolhidaUid: string | null): S | null {
  return secoes.find((s) => s.uid === escolhidaUid) ?? secoes[0] ?? null;
}

/** Coluna da prévia ao vivo ("Como o aluno vê"): a largura de um celular, a mesma do painel lateral da prévia. */
export const LARGURA_DA_PREVIA_AO_VIVO = 460;
/** Coluna da esquerda quando o Resumo desce para baixo do índice (a largura do Resumo, a do treino). */
export const LARGURA_DO_INDICE_COM_RESUMO = 320;
/**
 * Largura da linha (o conteúdo, sem o recuo da tela) a partir da qual a prévia do aluno fica ao vivo ao lado do editor:
 * a faixa ultralarga (2400 px de área) menos o recuo de 48 de cada lado.
 */
export const LARGURA_DA_LINHA_COM_PREVIA_AO_VIVO = 2300;

/**
 * Editor de mobilidade na ultralarga (08/12, regra "sem faixa vazia"): índice + Resumo | seção | prévia do aluno ao vivo.
 * Nas três colunas da faixa larga (índice | seção | Resumo) o índice e o Resumo são curtos; em 3440 × 1440 cada um deixava
 * uma coluna vazia embaixo de si (328 × 984 e 392 × 888 px). Com a linha larga o bastante, os dois se empilham à esquerda
 * e a direita mostra o que antes só abria no painel "Ver como o aluno vê": o plano inteiro, que tem a altura da tela.
 * Só vale com as três colunas ligadas (`tres`); sem medida ainda, não.
 */
export function previaAoVivoNaLinha(larguraDaLinha: number | null | undefined, tres: boolean): boolean {
  return tres && typeof larguraDaLinha === 'number' && larguraDaLinha >= LARGURA_DA_LINHA_COM_PREVIA_AO_VIVO;
}

/**
 * Larguras do item aberto e das linhas da seção (correção de 30/11): na tela larga o formulário esticava até 1400 px para
 * valores curtos e as colunas Nome e Prescrição ficavam a centenas de px uma da outra. O formulário para nos 760; a prévia
 * do item tem de 340 a 400; o conteúdo do item aberto (formulário, vão, prévia e rodapé) para na soma dos dois com o vão. As
 * linhas recolhidas, não (01/12): Nome | Prescrição | Vídeo dividem a largura do cartão em 3 | 3 | 2, sem vão vazio à direita.
 */
export const LARGURA_DO_FORMULARIO_DO_ITEM = 760;
export const LARGURA_DA_PREVIA_DO_ITEM = 340;
export const LARGURA_MAXIMA_DA_PREVIA_DO_ITEM = 400;
export const VAO_DA_PREVIA_DO_ITEM = 24;
export const LARGURA_UTIL_DOS_ITENS = LARGURA_DO_FORMULARIO_DO_ITEM + VAO_DA_PREVIA_DO_ITEM + LARGURA_MAXIMA_DA_PREVIA_DO_ITEM;
/** O formulário mais estreito que ainda mantém o rótulo ao lado do campo (o `LARGURA_PARA_EMPILHAR` da linha do formulário). */
export const LARGURA_MINIMA_DO_FORMULARIO_DO_ITEM = 520;
/** O que o item aberto gasta além do formulário e da prévia: o recuo do corpo (12 de cada lado) e a borda (1,5 de cada lado). */
export const FOLGA_DO_ITEM_ABERTO = 2 * 12 + 2 * 1.5;
/** A partir desta largura da lista a prévia cabe ao lado do formulário sem apertá-lo (sem fazer o rótulo subir). */
export const LARGURA_PARA_A_PREVIA_AO_LADO_NA_MOBILIDADE = LARGURA_MINIMA_DO_FORMULARIO_DO_ITEM + VAO_DA_PREVIA_DO_ITEM + LARGURA_DA_PREVIA_DO_ITEM + FOLGA_DO_ITEM_ABERTO;

export type LugarDaPreviaDoItem = 'lado' | 'embaixo' | 'minimizada';

/**
 * Onde fica a "Prévia para o aluno" do item aberto, pela mesma preferência da série do treino (`previaNoEditor`) e por uma
 * regra só: ao lado sempre que cabe (formulário mínimo + vão + prévia); quando não cabe, a Automática minimiza e a Sempre
 * aberta põe embaixo, alinhada à coluna dos campos. Antes valia a régua da série (1100/1360), feita para uma coluna bem mais
 * larga: a mesma tela punha a prévia embaixo em 1920 e ao lado em 2560. Sem medida ainda (1º quadro), nunca "lado".
 */
export function lugarDaPreviaDoItem(preferencia: PreviaNoEditor, largura: number | null): LugarDaPreviaDoItem {
  if (preferencia === 'SEMPRE_MINIMIZADA') return 'minimizada';
  if (largura !== null && largura >= LARGURA_PARA_A_PREVIA_AO_LADO_NA_MOBILIDADE) return 'lado';
  return preferencia === 'AUTOMATICA' ? 'minimizada' : 'embaixo';
}
