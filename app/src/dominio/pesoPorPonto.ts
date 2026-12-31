/**
 * Peso de cada ponto da máquina de três pontos (`docs/planos/perfil-de-resistencia.md`), no treino do aluno. Regra pura.
 *
 * O aluno lança o peso de UM lado em cada ponto e cada ponto vira um suporte da montagem com o nome dele; a `carga` gravada é a
 * soma dos dois lados (`totalDaMontagem`), então recorde, ranking e volume continuam pelo total. A porcentagem é a que o
 * treinador escreveu: aqui só se faz a conta. Ponto sem peso não é gravado (o suporte precisa de anilha).
 */
import type { ExercicioPlano, PontoDaDivisao, Serie } from '../api/tipos';
import {
  ANILHAS_POR_SUPORTE_MAXIMO, lerMontagem, pesoDoSuporte, QUANTIDADE_MAXIMA, semPosicao, temAnilhas, totalDaMontagem,
  type AnilhaNoSuporte, type MontagemDoAparelho, type SuporteDeAnilhas,
} from './aparelho';
import { ANILHAS_COMUNS, cargasPossiveis, pesoDoInventarioValido, type Academia } from './cargasPossiveis';
import { wsDeHojeAntesDe } from './cargas';
import { chaveDoPerfil, mesmoPonto, perfilDaSerie } from './perfilDeResistencia';

const emCentesimos = (kg: number) => Math.round(kg * 100);

/** O peso de um lado dividido pela porcentagem, em centésimos de kg; o que sobra do arredondamento fica no ponto mais pesado. */
export function dividirPelosPontos(kgPorLado: number, divisao: readonly PontoDaDivisao[]): number[] {
  const total = emCentesimos(kgPorLado);
  const partes = divisao.map((p) => Math.round((total * (p.percentual ?? 0)) / 100));
  const maior = partes.findIndex((c) => c > 0 && c === Math.max(...partes));
  if (maior >= 0) partes[maior]! += total - partes.reduce((a, b) => a + b, 0);
  return partes.map((c) => c / 100);
}

/**
 * As anilhas de um peso, com o menor número delas. Peso que não fecha com `pesosKg` (8 kg numa academia só com 2,5) vira uma
 * peça única com o valor exato: o aluno disse quanto pôs, e o total gravado é esse. Zero ou inválido = sem anilha.
 */
export function anilhasDoPeso(kg: number | null, pesosKg: readonly number[]): AnilhaNoSuporte[] {
  const alvo = emCentesimos(kg ?? 0);
  if (!pesoDoInventarioValido(alvo / 100)) return [];
  const unica = [{ kg: alvo / 100, quantidade: 1 }];
  const pesos = [...pesosKg].map(emCentesimos).filter((p) => p > 0).sort((a, b) => b - a);
  // menos[v] = quantas anilhas no mínimo somam v (alvo + 1 = não dá).
  const menos = new Uint32Array(alvo + 1).fill(alvo + 1);
  menos[0] = 0;
  for (const p of pesos) for (let v = p; v <= alvo; v++) menos[v] = Math.min(menos[v]!, menos[v - p]! + 1);
  if (menos[alvo]! > alvo) return unica;
  const quantas = new Map<number, number>();
  // De volta pelo caminho mais curto, a mais pesada primeiro, como se carrega a máquina.
  for (let v = alvo; v > 0;) {
    const p = pesos.find((x) => x <= v && menos[v - x] === menos[v]! - 1)!;
    quantas.set(p, (quantas.get(p) ?? 0) + 1);
    v -= p;
  }
  const anilhas = [...quantas].sort(([a], [b]) => b - a).map(([p, quantidade]) => ({ kg: p / 100, quantidade }));
  return anilhas.length > ANILHAS_POR_SUPORTE_MAXIMO || anilhas.some((a) => a.quantidade > QUANTIDADE_MAXIMA) ? unica : anilhas;
}

/** As anilhas que o aluno tem para montar: as da Minha academia ou, sem ela, as comuns (as mesmas da grade da folha). */
export const anilhasDisponiveis = (academia: Academia | null | undefined): readonly number[] =>
  academia?.anilhasKg.length ? academia.anilhasKg : ANILHAS_COMUNS;

/** Um lado com um suporte por ponto, na ordem da divisão; ponto sem peso fica vazio (a gravação o tira). */
export const ladoComPesos = (divisao: readonly PontoDaDivisao[], pesos: readonly number[], pesosKg: readonly number[]): SuporteDeAnilhas[] =>
  divisao.map((p, i) => ({ nome: p.nome.trim(), anilhas: anilhasDoPeso(pesos[i] ?? 0, pesosKg) }));

