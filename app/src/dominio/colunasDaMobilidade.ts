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
 * Item aberto (11/12, pedido do Gustavo): sem a prévia embutida (a "Como o aluno vê" já mostra o item), os campos ocupam a
 * largura toda do item em grade: Nome | Prescrição, Vídeo | miniatura e a Observação na linha toda, cada metade com o rótulo
 * à esquerda (a coluna de 124 × tamanho do texto da `LinhaDoFormulario`). As metades ficam lado a lado quando cada uma cabe
 * o rótulo, o vão dele e um campo de 240; senão, um campo por linha (e abaixo de 520 a própria linha sobe o rótulo).
 */
export const VAO_DA_GRADE_DO_ITEM = 24;
export const CAMPO_MINIMO_DA_GRADE_DO_ITEM = 240;
/** O vão entre o rótulo e o campo na `LinhaDoFormulario` (`espaco(2)`). */
const VAO_DO_ROTULO = 16;
/** O que o item aberto gasta além dos campos: o recuo do corpo (12 de cada lado) e a borda (1,5 de cada lado). */
export const FOLGA_DO_ITEM_ABERTO = 2 * 12 + 2 * 1.5;

/** Duas metades lado a lado na largura medida da lista de itens; sem medida ainda (1º quadro), um campo por linha. */
export function itemAbertoEmGrade(larguraDaLista: number | null, larguraDoRotulo: number): boolean {
  if (larguraDaLista === null) return false;
  const metade = larguraDoRotulo + VAO_DO_ROTULO + CAMPO_MINIMO_DA_GRADE_DO_ITEM;
  return larguraDaLista - FOLGA_DO_ITEM_ABERTO >= 2 * metade + VAO_DA_GRADE_DO_ITEM;
}
