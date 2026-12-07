import { espaco } from '../../tema/tokens';
import { FOLGA_DO_BOTAO } from '../../ui/folgaDoBotao';

/** Vão entre o formulário e a prévia ao lado. */
export const VAO_DA_PREVIA = espaco(3);
/** Coluna do formulário da Marca na tela larga (pedido de 27/11: ~720). */
export const LARGURA_DO_FORMULARIO_DA_MARCA = 720;
/** Coluna do formulário do Contato na tela larga (pedido de 28/11: ~640). */
export const LARGURA_DO_FORMULARIO_DO_CONTATO = 640;
/** Desenho de cada celular da prévia (28/11: até ~380, a largura de um celular de verdade); abaixo disso, em escala. */
export const LARGURA_DO_CELULAR = 380;
export const ALTURA_DO_CELULAR = 640;
/**
 * Grade das miniaturas (PDF e e-mail) da prévia da Marca em duas colunas a partir desta largura medida; abaixo, uma.
 */
export const GRADE_DAS_MINIATURAS_EM_DUAS = 520;
/**
 * A menor prévia ao lado do formulário (07/12): a grade das miniaturas ainda em duas colunas, mais o recuo do `Cartao` no PC
 * (20 de cada lado) e a borda (até 2 no contraste alto). Serve também ao Contato: o celular (base 280), o vão de 16 e o e-mail
 * (base 300) somam 596 e cabem nos 564 + 80 que sobram ao lado do formulário de 640.
 */
export const PREVIA_MINIMA_AO_LADO = GRADE_DAS_MINIATURAS_EM_DUAS + 2 * espaco(2.5) + 2 * 2;
/**
 * A partir daqui (largura MEDIDA da área do item, nunca a janela nem a faixa; 07/12, Gustavo: "duas colunas sempre que
 * couber") o formulário fica à esquerda e a prévia fixa ao lado; abaixo, a prévia desce para baixo do formulário. É o
 * formulário da Marca (720), o vão e a prévia mínima: 1308. Dentro de Configurações (menu de 240 e coluna de 300), 1280 de
 * janela mede ~708 (embaixo), 1920 mede ~1348 e 2560 ~1988 (ao lado).
 */
export const FORMULARIO_E_PREVIA = LARGURA_DO_FORMULARIO_DA_MARCA + VAO_DA_PREVIA + PREVIA_MINIMA_AO_LADO;

/**
 * Onde a prévia fica, pela largura MEDIDA da tela (não a janela: o menu e a coluna de Configurações comem largura):
 * `empilhado` (embaixo do formulário) ou `larga` (formulário à esquerda e a prévia ao lado, fixa ao rolar). `null` sem
 * medida: nenhuma prévia pisca. Vale para a Marca e o Contato.
 */
export type ArranjoDaMarca = 'empilhado' | 'larga';

export function arranjoDaMarca(largura: number | null | undefined): ArranjoDaMarca | null {
  if (typeof largura !== 'number' || !(largura > 0)) return null;
  return largura >= FORMULARIO_E_PREVIA ? 'larga' : 'empilhado';
}

/**
 * Escala de um desenho de tamanho fixo (`base`) para caber na caixa medida: nunca maior que o desenho (1); com `altura`,
 * cabe também nela (a prévia fixa da tela larga). Sem medida, 0 (nada aparece até medir).
 */
export function escalaParaCaber(base: { largura: number; altura: number }, caixa: { largura: number; altura?: number }): number {
  if (!(caixa.largura > 0)) return 0;
  const pelaLargura = caixa.largura / base.largura;
  const pelaAltura = caixa.altura !== undefined && caixa.altura > 0 ? caixa.altura / base.altura : Infinity;
  return Math.min(1, pelaLargura, pelaAltura);
}

/**
 * Altura do cartão da prévia fixa: a da coluna do formulário, sem passar da janela menos o recuo de cima e a folga do botão
 * de voltar ao topo (`FOLGA_DO_BOTAO`, no fim da rolagem): no fim da página o `sticky` não passa do fim da linha e, mais
 * alto que isso, o cartão subia para fora da janela.
 */
export function alturaDaPreviaFixa(alturaDoFormulario: number | null, alturaDaJanela: number): number | undefined {
  if (!alturaDoFormulario || !(alturaDoFormulario > 0)) return undefined;
  return Math.max(0, Math.min(alturaDoFormulario, alturaDaJanela - espaco(2) - FOLGA_DO_BOTAO));
}
