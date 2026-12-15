import { espaco, LARGURA_MAXIMA, type FaixaDeLargura } from '../tema/tokens';

/**
 * Arranjo da tela Tags dos alunos (15/12, `docs/planos/configuracoes-tres-telas-15-12.md`): a lista em linhas à esquerda,
 * flexível, e o painel "Nova tag" / "Editar tag" à direita com ~420 px, as duas colunas com a altura do painel. Na faixa
 * compacta (área da `Tela` < 1024, medida antes do recuo) o painel vai para cima da lista.
 */
export const LARGURA_DO_PAINEL_DA_TAG = 420;
export const VAO_DAS_TAGS = espaco(3);
/**
 * A `largura` que a tela passa à `Tela`: `LARGURA_MAXIMA` = sem teto em Automática e 1800 em Limitada
 * (`larguraMaximaDoConteudo`), a mesma regra das listas.
 */
export const LARGURA_DA_TELA_DAS_TAGS = LARGURA_MAXIMA;

/** O painel fica ao lado da lista fora da faixa compacta; nela, em cima. */
export const painelDaTagAoLado = (faixa: FaixaDeLargura): boolean => faixa !== 'compacta';