/** O que está montado, arrumado nos pontos da divisão (os que faltam entram vazios). */
export const ladoNosPontos = (lado: readonly SuporteDeAnilhas[], divisao: readonly PontoDaDivisao[]): SuporteDeAnilhas[] =>
  divisao.map((p) => ({ nome: p.nome.trim(), anilhas: lado.find((s) => mesmoPonto(s.nome, p.nome))?.anilhas ?? [] }));

/** Tudo o que está montado cabe nos pontos: nenhum suporte com outro nome (que sumiria da tela) nem repetido. */
export function cabeNosPontos(m: Pick<MontagemDoAparelho, 'esquerdo' | 'direito'>, divisao: readonly PontoDaDivisao[]): boolean {
  return [m.esquerdo, m.direito].every((lado) => {
    const comPeso = lado.filter((s) => s.anilhas.length);
    return comPeso.every((s, i) => divisao.some((p) => mesmoPonto(p.nome, s.nome)) && comPeso.findIndex((x) => mesmoPonto(x.nome, s.nome)) === i);
  });
}

/**
 * A montagem de um registro anterior copiada para uma série de hoje: com anilhas em ponto que hoje não existe (renomeado),
 * ficam só a máquina e os ajustes, para o registro de hoje não sair com o nome antigo.
 */
export const soNosPontos = (m: MontagemDoAparelho | null, divisao: readonly PontoDaDivisao[] | null | undefined): MontagemDoAparelho | null =>
  (m && divisao && !cabeNosPontos(m, divisao) ? { ...m, esquerdo: [], direito: [] } : m);

export interface BackoffPorPonto {
  /** O percentual que vale em cada ponto (o mínimo da faixa, como na sugestão). */
  percentual: number;
  /**
   * A única sugestão: a montagem da WS de hoje com o percentual aplicado, ponto a ponto, na mesma máquina e ajustes. Com as anilhas
   * cadastradas, a mais próxima que dá para montar (empate para baixo); sem elas, a conta exata.
   */
  montagem: MontagemDoAparelho;
  totalKg: number;
}

/**
 * O "% da WS" ponto a ponto. Só quando a WS de hoje foi lançada nestes mesmos pontos e o total dela é a referência da conta: com
 * outro pedido, ou só com o total digitado, não há divisão de onde partir (nulo; vale a sugestão de sempre, pelo total).
 */
export function backoffPorPonto({ serie, divisao, ws, academia }: {
  serie: Pick<Serie, 'carga'>;
  divisao: readonly PontoDaDivisao[];
  /** O registro da WS que `cargas.wsDeHojeAntesDe` escolheu. */
  ws: { carga: number | null; montagem?: unknown } | null | undefined;
  academia: Academia | null | undefined;
}): BackoffPorPonto | null {
  const percentual = serie.carga?.modo === 'PERCENTUAL_WS' ? serie.carga.percentualMin ?? null : null;
  const daWs = ws ? semPosicao(lerMontagem(ws.montagem)) : null;
  if (percentual == null || !daWs || !temAnilhas(daWs) || totalDaMontagem(daWs) !== ws!.carga || !cabeNosPontos(daWs, divisao)) return null;
  // A conta da academia é dos dois lados somados; o ponto é de um lado só.
  const possiveis = academia?.anilhasKg.length ? cargasPossiveis('PLACAS_POR_LADO', academia) : null;
  const peso = (kg: number) => {
    const exato = Math.round(emCentesimos(kg) * percentual / 100) / 100;
    const montavel = (possiveis?.maisProxima(exato * 2) ?? 0) / 2;
    // Leve demais para a menor anilha (mais perto de zero que dela): a conta exata, sem sumir nem dobrar o peso do ponto.
    return montavel > 0 && montavel <= exato * 2 ? montavel : exato;
  };
  const pesos = anilhasDisponiveis(academia);
  const lado = (l: readonly SuporteDeAnilhas[]) =>
    l.map((s) => ({ nome: s.nome, anilhas: anilhasDoPeso(peso(pesoDoSuporte(s)), pesos) })).filter((s) => s.anilhas.length);
  const montagem = { ...daWs, esquerdo: lado(daWs.esquerdo), direito: lado(daWs.direito) };
  const totalKg = totalDaMontagem(montagem);
  return totalKg == null ? null : { percentual, montagem, totalKg };
}

/** O peso de cada ponto que a série já sugere; o ✓ sem digitar nada grava esta divisão. */
export interface SugestaoPorPonto {
  /** De onde veio: do pedido do treinador aplicado à carga de hoje, da WS já feita hoje ou do "% da WS". */
  origem: 'PEDIDO' | 'WS_ANTERIOR' | 'PERCENTUAL';
  /** Só em `PERCENTUAL`. */
  percentual: number | null;
  montagem: MontagemDoAparelho;
  totalKg: number;
}

