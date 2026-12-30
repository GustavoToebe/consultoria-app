/**
 * Peso de cada ponto da máquina de três pontos (`docs/planos/perfil-de-resistencia.md`), no treino do aluno. Regra pura.
 *
 * O aluno lança o peso de UM lado em cada ponto e cada ponto vira um suporte da montagem com o nome dele; a `carga` gravada é a
 * soma dos dois lados (`totalDaMontagem`), então recorde, ranking e volume continuam pelo total. A porcentagem é a que o
 * treinador escreveu: aqui só se faz a conta. Ponto sem peso não é gravado (o suporte precisa de anilha).
 */
import type { ExercicioPlano, PontoDaDivisao, Serie } from '../api/tipos';
import {
  ANILHAS_POR_SUPORTE_MAXIMO, lerMontagem, pesoDoSuporte, QUANTIDADE_MAXIMA, temAnilhas, textoDosPontos, totalDaMontagem,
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
  /** A montagem da WS de hoje com o percentual aplicado: mesma máquina, ajustes e posição da alavanca. */
  exata: MontagemDoAparelho;
  totalKg: number;
  /** A mais próxima com as anilhas da academia, ponto a ponto (empate para baixo); nula quando a exata já dá ou sem academia. */
  montavel: MontagemDoAparelho | null;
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
  const daWs = ws ? lerMontagem(ws.montagem) : null;
  if (percentual == null || !daWs || !temAnilhas(daWs) || totalDaMontagem(daWs) !== ws!.carga || !cabeNosPontos(daWs, divisao)) return null;
  const pesos = anilhasDisponiveis(academia);
  const comPesos = (peso: (kg: number) => number): MontagemDoAparelho => {
    const lado = (l: readonly SuporteDeAnilhas[]) =>
      l.map((s) => ({ nome: s.nome, anilhas: anilhasDoPeso(peso(pesoDoSuporte(s)), pesos) })).filter((s) => s.anilhas.length);
    return { ...daWs, esquerdo: lado(daWs.esquerdo), direito: lado(daWs.direito) };
  };
  const exato = (kg: number) => Math.round(emCentesimos(kg) * percentual / 100) / 100;
  const exata = comPesos(exato);
  const totalKg = totalDaMontagem(exata);
  if (totalKg == null) return null;
  // A conta da academia é dos dois lados somados; o ponto é de um lado só.
  const possiveis = academia ? cargasPossiveis('PLACAS_POR_LADO', academia) : null;
  const montavel = possiveis && comPesos((kg) => (possiveis.maisProxima(exato(kg) * 2) ?? exato(kg) * 2) / 2);
  const igual = !montavel || (textoDosPontos(montavel.esquerdo) === textoDosPontos(exata.esquerdo) && textoDosPontos(montavel.direito) === textoDosPontos(exata.direito));
  return { percentual, exata, totalKg, montavel: igual ? null : montavel };
}

export interface PesoPorPonto {
  divisao: PontoDaDivisao[];
  backoff: BackoffPorPonto | null;
}

/** O que a série `indice` pede por ponto, com o back-off já calculado; nulo quando o pedido dela não divide o peso. */
export function pesoPorPontoDaSerie({ exercicio: e, indice, cargasDoDia, registroDe, academia }: {
  exercicio: Pick<ExercicioPlano, 'series' | 'perfilDeResistencia'>;
  indice: number;
  /** As mesmas de `calcularCargasDoExercicio`. */
  cargasDoDia: Record<string, number | null | undefined>;
  registroDe: (serieUid: string) => { carga: number | null; montagem?: unknown } | null | undefined;
  academia: Academia | null | undefined;
}): PesoPorPonto | null {
  const divisao = perfilDaSerie(e, e.series[indice]!)?.divisao;
  if (!divisao?.length) return null;
  const ws = wsDeHojeAntesDe(e.series, indice, cargasDoDia);
  // A WS com outra divisão pedida não serve de ponto de partida: vale a porcentagem desta série.
  const mesmoPedido = !!ws && chaveDoPerfil({ divisao: perfilDaSerie(e, e.series.find((s) => s.uid === ws.uid)!)?.divisao }) === chaveDoPerfil({ divisao });
  return { divisao, backoff: mesmoPedido ? backoffPorPonto({ serie: e.series[indice]!, divisao, ws: registroDe(ws.uid), academia }) : null };
}
