import type { FatoDeAtencao, PerguntaAtualizacao, RespostaAtualizacao, RespostasAtualizacao, SecaoAtualizacao } from '../api/tipos';
import { respostaLida, type RespostaLida } from './atualizacaoQuestionario';
import { idsDeFotos } from './fotosAtualizacao';
import { linhasDaGrade } from './gradeDeIndicadores';

/**
 * As respostas da revisão em cartões (`docs/planos/atualizacoes-pontos-de-atencao.md`, lote 2): só a tela do treinador (a
 * leitura do aluno é `LeituraDasRespostas`). Cada pergunta vira um cartão (pergunta em cima, resposta embaixo) numa grade de
 * 2 a 4 colunas, sem buraco na última linha (as linhas de cartões curtos se dividem por igual); o que precisa de largura
 * (texto longo, notas por dia, grade, itens, opções com imagem, texto informativo) ocupa a linha inteira; "Não se aplica" e
 * "Não respondeu" vão para o fim. Nada muda nas respostas: só a ordem e o tamanho do cartão. Pura.
 */

/** Acima disso, a resposta em texto ocupa a linha inteira. */
export const TEXTO_LONGO = 80;
/** Menor largura de um cartão de resposta e o vão entre eles. */
export const LARGURA_MINIMA_DO_CARTAO = 240;
export const VAO_DOS_CARTOES = 12;

export interface CartaoDeResposta {
  p: PerguntaAtualizacao;
  /** Nula = escondida pela condição ("Não se aplica"). */
  lida: RespostaLida | null;
  /** Ocupa a linha inteira da grade. */
  largo: boolean;
  /** "Não se aplica" ou "Não respondeu": tom apagado, no fim da seção. */
  apagado: boolean;
  /** Texto livre longo (o feedback do aluno): linha inteira, texto de leitura em destaque suave, depois das respostas objetivas. */
  longo: boolean;
  /** A resposta disparou um ponto de atenção (a mesma regra do resumo: o fato gravado no envio, pela pergunta). */
  atencao: boolean;
}

const FORMAS_LARGAS = new Set<RespostaLida['forma']>(['notasPorDia', 'grade', 'itens', 'opcoesComImagem', 'informativo']);

export function cartoesDaSecao(
  secao: Pick<SecaoAtualizacao, 'perguntas'>, respostas: RespostasAtualizacao, escondidas: ReadonlySet<string>,
  dataAtualizacao: string | null | undefined, atencao: readonly Pick<FatoDeAtencao, 'perguntaId'>[] = [],
): CartaoDeResposta[] {
  const comAtencao = new Set(atencao.map((f) => f.perguntaId).filter((id): id is string => !!id));
  const cartoes = secao.perguntas.map((p): CartaoDeResposta => {
    const valor = respostas[p.id] as RespostaAtualizacao | undefined;
    const lida0 = escondidas.has(p.id) ? null : respostaLida(p, valor, dataAtualizacao);
    // Fotos sem nenhuma enviada: "Não respondeu", como as outras (o grupo dela no Resumo diz o mesmo).
    const lida: RespostaLida | null = lida0?.forma === 'fotos' && !idsDeFotos(valor).length ? { forma: 'vazia' } : lida0;
    const apagado = lida === null || lida.forma === 'vazia';
    const longo = !apagado && lida?.forma === 'texto' && lida.texto.length > TEXTO_LONGO;
    const largo = longo || (!apagado && lida !== null && FORMAS_LARGAS.has(lida.forma));
    return { p, lida, largo, longo, apagado, atencao: !apagado && comAtencao.has(p.id) };
  });
  // Objetivas primeiro, depois os textos longos (o feedback é o que o treinador lê por último, com calma) e os vazios no fim.
  const grupo = (c: CartaoDeResposta) => (c.apagado ? 2 : c.longo ? 1 : 0);
  return cartoes.map((c, i) => ({ c, i })).sort((a, b) => grupo(a.c) - grupo(b.c) || a.i - b.i).map(({ c }) => c);
}