export interface PesoPorPonto {
  divisao: PontoDaDivisao[];
  sugestao: SugestaoPorPonto | null;
}

/** A máquina e os ajustes que a montagem calculada leva (a última do exercício ou a primeira dele). */
export type MaquinaDosPontos = Pick<MontagemDoAparelho, 'aparelhoId' | 'apelido' | 'ajustes'>;

/**
 * O total dos dois lados dividido pela porcentagem do treinador, lados iguais. Nulo quando a soma montada não dá o mesmo total
 * (ponto leve demais, peso fora do limite): aí vale o pedido em %.
 */
export function montagemPeloPedido(totalKg: number, divisao: readonly PontoDaDivisao[], maquina: MaquinaDosPontos, pesosKg: readonly number[]): MontagemDoAparelho | null {
  const pesos = dividirPelosPontos(totalKg / 2, divisao);
  if (pesos.some((kg, i) => (divisao[i]!.percentual ?? 0) > 0 && !pesoDoInventarioValido(kg))) return null;
  const lado = () => ladoComPesos(divisao, pesos, pesosKg).filter((s) => s.anilhas.length);
  const montagem = { aparelhoId: maquina.aparelhoId, apelido: maquina.apelido, ajustes: maquina.ajustes, esquerdo: lado(), direito: lado() };
  return temAnilhas(montagem) && totalDaMontagem(montagem) === totalKg ? montagem : null;
}

/**
 * O que a série `indice` pede por ponto, com a sugestão já calculada; nulo quando o pedido dela não divide o peso.
 * - Série de trabalho: a divisão da WS já feita hoje, se foi lançada nestes pontos e a carga é a mesma; sem WS feita, a carga que
 *   o aluno pôs em "Carga de trabalho de hoje", dividida pelo pedido.
 * - "% da WS": o back-off ponto a ponto sobre a WS feita ou, antes dela, sobre a carga de trabalho de hoje.
 */
export function pesoPorPontoDaSerie({ exercicio: e, indice, cargasDoDia, registroDe, academia, cargaDeHoje = null, sugestaoKg = null, maquina = null }: {
  exercicio: Pick<ExercicioPlano, 'series' | 'perfilDeResistencia'>;
  indice: number;
  /** As mesmas de `calcularCargasDoExercicio`. */
  cargasDoDia: Record<string, number | null | undefined>;
  registroDe: (serieUid: string) => { carga: number | null; montagem?: unknown } | null | undefined;
  academia: Academia | null | undefined;
  /** O que o aluno digitou em "Carga de trabalho de hoje"; a carga que veio da última vez não entra. */
  cargaDeHoje?: number | null;
  /** A carga que `calcularCargasDoExercicio` sugere para esta série. */
  sugestaoKg?: number | null;
  maquina?: MaquinaDosPontos | null;
}): PesoPorPonto | null {
  const serie = e.series[indice]!;
  const divisao = perfilDaSerie(e, serie)?.divisao;
  if (!divisao?.length) return null;
  const ws = wsDeHojeAntesDe(e.series, indice, cargasDoDia);
  // A WS com outra divisão pedida não serve de ponto de partida: vale a porcentagem desta série.
  const mesmoPedido = !!ws && chaveDoPerfil({ divisao: perfilDaSerie(e, e.series.find((s) => s.uid === ws.uid)!)?.divisao }) === chaveDoPerfil({ divisao });
  const pelaCargaDeHoje = (kg: number | null) => (!ws && cargaDeHoje != null && kg != null && maquina ? montagemPeloPedido(kg, divisao, maquina, anilhasDisponiveis(academia)) : null);

  if (serie.carga?.modo === 'PERCENTUAL_WS') {
    const virtual = pelaCargaDeHoje(cargaDeHoje);
    const partida = mesmoPedido ? registroDe(ws.uid) : virtual && { carga: cargaDeHoje, montagem: virtual };
    const b = backoffPorPonto({ serie, divisao, ws: partida, academia });
    return { divisao, sugestao: b && { origem: 'PERCENTUAL', ...b } };
  }
  if (serie.carga?.modo !== 'CARGA_TRABALHO' || sugestaoKg == null) return { divisao, sugestao: null };
  const daWs = mesmoPedido ? semPosicao(lerMontagem(registroDe(ws.uid)?.montagem)) : null;
  if (daWs && temAnilhas(daWs) && cabeNosPontos(daWs, divisao) && totalDaMontagem(daWs) === sugestaoKg) {
    return { divisao, sugestao: { origem: 'WS_ANTERIOR', percentual: null, montagem: daWs, totalKg: sugestaoKg } };
  }
  const montagem = pelaCargaDeHoje(sugestaoKg);
  return { divisao, sugestao: montagem && { origem: 'PEDIDO', percentual: null, montagem, totalKg: sugestaoKg } };
}
