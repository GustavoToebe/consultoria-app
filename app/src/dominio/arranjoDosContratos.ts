import { VAO_DA_PRINCIPAL } from './arranjoPrincipalComApoio';

/**
 * Configurações › Contratos (telas largas, 28/11; sem teto desde 30/11; colunas refeitas na correção de 30/11): à esquerda,
 * flexível, "Modelos de contrato" e logo abaixo "Campos que o app preenche" em grade (auto-fill, célula de no mínimo 280); à
 * direita "Prazo para assinar" (440) com o salvar embaixo. As colunas alinham no topo e cada cartão tem a altura do que
 * mostra: esticar os modelos até o prazo abria ~290 px vazios dentro do cartão. A tela não tem teto próprio: na largura
 * "Automática" enche a área, na "Limitada" para nos 1800 da `Tela` (`larguraDoConteudo`). Pura: decide pela área de conteúdo
 * da `Tela` (`useAreaDaTela`), nunca pela janela.
 */
/** 440: o rodapé "Alterações não salvas" com Cancelar e "Salvar prazo" cabe numa linha (em 400, os botões desciam). */
export const LARGURA_DO_PRAZO = 440;
export const VAO_DOS_CONTRATOS = VAO_DA_PRINCIPAL;
/** Prazo ao lado dos modelos a partir desta área (pedido de 28/11); abaixo, uma coluna: modelos, prazo, campos. */
export const AREA_PARA_PRAZO_AO_LADO = 1280;
/** Menor célula da grade dos campos (nome em mono, descrição e o botão de copiar). */
export const MINIMO_DO_CAMPO = 280;

export const prazoAoLado = (area: number): boolean => area >= AREA_PARA_PRAZO_AO_LADO;

/** Colunas da grade como o `repeat(auto-fill, minmax(280px, 1fr))` do CSS: quantas células de 280 cabem com o vão entre elas. */
export function colunasDosCampos(largura: number, vao: number): number {
  return Math.max(1, Math.floor((largura + vao) / (MINIMO_DO_CAMPO + vao)));
}
