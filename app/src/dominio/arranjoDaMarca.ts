import { espaco } from '../tema/tokens';

/** Vão entre o formulário e a prévia ao lado. */
export const VAO_DA_PREVIA = espaco(3);
/** Coluna do formulário da Marca na tela larga (pedido de 27/11: ~720). */
export const LARGURA_DO_FORMULARIO_DA_MARCA = 720;
/** Desenho de cada celular da prévia (28/11: até ~380, a largura de um celular de verdade); abaixo disso, em escala. */
export const LARGURA_DO_CELULAR = 380;
export const ALTURA_DO_CELULAR = 640;
/** Altura do desenho de um celular com a legenda embaixo (para a `Escala`). */
export const ALTURA_DO_CELULAR_COM_LEGENDA = ALTURA_DO_CELULAR + espaco(1) + 20;
export const VAO_DOS_CELULARES = espaco(2);
/** Os dois celulares da Marca lado a lado, no tamanho do desenho; a `Escala` os reduz juntos. */
export const PAR_DE_CELULARES = { largura: 2 * LARGURA_DO_CELULAR + VAO_DOS_CELULARES, altura: ALTURA_DO_CELULAR_COM_LEGENDA } as const;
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

// ---------------------------------------------------------------- Colunas da tela larga (08/12, "sem faixa vazia" por dentro)

/** O que o `Cartao` da prévia tira da coluna: 20 de recuo e até 2 de contorno de cada lado. */
export const RECUO_DO_CARTAO_DA_PREVIA = 2 * espaco(2.5) + 2 * 2;
/** O que a janela tem fora da prévia: o cabeçalho da `Tela` em cima (~72) e a folga embaixo. */
export const ALTURA_FORA_DA_PREVIA = 96;
/** Na prévia em pé da Marca, a altura do que não é celular: o título com o "Ver em", as miniaturas, os dois vãos e o recuo. */
export const RESTO_DA_PREVIA_EM_PE = 400;
/** Na prévia deitada da Marca (miniaturas ao lado dos celulares): só o título, um vão e o recuo. */
export const RESTO_DA_PREVIA_DEITADA = 140;
/** Na prévia do Contato (o celular e, embaixo, o e-mail): o título, o e-mail, os vãos e o recuo. */
export const RESTO_DA_PREVIA_DO_CONTATO = 460;
/** O desenho dos celulares não encolhe além disto por causa da altura da janela (abaixo, a página rola). */
export const ESCALA_MINIMA_DOS_CELULARES = 0.6;
export const ESCALA_MINIMA_DO_CELULAR_DO_CONTATO = 0.85;
/**
 * Os cartões do formulário em duas colunas a partir desta largura da coluna dele (09/12: dois cartões de 420 e o vão de 16; antes
 * 2 × 540). Com as doze fontes, o formulário numa coluna só ficava ~500 px mais alto que a prévia ao lado (1920 × 1080).
 */
export const FORMULARIO_EM_DUAS_COLUNAS = 2 * 420 + espaco(2);
/** A prévia deitada só entra quando ainda sobram ao formulário dois cartões de 540 (a regra de 08/12, que não mudou). */
export const FORMULARIO_AO_LADO_DA_DEITADA = 2 * 540 + espaco(2);
/** Coluna das miniaturas (PDF e e-mail) ao lado dos celulares, na prévia deitada. */
export const MINIATURAS_AO_LADO = { minimo: 420, maximo: 640 } as const;

export interface ColunasDaMarca {
  /** Largura da coluna do formulário (o que a prévia deixa). */
  formulario: number;
  /** Largura da coluna da prévia: a do conteúdo dela, nunca mais (a sobra vai para o formulário). */
  previa: number;
  /** Os cartões do formulário em colunas empilhadas (`CartoesDoFormulario`). */
  colunasDoFormulario: 1 | 2;
  /** As miniaturas ao lado dos celulares (e não embaixo). */
  deitada: boolean;
  /** Largura da caixa dos celulares dentro da prévia: o desenho encolhe para caber nela. */
  celulares: number;
}

const escalaPelaAltura = (alturaDaJanela: number, resto: number, minima: number): number =>
  Math.min(1, Math.max(minima, (alturaDaJanela - ALTURA_FORA_DA_PREVIA - resto) / ALTURA_DO_CELULAR_COM_LEGENDA));