/** Colunas da grade pela largura dela: 1 no estreito, 2 a 4 conforme cabem cartões de `LARGURA_MINIMA_DO_CARTAO`. */
export function colunasDasRespostas(largura: number): number {
  if (!(largura > 0)) return 1;
  const cabem = Math.floor((largura + VAO_DOS_CARTOES) / (LARGURA_MINIMA_DO_CARTAO + VAO_DOS_CARTOES));
  return cabem < 2 ? 1 : Math.min(4, cabem);
}

/**
 * As linhas da grade, na ordem dos cartões: o largo sozinho; cada trecho de curtos seguidos dividido por igual
 * (`linhasDaGrade`: as linhas diferem em no máximo 1 cartão), cada cartão esticando até a largura da linha.
 */
export function linhasDosCartoes<T extends { largo: boolean }>(cartoes: readonly T[], colunas: number): T[][] {
  const linhas: T[][] = [];
  let trecho: T[] = [];
  const fechar = () => {
    let i = 0;
    for (const n of linhasDaGrade(trecho.length, colunas)) { linhas.push(trecho.slice(i, i + n)); i += n; }
    trecho = [];
  };
  for (const c of cartoes) {
    if (c.largo) { fechar(); linhas.push([c]); } else trecho.push(c);
  }
  fechar();
  return linhas;
}

/**
 * A barrinha de 10 segmentos da nota: quantos acendem (a posição da nota na escala da pergunta) e a cor de cada um, do
 * vermelho ao verde pela posição (1 a 3 `perigo`, 4 a 6 `atencao`, 7 a 10 `sucesso`), a mesma das situações do app.
 */
export function segmentosDaNota(valor: number, min = 0, max = 10): { acesos: number; tons: ('perigo' | 'atencao' | 'sucesso')[] } {
  const faixa = max - min;
  const acesos = faixa > 0 ? Math.max(0, Math.min(10, Math.round(((valor - min) / faixa) * 10))) : 0;
  return { acesos, tons: Array.from({ length: 10 }, (_, i) => (i < 3 ? 'perigo' : i < 6 ? 'atencao' : 'sucesso')) };
}

/** Uma coluna do gráfico das notas por dia: a altura é a nota sobre 10 (0 = coluna rente), nula = dia sem resposta. */
export interface ColunaDoDia { dia: number; nota: number | null; altura: number; tom: 'perigo' | 'atencao' | 'sucesso' | null }

/** O tom da nota de 0 a 10 (o mesmo da barrinha): 0 a 3 `perigo`, 4 a 6 `atencao`, 7 a 10 `sucesso`. */
export const tomDaNota = (n: number): 'perigo' | 'atencao' | 'sucesso' => (n < 4 ? 'perigo' : n < 7 ? 'atencao' : 'sucesso');

/**
 * O gráfico das notas por dia (0 a 10, NOTAS_POR_DIA): uma coluna por dia da pergunta, na ordem dela, e a média dos dias
 * respondidos ("média 10,0 · 4 de 6 dias"); nenhum respondido = média nula. Valor fora de 0 a 10 ou que não é número conta
 * como sem resposta (a leitura nunca inventa nota).
 */
export function graficoDosDias(dias: readonly number[], valor: unknown): { colunas: ColunaDoDia[]; media: number | null; respondidos: number } {
  const objeto = typeof valor === 'object' && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
  const colunas = dias.map((dia): ColunaDoDia => {
    const v = objeto[String(dia)];
    const nota = typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10 ? v : null;
    return { dia, nota, altura: nota === null ? 0 : nota / 10, tom: nota === null ? null : tomDaNota(nota) };
  });
  const notas = colunas.map((c) => c.nota).filter((n): n is number => n !== null);
  return { colunas, media: notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null, respondidos: notas.length };
}
