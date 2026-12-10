/** Coluna de apoio da Visão geral do financeiro: ao menos isto, para os campos das renovações caberem dois por linha. */
export const LARGURA_COLUNA_DE_APOIO = 480;
/** A coluna principal (inadimplência, mês a mês, quebras) leva três partes da largura e a de apoio, uma. */
export const PROPORCAO_DA_PRINCIPAL = 3;
const VAO = 16;

/**
 * Tela larga (revisão de 24/11; sem faixa vazia em 08/12): a Inadimplência, o mês a mês e as quebras não têm mais o teto de
 * 1800 px, que em 2560 com o menu aberto (~2270 px de contêiner) deixava ~490 px vazios à direita de tudo. As duas colunas
 * dividem a largura por PROPORÇÃO (principal 3, apoio 1) e a de apoio abre assim que a parte dela chega a
 * `LARGURA_COLUNA_DE_APOIO` (1936 px de contêiner: 2560 e 3440, com o menu aberto ou recolhido); renovações, próximos
 * recebimentos, líquido e o resultado do mês sobem para ela. Abaixo disso, uma coluna na largura toda. Medido pelo contêiner:
 * com "Largura do conteúdo" Limitada (1800) não abre.
 */
export const visaoGeralComColunaDeApoio = (largura: number) => (largura - VAO) / (PROPORCAO_DA_PRINCIPAL + 1) >= LARGURA_COLUNA_DE_APOIO;

/**
 * Onde ficam as quebras (forma e plano) nas duas colunas (09/12, sem faixa vazia embaixo das colunas): na coluna mais curta
 * sem elas. A principal é a inadimplência (cartão e lista de quem deve, que cresce com os dados) mais o mês a mês; a de apoio,
 * as previsões mais o resultado do mês. O mês a mês e o resultado têm alturas parecidas, então a conta compara só a parte que
 * muda: com a lista de quem deve mais alta que as previsões, as quebras vão para a de apoio (empilhadas); senão, ficam
 * embaixo do mês a mês. As duas medidas não dependem de onde as quebras estão (nenhum dos dois blocos é o último da coluna,
 * que cresce), então a escolha não oscila. Antes de medir, na principal.
 */
export const quebrasNaColunaDeApoio = (alturaDaInadimplencia: number, alturaDasPrevisoes: number) => alturaDaInadimplencia > alturaDasPrevisoes;
