/**
 * O bloco "Adicionar próxima seção" que cresce no vazio (pedido de 11/12, editor vazio até a base): a coluna do editor vai
 * até a base da janela e o bloco tracejado fica com a sobra. Com sobra grande ele vira o convite do plano novo (o botão no
 * centro e, abaixo, os atalhos que já existem, que saem da linha "Seções"); com pouca, o desenho de sempre.
 *
 * `sobra` = a altura do bloco menos a do que há dentro dele (recuo e borda já descontados), em px.
 * Entra com `ENTRA_COM` px de sobra no desenho normal (cabe a linha dos atalhos, 44 px, com respiro dos dois lados) e só
 * sai quando a sobra no desenho crescido (que já tem os atalhos) fica abaixo de `SAI_COM`: a folga entre os dois evita que
 * o bloco alterne de desenho a cada medida (os atalhos entrando e saindo mudam a altura do que há dentro).
 */
export const ENTRA_COM = 160;
export const SAI_COM = 24;

export function blocoCrescido(sobra: number, crescidoAgora: boolean): boolean {
  return crescidoAgora ? sobra >= SAI_COM : sobra >= ENTRA_COM;
}
