import { colunasPorCelula } from './colunasPorCelula';

/**
 * Aparência e preferências do treinador (`ui/PreferenciasDoApp`, correção de 30/11). Pura: decide pela largura medida da
 * alvenaria das seções, nunca pela janela.
 */

/** Coluna mais estreita que isto não entra: o segmento ainda cabe ao lado de um nome curto. */
export const CELULA_MINIMA = 360;
/**
 * Coluna mais larga que isto pede mais uma: em 2560 as duas colunas de ~1100 punham o rótulo a 700-1000 px do controle; três
 * de ~740 o trazem para perto. 1920 continua com duas (~800).
 */
export const CELULA_IDEAL = 800;
/**
 * Largura a partir da qual uma opção do Tamanho do texto fica deitada ("Grande" a 20 px com o ✓ e o respiro do cartão cabe numa
 * linha); mais estreita (as cinco numa linha em 1280 e 1366, 11/12), o ✓ vai para cima do nome (`OpcaoCartao` em coluna).
 */
export const CELULA_DO_TAMANHO = 132;

/**
 * Colunas das seções: as que deixam cada uma com até `CELULA_IDEAL` (sem passar do `teto` da faixa da `Tela` nem do número
 * de peças) e nunca abaixo de `CELULA_MINIMA`.
 */
export function colunasDasSecoes(largura: number, vao: number, teto: number, pecas: number): number {
  return Math.min(teto, pecas, colunasPorCelula(largura, CELULA_MINIMA, vao), Math.max(1, Math.ceil((largura + vao) / (CELULA_IDEAL + vao))));
}

/**
 * Ordem FIXA das peças por número de colunas (15/12, pedido do Gustavo: a tela piscava e os buracos entre os cartões mudavam
 * de tamanho com a distribuição pela altura medida). Decidida pela faixa de largura, nunca pela altura: trocar o tamanho do
 * texto ou um cartão que chega depois (o "Avisos no celular", o "Instalar o app") não muda ninguém de coluna. A peça que não
 * aparece sai do seu lugar sem mover as outras; peça fora da lista (cartão novo de quem usa) vai para o fim da última coluna.
 * A diferença de altura entre as colunas fica no fim da mais curta, nunca espalhada entre os cartões.
 */
export const ORDEM_POR_COLUNAS: Record<'2' | '3' | '3-ultralarga', readonly (readonly string[])[]> = {
  // 15/12 (com o "Instalar o app" sempre no Navegador e app, ~310): o Navegador sobe para a primeira coluna e o Layout desce.
  // 1280 (~476): Tema 1132 + Navegador 310 + Avisos 163 ≈ Leitura 791 + Layout 240 + Treino 662 (diferença ~88 desde o "Modo
  // daltônico", 21/12; nenhuma outra ordem fecha menos); 1366: ~58; 1920 (~796): ~52 a 66.
  '2': [['tema', 'navegador', 'avisos'], ['leitura', 'layout', 'treino', 'treino-em-andamento', 'lembretes']],
  // 2560 (~740, faixa larga): desde o "Modo daltônico" (21/12, +88 na Leitura) a mesma ordem da ultralarga: Tema 934 | Leitura
  // 721 + Layout 222 | Navegador 310 + Treino 513 + Avisos 133 (diferença ~55; com o Navegador embaixo da Leitura, ~150).
  '3': [['tema'], ['leitura', 'layout'], ['navegador', 'treino', 'treino-em-andamento', 'avisos', 'lembretes']],
  // 3440 (~1020, ultralarga): Tema 934 | Leitura 641 + Layout 222 | Navegador 310 + Treino 459 + Avisos 133 (diferença ~15 a 30).
  '3-ultralarga': [['tema'], ['leitura', 'layout'], ['navegador', 'treino', 'treino-em-andamento', 'avisos', 'lembretes']],
};

/** As chaves de cada coluna (só as presentes, na ordem fixa); com 1 coluna, a ordem dada. `ultralarga`: a faixa da `Tela`. */
export function pecasPorColuna(chaves: readonly string[], colunas: number, ultralarga = false): string[][] {
  if (colunas !== 2 && colunas !== 3) return [[...chaves]];
  const ordem = ORDEM_POR_COLUNAS[colunas === 3 && ultralarga ? '3-ultralarga' : colunas === 3 ? '3' : '2'];
  const grupos = ordem.map((col) => col.filter((c) => chaves.includes(c)));
  grupos[grupos.length - 1].push(...chaves.filter((c) => !ordem.some((col) => col.includes(c))));
  return grupos;
}
