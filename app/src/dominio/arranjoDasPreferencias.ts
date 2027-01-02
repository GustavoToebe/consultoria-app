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
export const ORDEM_POR_COLUNAS: Record<'2' | '2-com-sino' | '2-sem-avisos' | '3' | '3-ultralarga', readonly (readonly string[])[]> = {
  // Alturas medidas em 29/12, com os quatro interruptores de "Avisos no celular" (379 em 1280, 313 de 1920 em diante).
  // 1280: Tema 1016 + Navegador 310 + Avisos 379 ≈ Leitura 791 + Treino 662 + Layout 240 (diferença 12); 1366: 30; 1920: 54.
  '2': [['tema', 'navegador', 'avisos'], ['leitura', 'treino', 'treino-em-andamento', 'layout', 'lembretes']],
  // 01/01: com o "Avisos no sino" (215) e o "Avisos no celular" juntos, o Treino sobe para a primeira coluna: diferença 88 em
  // 1280, 100 em 1366 e 90 em 1920 (na ordem acima seriam 150, 132 e mais). Os dois que carregam depois fecham uma coluna cada.
  '2-com-sino': [['tema', 'treino', 'treino-em-andamento', 'sino'], ['leitura', 'navegador', 'layout', 'lembretes', 'avisos']],
  // Quem não recebe aviso nenhum (sem o cartão): o Layout na primeira coluna fecha melhor.
  '2-sem-avisos': [['tema', 'navegador', 'layout'], ['leitura', 'treino', 'treino-em-andamento', 'lembretes']],
  // 2560: Tema + Cor | Leitura + Avisos | Navegador + Treino + Layout (diferença 129, a menor com o Navegador no topo da
  // última coluna); 3440: 91. "Avisos" carrega depois, por isso fecha a coluna dele.
  // 01/01: o "Avisos no sino" fecha a primeira coluna, a mais curta (diferença 129 em 2560 e 140 em 3440).
  '3': [['tema', 'cor', 'sino'], ['leitura', 'avisos'], ['navegador', 'treino', 'treino-em-andamento', 'layout', 'lembretes']],
  '3-ultralarga': [['tema', 'cor', 'sino'], ['leitura', 'avisos'], ['navegador', 'treino', 'treino-em-andamento', 'layout', 'lembretes']],
};

/** As chaves de cada coluna (só as presentes, na ordem fixa); com 1 coluna, a ordem dada. `ultralarga`: a faixa da `Tela`. */
export function pecasPorColuna(chaves: readonly string[], colunas: number, ultralarga = false): string[][] {
  if (colunas !== 2 && colunas !== 3) return [[...chaves]];
  const duas = !chaves.includes('avisos') ? '2-sem-avisos' : chaves.includes('sino') ? '2-com-sino' : '2';
  const ordem = ORDEM_POR_COLUNAS[colunas === 2 ? duas : ultralarga ? '3-ultralarga' : '3'];
  const grupos = ordem.map((col) => col.filter((c) => chaves.includes(c)));
  grupos[grupos.length - 1].push(...chaves.filter((c) => !ordem.some((col) => col.includes(c))));
  return grupos;
}