/**
 * Colunas da Marca na tela larga (`arranjoDaMarca` = `larga`), pela largura MEDIDA da área e a altura da janela. Até 07/12 o
 * formulário tinha 720 fixos e a prévia ficava com todo o resto: os celulares (desenho de até 776 de largura, menor ainda
 * quando a janela é baixa) boiavam no meio de um cartão de até 2300 px. Agora a coluna da prévia tem a largura do que ela
 * consegue mostrar e a sobra vai para o formulário, que ganha colunas:
 * - prévia em pé (celulares em cima, miniaturas embaixo): a largura dos dois celulares na escala em que a prévia inteira
 *   cabe na janela (1080 de altura: ~722; 1440: 820), nunca abaixo de 564 (as miniaturas em duas colunas);
 * - formulário em duas colunas de cartões a partir de 856 de coluna (09/12; era 1096);
 * - prévia deitada (as miniaturas numa coluna de 420 a 640 ao lado dos celulares) quando ainda sobram os 1096 do formulário:
 *   a tela de 3440 fica com formulário em duas colunas e a prévia inteira à vista, as duas com alturas parecidas.
 */
export function colunasDaMarca(largura: number, alturaDaJanela: number): ColunasDaMarca {
  const livre = Math.floor(largura) - VAO_DA_PREVIA;
  const celularesDeitados = Math.round(PAR_DE_CELULARES.largura * escalaPelaAltura(alturaDaJanela, RESTO_DA_PREVIA_DEITADA, ESCALA_MINIMA_DOS_CELULARES));
  const baseDeitada = RECUO_DO_CARTAO_DA_PREVIA + celularesDeitados + VAO_DOS_CELULARES;
  const paraAsMiniaturas = livre - FORMULARIO_AO_LADO_DA_DEITADA - baseDeitada;
  if (paraAsMiniaturas >= MINIATURAS_AO_LADO.minimo) {
    const previa = baseDeitada + Math.min(MINIATURAS_AO_LADO.maximo, paraAsMiniaturas);
    return { formulario: livre - previa, previa, colunasDoFormulario: 2, deitada: true, celulares: celularesDeitados };
  }
  const natural = RECUO_DO_CARTAO_DA_PREVIA + Math.round(PAR_DE_CELULARES.largura * escalaPelaAltura(alturaDaJanela, RESTO_DA_PREVIA_EM_PE, ESCALA_MINIMA_DOS_CELULARES));
  // O formulário nunca fica abaixo dos 720 dele; a prévia, nunca abaixo da mínima (a grade das miniaturas em duas colunas).
  const previa = Math.max(PREVIA_MINIMA_AO_LADO, Math.min(natural, livre - LARGURA_DO_FORMULARIO_DA_MARCA));
  const formulario = livre - previa;
  return { formulario, previa, colunasDoFormulario: formulario >= FORMULARIO_EM_DUAS_COLUNAS ? 2 : 1, deitada: false, celulares: previa - RECUO_DO_CARTAO_DA_PREVIA };
}

/**
 * Colunas do Contato na tela larga: a prévia é uma coluna da largura de UM celular (a Conta do aluno em cima e o e-mail de
 * lembrete embaixo; antes eles ficavam lado a lado e o e-mail, curto, deixava meia coluna vazia), na escala em que cabe na
 * janela (de 85% a 100% do desenho); o formulário fica com o resto, numa coluna só (são três cartões curtos: em duas colunas
 * terminariam muito antes da prévia), com os campos de cada cartão lado a lado quando há largura.
 */
export function colunasDoContato(largura: number, alturaDaJanela: number): ColunasDaMarca {
  const celulares = Math.round(LARGURA_DO_CELULAR * escalaPelaAltura(alturaDaJanela, RESTO_DA_PREVIA_DO_CONTATO, ESCALA_MINIMA_DO_CELULAR_DO_CONTATO));
  const previa = RECUO_DO_CARTAO_DA_PREVIA + celulares;
  return { formulario: Math.floor(largura) - VAO_DA_PREVIA - previa, previa, colunasDoFormulario: 1, deitada: false, celulares };
}
