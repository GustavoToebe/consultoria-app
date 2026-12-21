/**
 * Onde abre o balão de uma dica ou de um popover (15/12, "dicas saindo da tela"): a regra única das peças de dica
 * (`ui/DicaDeTexto`, `ui/AjudaDoCabecalho`, `ui/DicaDoBotao`, a dica das redes e a do `ui/IconeBotao`). Tudo em
 * coordenadas da janela; o balão mora num portal fora do modal e do cartão, então só a janela limita.
 * - Vira de lado (flip): abre no lado pedido; sem espaço nele, no outro; sem espaço em nenhum, no que tem mais, com
 *   `alturaMaxima` para o conteúdo rolar por dentro (nunca sai da janela).
 * - Desliza (shift): na horizontal, alinhado ao início, ao fim ou ao meio do alvo e preso entre as margens.
 * Sem React, sem medida: quem mede passa o alvo, o tamanho do balão e a janela.
 */
export interface Retangulo { x: number; y: number; w: number; h: number }
export interface Tamanho { largura: number; altura: number }
export type LadoDoBalao = 'abaixo' | 'acima';
export type AlinhamentoDoBalao = 'inicio' | 'fim' | 'centro';

export interface OpcoesDoBalao {
  lado?: LadoDoBalao;
  alinhar?: AlinhamentoDoBalao;
  /** Distância mínima das bordas da janela. */
  margem?: number;
  /** Vão entre o alvo e o balão. */
  vao?: number;
}

export interface LugarDoBalao {
  esquerda: number;
  topo: number;
  lado: LadoDoBalao;
  /** Só quando o balão não cabe inteiro em nenhum dos lados: a altura que cabe (o conteúdo rola). */
  alturaMaxima?: number;
}

export const MARGEM_DO_BALAO = 8;
export const VAO_DO_BALAO = 4;

/** A largura que o balão pode ter: a pedida, nunca mais que a janela menos as margens. */
export function larguraDoBalao(pedida: number, janela: number, margem = MARGEM_DO_BALAO): number {
  return Math.max(0, Math.min(pedida, janela - 2 * margem));
}

export function lugarDoBalao(ancora: Retangulo, balao: Tamanho, janela: Tamanho, opcoes: OpcoesDoBalao = {}): LugarDoBalao {
  const { lado = 'abaixo', alinhar = 'inicio', margem = MARGEM_DO_BALAO, vao = VAO_DO_BALAO } = opcoes;
  const largura = larguraDoBalao(balao.largura, janela.largura, margem);
  const desejada = alinhar === 'inicio' ? ancora.x : alinhar === 'fim' ? ancora.x + ancora.w - largura : ancora.x + (ancora.w - largura) / 2;
  const esquerda = Math.round(Math.max(margem, Math.min(desejada, janela.largura - margem - largura)));

  const espacoAbaixo = janela.altura - margem - (ancora.y + ancora.h + vao);
  const espacoAcima = ancora.y - vao - margem;
  const cabe = (l: LadoDoBalao) => balao.altura <= (l === 'abaixo' ? espacoAbaixo : espacoAcima);
  const outro: LadoDoBalao = lado === 'abaixo' ? 'acima' : 'abaixo';
  const escolhido: LadoDoBalao = cabe(lado) ? lado : cabe(outro) ? outro : espacoAbaixo >= espacoAcima ? 'abaixo' : 'acima';
  const espaco = Math.max(0, escolhido === 'abaixo' ? espacoAbaixo : espacoAcima);
  const altura = Math.min(balao.altura, espaco);
  const topo = Math.round(escolhido === 'abaixo' ? ancora.y + ancora.h + vao : ancora.y - vao - altura);
  return altura < balao.altura ? { esquerda, topo, lado: escolhido, alturaMaxima: Math.floor(espaco) } : { esquerda, topo, lado: escolhido };
}

/**
 * Texto longo ou com quebra de linha não vai em dica de passar o mouse: vira popover, que abre no clique e tem título
 * (15/12). "Longo" = mais de ~2 linhas no balão de 320 px (cerca de 40 caracteres por linha).
 */
export const LIMITE_DA_DICA = 100;
export const textoPedePopover = (texto: string): boolean => texto.length > LIMITE_DA_DICA || texto.includes('\n');
