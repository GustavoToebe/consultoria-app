import { VAO_DA_PRINCIPAL } from './arranjoPrincipalComApoio';

/**
 * Configurações › Contratos (pedido de 28/11, telas largas): linha 1 com "Modelos de contrato" (flexível, até 1400) e
 * "Prazo para assinar" (400); linha 2, na largura toda do bloco, "Campos que o app preenche" em grade (auto-fill, célula de
 * no mínimo 280). Passado o máximo das colunas, o bloco (cabeçalho junto) fica centralizado: a sobra vira margem igual dos
 * dois lados. Pura: decide pela área de conteúdo da `Tela` (`useAreaDaTela`), nunca pela janela.
 */
export const LARGURA_MAXIMA_DOS_MODELOS = 1400;
export const LARGURA_DO_PRAZO = 400;
export const VAO_DOS_CONTRATOS = VAO_DA_PRINCIPAL;
/** Teto do bloco da tela (cabeçalho, linha 1 e a grade dos campos): 1400 + 32 + 400. */
export const LARGURA_DO_BLOCO_DOS_CONTRATOS = LARGURA_MAXIMA_DOS_MODELOS + VAO_DOS_CONTRATOS + LARGURA_DO_PRAZO;
/** Prazo ao lado dos modelos a partir desta área (pedido de 28/11); abaixo, uma coluna: modelos, prazo, campos. */
export const AREA_PARA_PRAZO_AO_LADO = 1280;
/** Menor célula da grade dos campos (nome em mono, descrição e o botão de copiar). */
export const MINIMO_DO_CAMPO = 280;

export const prazoAoLado = (area: number): boolean => area >= AREA_PARA_PRAZO_AO_LADO;

/** Colunas da grade como o `repeat(auto-fill, minmax(280px, 1fr))` do CSS: quantas células de 280 cabem com o vão entre elas. */
export function colunasDosCampos(largura: number, vao: number): number {
  return Math.max(1, Math.floor((largura + vao) / (MINIMO_DO_CAMPO + vao)));
}
