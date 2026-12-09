import { VAO_DA_PRINCIPAL } from './arranjoPrincipalComApoio';

/**
 * Configurações › Contratos (telas largas, 28/11; sem teto desde 30/11; sem faixa vazia em 08/12). A partir de 1280 de área:
 * em cima, "Modelos de contrato" na largura toda, com os modelos em até três colunas (`MINIMO_DA_COLUNA_DOS_MODELOS`); embaixo,
 * uma linha com "Prazo para assinar" (440, com o salvar embaixo) e, ao lado, "Campos que o app preenche" em grade (auto-fill,
 * célula de no mínimo 280), os dois com a mesma altura. Antes o prazo ficava numa coluna própria ao lado dos modelos e dos
 * campos: o cartão dele é curto e deixava uma faixa vazia de ~480 px embaixo, em toda largura. Prazo e campos têm alturas
 * parecidas (não dependem de quantos modelos há), então igualar a linha quase não estica nenhum dos dois; esticar os MODELOS
 * até o prazo é o que abria ~290 px vazios dentro do cartão (correção de 30/11), e isso continua sem acontecer. A tela não tem
 * teto próprio: na largura "Automática" enche a área, na "Limitada" para nos 1800 da `Tela` (`larguraDoConteudo`). Pura: decide
 * pela área de conteúdo da `Tela` (`useAreaDaTela`), nunca pela janela.
 */
/** 440: o rodapé "Alterações não salvas" com Cancelar e "Salvar prazo" cabe numa linha (em 400, os botões desciam). */
export const LARGURA_DO_PRAZO = 440;
export const VAO_DOS_CONTRATOS = VAO_DA_PRINCIPAL;
/** Prazo ao lado dos campos (e os modelos em colunas) a partir desta área; abaixo, uma coluna: modelos, prazo, campos. */
export const AREA_PARA_PRAZO_AO_LADO = 1280;
/** Menor célula da grade dos campos (nome em mono, descrição e o botão de copiar). */
export const MINIMO_DO_CAMPO = 280;

/** Cada coluna da lista de modelos (nome, "Atualizado em" e as ações "Editar" e ⋯) tem ao menos isto. */
export const MINIMO_DA_COLUNA_DOS_MODELOS = 480;

export const prazoAoLado = (area: number): boolean => area >= AREA_PARA_PRAZO_AO_LADO;

/**
 * Mínimo por coluna da lista de modelos (para a `ListaEmColunas`): nas telas largas os modelos ganham colunas; abaixo de 1280
 * de área a lista fica como sempre foi, uma coluna (`Infinity`: nenhuma segunda coluna cabe).
 */
export const minimoDaColunaDosModelos = (area: number): number => (prazoAoLado(area) ? MINIMO_DA_COLUNA_DOS_MODELOS : Infinity);

/** Colunas da grade como o `repeat(auto-fill, minmax(280px, 1fr))` do CSS: quantas células de 280 cabem com o vão entre elas. */
export function colunasDosCampos(largura: number, vao: number): number {
  return Math.max(1, Math.floor((largura + vao) / (MINIMO_DO_CAMPO + vao)));
}
