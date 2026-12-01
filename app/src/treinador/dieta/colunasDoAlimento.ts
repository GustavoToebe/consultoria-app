import type { ItemDieta } from '../../api/tipos';
import { gramasSemUnidade } from '../../dominio/opcoesDaRefeicao';
import type { TotaisComFibra } from '../../dominio/dieta';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { LARGURA_DA_ALCA as LARGURA_DA_PECA } from '../../ui/ArrasteDaLista';
import { FIBRA, kcalNaTela, MACROS } from '../../ui/ValoresDaDieta';
import type { ColunasDaTabela } from './ComparacaoDasOpcoes';

/** Os números do item que podem virar coluna (os do total que o item também tem): a fibra (V089) é a última, opcional, fora da kcal. */
export type ChaveDoValor = Extract<keyof TotaisComFibra, keyof ItemDieta>;
export type ModoDoItem = 'tabela' | 'empilhado';

/**
 * O nome nunca fica mais estreito que isto na tabela: abaixo, a opção volta à linha empilhada. Na linha recolhida (30/11)
 * o nome não tem mais o "Trocar alimento" embaixo (foi para a linha aberta), então cabe em menos que os 140 de antes: os
 * 26 px que a coluna do chevron e o vão dela pedem saem daqui e a tabela continua começando em 670 px de opção.
 */
const LARGURA_MINIMA_DO_NOME = 114;

/**
 * Colunas da tabela de alimentos da opção (dieta em tabela, 18/11; linhas expansíveis, 30/11): o cabeçalho, a linha
 * recolhida, o total e a largura mínima da tabela leem daqui. `largura` é a mínima: com mais espaço, `largurasDasColunas`
 * reparte a sobra (o `nome` sempre estica). `valor` liga a coluna ao número do item. A `alca` é o encaixe da alça de arrastar (fora do botão da linha).
 * Os números vão sem o "g", que está no título da coluna; a fibra tem 70 para "Fibras (g)" caber numa linha com a marca.
 */
export const COLUNAS_DO_ITEM: readonly { chave: string; rotulo: string; largura: number; valor?: ChaveDoValor }[] = [
  { chave: 'alca', rotulo: '', largura: LARGURA_DA_PECA },
  { chave: 'numero', rotulo: '#', largura: 28 },
  { chave: 'nome', rotulo: 'Alimento', largura: LARGURA_MINIMA_DO_NOME },
  { chave: 'quantidade', rotulo: 'Quantidade', largura: 100 },
  { chave: 'kcal', rotulo: 'Kcal', largura: 48, valor: 'kcal' },
  { chave: 'proteina', rotulo: 'P (g)', largura: 48, valor: 'proteina' },
  { chave: 'carboidrato', rotulo: 'C (g)', largura: 48, valor: 'carboidrato' },
  { chave: 'gordura', rotulo: 'G (g)', largura: 48, valor: 'gordura' },
  { chave: 'fibra', rotulo: 'Fibras (g)', largura: 70, valor: 'fibra' },
];
export type ColunaDoItem = (typeof COLUNAS_DO_ITEM)[number];
export const COLUNAS = COLUNAS_DO_ITEM.filter((c) => c.largura > 0);
export const COLUNAS_DE_VALOR = COLUNAS.filter((c) => c.valor);
export const VAO_DA_TABELA = 6;
/** Coluna do chevron (⌄ recolhida, ⌃ aberta, como as séries do treino), no fim do botão da linha. */
export const CHEVRON = 20;
/** O que vem depois das colunas de valor: o chevron, o vão e o ⋯ (alvo de 44), que fica fora do botão da linha. */
export const FIM_DA_LINHA = CHEVRON + VAO_DA_TABELA + ALVO_TOQUE;
/** Recuo da faixa do item (e do cabeçalho, para as colunas baterem) mais o contorno de 1 px. */
export const RECUO_DA_FAIXA = espaco(1);
export const CONTORNO_DA_FAIXA = 1;

/** Largura da opção a partir da qual os itens viram tabela: as colunas, o fim da linha, os vãos, o recuo e o contorno. */
export function larguraDaTabela(): number {
  const colunas = COLUNAS.reduce((soma, c) => soma + c.largura, 0) + FIM_DA_LINHA;
  return colunas + VAO_DA_TABELA * COLUNAS.length + 2 * (RECUO_DA_FAIXA + CONTORNO_DA_FAIXA);
}

/** O nome cresce primeiro até aqui: um nome de alimento de ~45 caracteres numa linha. */
export const NOME_CONFORTAVEL = 360;
/** Teto das colunas que crescem depois do nome: a quantidade e os números ficam em largura limitada, alinhados à direita. */
export const TETO_DA_COLUNA: Readonly<Record<string, number>> = { quantidade: 140, kcal: 72, proteina: 72, carboidrato: 72, gordura: 72, fibra: 96 };
export type LargurasDasColunas = Readonly<Record<string, number>>;

/**
 * Larguras das colunas na largura medida da opção (01/12, a tabela usa a coluna central inteira): a sobra além da tabela
 * mínima vai primeiro ao nome (até `NOME_CONFORTAVEL`), depois à quantidade e aos números, na proporção do que falta a
 * cada um até o teto, e o resto de novo ao nome. Cabeçalho, linhas, total e comparação leem daqui (o nome estica na
 * tela; o valor dele é o que a conta dá). Na largura mínima, as larguras fixas de `COLUNAS_DO_ITEM`.
 */
export function largurasDasColunas(largura: number): LargurasDasColunas {
  const l: Record<string, number> = Object.fromEntries(COLUNAS.map((c) => [c.chave, c.largura]));
  let sobra = Math.max(0, Math.floor(largura - larguraDaTabela()));
  const doNome = Math.min(sobra, Math.max(0, NOME_CONFORTAVEL - l.nome));
  l.nome += doNome;
  sobra -= doNome;
  const crescem = COLUNAS.filter((c) => TETO_DA_COLUNA[c.chave]);
  const folga = crescem.reduce((soma, c) => soma + TETO_DA_COLUNA[c.chave] - c.largura, 0);
  const parte = Math.min(1, sobra / folga);
  for (const c of crescem) {
    const mais = Math.floor((TETO_DA_COLUNA[c.chave] - c.largura) * parte);
    l[c.chave] += mais;
    sobra -= mais;
  }
  l.nome += sobra;
  return l;
}

/** Na opção em tabela, os números da comparação ficam embaixo das colunas de valor dos alimentos (as mesmas larguras). */
export const colunasDaComparacao = (larguras: LargurasDasColunas): ColunasDaTabela =>
  ({ larguras: COLUNAS_DE_VALOR.map((c) => larguras[c.chave]), fim: FIM_DA_LINHA, vao: VAO_DA_TABELA });

/** A fibra também tem marca (19/11); a kcal não. */
export const macroDa = (chave: ChaveDoValor | undefined) => (chave === 'fibra' ? FIBRA : MACROS.find((m) => m.chave === chave));
/** Na tabela, sem o "g" (está no título da coluna); "—" quando não há valor, nunca zero. */
export const valorNaTela = (chave: ChaveDoValor, v: number | null | undefined) => (chave === 'kcal' ? kcalNaTela(v ?? null) : gramasSemUnidade(v ?? null));
