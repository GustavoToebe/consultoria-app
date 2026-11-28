import { espaco, type FaixaDeLargura } from '../tema/tokens';

/**
 * Arranjo da tela Tags dos alunos (28/11, Gustavo): lista flexível até 1000 px e o painel da tag escolhida, de 400 a 520,
 * fixo ao rolar. A lista cresce primeiro (até 1000), depois o painel (até 520); o que sobrar vira margem igual dos dois
 * lados (a `Tela` recebe `LARGURA_DA_TELA_DAS_TAGS` e centraliza cabeçalho e corpo juntos). Na faixa compacta (área
 * da `Tela` < 1024, medida antes do recuo; em 1280 de janela com o menu aberto a área tem ~990) não há painel ao lado:
 * ele vira folha.
 */
export const LARGURA_MAXIMA_DA_LISTA_DE_TAGS = 1000;
export const PAINEL_DA_TAG = { minimo: 400, maximo: 520 } as const;
export const VAO_DAS_TAGS = espaco(3);
export const LARGURA_DA_TELA_DAS_TAGS = LARGURA_MAXIMA_DA_LISTA_DE_TAGS + VAO_DAS_TAGS + PAINEL_DA_TAG.maximo;

/** Largura do painel ao lado da lista pela faixa da área e a largura do conteúdo, ou `null` (folha) na faixa compacta. */
export function larguraDoPainelDaTag(faixa: FaixaDeLargura, largura: number): number | null {
  if (faixa === 'compacta') return null;
  const sobra = largura - VAO_DAS_TAGS - LARGURA_MAXIMA_DA_LISTA_DE_TAGS;
  return Math.min(PAINEL_DA_TAG.maximo, Math.max(PAINEL_DA_TAG.minimo, sobra));
}
