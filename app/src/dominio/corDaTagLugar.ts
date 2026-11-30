import type { Retangulo } from './selosDaLinhaDeAluno';

const prender = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));

/**
 * Onde abre a caixa "Cor personalizada" (30/11): nunca por cima do botão que a abriu e sempre inteira dentro da janela, a
 * `folga` das bordas, em qualquer largura (360 a 3440) e altura. Tenta, nesta ordem, fora da linha de cores (`area`, que
 * contém o botão): embaixo, em cima, à esquerda e à direita; depois em cima só do botão (cobre os atalhos, não o botão).
 * Embaixo e em cima, a caixa fica no vão horizontal da linha (alinhada ao botão, sem passar da borda do painel); de lado,
 * alinhada ao topo da linha. Se nada cabe (celular, janela baixa), vai para o lado do botão com mais espaço e encolhe
 * (`alturaMaxima`; o conteúdo rola dentro dela). `caixa.altura` é a altura natural (sem teto); 0 = ainda não medida.
 */
export function lugarDoSeletorDeCor(botao: Retangulo, area: Retangulo, caixa: { largura: number; altura: number },
  janela: { largura: number; altura: number }, folga = 16, vao = 8): { esquerda: number; topo: number; alturaMaxima: number } {
  const maxX = Math.max(folga, janela.largura - folga - caixa.largura);
  const maxY = janela.altura - folga - caixa.altura;
  const cabe = (x: number, y: number) => x >= folga && x <= maxX && y >= folga && y <= maxY;
  const xNaLinha = prender(prender(botao.x, area.x, area.x + area.w - caixa.largura), folga, maxX);
  const yDoLado = prender(area.y, folga, Math.max(folga, maxY));
  const inteira = janela.altura - 2 * folga;
  const opcoes = [
    { esquerda: xNaLinha, topo: area.y + area.h + vao },
    { esquerda: xNaLinha, topo: area.y - vao - caixa.altura },
    { esquerda: area.x - vao - caixa.largura, topo: yDoLado },
    { esquerda: area.x + area.w + vao, topo: yDoLado },
    { esquerda: xNaLinha, topo: botao.y - vao - caixa.altura },
  ];
  const livre = opcoes.find((o) => cabe(o.esquerda, o.topo));
  if (livre) return { ...livre, alturaMaxima: inteira };
  const embaixo = botao.y + botao.h + vao;
  const espacoEmbaixo = janela.altura - folga - embaixo;
  const espacoEmCima = botao.y - vao - folga;
  return espacoEmbaixo >= espacoEmCima
    ? { esquerda: xNaLinha, topo: embaixo, alturaMaxima: espacoEmbaixo }
    : { esquerda: xNaLinha, topo: botao.y - vao - Math.min(caixa.altura, espacoEmCima), alturaMaxima: espacoEmCima };
}
